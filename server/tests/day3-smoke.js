import http from 'node:http';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env, validateEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/index.js';
import { initWebSocketHub, broadcastToMatch, closeWebSocketHub } from '../src/ws/hub.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { Prediction } from '../src/models/Prediction.js';
import { ChatMessage } from '../src/models/ChatMessage.js';
import { scoreCompletedOver } from '../src/services/predictions.js';
import { generateBallCommentary } from '../src/services/ai.js';
import { getBallTotalRuns } from '../src/services/scorecard.js';
import { ballEmitter, ensureDemoMatch, stepDemoSimulator, resetDemoSimulator } from '../src/services/simulator.js';

async function run() {
  validateEnv({ requireMongo: true, requireJwt: true });
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  initWebSocketHub(server);

  const onBall = (eventPayload) => {
    broadcastToMatch(eventPayload.matchId, eventPayload);

    void (async () => {
      const text = await generateBallCommentary(eventPayload.ball);
      if (!text) return;
      await Ball.updateOne({ matchId: eventPayload.matchId, seq: eventPayload.seq }, { $set: { commentary: text } });
      broadcastToMatch(eventPayload.matchId, {
        type: 'commentary',
        seq: eventPayload.seq,
        matchId: eventPayload.matchId,
        text,
      });
    })();

    if (eventPayload.ball?.isLegal && eventPayload.ball?.ballInOver === 6) {
      void (async () => {
        const overBalls = await Ball.find({
          matchId: eventPayload.matchId,
          innings: eventPayload.ball.innings,
          over: eventPayload.ball.over,
        }).lean();
        const actualRuns = overBalls.reduce((sum, b) => sum + getBallTotalRuns(b), 0);
        const scored = await scoreCompletedOver(
          eventPayload.matchId,
          eventPayload.ball.innings,
          eventPayload.ball.over,
          actualRuns
        );
        broadcastToMatch(eventPayload.matchId, {
          type: 'leaderboard',
          matchId: eventPayload.matchId,
          innings: eventPayload.ball.innings,
          over: eventPayload.ball.over,
          actualRuns,
          actualBucket: scored.actualBucket,
          leaderboard: scored.leaderboard,
        });
      })();
    }
  };
  ballEmitter.on('ball', onBall);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws?matchId=demo&since=0`;

  const testEmail = `day3_smoke_${Date.now()}@krikbuzz.live`;
  const modTestEmail = `day3_mod_${Date.now()}@krikbuzz.live`;
  let testUser = null;
  let modUser = null;
  let ws = null;

  try {
    let match = await ensureDemoMatch();
    if (match.status === 'completed') {
      await resetDemoSimulator();
      match = await ensureDemoMatch();
    }
    if (match.lastSeq === 0) {
      await stepDemoSimulator();
      match = await ensureDemoMatch();
    }

    const passwordHash = await bcrypt.hash('SmokePass@123', 10);
    [testUser, modUser] = await Promise.all([
      User.create({
        name: 'Day3 Smoke Fan',
        email: testEmail,
        passwordHash,
        role: 'fan',
      }),
      User.create({
        name: 'Day3 Mod Fan',
        email: modTestEmail,
        passwordHash,
        role: 'fan',
      }),
    ]);

    const token = jwt.sign(
      { sub: testUser._id.toString(), role: 'fan', email: testUser.email, name: testUser.name },
      env.jwtSecret,
      { expiresIn: '1h' }
    );
    const modToken = jwt.sign(
      { sub: modUser._id.toString(), role: 'fan', email: modUser.email, name: modUser.name },
      env.jwtSecret,
      { expiresIn: '1h' }
    );
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
    const modHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${modToken}`,
    };

    // Connect WS observer to verify chat, commentary, and leaderboard broadcasts
    const wsEvents = [];
    ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.on('open', resolve);
      ws.on('error', reject);
    });
    ws.on('message', (raw) => {
      wsEvents.push(JSON.parse(raw.toString()));
    });

    // 1. Over locking check: predicting an already-started over must return 409
    const startedInnings = match.currentInnings || 1;
    const startedOver = match.currentOver || 1;
    const lockedRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ innings: startedInnings, over: startedOver, bucket: '6-10' }),
    });
    assert.equal(lockedRes.status, 409, 'Started over prediction must return 409');

    // 2. Valid upcoming over prediction -> 201, duplicate -> 409
    const futureOver = startedOver + 3;
    const predRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ innings: startedInnings, over: futureOver, bucket: '6-10' }),
    });
    assert.equal(predRes.status, 201, 'Valid future over prediction must return 201');

    const dupRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ innings: startedInnings, over: futureOver, bucket: '11+' }),
    });
    assert.equal(dupRes.status, 409, 'Duplicate prediction must return 409');

    // Verify auto-scoring & leaderboard aggregation
    const scored = await scoreCompletedOver('demo', startedInnings, futureOver, 8);
    assert.equal(scored.actualBucket, '6-10');
    assert.equal(scored.scoredCount, 1);

    const lbRes = await fetch(`${baseUrl}/api/matches/demo/leaderboard`);
    assert.equal(lbRes.status, 200);
    const lbJson = await lbRes.json();
    const myRow = lbJson.leaderboard.find((row) => row.userId === testUser._id.toString());
    assert.ok(myRow, 'Leaderboard should include scored user');
    assert.equal(myRow.points, 10);
    assert.equal(myRow.correct, 1);
    assert.equal(myRow.predictions, 1);
    assert.equal(myRow.email, undefined);

    // 3. Abusive chat -> 422 (must NOT save in DB or broadcast over WS)
    const badText = 'You are a fucking cheater';
    const abusiveRes = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: modHeaders,
      body: JSON.stringify({ text: badText }),
    });
    assert.equal(abusiveRes.status, 422, 'Abusive chat must return 422');
    const savedBad = await ChatMessage.findOne({ matchId: 'demo', text: badText }).lean();
    assert.equal(savedBad, null, 'Abusive chat must NOT be saved');

    // 4. Clean chat + sliding-window rate limiter (5 allowed -> 6th returns 429)
    for (let i = 1; i <= 5; i += 1) {
      const chatRes = await fetch(`${baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ text: `Great shot #${i}!` }),
      });
      assert.equal(chatRes.status, 201, `Clean chat #${i} should return 201`);
    }
    const rateLimitedRes = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ text: 'Message 6 too fast!' }),
    });
    assert.equal(rateLimitedRes.status, 429, '6th chat message in 10s must return 429');

    // 5. Async commentary arrives after live ball without blocking ball event
    const simBall = await stepDemoSimulator();
    assert.ok(simBall?.seq);

    const deadline = Date.now() + 5000;
    let commentaryEvt = null;
    while (Date.now() < deadline) {
      commentaryEvt = wsEvents.find((e) => e.type === 'commentary' && e.seq === simBall.seq);
      if (commentaryEvt) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(commentaryEvt && commentaryEvt.text, 'Async commentary WS event should arrive');
    const chatEvt = wsEvents.find((e) => e.type === 'chat' && e.message?.text === 'Great shot #1!');
    assert.ok(chatEvt, 'Clean chat WS event should arrive');
    const badChatEvt = wsEvents.find((e) => e.type === 'chat' && e.message?.text === badText);
    assert.equal(badChatEvt, undefined, 'Abusive chat must never broadcast on WS');

    // 6. Grounded Ask the Match Q&A + refusal
    const askGood = await fetch(`${baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ question: 'Who is the top scorer so far?' }),
    });
    assert.equal(askGood.status, 200);
    const askGoodJson = await askGood.json();
    assert.ok(askGoodJson.answer && askGoodJson.answer.length > 5);

    const askUnanswerable = await fetch(`${baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ question: 'What will the Mumbai weather be next Tuesday?' }),
    });
    assert.equal(askUnanswerable.status, 200);
    const askBadJson = await askUnanswerable.json();
    assert.match(askBadJson.answer, /cannot|not contain|available match data|not enough/i);

    console.log('[test:day3] ALL DAY 3 SMOKE CHECKS PASSED', {
      predictionLockedStatus: lockedRes.status,
      duplicatePredictionStatus: dupRes.status,
      leaderboardPoints: myRow.points,
      abusiveChatStatus: abusiveRes.status,
      rateLimitStatus: rateLimitedRes.status,
      asyncCommentarySeq: commentaryEvt.seq,
      askGoodSample: askGoodJson.answer,
      askRefusalSample: askBadJson.answer,
    });
  } finally {
    if (ws) ws.close();
    const cleanupIds = [testUser?._id, modUser?._id].filter(Boolean);
    if (cleanupIds.length > 0) {
      await Promise.all([
        Prediction.deleteMany({ userId: { $in: cleanupIds } }),
        ChatMessage.deleteMany({ userId: { $in: cleanupIds } }),
        User.deleteMany({ _id: { $in: cleanupIds } }),
      ]);
    }
    ballEmitter.off('ball', onBall);
    await closeWebSocketHub();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('[test:day3] FAILED:', err);
  process.exit(1);
});
