# Running multiple server instances locally

Hot state lives in Redis and `emit` is fanned out by the Socket.IO Redis adapter,
so several server instances can serve one game. Only the instance holding a
room's `owner:<code>` lock runs that room's timers.

Prereqs: Postgres + Redis running (`docker compose up -d postgres redis`).
Clients use websocket-only transport, so no sticky sessions are required.

Start two instances (each in its own shell), pointing at the dockerized Redis:

```bash
STORE=redis REDIS_URL=redis://localhost:6380 JWT_SECRET=dev-only-insecure-secret-change-me \
  PORT=3101 INSTANCE_ID=i1 pnpm cluster:server

STORE=redis REDIS_URL=redis://localhost:6380 JWT_SECRET=dev-only-insecure-secret-change-me \
  PORT=3102 INSTANCE_ID=i2 pnpm cluster:server
```

Start the round-robin proxy in front of them:

```bash
BACKENDS=http://localhost:3101,http://localhost:3102 PROXY_PORT=8080 pnpm cluster:proxy
```

Sticky sessions aren't required (the Redis adapter routes cross-instance), but
they're available as a backup — add `STICKY=1` to pin each client IP to one
backend.

Point the client at the proxy with `VITE_SERVER_URL=http://localhost:8080`. Two
players connecting are round-robined onto different instances and play one synced
game; killing a non-owner instance does not disrupt it (the owner keeps the timers).
