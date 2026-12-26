import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { env, validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import matchesRouter from './routes/matches.js';
import predictionsRouter from './routes/predictions.js';
import chatRouter from './routes/chat.js';
import askRouter from './routes/ask.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { ballEmitter, startSimulator, stopSimulator } from './services/simulator.js';
import {
  initWebSocketHub,
  initRedisPubSub,
  broadcastToMatch,
  closeWebSocketHub,
} from './ws/hub.js';
import { Ball } from './models/Ball.js';
import { Match } from './models/Match.js';
import {
  getBallTotalRuns,
  buildMatchStatsSnapshot,
  buildInningsSummarySnapshot,
} from './services/scorecard.js';
import { scoreCompletedOver } from './services/predictions.js';
import {
  generateBallCommentary,
  buildTemplateCommentary,
  generateLiveGamePulse,
  generateInningsSummary,
} from './services/ai.js';

const COMMENTARY_MIN_INTERVAL_MS = 8000;
const PULSE_MIN_INTERVAL_MS = 10000;

export function createApp() {
  const app = express();

  const allowedOrigins = env.clientOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length === 1 && allowedOrigins[0] === '*' ? true : allowedOrigins,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  const clientIndexPath = path.join(clientDistDir, 'index.html');
  const hasBuiltClient = fs.existsSync(clientIndexPath);

  if (!hasBuiltClient) {
    app.get('/', (_req, res) => {
      res.status(200).json({
        name: 'Krikbuzz Live API',
        status: 'ok',
        websocket: '/ws?matchId=demo&since=0',
        endpoints: [
          'GET /api/health',
          'POST /api/auth/signup',
          'POST /api/auth/login',
          'GET /api/matches',
          'GET /api/matches/:id/balls?since=<seq>',
          'GET /api/matches/:id/live-pulse',
          'POST /api/matches/:id/simulate',
          'POST /api/matches/:id/predictions',
          'GET /api/matches/:id/leaderboard',
          'GET /api/matches/:id/chat',
          'POST /api/matches/:id/chat',
          'POST /api/matches/:id/ask',
        ],
      });
    });
  }

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/matches', predictionsRouter);
  app.use('/api/matches', chatRouter);
  app.use('/api/matches', askRouter);

  if (hasBuiltClient) {
    app.use(express.static(clientDistDir));
    app.get(/^\/(?!api(\/|$)|ws(\/|$)).*/, (_req, res) => {
      res.sendFile(clientIndexPath);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export async function startServer() {
  validateEnv({ requireMongo: true, requireJwt: true });
  await connectDatabase();

  const app = createApp();
  // Attach the native `ws` WebSocket hub to the same HTTP server/port as Express.
  const server = http.createServer(app);
  initWebSocketHub(server);
  await initRedisPubSub();

  let lastAiCommentaryAt = 0;
  let lastPulseAt = 0;

  const onBall = (eventPayload) => {
    // 1. Immediately broadcast live ball so LLM/scoring latency never blocks the <1s feed.
    broadcastToMatch(eventPayload.matchId, eventPayload);

    const { matchId, seq, ball } = eventPayload;

    // 2. Fire-and-forget async 1-line AI commentary update.
    // Pace Gemini commentary to <= ~7.5 RPM (prioritizing wickets, boundaries, end of over)
    // so Free Tier 15 RPM quota stays available for Chat Moderation and Ask the Match.
    void (async () => {
      const now = Date.now();
      const isHighlightBall =
        Boolean(ball?.isWicket) ||
        (ball?.runs || 0) >= 4 ||
        (ball?.isLegal && ball?.ballInOver === 6);

      const shouldUseGemini =
        isHighlightBall && now - lastAiCommentaryAt >= COMMENTARY_MIN_INTERVAL_MS;

      let text;
      if (shouldUseGemini) {
        lastAiCommentaryAt = now;
        text = await generateBallCommentary(ball);
      } else {
        text = buildTemplateCommentary(ball);
      }

      if (!text) return;

      await Ball.updateOne({ matchId, seq }, { $set: { commentary: text } });
      broadcastToMatch(matchId, {
        type: 'commentary',
        seq,
        matchId,
        text,
      });
    })().catch((err) => {
      console.error('[ai] Async commentary pipeline error:', err.message);
    });

    // 3. Auto-score predictions when the 6th legal delivery completes an over.
    if (ball?.isLegal && ball?.ballInOver === 6) {
      void (async () => {
        const overBalls = await Ball.find({
          matchId,
          innings: ball.innings,
          over: ball.over,
        })
          .select('totalRuns runs extraRuns extras')
          .lean();

        const actualRuns = overBalls.reduce((sum, b) => sum + getBallTotalRuns(b), 0);
        const scored = await scoreCompletedOver(matchId, ball.innings, ball.over, actualRuns);

        broadcastToMatch(matchId, {
          type: 'leaderboard',
          matchId,
          innings: ball.innings,
          over: ball.over,
          actualRuns,
          actualBucket: scored.actualBucket,
          leaderboard: scored.leaderboard,
        });
      })().catch((err) => {
        console.error('[predictions] Over auto-scoring error:', err.message);
      });
    }

    // 4. Broadcast live game pulse updates (Gemini-powered with honest live-stats fallback).
    const isHighlightForPulse =
      seq === 1 ||
      Boolean(ball?.isWicket) ||
      (ball?.runs || 0) >= 4 ||
      (ball?.isLegal && ball?.ballInOver === 6);

    if (isHighlightForPulse && Date.now() - lastPulseAt >= PULSE_MIN_INTERVAL_MS) {
      lastPulseAt = Date.now();
      void (async () => {
        const [match, allBalls] = await Promise.all([
          Match.findOne({ matchId }).lean(),
          Ball.find({ matchId }).sort({ seq: 1 }).select('-_id -__v').lean(),
        ]);
        if (!match) return;
        const statsSnapshot = buildMatchStatsSnapshot(match, allBalls);
        const pulse = await generateLiveGamePulse(statsSnapshot, allBalls);
        broadcastToMatch(matchId, {
          type: 'live_pulse',
          matchId,
          seq,
          pulse,
        });
      })().catch((err) => {
        console.error('[ai] Async live pulse error:', err.message);
      });
    }

    // 5. G2: Build deterministic innings snapshot (runs, wickets, overs, top batter/bowler, boundaries),
    // generate 3 grounded highlights asynchronously, persist on Match, and broadcast via WS + Redis.
    if (eventPayload.status === 'innings_break' || eventPayload.status === 'completed') {
      const completedInnings = ball?.innings || 1;
      void (async () => {
        const [match, allBalls] = await Promise.all([
          Match.findOne({ matchId }).lean(),
          Ball.find({ matchId }).sort({ seq: 1 }).select('-_id -__v').lean(),
        ]);
        if (!match) return;
        const inningsSnapshot = buildInningsSummarySnapshot(match, allBalls, completedInnings);
        const summary = await generateInningsSummary(inningsSnapshot);

        const existing = Array.isArray(match.inningsSummaries)
          ? match.inningsSummaries.filter((item) => item?.innings !== completedInnings)
          : [];
        const nextSummaries = [...existing, summary].sort((a, b) => a.innings - b.innings);
        await Match.updateOne({ matchId }, { $set: { inningsSummaries: nextSummaries } });

        broadcastToMatch(matchId, {
          type: 'innings_summary',
          matchId,
          innings: summary.innings,
          title: summary.title,
          highlights: summary.highlights,
          source: summary.source,
          createdAt: summary.createdAt,
        });
      })().catch((err) => {
        console.error('[ai] Async innings summary error:', err.message);
      });
    }
  };
  ballEmitter.on('ball', onBall);

  await startSimulator();

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[server] Krikbuzz Live API + WS listening on http://0.0.0.0:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[server] Received ${signal}, shutting down gracefully...`);
    stopSimulator();
    ballEmitter.off('ball', onBall);
    await closeWebSocketHub();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  return { app, server };
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  startServer().catch((error) => {
    console.error('[server] Fatal startup error:', error.message);
    process.exit(1);
  });
}
