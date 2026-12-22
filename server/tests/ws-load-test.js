import http from 'node:http';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import WebSocket from 'ws';
import jwt from 'jsonwebtoken';
import { env, validateEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/index.js';
import { initWebSocketHub, broadcastToMatch, closeWebSocketHub } from '../src/ws/hub.js';
import {
  DEMO_MATCH_ID,
  ballEmitter,
  ensureDemoMatch,
  stepDemoSimulator,
  resetDemoSimulator,
} from '../src/services/simulator.js';
import { User } from '../src/models/User.js';

const CLIENT_COUNT = 50;
const LIVE_BALLS_TO_BROADCAST = 3;
const MAX_ALLOWED_LATENCY_MS = 1000;

function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1)
  );
  return sortedValues[idx];
}

function connectWsClient(url, { expectedBaselineSeq = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const receivedSeqs = [];
    const receivedTimestamps = new Map();
    const seen = new Set();
    let baselineResolved = false;

    const timer = setTimeout(() => {
      if (!baselineResolved) {
        reject(new Error(`Timed out waiting for WS client ${url} to open/sync`));
      }
    }, 5000);

    const maybeResolveBaseline = () => {
      if (baselineResolved) return;
      if (expectedBaselineSeq === 0 || (receivedSeqs.length > 0 && receivedSeqs.at(-1) >= expectedBaselineSeq)) {
        baselineResolved = true;
        clearTimeout(timer);
        resolve({ ws, receivedSeqs, receivedTimestamps, seen });
      }
    };

    ws.on('open', () => {
      // Allow a brief window for initial replay messages when baselineSeq === 0, or resolve immediately.
      if (expectedBaselineSeq === 0) {
        maybeResolveBaseline();
      }
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type !== 'ball') return;

      const now = performance.now();
      assert.equal(typeof msg.seq, 'number', 'Message seq must be a number');
      assert.equal(Number.isInteger(msg.seq), true, 'Message seq must be an integer');
      assert.equal(msg.matchId, DEMO_MATCH_ID);
      assert.ok(msg.ball, 'Message must include ball payload');
      assert.ok(msg.scorecard, 'Message must include scorecard snapshot');

      // Assert strictly increasing seq and zero duplicates per client.
      assert.equal(seen.has(msg.seq), false, `Duplicate seq ${msg.seq} received by client`);
      if (receivedSeqs.length > 0) {
        const prev = receivedSeqs.at(-1);
        assert.ok(msg.seq > prev, `Out-of-order seq: got ${msg.seq} after ${prev}`);
      }

      seen.add(msg.seq);
      receivedSeqs.push(msg.seq);
      receivedTimestamps.set(msg.seq, now);

      maybeResolveBaseline();
    });

    ws.on('error', (err) => {
      clearTimeout(timer);
      if (!baselineResolved) reject(err);
    });
  });
}

async function waitUntil(predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

async function run() {
  validateEnv({ requireMongo: true, requireJwt: true });
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  initWebSocketHub(server);

  const emitTimestamps = new Map();
  const onBall = (eventPayload) => {
    emitTimestamps.set(eventPayload.seq, performance.now());
    broadcastToMatch(eventPayload.matchId, eventPayload);
  };
  ballEmitter.on('ball', onBall);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const httpBase = `http://127.0.0.1:${port}`;
  const wsBase = `ws://127.0.0.1:${port}/ws`;

  const clients = [];
  let reconnectClient = null;

  try {
    let match = await ensureDemoMatch();
    if (match.status === 'completed') {
      await resetDemoSimulator();
      match = await ensureDemoMatch();
    }

    // Ensure at least 1 ball exists so replay from since=0 has a concrete baseline.
    if (match.lastSeq === 0) {
      await stepDemoSimulator();
      match = await ensureDemoMatch();
    }

    const baselineSeq = match.lastSeq;
    console.log(`[test:ws] Baseline demo match seq=${baselineSeq}; connecting ${CLIENT_COUNT} clients...`);

    // 1. Connect 50 concurrent WebSocket clients to /ws?matchId=demo&since=0
    const connectPromises = Array.from({ length: CLIENT_COUNT }, () =>
      connectWsClient(`${wsBase}?matchId=${DEMO_MATCH_ID}&since=0`, {
        expectedBaselineSeq: baselineSeq,
      })
    );

    const connected = await Promise.all(connectPromises);
    clients.push(...connected);
    assert.equal(clients.length, CLIENT_COUNT, 'Expected 50 connected clients');

    // Allow all 50 replay loops to settle into LIVE mode before broadcasting.
    await new Promise((r) => setTimeout(r, 150));

    // 2. Broadcast 3 live balls and verify sub-second fan-out across all 50 clients
    const liveSeqs = [];
    for (let i = 0; i < LIVE_BALLS_TO_BROADCAST; i += 1) {
      const emitted = await stepDemoSimulator();
      assert.ok(emitted && typeof emitted.seq === 'number', 'Simulator did not emit a ball');
      liveSeqs.push(emitted.seq);
    }

    const finalLiveSeq = liveSeqs.at(-1);
    await waitUntil(
      () => clients.every((c) => liveSeqs.every((seq) => c.seen.has(seq))),
      5000,
      'all 50 clients to receive all 3 live balls'
    );

    const latencies = [];
    for (const client of clients) {
      for (const seq of liveSeqs) {
        const sentAt = emitTimestamps.get(seq);
        const recvAt = client.receivedTimestamps.get(seq);
        assert.ok(sentAt !== undefined && recvAt !== undefined);
        latencies.push(Math.max(0, recvAt - sentAt));
      }
    }

    latencies.sort((a, b) => a - b);
    const minMs = latencies[0];
    const p50Ms = percentile(latencies, 50);
    const p95Ms = percentile(latencies, 95);
    const maxMs = latencies.at(-1);

    console.log(
      `[test:ws] 50/50 clients received ${liveSeqs.length} live balls (${latencies.length} deliveries) — ` +
        `min=${minMs.toFixed(2)}ms, p50=${p50Ms.toFixed(2)}ms, p95=${p95Ms.toFixed(2)}ms, max=${maxMs.toFixed(2)}ms`
    );

    assert.ok(
      maxMs < MAX_ALLOWED_LATENCY_MS,
      `Max fan-out latency ${maxMs.toFixed(2)}ms exceeded ${MAX_ALLOWED_LATENCY_MS}ms`
    );

    // 3. Reconnect Replay Test: connect with since=<liveSeqs[0] - 1> while also triggering a live ball
    // mid-replay to actively exercise BUFFERING -> DB REPLAY -> FLUSH & LIVE deduplication.
    const reconnectSince = liveSeqs[0] - 1;
    const reconnectPromise = connectWsClient(
      `${wsBase}?matchId=${DEMO_MATCH_ID}&since=${reconnectSince}`,
      { expectedBaselineSeq: finalLiveSeq }
    );
    const concurrentLive = await stepDemoSimulator();
    assert.ok(concurrentLive && typeof concurrentLive.seq === 'number');

    reconnectClient = await reconnectPromise;
    const expectedMinSeqs = [...liveSeqs, concurrentLive.seq];

    await waitUntil(
      () => expectedMinSeqs.every((seq) => reconnectClient.seen.has(seq)),
      5000,
      'reconnecting client to receive all missed + concurrent live balls'
    );

    // Assert strictly ascending order (zero duplicates) and that every expected ball arrived.
    assert.ok(reconnectClient.receivedSeqs.length >= expectedMinSeqs.length);
    for (let i = 1; i < reconnectClient.receivedSeqs.length; i += 1) {
      assert.ok(
        reconnectClient.receivedSeqs[i] > reconnectClient.receivedSeqs[i - 1],
        'Reconnect replay had out-of-order or duplicate seq'
      );
    }
    const expectedIndices = expectedMinSeqs.map((seq) => reconnectClient.receivedSeqs.indexOf(seq));
    assert.ok(
      expectedIndices.every((idx) => idx !== -1),
      'Reconnect replay missed an expected seq'
    );
    console.log(
      `[test:ws] Reconnect replay passed (since=${reconnectSince} -> received ${reconnectClient.receivedSeqs.join(', ')})`
    );

    // 4. Verify POST /api/matches/demo/simulate RBAC (401 unauth, 403 fan, 200 admin)
    const unauthRes = await fetch(`${httpBase}/api/matches/demo/simulate`, { method: 'POST' });
    assert.equal(unauthRes.status, 401, 'Unauthenticated simulate should return 401');

    const [fanUser, adminUser] = await Promise.all([
      User.findOne({ role: 'fan' }).lean(),
      User.findOne({ role: 'admin' }).lean(),
    ]);

    if (fanUser && adminUser) {
      const fanToken = jwt.sign(
        { sub: fanUser._id.toString(), role: 'fan', email: fanUser.email, name: fanUser.name },
        env.jwtSecret,
        { expiresIn: '1h' }
      );
      const adminToken = jwt.sign(
        { sub: adminUser._id.toString(), role: 'admin', email: adminUser.email, name: adminUser.name },
        env.jwtSecret,
        { expiresIn: '1h' }
      );

      const fanRes = await fetch(`${httpBase}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${fanToken}` },
      });
      assert.equal(fanRes.status, 403, 'Fan simulate should return 403');

      const adminRes = await fetch(`${httpBase}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adminRes.status, 200, 'Admin simulate should return 200');
      const adminJson = await adminRes.json();
      assert.equal(adminJson.ok, true);
      assert.ok(typeof adminJson.seq === 'number');

      await waitUntil(
        () => clients.every((c) => c.seen.has(adminJson.seq)),
        3000,
        'all 50 clients to receive admin-triggered ball'
      );
      console.log(`[test:ws] RBAC + admin simulate broadcast passed (401/403/200, seq=${adminJson.seq})`);
    } else {
      console.log('[test:ws] Skipped fan/admin RBAC check (seed users not found; run npm run seed)');
    }

    console.log('[test:ws] ALL DAY 2 CHECKS PASSED');
  } finally {
    for (const c of clients) {
      c.ws.close();
    }
    if (reconnectClient) {
      reconnectClient.ws.close();
    }
    ballEmitter.off('ball', onBall);
    await closeWebSocketHub();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
  }
}

run().catch((error) => {
  console.error('[test:ws] FAILED:', error);
  process.exit(1);
});
