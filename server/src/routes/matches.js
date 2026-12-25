import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { computeMatchScorecard, buildMatchStatsSnapshot } from '../services/scorecard.js';
import { generateLiveGamePulse } from '../services/ai.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  DEMO_MATCH_ID,
  stepDemoSimulator,
  resetDemoSimulator,
} from '../services/simulator.js';

const router = Router();

/**
 * GET /api/matches
 * Returns active matches (including "demo") with their computed live scorecards.
 */
router.get('/', async (_req, res, next) => {
  try {
    const matches = await Match.find({
      status: { $in: ['live', 'innings_break', 'completed'] },
    })
      .sort({ createdAt: 1 })
      .lean();

    const matchIds = matches.map((m) => m.matchId);
    const allBalls =
      matchIds.length > 0
        ? await Ball.find({ matchId: { $in: matchIds } }).sort({ seq: 1 }).lean()
        : [];

    const ballsByMatch = new Map();
    for (const ball of allBalls) {
      if (!ballsByMatch.has(ball.matchId)) {
        ballsByMatch.set(ball.matchId, []);
      }
      ballsByMatch.get(ball.matchId).push(ball);
    }

    const enrichedMatches = matches.map((match) => {
      const matchBalls = ballsByMatch.get(match.matchId) || [];
      const scorecard = computeMatchScorecard(matchBalls, match.currentInnings || 1);

      return {
        matchId: match.matchId,
        title: match.title,
        teamA: match.teamA,
        teamB: match.teamB,
        teams: match.teams && match.teams.length > 0 ? match.teams : [match.teamA, match.teamB],
        status: match.status,
        currentInnings: match.currentInnings,
        currentOver: match.currentOver,
        lastSeq: match.lastSeq,
        loopCount: match.loopCount,
        inningsSummaries: Array.isArray(match.inningsSummaries) ? match.inningsSummaries : [],
        scorecard,
      };
    });

    return res.status(200).json({ matches: enrichedMatches });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/matches/:id/balls?since=<seq>
 * Returns all balls for a match with seq > since, sorted ascending for deterministic replay.
 */
router.get('/:id/balls', async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawSince = req.query.since;

    let since = 0;
    if (rawSince !== undefined) {
      if (!/^\d+$/.test(String(rawSince))) {
        return res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer' });
      }
      since = Number.parseInt(String(rawSince), 10);
    }

    const matchExists = await Match.exists({ matchId: id });
    if (!matchExists) {
      return res.status(404).json({ error: `Match "${id}" not found` });
    }

    const balls = await Ball.find({
      matchId: id,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .select('-_id -__v')
      .lean();

    return res.status(200).json({ balls });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/matches/:id/live-pulse
 * Returns recent & live game updates generated via Gemini (with honest live-stats fallback).
 */
router.get('/:id/live-pulse', async (req, res, next) => {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${id}" not found` });
    }

    const balls = await Ball.find({ matchId: id })
      .sort({ seq: 1 })
      .select('-_id -__v')
      .lean();

    const statsSnapshot = buildMatchStatsSnapshot(match, balls);
    const pulse = await generateLiveGamePulse(statsSnapshot, balls);

    return res.status(200).json({ pulse });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/matches/:id/simulate
 * Admin-only endpoint to manually advance or reset the demo match simulation.
 * Triggers the exact same MongoDB + ballEmitter -> WebSocket fan-out pipeline.
 */
router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (id !== DEMO_MATCH_ID) {
      return res.status(404).json({ error: `Simulation is only supported for match "${DEMO_MATCH_ID}"` });
    }

    const action = req.body?.action === 'reset' ? 'reset' : 'step';

    if (action === 'reset') {
      const match = await resetDemoSimulator();
      if (!match) {
        return res.status(409).json({ error: 'Simulation step already in progress, try again' });
      }
      return res.status(200).json({
        ok: true,
        action: 'reset',
        matchId: id,
        match,
      });
    }

    let result = await stepDemoSimulator();

    // If the previous match just transitioned out of completed on this step, immediately bowl ball 1.
    if (result?.restarted) {
      result = await stepDemoSimulator();
    }

    if (!result) {
      return res.status(409).json({ error: 'Simulation step already in progress, try again' });
    }

    return res.status(200).json({
      ok: true,
      action: 'step',
      matchId: id,
      seq: result.seq,
      ball: result.ball,
      scorecard: result.scorecard,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
