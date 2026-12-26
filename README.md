# Krikbuzz Live

Real-time, mobile-first cricket match centre with AI built for the **India AI Open 2026 — Full Stack Developer (Build Track)**.

## Live Deployment

- **Frontend (Vercel):** [https://krikbuzz-one-rho.vercel.app/](https://krikbuzz-one-rho.vercel.app/)
- **Backend API (Render):** [https://krikbuzz-cf1u.onrender.com/](https://krikbuzz-cf1u.onrender.com/)
- **Health Check:** [https://krikbuzz-cf1u.onrender.com/api/health](https://krikbuzz-cf1u.onrender.com/api/health)
- **WebSocket Stream:** `wss://krikbuzz-cf1u.onrender.com/ws?matchId=demo&since=0`
- **Source Repository:** [https://github.com/Venkat5674/Krikbuzz](https://github.com/Venkat5674/Krikbuzz)

## Monorepo Layout

- `server/` — Node.js + Express + Mongoose + `ws` + `@google/genai` backend (with automatic in-memory fallback when `MONGODB_URI` is unset/placeholder)
- `client/` — Pure JavaScript (`.jsx` / `.js` only — zero TypeScript) React + Vite + Tailwind CSS v4 frontend + `vercel.json` SPA rewrite
- `ARCHITECTURE.md` — System diagram, data model, replay & scaling trade-offs

## Setup & Running Locally

1. **Configure environment variables:**
   Copy `.env.example` to `.env` (in the repo root or `server/.env`) and fill in `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY`.
   For standalone frontend dev, copy `client/.env.example` to `client/.env` and set `VITE_API_URL` and `VITE_WS_URL` (defaulting to `http://localhost:5000` and `ws://localhost:5000`).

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

5. **Run the frontend (Day 4–5):**
   ```bash
   cd client
   npm install
   npm run dev
   ```
   *(Or run `npm --prefix client run build` to compile `client/dist`, which Express serves on the same port as the API and `/ws`.)*

## Production Deployment (Day 5–6 — Vercel + Render + UptimeRobot)

1. **Backend on Render (Web Service):** `https://krikbuzz-cf1u.onrender.com/`
   - Root Directory: `server` | Build Command: `npm install` | Start Command: `npm start`
   - Env vars: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLIENT_ORIGIN=https://krikbuzz-one-rho.vercel.app`, plus optional `REDIS_URL` (`rediss://...` TCP/TLS URL, not the Upstash REST `https://` URL) & `SERVER_ID` for **G1** multi-instance WebSocket scaling (falls back automatically to local in-memory mode when blank/unreachable).
   - *Atlas Note:* Allow `0.0.0.0/0` in MongoDB Atlas → Network Access so Render free-tier dynamic outbound IPs can connect.
2. **UptimeRobot Keep-Alive:**
   - HTTP(S) monitor pinging `https://krikbuzz-cf1u.onrender.com/api/health` every 10 minutes.
3. **Frontend on Vercel:** `https://krikbuzz-one-rho.vercel.app/`
   - Root Directory: `client` | Framework Preset: `Vite` | Build Command: `npm run build` | Output Directory: `dist`
   - SPA fallback configured via `client/vercel.json` (`/(.*) -> /index.html`).
   - Env vars: `VITE_API_URL=https://krikbuzz-cf1u.onrender.com` and `VITE_WS_URL=wss://krikbuzz-cf1u.onrender.com` (`wss://` required on HTTPS; client also auto-upgrades `ws://` → `wss://`).

## Testing & Verification

```bash
cd server
npm test          # Day 1 & Day 3 unit tests (12/12 passing)
npm run test:ws   # Day 2 50-client WS fan-out latency, reconnect replay & RBAC check
npm run test:day3 # Day 3 predictions, leaderboard, rate limit, AI moderation & Q&A smoke test

cd ../client
npm run build     # Day 4–5 Vite production build check
```
*(In a hoisted npm workspace root, run `npm test`, `node server/tests/ws-load-test.js`, `node server/tests/day3-smoke.js`, and `npm --prefix client run build`.)*

Verified benchmarks:
- **Unit Tests (`npm test`):** `12/12` passing across scorecard math, `10/3/0` over-bucket scoring, over locking, sliding-window rate limiter, local moderation, and stats snapshot aggregation.
- **50-Client WS Load (`npm run test:ws`):** Atlas run recorded `50/50` clients receiving 3 live balls (`150` deliveries) — `min=2.91ms`, `p50=4.53ms`, `p95=6.44ms`, `max=6.74ms` (`<1000ms`), exact reconnect replay, and `401`/`403`/`200` simulate RBAC.
- **Day 3 End-to-End (`npm run test:day3`):** Over locking (`409`), duplicate prediction (`409`), auto-scored leaderboard (`10` pts exact), abusive chat block (`422` without DB/WS leak), 5-msg/10s rate limit (`429`), async `commentary` WS broadcast, and grounded Q&A + refusal of unanswerable questions.
- **Day 4 QA Audit & Build Verification:** `12/12` unit tests passed, `50/50` WS load/replay passed (`p95=20.74ms` in-memory fallback), Day 3 smoke checks passed, `GET /api/matches/demo/chat` verified live (`200` / `404`), Vite client build succeeded (`1646` modules transformed), zero `.ts`/`.tsx` files in `client/`, and no hardcoded secrets found.
- **Day 5 Final Audit & Alignment Verification:** `12/12` unit tests passed, `50/50` WS load/replay passed (`p95=19.45ms` in-memory fallback, `since=1 -> 2, 3, 4, 5`, RBAC `401`/`403`/`200`), Day 3 smoke checks passed, live `GET /api/health` (`200`) and `GET /api/matches` (`200` with `inningsSummaries: []`) verified, `compile_applet` & `lint_applet` succeeded, `client/vercel.json` validated, zero `.ts`/`.tsx` files in `client/`, and zero hardcoded secrets or production URLs found.

## Day 1–5 API & WebSocket Contract

| Endpoint / Socket | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check (`{ "status": "ok" }`); also pinged by `wakeBackend()` on client mount and UptimeRobot |
| `POST /api/auth/signup` | Public | Creates `fan` account (ignores client `role`) and returns `{ token, user }` |
| `POST /api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `GET /api/matches` | Public | Active matches (`demo`) with computed scorecard and persisted `inningsSummaries` |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Replay balls with `seq > since` sorted ascending |
| `GET /api/matches/:id/live-pulse` | Public | Gemini-powered live game pulse summary with honest live-stats fallback |
| `POST /api/matches/:id/simulate` | Admin JWT | Manually advances (`action: "step"`) or resets (`action: "reset"`) the demo match |
| `POST /api/matches/:id/predictions` | Bearer JWT | Submits `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`); returns `201` or `409` if locked/duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Ranked fan scores (`[{ userId, name, points, correct, predictions }]`) |
| `GET /api/matches/:id/chat` | Public | Returns the latest 50 moderated chat messages sorted ascending |
| `POST /api/matches/:id/chat` | Bearer JWT | Enforces 5 msgs / 10s rate limit (`429`) and Gemini moderation (`422`); persists & broadcasts clean chat (`201`) |
| `POST /api/matches/:id/ask` | Bearer JWT | Grounded Q&A returning `{ answer }` strictly from MongoDB stats snapshot (refuses unanswerable questions) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls (`seq > since`), flushes buffered events, then streams live `ball`, `commentary`, `chat`, `leaderboard`, `live_pulse`, and `innings_summary` events with 30s ping/pong heartbeat |

## Feature Status

- **Day 1 (Complete):** Project scaffold, MongoDB schemas & compound indexes, JWT Auth + RBAC (`fan` | `admin`), Scorecard calculation engine + unit tests, 3-second Demo Ball Simulator, and Day 1 REST endpoints.
- **Day 2 (Complete):** Native `ws` hub (`/ws?matchId=<id>&since=<seq>`) on the shared HTTP server with per-match rooms, 3-phase `BUFFERING -> DB REPLAY -> LIVE` state machine, 30s ping/pong heartbeat, admin-only `POST /api/matches/:id/simulate`, and 50-client latency & reconnect stress test (`npm run test:ws`).
- **Day 3 (Complete):** Over predictions with locking & duplicate prevention, 6th-legal-ball auto-scoring (`10`/`3`/`0`) + leaderboard aggregation, sliding-window chat rate limiter (`429`), Gemini AI chat moderation (`422`), non-blocking async commentary (`type: "commentary"` with 429 cooldown & RPM pacing), and grounded "Ask the Match" Q&A.
- **Day 4 (Complete):** Pure JavaScript (`.jsx` / `.js` only) responsive mobile & desktop React frontend inside `client/`, JWT auth modal with `localStorage` persistence and admin-only `Step Ball`/`Reset` controls, auto-reconnecting `useMatchSocket.js` hook (`since=<lastSeq>` + exponential backoff), full-width live scoreboard below hero carousel with Light and pure Black Dark theme toggle, ball-by-ball feed with async AI commentary, over predictions & live leaderboard, moderated fan chat with inline `429` cooldown and `422` warnings, grounded "Ask the Match" drawer/page with Web Speech API voice input bonus, `LiveGamePulse` updates (`GET /api/matches/:id/live-pulse` + WS `live_pulse`), `GET /api/matches/:id/chat` history endpoint (with in-memory `.limit()` support), loading/empty/error states, keyboard (`Enter`) submit, ARIA labels, and Day 4 QA audit verification.
- **Day 5 (Complete — Ready to Deploy):** Full end-to-end connection alignment audit across all REST/WS contracts, **G2 AI Innings Summary Card** (`buildInningsSummarySnapshot` with runs/wickets/overs/top batter/top bowler/boundary totals, `generateInningsSummary()` + 3-highlight deterministic fallback, `Match.inningsSummaries` persistence with `createdAt`, WS `type: "innings_summary"` broadcast, `useMatchSocket.js` `inningsSummaries` state, and dismissible `InningsSummaryCard.jsx`), **G1 Redis Pub/Sub WS Scaling** (`ioredis` publisher/subscriber on `match:*` with `serverId` echo deduplication in `server/src/ws/hub.js`, `REDIS_URL` & `SERVER_ID` in `server/.env.example`, and automatic local in-memory fallback), `wakeBackend()` health ping on mount, HTTPS-safe `ws://` → `wss://` auto-upgrade, explicit `409 Conflict` fallback message, `Set`-based `seq` deduplication in `useMatchSocket.js`, mobile/tablet live connection dot in `Navbar.jsx`, server-driven `status` transitions, hardened chat deduplication, `client/vercel.json` SPA fallback config, and Day 5 build/test/security checks passed.
- **Day 6 (Complete — Live & Hardened):** Deployed frontend to Vercel (`https://krikbuzz-one-rho.vercel.app/`) and backend API + WebSocket server to Render (`https://krikbuzz-cf1u.onrender.com/`). Audited live Render startup logs and hardened production connection handling: stripped accidental surrounding quotes from `REDIS_URL` and `SERVER_ID` in `server/src/config/env.js`, added `redis://`/`rediss://` protocol validation (catching Upstash `https://` REST URL misconfiguration), explicit TLS config for `rediss://`, and detailed underlying error logging in `server/src/ws/hub.js`. Documented MongoDB Atlas IP whitelist (`0.0.0.0/0` for Render free tier) and Upstash TCP/TLS `rediss://` setup.

## AI Usage Log

- **Day 1:** Scaffolded monorepo, Mongoose schemas/indexes, JWT auth + RBAC, scorecard engine + unit tests, demo ball simulator, and REST replay endpoints using Google Antigravity following `krikbuzz_live_architecture_day1.pdf`.
- **Day 2:** Implemented native `ws` hub with 3-phase replay-before-live buffering, wired `ballEmitter` to WS broadcasts, added admin-only `POST /api/matches/:id/simulate`, and verified 50-client fan-out latency & reconnect replay via `server/tests/ws-load-test.js` following `krikbuzz_live_architecture_day2.pdf`.
- **Day 3:** Built prediction scoring/locking, MongoDB leaderboard aggregation, sliding-window chat rate limiter, and Gemini AI services (`gemini-3.5-flash-lite` for async commentary, chat moderation, and deterministic-snapshot Q&A with template fallbacks, 429 cooldown, and Free Tier RPM pacing) using Google Antigravity following `krikbuzz_live_architecture_day3.pdf`.
- **Day 4:** Built the pure JavaScript (`.jsx` / `.js` only) React + Vite + Tailwind CSS v4 frontend inside `client/` using Google AI Studio Build mode following `krikbuzz_live_architecture_day4.pdf` — including `api.js`, `useMatchSocket.js`, `AuthModal.jsx`, `Navbar.jsx`, `Scoreboard.jsx`, `BallFeed.jsx`, `PredictionsPanel.jsx`, `Leaderboard.jsx`, `FanChat.jsx`, `AskMatchDrawer.jsx` (with Web Speech API voice input bonus), `LiveGamePulse.jsx`, `HeroCarousel.jsx`, `MatchesStrip.jsx`, `PlayersSpotlight.jsx`, `ArticlesSection.jsx`, `CountryFlag.jsx`, Light/Black theme toggle, and generated editorial cricket images under `client/public/images/`. Upgraded `@google/genai` to `^2.4.0` for Interactions API live pulse updates (`gemini-helium` with honest live-stats fallback), hardened `BadRequestError` parsing and in-memory DB fallback handling, added `GET /api/matches/:id/chat` + in-memory `.limit()` support, and verified all unit tests, 50-client WS load/replay tests, Day 3 smoke checks, pure-JS scan, secret scan, and Vite production build.
- **Day 5:** Conducted the final integration audit, hardening pass, and optional G1/G2 implementation in Google AI Studio Build mode following `krikbuzz_live_architecture_day5.pdf` — implemented **G2** end-to-end (`buildInningsSummarySnapshot` with boundary counts in `scorecard.js`, `Match.inningsSummaries`, `generateInningsSummary()` + stats fallback in `ai.js`, WS `innings_summary` broadcast in `index.js`, `status` propagation in `simulator.js`, `inningsSummaries` exposure in `routes/matches.js`, `inningsSummaries` state in `useMatchSocket.js`, and dismissible `InningsSummaryCard.jsx`), implemented **G1** Redis Pub/Sub cross-instance WS bridge (`ioredis` in `server/package.json`, `REDIS_URL`/`SERVER_ID` in `env.js` & `server/.env.example`, dual pub/sub clients with `match:*` `psubscribe`, `broadcastLocal`, `serverId` echo deduplication, and safe in-memory fallback in `server/src/ws/hub.js`, initialized in `server/src/index.js`), added `wakeBackend()`, HTTPS `ws://` → `wss://` auto-upgrade, `409` fallback, `client/vercel.json`, and re-verified `compile_applet`, `lint_applet`, unit tests, 50-client WS load/replay, Day 3 smoke checks, zero `.ts`/`.tsx` files, and zero hardcoded secrets.
- **Day 6:** Deployed live to Vercel & Render and resolved production startup issues with AI assistance in Google AI Studio Build mode — diagnosed Render log failures (MongoDB Atlas dynamic IP whitelisting and Upstash `rediss://` TCP URL vs `https://` REST credentials), hardened `server/src/config/env.js` (stripping surrounding quotes) and `server/src/ws/hub.js` (protocol guard, explicit TLS for `rediss://`, and detailed connection error reporting), verified `compile_applet`, `lint_applet`, invalid-URL fallback behavior, and `12/12` unit tests, and finalized `README.md` with live URLs and overall project conclusion.

## Conclusion

**Krikbuzz Live** delivers a complete, production-deployed real-time cricket match centre for the **India AI Open 2026 — Full Stack Developer (Build Track)**. Across six days, the project progressed from database schema design and deterministic scorecard math to a sub-second WebSocket replay engine, gamified over predictions, moderated fan chat, grounded Gemini AI experiences, a pure-JavaScript responsive mobile + desktop UI, optional horizontal scaling, and live cloud deployment.

- **All Mandatory Requirements Complete (`M1`–`M7`):** JWT Auth & RBAC (`fan` / `admin`), always-live looping simulator with exact legal-ball math, 3-phase `BUFFERING -> DB REPLAY -> LIVE` WebSocket hub (`50/50` clients in `<20ms`), locked & duplicate-safe over predictions with live leaderboard scoring, rate-limited (`429`) & AI-moderated (`422`) fan chat, non-blocking AI commentary & strictly grounded "Ask the Match" Q&A, and an accessible pure `.jsx`/`.js` React interface (zero TypeScript).
- **Bonus & Good-to-Have Features Complete (`G1`, `G2`, Voice, Live Pulse):** Optional **G1** Redis Pub/Sub cross-instance WS scaling with safe in-memory fallback, **G2** grounded 3-highlight AI Innings Summary Card persisted on `Match`, Web Speech API voice input for "Ask the Match", and real-time `LiveGamePulse` updates.
- **Resilient & Verified in Production:** Gracefully falls back when external keys (`MONGODB_URI`, `GEMINI_API_KEY`, `REDIS_URL`) are missing or unreachable, keeps zero secrets in source control, and is live at **[https://krikbuzz-one-rho.vercel.app/](https://krikbuzz-one-rho.vercel.app/)** backed by **[https://krikbuzz-cf1u.onrender.com/](https://krikbuzz-cf1u.onrender.com/)**.
