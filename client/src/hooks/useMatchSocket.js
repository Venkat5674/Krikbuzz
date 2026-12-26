import { useEffect, useRef, useState, useCallback } from 'react';
import { WS_BASE } from '../services/api.js';

const BACKOFF_STEPS_MS = [1000, 2000, 4000, 8000, 10000];

/**
 * Connects to `${WS_BASE}/ws?matchId=<matchId>&since=<lastSeq>`.
 * Tracks `lastSeq` in a ref so reconnects resume from the exact last received sequence
 * number with zero gaps or duplicates, and backs off exponentially up to 10s.
 */
export function useMatchSocket({
  matchId = 'demo',
  initialSeq = 0,
  onBall,
  onCommentary,
  onChat,
  onLeaderboard,
  onLivePulse,
  onInningsSummary,
}) {
  const [status, setStatus] = useState('connecting'); // connecting | live | reconnecting | disconnected
  const [lastSeq, setLastSeq] = useState(initialSeq);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [inningsSummaries, setInningsSummaries] = useState([]);

  const lastSeqRef = useRef(initialSeq);
  const seenSeqsRef = useRef(new Set());
  const attemptRef = useRef(0);
  const wsRef = useRef(null);
  const timerRef = useRef(null);
  const unmountedRef = useRef(false);

  const handlersRef = useRef({
    onBall,
    onCommentary,
    onChat,
    onLeaderboard,
    onLivePulse,
    onInningsSummary,
  });
  useEffect(() => {
    handlersRef.current = {
      onBall,
      onCommentary,
      onChat,
      onLeaderboard,
      onLivePulse,
      onInningsSummary,
    };
  }, [onBall, onCommentary, onChat, onLeaderboard, onLivePulse, onInningsSummary]);

  const syncSeq = useCallback((seq) => {
    if (typeof seq === 'number') {
      seenSeqsRef.current.add(seq);
      if (seq > lastSeqRef.current) {
        lastSeqRef.current = seq;
        setLastSeq(seq);
      }
    }
  }, []);

  const resetSeq = useCallback((nextSeq = 0) => {
    seenSeqsRef.current.clear();
    lastSeqRef.current = nextSeq;
    setLastSeq(nextSeq);
    setInningsSummaries([]);
  }, []);

  useEffect(() => {
    unmountedRef.current = false;

    function clearReconnectTimer() {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }

    function connect() {
      if (unmountedRef.current) return;
      clearReconnectTimer();

      const since = Math.max(0, lastSeqRef.current || 0);
      const url = `${WS_BASE}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;

      setStatus(attemptRef.current === 0 ? 'connecting' : 'reconnecting');

      let socket;
      try {
        socket = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      wsRef.current = socket;

      socket.addEventListener('open', () => {
        if (unmountedRef.current) {
          socket.close();
          return;
        }
        attemptRef.current = 0;
        setReconnectAttempt(0);
        setStatus('live');
      });

      socket.addEventListener('message', (event) => {
        if (unmountedRef.current) return;
        let payload;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }

        if (!payload || typeof payload !== 'object') return;

        switch (payload.type) {
          case 'ball': {
            const seq = payload.seq ?? payload.ball?.seq;
            if (typeof seq === 'number') {
              if (seenSeqsRef.current.has(seq) || seq <= lastSeqRef.current) {
                return;
              }
              seenSeqsRef.current.add(seq);
              lastSeqRef.current = seq;
              setLastSeq(seq);
            }
            handlersRef.current.onBall?.(payload);
            break;
          }
          case 'commentary':
            handlersRef.current.onCommentary?.(payload);
            break;
          case 'chat':
            handlersRef.current.onChat?.(payload);
            break;
          case 'leaderboard':
            handlersRef.current.onLeaderboard?.(payload);
            break;
          case 'live_pulse':
            handlersRef.current.onLivePulse?.(payload);
            break;
          case 'innings_summary': {
            if (Array.isArray(payload.highlights) && payload.highlights.length > 0) {
              const entry = {
                innings: payload.innings || 1,
                title: payload.title || `Innings ${payload.innings || 1} Summary`,
                highlights: payload.highlights,
                source: payload.source || 'stats',
                createdAt: payload.createdAt || payload.updatedAt || new Date().toISOString(),
              };
              setInningsSummaries((prev) =>
                [...prev.filter((item) => item.innings !== entry.innings), entry].sort(
                  (a, b) => a.innings - b.innings
                )
              );
            }
            handlersRef.current.onInningsSummary?.(payload);
            break;
          }
          default:
            break;
        }
      });

      socket.addEventListener('error', () => {
        // Error is followed by close; reconnect is handled in close listener.
      });

      socket.addEventListener('close', () => {
        if (wsRef.current === socket) {
          wsRef.current = null;
        }
        if (unmountedRef.current) {
          setStatus('disconnected');
          return;
        }
        scheduleReconnect();
      });
    }

    function scheduleReconnect() {
      if (unmountedRef.current) return;
      clearReconnectTimer();
      const idx = Math.min(attemptRef.current, BACKOFF_STEPS_MS.length - 1);
      const delayMs = BACKOFF_STEPS_MS[idx];
      attemptRef.current += 1;
      setReconnectAttempt(attemptRef.current);
      setStatus('reconnecting');
      timerRef.current = setTimeout(() => {
        connect();
      }, delayMs);
    }

    connect();

    return () => {
      unmountedRef.current = true;
      clearReconnectTimer();
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore close errors.
        }
        wsRef.current = null;
      }
      setStatus('disconnected');
    };
  }, [matchId]);

  const reconnectNow = useCallback(() => {
    attemptRef.current = 0;
    setReconnectAttempt(0);
    if (wsRef.current) {
      wsRef.current.close();
    }
  }, []);

  return {
    status,
    lastSeq,
    reconnectAttempt,
    inningsSummaries,
    syncSeq,
    resetSeq,
    reconnectNow,
  };
}
