# Krikbuzz Live

Real-time, mobile-first cricket match centre with AI built for the **India AI Open 2026 — Full Stack Developer (Build Track)**.

## Monorepo Layout

- `server/` — Node.js + Express + Mongoose + `ws` + `@google/genai` backend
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
npm test         # Day 1 & Day 3 unit tests (12/12 passing)
npm run test:ws  # Day 2 50-client WS fan-out latency, reconnect replay & RBAC check
npm run test:day3 # Day 3 predictions, leaderboard, rate limit, AI moderation & Q&A smoke test
```

Verified benchmarks against MongoDB Atlas & live Gemini (`gemini-3.5-flash-lite`):
- **Unit Tests (`npm test`):** `12/12` passing across scorecard math, `10/3/0` over-bucket scoring, over locking, sliding-window rate limiter, local moderation, and stats snapshot aggregation.
- **50-Client WS Load (`npm run test:ws`):** `50/50` clients received 3 live balls (`150` deliveries) — `min=2.91ms`, `p50=4.53ms`, `p95=6.44ms`, `max=6.74ms` (`<1000ms`), exact reconnect replay, and `401`/`403`/`200` simulate RBAC.
- **Day 3 End-to-End (`npm run test:day3`):** Over locking (`409`), duplicate prediction (`409`), auto-scored leaderboard (`10` pts exact), abusive chat block (`422` without DB/WS leak), 5-msg/10s rate limit (`429`), async `commentary` WS broadcast, and grounded Q&A + refusal of unanswerable questions.

## Day 1–3 API & WebSocket Contract

| Endpoint / Socket | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check (`{ "status": "ok" }`) |
| `POST /api/auth/signup` | Public | Creates `fan` account (ignores client `role`) and returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `GET /api/matches` | Public | Active matches (`demo`) with computed scorecard |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Replay balls with `seq > since` sorted ascending |
| `POST /api/matches/:id/simulate` | Admin JWT | Manually advances (`action: "step"`) or resets (`action: "reset"`) the demo match |
| `POST /api/matches/:id/predictions` | Bearer JWT | Submits `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`); returns `201` or `409` if locked/duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Ranked fan scores (`[{ userId, name, points, correct, predictions }]`) |
| `POST /api/matches/:id/chat` | Bearer JWT | Enforces 5 msgs / 10s rate limit (`429`) and Gemini moderation (`422`); persists & broadcasts clean chat (`201`) |
| `POST /api/matches/:id/ask` | Bearer JWT | Grounded Q&A returning `{ answer }` strictly from MongoDB stats snapshot (refuses unanswerable questions) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls (`seq > since`), flushes buffered events, then streams live `ball`, `commentary`, `chat`, and `leaderboard` events with 30s ping/pong heartbeat |

## Feature Status

- **Day 1 (Complete):** Project scaffold, MongoDB schemas & compound indexes, JWT Auth + RBAC (`fan` | `admin`), Scorecard calculation engine + unit tests, 3-second Demo Ball Simulator, and Day 1 REST endpoints.
- **Day 2 (Complete):** Native `ws` hub (`/ws?matchId=<id>&since=<seq>`) on the shared HTTP server with per-match rooms, 3-phase `BUFFERING -> DB REPLAY -> LIVE` state machine, 30s ping/pong heartbeat, admin-only `POST /api/matches/:id/simulate`, and 50-client latency & reconnect stress test (`npm run test:ws`).
- **Day 3 (Complete):** Over predictions with locking & duplicate prevention, 6th-legal-ball auto-scoring (`10`/`3`/`0`) + leaderboard aggregation, sliding-window chat rate limiter (`429`), Gemini AI chat moderation (`422`), non-blocking async commentary (`type: "commentary"` with 429 cooldown & RPM pacing), and grounded "Ask the Match" Q&A.
- **Day 4–5 (Planned):** Mobile-first client UI, deployment, and load testing.

## AI Usage Log

- **Day 1:** Scaffolded monorepo, Mongoose schemas/indexes, JWT auth + RBAC, scorecard engine + unit tests, demo ball simulator, and REST replay endpoints using Google Antigravity following `krikbuzz_live_architecture_day1.pdf`.
- **Day 2:** Implemented native `ws` hub with 3-phase replay-before-live buffering, wired `ballEmitter` to WS broadcasts, added admin-only `POST /api/matches/:id/simulate`, and verified 50-client fan-out latency & reconnect replay via `server/tests/ws-load-test.js` following `krikbuzz_live_architecture_day2.pdf`.
- **Day 3:** Built prediction scoring/locking, MongoDB leaderboard aggregation, sliding-window chat rate limiter, and Gemini AI services (`gemini-3.5-flash-lite` for async commentary, chat moderation, and deterministic-snapshot Q&A with template fallbacks, 429 cooldown, and Free Tier RPM pacing) using Google Antigravity following `krikbuzz_live_architecture_day3.pdf`.
