# Krikbuzz Live — Architecture Overview

## System Architecture

A single Node.js process serves REST API routes and (from Day 2) native WebSocket upgrades (`ws`) on the same HTTP server port.

```
Mobile-First Web Client (client/)
   |  REST + Bearer JWT              |  WS /ws?matchId=demo&since=<seq> (Day 2)
   v                                 v
Node.js + Express + ws Server (server/)
   |-- Auth & RBAC (signup/login, fan | admin)
   |-- Core Services (Scorecard, Predictions, Leaderboard)
   |-- Ball Simulator (matchId: "demo", 1 delivery / 3s)
   |-- WebSocket Hub (Day 2: replay buffer + live fan-out)
   |-- AI Services & Chat Guardrails (Day 3: Gemini + template fallback)
   v
MongoDB Atlas (Users, Matches, Balls, Predictions, ChatMessages)
```

## Critical Data Flows

1. **Deterministic Ball Sequencing:** Every delivery persisted to `Ball` receives an atomic incrementing integer `seq` unique per `matchId` via `{ matchId: 1, seq: 1 }`.
2. **Exact Scorecard Math:** Overs count legal deliveries only (wides and no-balls never increment legal ball count). Overs format as `X.Y` and Run Rate computes `runs / (legalBalls / 6)` rounded to 2 decimals (`"0.00"` when `legalBalls === 0`).
3. **Zero-Loss Reconnect Replay (Day 1 REST / Day 2 WS):** Clients pass `since=<seq>` to retrieve all missed deliveries with `seq > since` in ascending order without gaps or duplicates.
4. **100k Fans Scaling Path:** A single Node.js process eventually hits OS file-descriptor/memory limits and event-loop broadcast pressure, plus MongoDB read spikes on mass post-wicket reconnects. Horizontal scaling moves to multi-instance WebSocket gateways backed by Redis Pub/Sub, Redis replay caching, and async commentary queues.
