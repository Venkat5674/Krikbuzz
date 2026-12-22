# Krikbuzz Live

Real-time, mobile-first cricket match centre with AI built for the **India AI Open 2026 — Full Stack Developer (Build Track)**.

## Monorepo Layout

- `server/` — Node.js + Express + Mongoose + `ws` backend
- `client/` — Frontend placeholder (Day 4)
- `ARCHITECTURE.md` — System diagram, data model, replay & scaling trade-offs

## Day 1 Setup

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

4. **Run unit tests & Day 2 WebSocket load test:**
   ```bash
   cd server
   npm test
   npm run test:ws
   ```

5. **Start the server:**
   ```bash
   cd server
   npm run dev
   ```

## Feature Status

- **Day 1 (Complete):** Project scaffold, MongoDB schemas & compound indexes, JWT Auth + RBAC (`fan` | `admin`), Scorecard calculation engine + unit tests, 3-second Demo Ball Simulator, and Day 1 REST endpoints (`/api/health`, `/api/auth/signup`, `/api/auth/login`, `/api/matches`, `/api/matches/:id/balls`).
- **Day 2 (Complete):** Native `ws` hub (`/ws?matchId=<id>&since=<seq>`) with 3-phase `BUFFERING -> DB REPLAY -> LIVE` state machine, 30s ping/pong heartbeat, admin-only `POST /api/matches/:id/simulate`, and 50-client fan-out latency & reconnect replay test (`npm run test:ws`).
- **Day 3 (Planned):** Predictions & leaderboard scoring, moderated fan chat, grounded Gemini AI commentary, and Ask the Match.
- **Day 4–5 (Planned):** Mobile-first client UI, deployment, and load testing.

## AI Usage Log

- Built Day 1 backend foundation using Google Antigravity following `krikbuzz_live_architecture_day1.pdf`.
