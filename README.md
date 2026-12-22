# Krikbuzz Live

Real-time, mobile-first cricket match centre with AI built for the **India AI Open 2026 — Full Stack Developer (Build Track)**.

## Monorepo Layout

- `server/` — Node.js + Express + Mongoose + `ws` backend
- `client/` — Frontend placeholder (Day 4)
- `ARCHITECTURE.md` — System diagram, data model, replay & scaling trade-offs

## Setup & Running Locally

1. **Configure environment variables:**
   Copy `.env.example` to `.env` (in the repo root or `server/.env`) and fill in `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY`.

2. **Install server dependencies:**
   ```bash
   cd server
   npm install
   ```

3. **Seed demo match and test accounts:**
   ```bash
   cd server
   npm run seed
   ```
   Creates:
   - **Admin:** `admin@krikbuzz.live` / `Admin@1234`
   - **Fan:** `fan@krikbuzz.live` / `Fan@1234`
   - **Match:** `matchId: "demo"`

4. **Start the server (REST + WebSocket on the same HTTP port):**
   ```bash
   cd server
   npm run dev
   ```

## Testing & Verification

```bash
cd server
npm test       # Day 1 scorecard math unit tests (6/6 passing)
npm run test:ws # Day 2 50-client WS fan-out latency, reconnect replay & RBAC check
```

Latest Day 2 `npm run test:ws` benchmark against MongoDB Atlas:
- **50-client fan-out latency:** `50/50` clients received 3 live balls (`150` deliveries) — `min=2.95ms`, `p50=4.38ms`, `p95=5.47ms`, `max=5.68ms` (target `<1000ms`)
- **Reconnect replay:** Missed balls replayed in ascending `seq` order with zero gaps or duplicates (`BUFFERING -> DB REPLAY -> FLUSH & LIVE`)
- **Admin simulate RBAC:** `POST /api/matches/demo/simulate` returned `401` (unauthenticated), `403` (fan JWT), and `200` (admin JWT)

## Day 1 & Day 2 API / WebSocket Contract

| Endpoint / Socket | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check (`{ "status": "ok" }`) |
| `POST /api/auth/signup` | Public | Creates `fan` account (ignores client `role`) and returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `GET /api/matches` | Public | Active matches (`demo`) with computed scorecard |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Replay balls with `seq > since` sorted ascending |
| `POST /api/matches/:id/simulate` | Admin JWT | Manually advances (`action: "step"`) or resets (`action: "reset"`) the demo match |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls (`seq > since`), flushes buffered events, then streams live `{ type: "ball", seq, matchId, ball, scorecard }` frames with 30s ping/pong heartbeat |

## Feature Status

- **Day 1 (Complete):** Project scaffold, MongoDB schemas & compound indexes, JWT Auth + RBAC (`fan` | `admin`), Scorecard calculation engine + unit tests, 3-second Demo Ball Simulator, and Day 1 REST endpoints.
- **Day 2 (Complete):** Native `ws` hub (`/ws?matchId=<id>&since=<seq>`) on the shared HTTP server with per-match rooms, 3-phase `BUFFERING -> DB REPLAY -> LIVE` state machine, 30s ping/pong heartbeat, admin-only `POST /api/matches/:id/simulate`, and 50-client latency & reconnect stress test (`npm run test:ws`).
- **Day 3 (Planned):** Predictions & leaderboard scoring, moderated fan chat, grounded Gemini AI commentary, and Ask the Match.
- **Day 4–5 (Planned):** Mobile-first client UI, deployment, and load testing.

## AI Usage Log

- **Day 1:** Scaffolded monorepo, Mongoose schemas/indexes, JWT auth + RBAC, scorecard engine + unit tests, demo ball simulator, and REST replay endpoints using Google Antigravity following `krikbuzz_live_architecture_day1.pdf`.
- **Day 2:** Implemented native `ws` hub with 3-phase replay-before-live buffering, wired `ballEmitter` to WS broadcasts, added admin-only `POST /api/matches/:id/simulate`, and verified 50-client fan-out latency & reconnect replay via `server/tests/ws-load-test.js` following `krikbuzz_live_architecture_day2.pdf`.
