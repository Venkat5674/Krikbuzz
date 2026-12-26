# Krikbuzz Live — System Architecture

> Real-time, mobile-first cricket match centre with AI built for the **India AI Open 2026 — Full Stack Developer (Build Track)**.
>
> - **Frontend (Vercel):** [https://krikbuzz-one-rho.vercel.app/](https://krikbuzz-one-rho.vercel.app/)
> - **Backend API & WS (Render):** [https://krikbuzz-cf1u.onrender.com/](https://krikbuzz-cf1u.onrender.com/)
> - **Health Check:** [https://krikbuzz-cf1u.onrender.com/api/health](https://krikbuzz-cf1u.onrender.com/api/health)
> - **WebSocket Stream:** `wss://krikbuzz-cf1u.onrender.com/ws?matchId=demo&since=0`
> - **Repository:** [https://github.com/Venkat5674/Krikbuzz](https://github.com/Venkat5674/Krikbuzz)

---

## 1. Final Architecture Overview & Tech Stack

**Krikbuzz Live** uses an **event-driven monorepo architecture** pairing a pure JavaScript (`.jsx` / `.js`, zero TypeScript) mobile-first React client with a decoupled Node.js Express + native `ws` server. REST API routes and WebSocket upgrades share the same HTTP server port. Persistent state lives in MongoDB Atlas (with automatic in-memory fallback when `MONGODB_URI` is unset/unreachable), AI tasks run asynchronously via Gemini (`@google/genai`) with deterministic fallbacks, and optional horizontal WebSocket scaling uses Redis Pub/Sub (`ioredis`).

| Layer | Technology | Hosting | Role |
| --- | --- | --- | --- |
| **Frontend** | React 19 + Vite 6 + Tailwind CSS v4 + `lucide-react` (pure `.jsx`/`.js`, **0** `.ts`/`.tsx`) | Vercel (`client/vercel.json` SPA rewrite) | Mobile-first tabbed UI & desktop match centre, `useMatchSocket.js` auto-reconnect hook, Voice "Ask the Match" (Web Speech API) |
| **Backend & WS Hub** | Node.js + Express 4 + native `ws` + `zod` + `bcryptjs` + `jsonwebtoken` | Render (Web Service) + UptimeRobot (`/api/health` every 10 min) | REST API, JWT Auth & RBAC (`fan` / `admin`), 3-phase replay-before-live WS hub, 3s looping `demo` ball simulator, sliding-window chat rate limiter |
| **Database** | MongoDB Atlas (M0) via Mongoose 9 *(plus hybrid `inMemoryDb.js` fallback)* | MongoDB Atlas | Durable storage for `Users`, `Matches` (incl. `inningsSummaries`), `Balls`, `Predictions`, and `ChatMessages` with unique compound indexes |
| **AI Engine** | Gemini API (`@google/genai` `^2.4.0`) + deterministic template/stats fallbacks | Google Gemini API (server-side only) | Non-blocking 1-line ball commentary, chat abuse moderation (`422`), grounded "Ask the Match" Q&A, `LiveGamePulse`, and 3-highlight innings summaries (**G2**) |
| **Realtime Scaling (G1)** | Redis Pub/Sub (`ioredis` `^5.6.1`) with local in-memory fallback | Upstash Redis (`rediss://` TLS) | Optional cross-instance WS event fan-out across `match:*` channels with `SERVER_ID` echo deduplication |

---

## 2. Design Diagrams

### Diagram 1 — High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Web Client (Vercel — Pure JS .jsx)"]
        UI["React Match Centre<br/>(Scoreboard, BallFeed, Predict,<br/>Leaderboard, Chat, Ask AI, Summary)"]
        API["services/api.js<br/>(Bearer JWT + wakeBackend)"]
        WSClient["hooks/useMatchSocket.js<br/>(lastSeqRef + seenSeqsRef + backoff)"]
        UI --> API
        UI --> WSClient
    end

    subgraph Server["Node.js + Express + ws Server (Render)"]
        Health["GET /api/health"]
        Auth["Auth & RBAC Middleware<br/>(requireAuth / requireAdmin)"]
        Routes["REST Routers<br/>(auth, matches, predictions, chat, ask)"]
        RL["Sliding-Window Rate Limiter<br/>(5 msgs / 10s -> 429)"]
        Sim["Ball Simulator (matchId: demo)<br/>1 ball / 3s + ballEmitter"]
        Core["Core Services<br/>(scorecard.js, predictions.js)"]
        AI["AI Services (services/ai.js)<br/>Commentary, Moderation, Q&A,<br/>Live Pulse, Innings Summary"]
        Hub["WebSocket Hub (ws/hub.js)<br/>BUFFERING -> REPLAY -> LIVE"]

        Routes --> Auth
        Routes --> RL
        Routes --> Core
        Routes --> AI
        Sim --> Core
        Sim -- "ballEmitter('ball')" --> Hub
        Sim -. "async side-effects" .-> AI
        Sim -. "6th legal ball" .-> Core
        AI -. "commentary / pulse / summary" .-> Hub
        Core -. "leaderboard" .-> Hub
        Routes -- "chat" --> Hub
    end

    subgraph Infra["External Persistence, AI & Scaling"]
        Mongo[("MongoDB Atlas (M0)<br/>Users, Matches, Balls,<br/>Predictions, ChatMessages<br/>(+ inMemoryDb fallback)")]
        Gemini["Gemini API (@google/genai)<br/>(+ deterministic fallbacks)"]
        Redis["Redis Pub/Sub (Upstash)<br/>match:* channels<br/>(+ local-only fallback)"]
    end

    API -- "HTTPS REST + Bearer JWT" --> Routes
    API -- "GET /api/health" --> Health
    WSClient <-- "WSS /ws?matchId=demo&since=seq" --> Hub

    Routes --> Mongo
    Sim --> Mongo
    Core --> Mongo
    Hub --> Mongo
    AI --> Gemini
    Hub <--> Redis
```

**How it works & why:** REST mutations, WebSocket upgrades, and the looping `demo` ball simulator all live inside one persistent Express/HTTP server so broadcast latency stays under `20ms` without serverless cold-start dropouts. External services (`MongoDB`, `Gemini`, `Redis`) are isolated behind clean adapters with deterministic fallbacks so local development, CI tests, and transient third-party failures never take down the live score feed.

---

### Diagram 2 — WebSocket Reconnect & Replay-Before-Live

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (useMatchSocket.js)
    participant H as WS Hub (server/src/ws/hub.js)
    participant DB as MongoDB (Ball & Match)
    participant S as Simulator (ballEmitter)

    Note over C: Connection drops after receiving seq: 40<br/>(lastSeqRef = 40, exponential backoff 1s -> 2s -> 4s -> 8s -> 10s)
    C->>H: Connect WSS /ws?matchId=demo&since=40
    Note over H: Phase 1: BUFFERING<br/>Register socket in room "demo",<br/>ws.syncState = 'BUFFERING', ws.lastSentSeq = 40
    H->>DB: Query Match & Balls sorted by seq ASC
    par Live ball arrives mid-query
        S->>H: broadcastLocal("demo", ball seq: 43)
        Note over H: Socket is BUFFERING -> queue seq: 43 in ws.buffer
    and DB returns replay slice
        DB-->>H: Balls [seq: 41, seq: 42] (seq > 40)
    end
    Note over H: Phase 2: DB REPLAY
    H-->>C: { type: "ball", seq: 41, scorecard }
    H-->>C: { type: "ball", seq: 42, scorecard }
    Note over H: ws.lastSentSeq = 42<br/>Phase 3: FLUSH & LIVE (synchronous, no await)
    H-->>C: { type: "ball", seq: 43, scorecard } (from ws.buffer, seq > 42)
    Note over H: Clear ws.buffer, set ws.syncState = 'LIVE'
    S->>H: broadcastLocal("demo", ball seq: 44)
    H-->>C: { type: "ball", seq: 44, scorecard }
    Note over C: seenSeqsRef Set + seq > lastSeqRef guarantees zero duplicates
```

**How it works & why:** Querying MongoDB while simply pushing live events afterward would create a race condition where a ball emitted *during* the database query is either lost or delivered out of order. By registering the socket in `BUFFERING` state *before* querying MongoDB, replaying `seq > since` in ascending order, and then synchronously draining `ws.buffer` (checking `seq > ws.lastSentSeq`), the hub guarantees exact ordering with **zero missed or duplicate deliveries** even under reconnect storms.

---

### Diagram 3 — Live Ball Broadcast + Non-Blocking AI Commentary

```mermaid
sequenceDiagram
    autonumber
    participant Sim as simulator.js (3s loop)
    participant DB as MongoDB Atlas
    participant Hub as ws/hub.js
    participant C as Connected Clients
    participant AI as services/ai.js (Gemini)

    Sim->>DB: Atomic $inc Match.lastSeq -> seq N
    Sim->>DB: Ball.create({ matchId, seq: N, ..., commentary: template })
    DB-->>Sim: Persisted ball document
    Sim->>Hub: ballEmitter.emit('ball', { type: 'ball', seq: N, status, ball, scorecard })
    Hub-->>C: Immediate pre-serialized JSON broadcast (<1s, ~12-20ms p95)

    par Fire-and-forget async commentary
        Sim->>AI: Highlight ball & 8s RPM gate? generateBallCommentary(ball)
        Note over AI: 4s timeout, 429 cooldown (25s), template fallback on error
        AI-->>Sim: 1-line commentary text
        Sim->>DB: Ball.updateOne({ matchId, seq: N }, { $set: { commentary } })
        Sim->>Hub: broadcastToMatch({ type: 'commentary', seq: N, text })
        Hub-->>C: Attach commentary line to seq N card
    and End of over (6th legal ball)
        Sim->>DB: scoreCompletedOver() -> update Predictions & aggregate leaderboard
        Sim->>Hub: broadcastToMatch({ type: 'leaderboard', over, actualRuns, actualBucket, leaderboard })
        Hub-->>C: Live leaderboard refresh
    and Live Game Pulse (highlight / 10s gate)
        Sim->>AI: generateLiveGamePulse(statsSnapshot, allBalls)
        Sim->>Hub: broadcastToMatch({ type: 'live_pulse', seq: N, pulse })
    and Innings complete (innings_break / completed)
        Sim->>AI: generateInningsSummary(buildInningsSummarySnapshot())
        Sim->>DB: Save to Match.inningsSummaries
        Sim->>Hub: broadcastToMatch({ type: 'innings_summary', innings, title, highlights, createdAt })
        Hub-->>C: Display dismissible InningsSummaryCard
    end
```

**How it works & why:** LLM calls take hundreds of milliseconds to seconds and can hit rate limits (`429`). Persisting the ball first and broadcasting `{ type: "ball", seq }` **immediately** ensures the live scoreboard never waits on Gemini. Commentary, leaderboard scoring, live pulse updates, and innings summaries run in independent detached promises (`void (async () => ...)()`), paced for Free Tier RPM limits and backed by deterministic fallbacks.

---

### Diagram 4 — Grounded "Ask the Match" Pipeline

```mermaid
flowchart LR
    Req["POST /api/matches/:id/ask<br/>{ question } + Bearer JWT"] --> Auth["requireAuth + Zod validation<br/>(1..300 chars)"]
    Auth --> DB[("MongoDB<br/>Match + Ball.find({ matchId }).sort(seq ASC)")]
    DB --> Snap["buildMatchStatsSnapshot()<br/>(deterministic JS aggregation:<br/>scorecard, topScorer, batters,<br/>bowlers, phaseTotals)"]
    Snap --> Prompt["answerMatchQuestion()<br/>System prompt: use ONLY MATCH_DATA;<br/>never invent numbers; refuse if unsupported"]
    Prompt --> Check{"Valid Gemini key<br/>& within 12s?"}
    Check -- "Yes" --> Gemini["Gemini Q&A Model<br/>(temp 0.1)"]
    Check -- "No / 429 / Error" --> Fallback["buildDeterministicQaFallback()<br/>(exact snapshot lookup or refusal)"]
    Gemini --> Res["200 OK<br/>{ answer: '...' }"]
    Fallback --> Res
```

**How it works & why:** Raw ball-by-ball logs inflate token usage and invite arithmetic hallucinations. Computing an exact, compact JSON snapshot (`buildMatchStatsSnapshot` in `server/src/services/scorecard.js`) *deterministically* in Node.js before calling Gemini keeps prompts small, numbers exact, and out-of-scope questions (e.g., weather or future outcomes) strictly refused.

---

### Diagram 5 — Predictions Locking, Scoring & Leaderboard Flow

```mermaid
flowchart LR
    Submit["POST /api/matches/:id/predictions<br/>{ innings, over, bucket }<br/>(0-5 | 6-10 | 11+)"] --> Auth["requireAuth + Zod enum validation"]
    Auth --> Lock{"checkOverStarted()<br/>(completed, innings_break,<br/>past over, or any ball bowled?)"}
    Lock -- "Yes" --> ErrLock["409 Conflict<br/>(Predictions locked)"]
    Lock -- "No" --> Insert["Prediction.create()<br/>Unique index:<br/>{ matchId, userId, innings, over }"]
    Insert -- "E11000 duplicate" --> ErrDup["409 Conflict<br/>(Already predicted over)"]
    Insert -- "OK" --> Saved["201 Created<br/>{ prediction }"]

    OverEnd["6th legal delivery bowled<br/>(ball.isLegal && ball.ballInOver === 6)"] --> Sum["Sum totalRuns for (innings, over)<br/>-> getOverBucket(actualRuns)"]
    Sum --> Score["scoreCompletedOver()<br/>Exact bucket = +10 pts<br/>Adjacent bucket = +3 pts<br/>Otherwise = 0 pts"]
    Score --> Agg["getLeaderboard(matchId)<br/>MongoDB aggregation ($group + $lookup users)<br/>Sorted: points DESC, correct DESC"]
    Agg --> Push["WS broadcast:<br/>{ type: 'leaderboard', over,<br/>actualRuns, actualBucket, leaderboard }"]
    Push --> UI["Leaderboard.jsx + PredictionsPanel.jsx<br/>(also fetchable via GET /leaderboard)"]
```

**How it works & why:** Enforcing locks on the server (`checkOverStarted`) prevents late-submission exploits even if a client's clock lags, while the MongoDB unique compound index `{ matchId: 1, userId: 1, innings: 1, over: 1 }` eliminates race-condition duplicate entries (`E11000` → `HTTP 409`). Scoring fires automatically on the 6th *legal* delivery so wides and no-balls never prematurely settle an over.

---

### Diagram 6 — Fan Chat Guardrails

```mermaid
flowchart LR
    Post["POST /api/matches/:id/chat<br/>{ text } + Bearer JWT"] --> Auth["requireAuth<br/>(401 if missing/invalid)"]
    Auth --> RL{"SlidingWindowRateLimiter<br/>(max 5 msgs / 10,000 ms per user)"}
    RL -- "Exceeded" --> R429["HTTP 429 Too Many Requests<br/>+ Retry-After header<br/>(amber cooldown banner in UI)"]
    RL -- "Allowed" --> Zod["Zod trim/validate<br/>(1..300 chars) + Match.exists"]
    Zod --> Local{"checkLocalModeration()<br/>(regex: profanity, slurs,<br/>threats, spam links)"}
    Local -- "Blocked" --> R422["HTTP 422 Unprocessable Entity<br/>(NOT saved or broadcast;<br/>red warning banner in UI)"]
    Local -- "Clean" --> AIMod{"Gemini Moderation<br/>JSON { allowed, reason }<br/>(4s timeout; fails open<br/>only after local check passed)"}
    AIMod -- "allowed: false" --> R422
    AIMod -- "allowed: true" --> Save["ChatMessage.create()<br/>(MongoDB + inMemoryDb)"]
    Save --> Bcast["WS broadcast:<br/>{ type: 'chat', matchId, message }"]
    Bcast --> R201["HTTP 201 Created<br/>{ message }"]
```

**How it works & why:** Putting the sliding-window rate limiter *before* AI moderation protects Gemini quota from spam floods (`429`). Running a fast deterministic local filter *before* Gemini rejects obvious abuse in `<1ms` at zero token cost (`422`), ensuring blocked messages are **never** persisted to MongoDB or broadcast to other fans.

---

### Diagram 7 — Database Schema / ER Diagram

```mermaid
erDiagram
    USERS {
        ObjectId _id PK
        string name
        string email UK "UNIQUE, lowercase"
        string passwordHash "bcrypt cost 10, select: false"
        string role "enum: fan | admin"
        Date createdAt
        Date updatedAt
    }

    MATCHES {
        ObjectId _id PK
        string matchId UK "UNIQUE (e.g. demo)"
        string title
        string teamA
        string teamB
        string[] teams
        string status "enum: live | innings_break | completed"
        number currentInnings
        number currentOver
        number lastSeq "atomic counter"
        number loopCount
        mixed[] inningsSummaries "G2: { innings, title, highlights[], source, createdAt }"
        Date createdAt
        Date updatedAt
    }

    BALLS {
        ObjectId _id PK
        string matchId "IDX + UNIQUE with seq"
        number seq "UNIQUE with matchId: { matchId: 1, seq: 1 }"
        number innings
        number over
        number ballInOver
        number runs
        number extraRuns
        number totalRuns
        string extraType "none | wide | noball | bye | legbye"
        boolean isLegal
        boolean isWicket
        string dismissalType
        string batter
        string bowler
        string commentary "async AI update"
        Date createdAt
    }

    PREDICTIONS {
        ObjectId _id PK
        string matchId "UNIQUE compound idx"
        ObjectId userId FK "refs USERS._id"
        number innings "UNIQUE compound idx"
        number over "UNIQUE compound idx"
        string bucket "enum: 0-5 | 6-10 | 11+"
        number pointsAwarded "0 | 3 | 10"
        boolean scored
        Date createdAt
        Date updatedAt
    }

    CHATMESSAGES {
        ObjectId _id PK
        string matchId "compound idx { matchId: 1, createdAt: -1 }"
        ObjectId userId FK "refs USERS._id"
        string userName
        string text
        Date createdAt
    }

    USERS ||--o{ PREDICTIONS : submits
    USERS ||--o{ CHATMESSAGES : sends
    MATCHES ||--o{ BALLS : records
    MATCHES ||--o{ PREDICTIONS : tracks
    MATCHES ||--o{ CHATMESSAGES : hosts
```

**Critical indexes enforced in Mongoose *and* `inMemoryDb.js`:**
- `Users`: `{ email: 1 }` (**unique**) — prevents duplicate accounts; `passwordHash` uses `select: false` and is stripped in `toJSON`.
- `Matches`: `{ matchId: 1 }` (**unique**) — atomic `$inc: { lastSeq: 1 }` allocates gap-free delivery sequence numbers.
- `Balls`: `{ matchId: 1, seq: 1 }` (**unique compound**) — guarantees deterministic ordering and prevents duplicate ball inserts.
- `Predictions`: `{ matchId: 1, userId: 1, innings: 1, over: 1 }` (**unique compound**) — guarantees one prediction per fan per over.
- `ChatMessages`: `{ matchId: 1, createdAt: -1 }` — makes `GET /api/matches/:id/chat` (latest 50 messages) an indexed scan.

---

### Diagram 8 — Horizontal Scaling with Redis Pub/Sub (G1)

```mermaid
flowchart TB
    subgraph Clients["Connected Fans"]
        C1["Fan A (WS on Instance A)"]
        C2["Fan B (WS on Instance B)"]
    end

    subgraph InstA["Node.js Instance A (SERVER_ID=inst-A)"]
        HubA["ws/hub.js<br/>broadcastToMatch('demo', payload)<br/>1. broadcastLocal()<br/>2. pub.publish('match:demo', { serverId: 'inst-A', payload })"]
    end

    subgraph InstB["Node.js Instance B (SERVER_ID=inst-B)"]
        HubB["ws/hub.js<br/>sub.on('pmessage')<br/>Check: serverId !== 'inst-B'?<br/>-> broadcastLocal('demo', payload)"]
    end

    Redis[("Upstash Redis Pub/Sub<br/>Channel pattern: match:*<br/>(psubscribe + separate pub/sub clients)")]

    Fallback["No REDIS_URL or unreachable?<br/>Log warning & run local<br/>in-memory WS mode seamlessly"]

    C1 <-- "WSS" --> HubA
    C2 <-- "WSS" --> HubB
    HubA -- "PUBLISH match:demo" --> Redis
    Redis -- "PMESSAGE match:demo" --> HubA
    Redis -- "PMESSAGE match:demo" --> HubB
    HubA -. "Skip echo (serverId === 'inst-A')" .-> HubA
    Redis -. "Optional / graceful degradation" .-> Fallback
```

**How it works & why:** Redis requires a dedicated subscriber connection once `psubscribe('match:*')` is active, so `server/src/ws/hub.js` creates two separate `ioredis` clients (`publisher` and `subscriber`). When an instance calls `broadcastToMatch`, it delivers **locally first** (`broadcastLocal`) for minimum latency, then publishes `{ serverId, payload }` to `match:<matchId>`. Peer instances receive the message and call `broadcastLocal`, while the originating instance ignores its own echo (`envelope.serverId === SERVER_ID`). If `REDIS_URL` is blank, invalid (e.g., an `https://` REST URL), or unreachable, the hub logs a clear warning and falls back to single-instance in-memory mode automatically.

---

## 3. API & WebSocket Contract Reference

### REST Endpoints

| Method & Path | Auth | Request Body / Query | Success | Error Codes |
| --- | --- | --- | --- | --- |
| `GET /api/health` | Public | — | `200 { status: "ok" }` | — |
| `POST /api/auth/signup` | Public | `{ name, email, password }` *(forces `role: "fan"`)* | `201 { token, user }` | `400`, `409` (email exists) |
| `POST /api/auth/login` | Public | `{ email, password }` | `200 { token, user }` | `400`, `401` (invalid creds) |
| `GET /api/matches` | Public | — | `200 { matches: [...incl. scorecard, inningsSummaries] }` | — |
| `GET /api/matches/:id/balls` | Public | `?since=<non-neg int>` | `200 { balls: [...] }` *(ascending `seq > since`)* | `400` (bad `since`), `404` |
| `GET /api/matches/:id/live-pulse` | Public | — | `200 { pulse }` *(Gemini or honest stats fallback)* | `404` |
| `POST /api/matches/:id/simulate` | Admin JWT | `{ action?: "step" \| "reset" }` | `200 { ok, action, ... }` | `401`, `403` (fan), `404`, `409` (in flight) |
| `POST /api/matches/:id/predictions` | Bearer JWT | `{ innings: 1..2, over: 1..50, bucket: "0-5"\|"6-10"\|"11+" }` | `201 { prediction }` | `400`, `401`, `404`, `409` (locked / duplicate) |
| `GET /api/matches/:id/leaderboard` | Public | — | `200 { leaderboard: [{ userId, name, points, correct, predictions }] }` | `404` |
| `GET /api/matches/:id/chat` | Public | — | `200 { messages: [...] }` *(latest 50 ascending)* | `404` |
| `POST /api/matches/:id/chat` | Bearer JWT | `{ text }` *(1..300 chars)* | `201 { message }` | `400`, `401`, `404`, `422` (abuse), `429` (rate limit) |
| `POST /api/matches/:id/ask` | Bearer JWT | `{ question }` *(1..300 chars)* | `200 { answer }` *(grounded + refusal)* | `400`, `401`, `404` |

### WebSocket Events (`WS /ws?matchId=<id>&since=<seq>`)

| Event `type` | Trigger | Key Payload Fields |
| --- | --- | --- |
| `ball` | Every delivery (and replay slice) | `{ type, seq, matchId, status, ball, scorecard }` |
| `commentary` | Async after ball persists | `{ type, seq, matchId, text }` |
| `chat` | Clean `POST /chat` saved | `{ type, matchId, message }` |
| `leaderboard` | 6th legal ball completes an over | `{ type, matchId, innings, over, actualRuns, actualBucket, leaderboard }` |
| `live_pulse` | Highlight ball / end of over (10s gate) | `{ type, matchId, seq, pulse }` |
| `innings_summary` | Innings ends (`innings_break` / `completed`) *(G2)* | `{ type, matchId, innings, title, highlights[3], source, createdAt }` |

*(Missing `matchId` closes the socket with code `1008`; 30s ping/pong heartbeat terminates stale connections.)*

---

## 4. Repository Structure

```text
Krikbuzz/
├── .env.example                 # Root reference env keys (server + client)
├── ARCHITECTURE.md              # This document
├── README.md                    # Setup, live URLs, Day 1-6 status & AI usage log
├── package.json                 # Workspace scripts (dev, start, build, lint, test, seed)
├── server/
│   ├── .env.example             # Server-only env template (incl. blank REDIS_URL, SERVER_ID)
│   ├── package.json             # Express, Mongoose, ws, ioredis, @google/genai, zod, bcryptjs, jwt
│   ├── scripts/
│   │   └── seed.js              # Seeds demo match + admin/fan accounts
│   ├── src/
│   │   ├── index.js             # Express + HTTP + WS bootstrap, async AI/scoring/summary pipelines
│   │   ├── config/
│   │   │   ├── env.js           # Env loading, quote stripping, ephemeral JWT fallback, SERVER_ID
│   │   │   ├── db.js            # MongoDB Atlas connect/retry + in-memory fallback activation
│   │   │   └── inMemoryDb.js    # Mongoose-compatible fallback store (unique indexes, .limit(), agg)
│   │   ├── middleware/
│   │   │   ├── auth.js          # requireAuth (401) & requireAdmin (403)
│   │   │   ├── rateLimiter.js   # SlidingWindowRateLimiter (5 msgs / 10s -> 429 + Retry-After)
│   │   │   └── errorHandler.js  # Zod/error mapping + 404 handler
│   │   ├── models/
│   │   │   ├── User.js          # Unique email, hidden bcrypt passwordHash, fan | admin
│   │   │   ├── Match.js         # Match state, atomic lastSeq, G2 inningsSummaries[]
│   │   │   ├── Ball.js          # Unique compound { matchId, seq }
│   │   │   ├── Prediction.js    # Unique compound { matchId, userId, innings, over }
│   │   │   └── ChatMessage.js   # Indexed { matchId, createdAt: -1 }
│   │   ├── routes/
│   │   │   ├── health.js        # GET /api/health
│   │   │   ├── auth.js          # POST /signup, /login
│   │   │   ├── matches.js       # GET /, /:id/balls, /:id/live-pulse, POST /:id/simulate
│   │   │   ├── predictions.js   # POST /:id/predictions, GET /:id/leaderboard
│   │   │   ├── chat.js          # GET /:id/chat (latest 50), POST /:id/chat (429/422)
│   │   │   └── ask.js           # POST /:id/ask
│   │   ├── services/
│   │   │   ├── scorecard.js     # Pure legal-ball math, buildMatchStatsSnapshot, buildInningsSummarySnapshot
│   │   │   ├── simulator.js     # Always-live T5 demo ball generator (1 ball / 3s, infinite loop)
│   │   │   ├── predictions.js   # 10/3/0 scoring, checkOverStarted locking, leaderboard aggregation
│   │   │   └── ai.js            # Gemini commentary, moderation, grounded Q&A, pulse & G2 summary
│   │   └── ws/
│   │       └── hub.js           # 3-phase replay-before-live WS hub + G1 Redis Pub/Sub bridge
│   └── tests/
│       ├── scorecard.test.js    # M2 scorecard engine unit tests
│       ├── day3.test.js         # M4/M5/M6 unit tests
│       ├── ws-load-test.js      # 50-client WS latency, reconnect replay & RBAC test
│       └── day3-smoke.js        # End-to-end Day 3 contract smoke test
└── client/
    ├── package.json             # React 19, Vite 6, Tailwind v4, lucide-react (zero TS)
    ├── vercel.json              # SPA fallback rewrite (/(.*) -> /index.html)
    ├── .env.example             # VITE_API_URL & VITE_WS_URL
    └── src/
        ├── App.jsx              # Main layout shell, Light/Black theme, workspace tabs & drawers
        ├── main.jsx             # React root mount
        ├── index.css            # Tailwind v4 + pure Black dark theme tokens
        ├── services/
        │   └── api.js           # REST helper (Bearer JWT, wakeBackend, wss:// auto-upgrade, 401/403/409/422/429)
        ├── hooks/
        │   └── useMatchSocket.js# Auto-reconnecting WS hook (lastSeqRef, seenSeqsRef, backoff, inningsSummaries)
        ├── data/
        │   └── cricketContent.js# Editorial carousel, international fixtures & article metadata
        └── components/
            ├── Navbar.jsx       # Brand, live WS dot, nav links, theme toggle, admin-only Step/Reset, auth
            ├── AuthModal.jsx    # Login / Signup modal + localStorage JWT persistence
            ├── Scoreboard.jsx   # Responsive 3-zone broadcast card (below carousel)
            ├── LiveGamePulse.jsx# Gemini/stats live pulse strip
            ├── InningsSummaryCard.jsx # G2 dismissible 3-highlight innings recap
            ├── BallFeed.jsx     # Delivery badges (., 1, 2, 4, 6, W, WD, NB) + async commentary
            ├── PredictionsPanel.jsx # Over picker, bucket cards, locked/409 handling
            ├── Leaderboard.jsx  # Live ranked fan scores + exact-hit accuracy bars
            ├── FanChat.jsx      # Moderated chat, quick cheers, 429 countdown & 422 alerts
            ├── AskMatchDrawer.jsx # Grounded Q&A drawer/page + Web Speech API voice mic bonus
            ├── HeroCarousel.jsx # Editorial match carousel
            ├── MatchesStrip.jsx # Live & upcoming international fixtures with flags
            ├── PlayersSpotlight.jsx # Crease matchup & player cards
            ├── ArticlesSection.jsx # Blogs/articles grid + reader modal
            └── CountryFlag.jsx  # Team flag renderer
```

---

## 5. Key Engineering Trade-offs & Scaling ("What Breaks First at 100k Fans?")

### Deliberate Architectural Trade-offs
1. **Native `ws` over Socket.IO:** Chosen for smaller frame overhead, direct HTTP upgrade control, deterministic `seq`-based replay, and simple JSON protocol compatibility with `wscat` and automated contract tests—without Socket.IO's hidden polling fallback or custom framing.
2. **Dedicated Render Server vs. Vercel Serverless:** Serverless functions cannot hold long-lived WebSocket connections or run an always-live 3-second ball simulator timer. Separating Vercel (static CDN SPA) from Render (stateful Node HTTP/WS process kept warm via UptimeRobot `/api/health`) gives sub-second push performance with zero cold-start socket drops.
3. **Async AI & Deterministic Grounding:** Keeping all LLM work off the critical ball-broadcast path prevents Gemini latency or `429` limits from stalling the scoreboard. Computing scorecard math, batting/bowling aggregates, and boundary totals deterministically in JS guarantees accurate stats and safe fallbacks even with no AI key.

### What Breaks First at 100,000 Concurrent Fans?
1. **Single-Process Connection & Memory Limits:** A single Node.js container exhausts OS file descriptors (`ulimit -n`), TCP buffers, and heap memory well before 100k simultaneous TLS WebSockets.
   - *Mitigation:* Put a Layer-4/7 load balancer (e.g., ALB/Cloudflare) in front of horizontally scaled stateless WS gateway pods connected through the **G1 Redis Pub/Sub** fan-out layer (upgraded to Redis Cluster or NATS/Kafka for higher throughput).
2. **Event-Loop Stalls During Mass Broadcasts:** Iterating over 100k `ws` objects synchronously inside one `broadcastLocal` loop blocks the Node event loop and spikes tail latency past 1s.
   - *Mitigation:* Shard rooms across multiple gateway processes (~5k–10k sockets per pod), pre-serialize payloads once (already implemented), and batch outbound frames.
3. **MongoDB Read Storms on Mass Reconnects:** After a wicket or brief network blip, tens of thousands of fans reconnecting with `?since=<seq>` simultaneously will saturate a single MongoDB M0 cluster.
   - *Mitigation:* Cache the last `N` deliveries per `matchId` in Redis (`Sorted Set` or `List`) so `since=<seq>` replay queries hit RAM in `<1ms`, falling back to MongoDB only for older history.
4. **LLM Quota & Cost Spikes:** Unbounded AI commentary or Q&A traffic hits provider RPM limits immediately.
   - *Mitigation:* Generate commentary/summaries **once per event** via a decoupled message queue (BullMQ/SQS) and cache results on the `Ball`/`Match` document; rate-limit and cache repeated `/ask` questions against the current `lastSeq`.
