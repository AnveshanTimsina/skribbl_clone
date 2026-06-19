# Skribbl Clone — Real-Time Multiplayer Draw & Guess

A multiplayer drawing-and-guessing game built on a server-authoritative architecture. TypeScript end-to-end, real-time over WebSockets, hot state in Redis, durable data in Postgres. The server owns every consequential fact (the word, the timer, correctness, scores), so a modified client can't forge a result.

<p align="left">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20+-339933?logo=nodedotjs&logoColor=white">
  <img alt="Socket.IO" src="https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white">
  <img alt="Redis" src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white">
</p>

It's a pnpm monorepo with one Zod-derived type contract shared by client and server, an authoritative game loop driven by a single self-rescheduling timer per room, and horizontal scaling via the Socket.IO Redis adapter plus a Redis ownership lock. Auth covers guests, email/password (argon2id), and OAuth (Google/Discord, PKCE + state). CI runs unit tests, a multi-context Playwright suite, and a bot-client that drives 3–4 simulated players to flush out races.

Deploy runbook: [DEPLOY.md](DEPLOY.md).

## Features

- **Real-time canvas.** Strokes stream as batched vector line-segments in a fixed 800×600 logical space (not bitmaps), flushed every 50ms or 16 points, whichever comes first. The drawer renders locally for zero latency; receivers interpolate with quadratic curves. Late joiners get the in-progress drawing replayed from a per-turn command buffer.
- **Server-authoritative loop.** Clients send intent (`draw`, `guess`, `selectWord`); the server derives outcomes. Every phase change goes through one `setPhase()` function, so ghost timers and split-brain state can't happen.
- **Words can't leak.** The secret word lives in a `DrawerPrivateState` type that shares no field with the broadcast `PublicGameState` (which carries only `maskedWord` + `wordLength`). A compile-time guard keeps the two non-assignable, so the word can't end up in a non-drawer's network frame.
- **Time-decay scoring.** Pure, unit-tested functions: a guesser earns a time-based `base` (50–300) plus a decaying order bonus; the drawer is rewarded from the guessers' `base` scores, scaling with speed and number of correct guessers.
- **Guess matching.** Normalize (lowercase/trim/collapse whitespace), then classify as exact / close (Levenshtein ≤ 1) / wrong — each mapping to exactly one event.
- **Deterministic hints.** Letters reveal over the back half of a turn at positions from a seeded PRNG keyed on `(roomCode + round + turnIndex)`, reproducible across instances and capped below word length.
- **Rooms & lobbies.** 6-char collision-checked codes (ambiguous chars removed), host migration on disconnect, configurable settings (rounds, draw time, cap, custom word lists), public-room matchmaking.
- **Reconnection.** Identity is the JWT `sub`, not the socket id. A dropped player's seat and score survive a 30s grace window; reconnecting restores the seat and resyncs the canvas.
- **Auth + guests.** Guest JWTs, email/password (argon2id), and OAuth (PKCE + state). Short-lived access token in memory, rotating refresh token in an httpOnly cookie.
- **Durable stats.** Postgres is written only at game end, in one transaction, with atomic SQL increments (no read-modify-write races). Achievements are data-driven and evaluated in that same transaction.
- **Abuse controls.** Redis-backed rate limits (5 msgs/3s per socket; per-IP auth brute-force guard), `obscenity` filtering, Zod at every boundary, draw-buffer caps, Helmet headers, locked CORS.
- **Scales horizontally.** The Redis adapter fans out emits across instances; a `SET NX` ownership lock means only one instance runs a room's timers. Verified by a deterministic 2-instance test.

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Language | TypeScript 5 (`strict`, `noUncheckedIndexedAccess`) | One language across client/server/shared; the compiler enforces the wire contract. |
| Frontend | React 18 + Vite 5, React Router 6 | Fast SPA dev/build; no SSR needed. |
| Styling | CSS-in-JS (inline style objects) + plain CSS | No build-time styling deps; co-located, type-checked styles. |
| Client state | Zustand 4 | Small hook-based store; socket events map to actions. |
| Canvas | HTML5 Canvas 2D + Pointer Events | One input path for mouse/touch/stylus; vector segments on the wire. |
| Audio | Howler.js | Cross-browser sound cues. |
| Backend | Fastify 4 | Native TS, schema validation, fast REST/auth. |
| Realtime | Socket.IO 4 (server + client) | Typed events, rooms, acks, reconnection. |
| Hot state | Redis 7 (`ioredis`) + `@socket.io/redis-adapter` | Ephemeral game state + cross-instance pub/sub. |
| Durable DB | PostgreSQL 16 + Prisma 5 | Relational stats/history, typed queries, migrations. |
| Validation | Zod 3 | Schemas define both the types and the runtime checks. |
| Auth | `jose`, `argon2` (argon2id), `arctic` (OAuth PKCE) | Memory-hard hashing; stateless access token + revocable refresh token. |
| Abuse/safety | `rate-limiter-flexible`, `obscenity`, `@fastify/helmet` | Cluster-shared rate limits, profanity filtering, security headers. |
| Logging | `pino` | Structured JSON logs (no `console.*` on the server). |
| Testing | Vitest, Playwright, bot-client harness | Pure-logic units + multi-context e2e + scripted race reproduction. |
| DevOps | Docker Compose, Fly.io, Vercel/Netlify, GitHub Actions | One-command local stack; CDN client + WS-friendly server + managed data. |

## Architecture & Data Flow

Three tiers scale independently. The client renders state and emits intent; the server is the sole authority; Redis holds live rooms and fans out across instances; Postgres stores durable data written only at the game-end checkpoint.

```mermaid
flowchart LR
    subgraph Client["Client (React SPA / CDN)"]
        UI["Canvas · Chat · Lobby"]
        Z["Zustand store"]
    end

    subgraph Edge["Server instances (Fastify + Socket.IO)"]
        direction TB
        REST["REST: auth / profile / leaderboard"]
        WS["WebSocket gateway"]
        ENG["Game engine<br/>(setPhase · timers · scoring)"]
    end

    subgraph Data["Data tier"]
        R[("Redis 7<br/>hot state + pub/sub + rate limits")]
        PG[("PostgreSQL 16<br/>users · games · stats")]
    end

    UI <-->|"typed events"| WS
    UI -->|"HTTP + JWT"| REST
    WS --> ENG
    ENG <-->|"room snapshot + draw buffer"| R
    ENG -->|"adapter fan-out"| R
    ENG -.->|"checkpoint @ game end"| PG
    REST --> PG
    REST --> R
```

Submitting a guess:

```mermaid
sequenceDiagram
    participant G as Guesser (Client)
    participant S as Server (Game Engine)
    participant R as Redis (Hot State)
    participant P as Peers (Room)

    G->>S: emit "guess" { text }
    Note over S: Zod-validate · acquire room lock
    S->>R: GET room snapshot
    Note over S: Authoritative checks:<br/>phase == DRAWING? not drawer?<br/>not already guessed? rate limit OK?

    alt Exact match (server-side compare)
        Note over S: Compute score from server clock<br/>(base + order bonus)
        S->>R: UPDATE room (score, hasGuessed)
        S-->>P: broadcast "guessed" { playerId }  (no word)
        S-->>G: emit "wordChosen" { word }  (private reveal)
        opt All non-drawers guessed
            S->>S: setPhase(TURN_END) — clears draw timer
            S-->>P: broadcast roomState (TURN_END)
        end
    else Close (Levenshtein <= 1)
        S-->>G: emit "closeGuess"  (private, sender only)
    else Wrong but genuine
        S-->>P: broadcast "chat" (censored)
    end
```

State sync and lobby concurrency are handled at three levels. State broadcasts carry an authoritative `PublicGameState` plus an absolute `endsAt` timestamp, so clients run their own countdown and stay within ~1s without ticking. In-memory races (two events mutating one room) are serialized by a per-room lock; `joinRoom` locks on the room `code` specifically, because `socket.data.roomCode` is still undefined during a join, so concurrent joiners would otherwise overwrite each other's snapshot. Cross-instance, a `SET NX` ownership lock (`owner:<code>`) ensures only one instance arms a room's timers. Database writes use atomic SQL increments inside a single transaction, so two games ending at once can't lose a stat update.

## Project Structure

```text
skribbl-clone/
├── packages/
│   ├── shared/                      # Single source of truth (imported by both ends)
│   │   └── src/
│   │       ├── schemas.ts           #   Zod schemas -> inferred TS types (the wire contract)
│   │       ├── events.ts            #   Typed Socket.IO event maps
│   │       ├── constants.ts         #   Tunables (timings, caps, scoring constants)
│   │       ├── words.ts             #   Built-in English noun list
│   │       └── type-split.guard.ts  #   Compile-time proof Public/Drawer states stay disjoint
│   │
│   ├── server/                      # Fastify + Socket.IO backend
│   │   ├── prisma/schema.prisma     #   Data model (users, games, stats, achievements)
│   │   └── src/
│   │       ├── index.ts             #   Composition root: store, coordinator, limiters, io
│   │       ├── game/
│   │       │   ├── engine.ts        #   State machine: setPhase, single self-rescheduling timer
│   │       │   ├── scoring.ts       #   Pure scoring functions (unit-tested)
│   │       │   ├── guess.ts         #   Normalization, Levenshtein, word masking
│   │       │   └── hints.ts         #   Seeded hint scheduling
│   │       ├── socket/
│   │       │   ├── index.ts         #   Handshake auth + per-room handler serialization
│   │       │   ├── middleware/      #   JWT verification at the WS handshake
│   │       │   └── handlers/        #   room · draw · chat · game
│   │       ├── store/
│   │       │   ├── RoomStore.ts     #   Storage interface (the swap seam)
│   │       │   ├── InMemoryRoomStore.ts
│   │       │   └── RedisRoomStore.ts#   Redis hot state (snapshot + draw list)
│   │       ├── cluster/Coordinator.ts  # Ownership lock + per-room mutual exclusion
│   │       ├── auth/                #   JWT, argon2, OAuth, cookies, refresh rotation
│   │       ├── db/persistGame.ts    #   Game-end checkpoint: one transaction, atomic increments
│   │       └── infra/               #   Rate limiters, env/secret validation
│   │
│   ├── client/                      # React 18 + Vite SPA
│   │   └── src/
│   │       ├── socket.ts            #   Singleton typed Socket.IO client
│   │       ├── store/gameStore.ts   #   Zustand store (events -> state)
│   │       ├── canvas/render.ts     #   Quadratic-curve segment rendering + flood fill
│   │       ├── components/Canvas.tsx#   Pointer-events capture, buffer & flush
│   │       └── pages/               #   Home · Lobby · Profile · Leaderboard
│   │
│   └── e2e/                         # Playwright multi-context + bot-client stress harness
│       ├── bot-client.ts            #   3–4 simulated players: join/draw/guess/disconnect
│       └── abuse-check.ts           #   Spam / oversized-payload / brute-force assertions
│
├── infra/
│   ├── proxy.mjs                    # Round-robin / sticky reverse proxy for N instances
│   └── fly.server.toml             # Fly.io multi-instance server config
├── docker-compose.yml              # postgres · redis · server · client (+ healthchecks)
└── .github/workflows/ci.yml        # Lint · typecheck · unit · e2e · bot-stress · abuse
```

## System Design Notes

### Canvas synchronization

Sending a bitmap per frame is too expensive, and one socket message per pointer move floods the connection. Instead, pointer movements accumulate into a buffer of line-segments and flush on a hybrid threshold — every 50ms or once 16 points accumulate.

- **Coordinates** are converted to a fixed 800×600 logical space via the canvas bounding-rect ratio before transmission, so a phone and a desktop agree regardless of physical size.
- **The drawer paints its own stroke immediately** and the server never echoes it back; it relays only to peers, who interpolate segments with quadratic curves.
- **Late joins** replay the server's ordered per-turn draw-command buffer to the single new socket, so the canvas is never blank on join.
- **Caps:** a per-turn `DRAW_BUFFER_CAP` (5000) plus a per-event Zod `.max()` reject oversized payloads. The server accepts draw/fill/clear only from the active drawer.

### Game loop & state machine

The game is a state machine — `LOBBY → WORD_SELECTION → DRAWING → TURN_END → GAME_OVER` — and every transition runs through one `setPhase()`. That function changes state, fires one-shot side effects (private/broadcast emits), persists the snapshot, broadcasts the new `PublicGameState`, and hands timer-arming to the room's owner. Nothing mutates `room.phase` directly.

```mermaid
stateDiagram-v2
    [*] --> LOBBY
    LOBBY --> WORD_SELECTION: host startGame (>=2 players)
    WORD_SELECTION --> DRAWING: select / 15s auto-pick
    DRAWING --> TURN_END: timer expires OR all guessed
    TURN_END --> WORD_SELECTION: next drawer in queue
    TURN_END --> GAME_OVER: rounds exhausted
    GAME_OVER --> LOBBY: 5s reveal hold
```

There is exactly one timer handle per room. The server broadcasts an absolute `endsAt` instead of ticking, and intermediate events (hint reveals during `DRAWING`) are driven by that same handle rescheduling itself — never a second `setTimeout`. Timers are server-local and re-derived from persisted state (`endsAt`, `hintSchedule`, `disconnectedAt`), so if the owning instance dies, the lock expires and another instance rebuilds every timer from the Redis snapshot. Timer callbacks re-check the phase before acting, since an early turn-end may already have advanced the game.

## Getting Started

### Prerequisites

- Node.js ≥ 20 and pnpm 9 (`corepack enable && corepack prepare pnpm@9.6.0 --activate`)
- Docker + Docker Compose (Postgres 16 & Redis 7)

### 1. Install

```bash
git clone <your-repo-url> skribbl-clone
cd skribbl-clone
pnpm install
```

### 2. Configure environment

Defaults work out of the box for local dev; OAuth providers are optional.

```bash
cp .env.example .env
```

```dotenv
# Database & cache (Docker maps host 5433->5432, 6380->6379 to avoid clashes)
DATABASE_URL=postgresql://skribbl:skribbl@localhost:5433/skribbl?schema=public
REDIS_URL=redis://localhost:6380

# Server
PORT=3001
CLIENT_ORIGIN=http://localhost:5173      # comma-separated allow-list for CORS
STORE=redis                              # 'memory' (single node) | 'redis' (scalable)

# Secrets (required in production; the server refuses to boot on placeholders)
JWT_SECRET=dev-only-insecure-secret-change-me
COOKIE_SECRET=dev-only-cookie-secret-change-me

# OAuth (optional; leave blank to disable a provider)
OAUTH_REDIRECT_BASE=http://localhost:3001
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
```

### 3. Run everything in Docker

```bash
docker compose up --build
# Client -> http://localhost:5173   ·   Server -> http://localhost:3001/health
```

### 4. Or run locally with hot reload

```bash
# Data services only
docker compose up -d postgres redis

# Build the shared contract, then apply migrations
pnpm --filter @skribbl/shared build
pnpm prisma:migrate

# Two terminals:
pnpm --filter @skribbl/server dev     # API + WebSocket on :3001
pnpm --filter @skribbl/client dev     # Vite SPA on :5173
```

Open http://localhost:5173 in two tabs to start a game.

### Scripts

```bash
pnpm -r build          # Build every package
pnpm -r typecheck      # Strict type-check across the workspace
pnpm lint              # ESLint (incl. no-console on the server)
pnpm --filter @skribbl/server test          # Vitest unit suite
pnpm --filter @skribbl/e2e bots             # Bot-client stress harness
pnpm cluster:proxy     # Round-robin proxy for a local multi-instance test
```

## Future Work

- **Binary canvas protocol.** Replace JSON segment batches with delta-encoded `Int16` coordinate streams over `ArrayBuffer`, plus Ramer–Douglas–Peucker stroke simplification, to cut drawing bandwidth at high stroke density.
- **Autoscaling on the Redis backplane.** The ownership-lock + adapter foundation already supports N instances; the next step is an HPA (or Fly autoscaler) on active-room/socket metrics from `/metrics`, with the ownership TTL tuned for fast failover.
- **Server-side anti-cheat.** Layer behavioral checks on top of the already-authoritative scoring: implausible guess timing, out-of-band word leakage between colluding clients, and velocity/entropy checks on draw streams.
- **Tracing & SLOs.** Wire `pino` into OpenTelemetry spans across the socket → engine → Redis → broadcast path, with dashboards and alerts on turn-end latency and reconnection-failure rate.
