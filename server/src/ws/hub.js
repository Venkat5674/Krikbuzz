import Redis from 'ioredis';
import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { computeMatchScorecard } from '../services/scorecard.js';
import { env } from '../config/env.js';

const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_REPLAY_BALLS = 500;
const REDIS_CHANNEL_PREFIX = 'match:';

/**
 * Per-match subscriber rooms: Map<matchId, Set<WebSocket>>.
 */
const rooms = new Map();
let wssInstance = null;
let heartbeatTimer = null;

// G1: Separate Redis clients for publishing and pattern-subscribing across Node instances.
let redisPublisher = null;
let redisSubscriber = null;
let redisReady = false;
const SERVER_ID = env.serverId;

function parseSinceParam(rawSince) {
  if (rawSince === null || rawSince === undefined || rawSince === '') {
    return 0;
  }
  if (!/^\d+$/.test(rawSince)) {
    return 0;
  }
  const parsed = Number.parseInt(rawSince, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function addToRoom(matchId, ws) {
  if (!rooms.has(matchId)) {
    rooms.set(matchId, new Set());
  }
  rooms.get(matchId).add(ws);
}

function removeFromRoom(ws) {
  const { matchId } = ws;
  if (!matchId) return;
  const room = rooms.get(matchId);
  if (!room) return;
  room.delete(ws);
  if (room.size === 0) {
    rooms.delete(matchId);
  }
}

function safeSendJson(ws, payload) {
  if (ws.readyState !== WebSocket.OPEN) {
    return false;
  }
  ws.send(JSON.stringify(payload));
  return true;
}

/**
 * 3-Phase Replay-Before-Live State Machine for a newly connected socket:
 *
 * Phase 1 (BUFFERING): Socket is registered in the room *before* querying MongoDB, so any
 *   live balls broadcast during the async DB query are queued into `ws.buffer`.
 * Phase 2 (DB REPLAY): Query MongoDB for missed balls (`seq > since`) in ascending order
 *   and send each one, advancing `ws.lastSentSeq`.
 * Phase 3 (FLUSH & LIVE): Once DB query resolves, drain `ws.buffer` synchronously (in the
 *   same event-loop turn, so no live event can interleave), send only `seq > ws.lastSentSeq`
 *   to guarantee zero duplicates, clear the buffer, and flip `ws.syncState = 'LIVE'`.
 */
async function replayAndGoLive(ws, matchId, since) {
  try {
    const [match, allBalls] = await Promise.all([
      Match.findOne({ matchId }).select('currentInnings').lean(),
      Ball.find({ matchId }).sort({ seq: 1 }).select('-_id -__v').lean(),
    ]);

    if (ws.readyState !== WebSocket.OPEN) {
      return;
    }

    const activeInnings = match?.currentInnings || 1;
    const accumulated = [];
    const missedBalls = [];

    for (const ball of allBalls) {
      if (ball.seq <= since) {
        accumulated.push(ball);
      } else {
        missedBalls.push(ball);
      }
    }

    // Cap replay window if a match ever accumulates an unusually large ball log.
    const replaySlice =
      missedBalls.length > MAX_REPLAY_BALLS
        ? missedBalls.slice(missedBalls.length - MAX_REPLAY_BALLS)
        : missedBalls;

    if (missedBalls.length > MAX_REPLAY_BALLS) {
      for (const skipped of missedBalls.slice(0, missedBalls.length - MAX_REPLAY_BALLS)) {
        accumulated.push(skipped);
      }
    }

    // Phase 2: Send missed balls in exact ascending seq order with running scorecard snapshots.
    for (const ball of replaySlice) {
      if (ws.readyState !== WebSocket.OPEN) {
        return;
      }
      accumulated.push(ball);
      const scorecard = computeMatchScorecard(accumulated, ball.innings || activeInnings);

      const sent = safeSendJson(ws, {
        type: 'ball',
        seq: ball.seq,
        matchId,
        ball,
        scorecard,
      });

      if (!sent) {
        return;
      }
      ws.lastSentSeq = Math.max(ws.lastSentSeq, ball.seq);
    }

    // Phase 3: Synchronously drain buffered live balls with strict deduplication (`seq > lastSentSeq`).
    // Because no `await` happens from here until `syncState = 'LIVE'`, no broadcast can race ahead.
    if (ws.buffer.length > 0) {
      ws.buffer.sort((a, b) => a.seq - b.seq);
      for (const bufferedMsg of ws.buffer) {
        if (ws.readyState !== WebSocket.OPEN) {
          return;
        }
        if (typeof bufferedMsg.seq === 'number' && bufferedMsg.seq > ws.lastSentSeq) {
          const sent = safeSendJson(ws, bufferedMsg);
          if (!sent) {
            return;
          }
          ws.lastSentSeq = bufferedMsg.seq;
        }
      }
    }

    ws.buffer = [];
    ws.syncState = 'LIVE';
  } catch (error) {
    console.error(`[ws] Replay error for match "${matchId}" (since=${since}):`, error.message);
    if (ws.readyState === WebSocket.OPEN) {
      ws.close(1011, 'Replay initialization failed');
    }
  }
}

/**
 * Broadcasts a pre-serialized payload ONLY to WebSocket clients connected to this Node instance.
 * Sockets still in `BUFFERING` queue ball events into `ws.buffer` instead of sending early.
 */
export function broadcastLocal(matchId, payload) {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) {
    return;
  }

  // Pre-serialize once outside the loop for sub-second 50+ client fan-out.
  const raw = JSON.stringify(payload);
  const isBallEvent = payload?.type === 'ball' && typeof payload?.seq === 'number';

  for (const ws of room) {
    if (ws.readyState !== WebSocket.OPEN) {
      continue;
    }

    if (isBallEvent && ws.syncState === 'BUFFERING') {
      ws.buffer.push(payload);
      continue;
    }

    if (isBallEvent) {
      if (payload.seq <= ws.lastSentSeq) {
        continue;
      }
      ws.lastSentSeq = payload.seq;
    }

    try {
      ws.send(raw);
    } catch (error) {
      console.error(`[ws] Broadcast send error on match "${matchId}":`, error.message);
      removeFromRoom(ws);
      ws.terminate();
    }
  }
}

/**
 * Broadcasts to local clients immediately, then publishes to Redis channel `match:<matchId>`
 * tagged with `SERVER_ID` so peer instances fan out without echoing back to this instance.
 */
export function broadcastToMatch(matchId, payload) {
  // 1. Immediate local delivery for sub-second latency on this instance.
  broadcastLocal(matchId, payload);

  // 2. Cross-instance fan-out via Redis Pub/Sub when enabled.
  if (redisPublisher && redisReady) {
    const envelope = JSON.stringify({ serverId: SERVER_ID, payload });
    redisPublisher.publish(`${REDIS_CHANNEL_PREFIX}${matchId}`, envelope).catch((err) => {
      console.warn(`[redis] Publish failed on match "${matchId}" (continuing local):`, err.message);
    });
  }
}

export const broadcast = broadcastToMatch;

function createRedisClient(label, onErrorDetail) {
  const isTls = env.redisUrl.startsWith('rediss://');
  const client = new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    connectTimeout: 5000,
    ...(isTls ? { tls: {} } : {}),
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 500, 2000);
    },
  });

  client.on('error', (err) => {
    const detail = err?.message || String(err);
    onErrorDetail?.(detail);
    console.warn(`[redis] ${label} error: ${detail}`);
  });

  return client;
}

/**
 * Initializes optional G1 Redis Pub/Sub scaling. Falls back cleanly to local in-memory
 * broadcasting if `REDIS_URL` is blank or unreachable so local dev/tests never break.
 */
export async function initRedisPubSub() {
  if (!env.redisUrl) {
    console.log(`[redis] REDIS_URL not set — running WS hub in local in-memory mode (serverId=${SERVER_ID})`);
    return false;
  }

  if (!/^rediss?:\/\//i.test(env.redisUrl)) {
    console.warn(
      '[redis] REDIS_URL must start with redis:// or rediss:// (do not use the Upstash https:// REST URL) — falling back to local in-memory WS broadcasting'
    );
    return false;
  }

  if (redisPublisher && redisSubscriber && redisReady) {
    return true;
  }

  let lastErrorDetail = '';
  const recordError = (msg) => {
    if (msg && !lastErrorDetail) lastErrorDetail = msg;
  };

  const pub = createRedisClient('publisher', recordError);
  const sub = createRedisClient('subscriber', recordError);

  try {
    await Promise.all([pub.connect(), sub.connect()]);
    await sub.psubscribe(`${REDIS_CHANNEL_PREFIX}*`);

    sub.on('pmessage', (_pattern, channel, rawMessage) => {
      let envelope;
      try {
        envelope = JSON.parse(rawMessage);
      } catch {
        return;
      }

      // Deduplicate: skip events originated by this same Node instance (already delivered locally).
      if (!envelope || envelope.serverId === SERVER_ID) {
        return;
      }

      const matchId = channel.startsWith(REDIS_CHANNEL_PREFIX)
        ? channel.slice(REDIS_CHANNEL_PREFIX.length)
        : '';
      if (!matchId || !envelope.payload) {
        return;
      }

      broadcastLocal(matchId, envelope.payload);
    });

    redisPublisher = pub;
    redisSubscriber = sub;
    redisReady = true;
    console.log(`[redis] Pub/Sub connected (serverId=${SERVER_ID}, pattern=${REDIS_CHANNEL_PREFIX}*)`);
    return true;
  } catch (error) {
    const reason = lastErrorDetail || error.message;
    console.warn(
      `[redis] Unavailable (${reason}) — falling back to local in-memory WS broadcasting`
    );
    redisReady = false;
    pub.disconnect();
    sub.disconnect();
    redisPublisher = null;
    redisSubscriber = null;
    return false;
  }
}

export async function closeRedisPubSub() {
  redisReady = false;
  const pub = redisPublisher;
  const sub = redisSubscriber;
  redisPublisher = null;
  redisSubscriber = null;

  await Promise.allSettled([
    pub ? pub.quit().catch(() => pub.disconnect()) : Promise.resolve(),
    sub ? sub.quit().catch(() => sub.disconnect()) : Promise.resolve(),
  ]);
}

/**
 * Attaches the native `ws` WebSocket server to the shared HTTP server at `/ws`.
 */
export function initWebSocketHub(httpServer) {
  if (wssInstance) {
    return wssInstance;
  }

  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wssInstance = wss;

  wss.on('connection', (ws, req) => {
    const parsedUrl = new URL(req.url || '/ws', 'http://localhost');
    const matchId = parsedUrl.searchParams.get('matchId')?.trim() || '';

    if (!matchId) {
      ws.close(1008, 'matchId query param required');
      return;
    }

    const since = parseSinceParam(parsedUrl.searchParams.get('since'));

    // Phase 1: Register socket immediately in BUFFERING state before any async DB call.
    ws.matchId = matchId;
    ws.syncState = 'BUFFERING';
    ws.buffer = [];
    ws.lastSentSeq = since;
    ws.isAlive = true;

    addToRoom(matchId, ws);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('close', () => {
      removeFromRoom(ws);
    });

    ws.on('error', (err) => {
      console.error(`[ws] Socket error on match "${matchId}":`, err.message);
      removeFromRoom(ws);
    });

    void replayAndGoLive(ws, matchId, since);
  });

  // Ping every 30s and terminate unresponsive sockets to prevent memory leaks.
  heartbeatTimer = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        removeFromRoom(ws);
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  heartbeatTimer.unref?.();

  wss.on('close', () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    rooms.clear();
    wssInstance = null;
  });

  console.log('[ws] WebSocket hub attached at path /ws');
  return wss;
}

export async function closeWebSocketHub() {
  await closeRedisPubSub();

  return new Promise((resolve) => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (!wssInstance) {
      rooms.clear();
      resolve();
      return;
    }

    const currentWss = wssInstance;
    for (const client of currentWss.clients) {
      client.terminate();
    }
    rooms.clear();
    wssInstance = null;
    currentWss.close(() => resolve());
  });
}

export function getRoomSubscriberCount(matchId) {
  return rooms.get(matchId)?.size || 0;
}
