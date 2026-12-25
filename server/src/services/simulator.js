import { EventEmitter } from 'node:events';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { env } from '../config/env.js';
import { computeInningsScorecard, computeMatchScorecard } from './scorecard.js';

export const DEMO_MATCH_ID = 'demo';
export const ballEmitter = new EventEmitter();
const MAX_OVERS_PER_INNINGS = 5;
const MAX_WICKETS = 10;

const TEAM_A_BATTERS = [
  'R. Sharma',
  'Y. Jaiswal',
  'V. Kohli',
  'S. Yadav',
  'R. Pant',
  'H. Pandya',
  'R. Jadeja',
  'A. Patel',
  'K. Yadav',
  'J. Bumrah',
  'A. Singh',
];

const TEAM_B_BATTERS = [
  'T. Head',
  'M. Marsh',
  'S. Smith',
  'G. Maxwell',
  'M. Stoinis',
  'T. David',
  'M. Wade',
  'P. Cummins',
  'M. Starc',
  'A. Zampa',
  'J. Hazlewood',
];

const TEAM_A_BOWLERS = ['J. Bumrah', 'A. Singh', 'H. Pandya', 'A. Patel', 'K. Yadav'];
const TEAM_B_BOWLERS = ['M. Starc', 'J. Hazlewood', 'P. Cummins', 'A. Zampa', 'G. Maxwell'];

let simulatorTimer = null;
let isTickInFlight = false;
let ballListener = null;

/**
 * Ensures the "demo" match exists and its lastSeq matches the highest Ball.seq in MongoDB.
 */
export async function ensureDemoMatch() {
  const highestBall = await Ball.findOne({ matchId: DEMO_MATCH_ID })
    .sort({ seq: -1 })
    .select('seq')
    .lean();

  const maxBallSeq = highestBall ? highestBall.seq : 0;

  let match = await Match.findOne({ matchId: DEMO_MATCH_ID });
  if (!match) {
    match = await Match.create({
      matchId: DEMO_MATCH_ID,
      title: 'IND vs AUS — Live T5 Demo',
      teamA: 'IND',
      teamB: 'AUS',
      teams: ['IND', 'AUS'],
      status: 'live',
      currentInnings: 1,
      currentOver: 1,
      lastSeq: maxBallSeq,
      loopCount: 0,
    });
    console.log('[simulator] Created demo match document');
  } else if (match.lastSeq < maxBallSeq) {
    match.lastSeq = maxBallSeq;
    await match.save();
  }

  return match;
}

function pickRandomOutcome(wicketCount, legalBallsInInnings) {
  const roll = Math.random();
  const canTakeWicket = wicketCount < MAX_WICKETS && legalBallsInInnings > 0;

  if (roll < 0.28) {
    return { runs: 0, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false };
  }
  if (roll < 0.56) {
    return { runs: 1, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false };
  }
  if (roll < 0.70) {
    return { runs: 2, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false };
  }
  if (roll < 0.82) {
    return { runs: 4, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false };
  }
  if (roll < 0.89) {
    return { runs: 6, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false };
  }
  if (roll < 0.93) {
    return { runs: 0, extraRuns: 1, extraType: 'wide', isLegal: false, isWicket: false };
  }
  if (roll < 0.96) {
    return { runs: 1, extraRuns: 1, extraType: 'noball', isLegal: false, isWicket: false };
  }
  if (canTakeWicket) {
    const dismissals = ['caught', 'bowled', 'lbw'];
    const dismissalType = dismissals[Math.floor(Math.random() * dismissals.length)];
    return {
      runs: 0,
      extraRuns: 0,
      extraType: 'none',
      isLegal: true,
      isWicket: true,
      dismissalType,
    };
  }
  return { runs: 1, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false };
}

function buildTemplateCommentary({ batter, bowler, outcome, over, ballInOver }) {
  const label = `${over - 1}.${ballInOver}`;
  if (outcome.isWicket) {
    return `${label}: WICKET! ${bowler} strikes — ${batter} is out (${outcome.dismissalType})!`;
  }
  if (outcome.extraType === 'wide') {
    return `${label}: Wide ball from ${bowler}, extra run added.`;
  }
  if (outcome.extraType === 'noball') {
    return `${label}: No-ball by ${bowler}! ${batter} picks up ${outcome.runs + outcome.extraRuns}.`;
  }
  if (outcome.runs === 6) {
    return `${label}: SIX! ${batter} launches ${bowler} deep into the stands!`;
  }
  if (outcome.runs === 4) {
    return `${label}: FOUR! Crisp boundary by ${batter} off ${bowler}.`;
  }
  if (outcome.runs === 0) {
    return `${label}: Dot ball, tight line from ${bowler} to ${batter}.`;
  }
  return `${label}: ${batter} works ${bowler} for ${outcome.runs} run${outcome.runs > 1 ? 's' : ''}.`;
}

/**
 * Generates and persists the next delivery for matchId "demo", handling innings/loop transitions.
 */
export async function stepDemoSimulator() {
  if (isTickInFlight) {
    return null;
  }
  isTickInFlight = true;

  try {
    const match = await ensureDemoMatch();

    // If match finished on the previous tick, pause one tick in completed state and then loop cleanly.
    if (match.status === 'completed') {
      await Ball.deleteMany({ matchId: DEMO_MATCH_ID });
      const restarted = await Match.findOneAndUpdate(
        { matchId: DEMO_MATCH_ID },
        {
          $set: { status: 'live', currentInnings: 1, currentOver: 1, inningsSummaries: [] },
          $inc: { loopCount: 1 },
        },
        { returnDocument: 'after' }
      );
      console.log(`[simulator] Demo match restarted (loop #${restarted.loopCount})`);
      return { restarted: true, match: restarted.toJSON() };
    }

    // Transition from innings_break to 2nd innings before bowling the next ball.
    if (match.status === 'innings_break') {
      await Match.updateOne(
        { matchId: DEMO_MATCH_ID },
        { $set: { status: 'live', currentInnings: 2, currentOver: 1 } }
      );
      match.status = 'live';
      match.currentInnings = 2;
      match.currentOver = 1;
      console.log('[simulator] Second innings started for demo match');
    }

    const currentInnings = match.currentInnings || 1;
    const inningsBalls = await Ball.find({
      matchId: DEMO_MATCH_ID,
      innings: currentInnings,
    })
      .sort({ seq: 1 })
      .lean();

    const summary = computeInningsScorecard(inningsBalls);
    const maxLegalBalls = MAX_OVERS_PER_INNINGS * 6;

    // Atomically allocate the next strictly incrementing seq for matchId "demo".
    const updatedMatch = await Match.findOneAndUpdate(
      { matchId: DEMO_MATCH_ID },
      { $inc: { lastSeq: 1 } },
      { returnDocument: 'after' }
    );

    const seq = updatedMatch.lastSeq;
    const over = Math.floor(summary.legalBalls / 6) + 1;
    const ballInOver = (summary.legalBalls % 6) + 1;

    const batters = currentInnings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
    const bowlers = currentInnings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;

    const batterIndex = Math.min(summary.wickets, batters.length - 1);
    const bowlerIndex = (over - 1) % bowlers.length;

    const batter = batters[batterIndex];
    const bowler = bowlers[bowlerIndex];
    const outcome = pickRandomOutcome(summary.wickets, summary.legalBalls);
    const totalRuns = outcome.runs + outcome.extraRuns;

    const ballDoc = await Ball.create({
      matchId: DEMO_MATCH_ID,
      seq,
      innings: currentInnings,
      over,
      ballInOver,
      runs: outcome.runs,
      extraRuns: outcome.extraRuns,
      totalRuns,
      extraType: outcome.extraType,
      isLegal: outcome.isLegal,
      isWicket: outcome.isWicket,
      dismissalType: outcome.dismissalType || null,
      batter,
      bowler,
      commentary: buildTemplateCommentary({ batter, bowler, outcome, over, ballInOver }),
    });

    const newLegalBalls = summary.legalBalls + (outcome.isLegal ? 1 : 0);
    const newWickets = summary.wickets + (outcome.isWicket ? 1 : 0);
    const newInningsRuns = summary.runs + totalRuns;

    let nextStatus = 'live';
    let nextOver = Math.min(MAX_OVERS_PER_INNINGS, Math.floor(newLegalBalls / 6) + 1);
    let firstInningsBalls = [];

    if (currentInnings === 1) {
      if (newLegalBalls >= maxLegalBalls || newWickets >= MAX_WICKETS) {
        nextStatus = 'innings_break';
      }
    } else {
      firstInningsBalls = await Ball.find({
        matchId: DEMO_MATCH_ID,
        innings: 1,
      })
        .sort({ seq: 1 })
        .select('-_id -__v')
        .lean();
      const firstInningsScore = computeInningsScorecard(firstInningsBalls);
      const target = firstInningsScore.runs + 1;

      if (newInningsRuns >= target || newLegalBalls >= maxLegalBalls || newWickets >= MAX_WICKETS) {
        nextStatus = 'completed';
      }
    }

    await Match.updateOne(
      { matchId: DEMO_MATCH_ID },
      { $set: { status: nextStatus, currentOver: nextOver } }
    );

    const ballPayload = ballDoc.toJSON();
    const allMatchBalls =
      currentInnings === 1
        ? [...inningsBalls, ballPayload]
        : [...firstInningsBalls, ...inningsBalls, ballPayload];
    const scorecard = computeMatchScorecard(allMatchBalls, currentInnings);

    const eventPayload = {
      type: 'ball',
      seq: ballPayload.seq,
      matchId: DEMO_MATCH_ID,
      status: nextStatus,
      ball: ballPayload,
      scorecard,
    };

    // Emit immediately after MongoDB persistence so WS hub fans out in <1s.
    ballEmitter.emit('ball', eventPayload);

    if (typeof ballListener === 'function') {
      ballListener(eventPayload);
    }

    return eventPayload;
  } catch (error) {
    console.error('[simulator] Tick error:', error.message);
    return null;
  } finally {
    isTickInFlight = false;
  }
}

export async function startSimulator({ onBall } = {}) {
  if (simulatorTimer) {
    return;
  }
  ballListener = onBall || null;

  try {
    await ensureDemoMatch();
    const intervalMs = env.simulatorIntervalMs;
    console.log(`[simulator] Starting demo ball simulator (1 delivery / ${intervalMs}ms)`);
    simulatorTimer = setInterval(() => {
      void stepDemoSimulator();
    }, intervalMs);
  } catch (err) {
    console.error('[simulator] Failed to initialize demo match:', err.message);
  }
}

export async function resetDemoSimulator() {
  if (isTickInFlight) {
    return null;
  }
  isTickInFlight = true;

  try {
    await ensureDemoMatch();
    await Ball.deleteMany({ matchId: DEMO_MATCH_ID });
    const restarted = await Match.findOneAndUpdate(
      { matchId: DEMO_MATCH_ID },
      {
        $set: { status: 'live', currentInnings: 1, currentOver: 1, inningsSummaries: [] },
        $inc: { loopCount: 1 },
      },
      { returnDocument: 'after' }
    );
    console.log(`[simulator] Demo match manually reset (loop #${restarted.loopCount})`);
    return restarted.toJSON();
  } finally {
    isTickInFlight = false;
  }
}

export function stopSimulator() {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
    console.log('[simulator] Stopped demo ball simulator');
  }
}
