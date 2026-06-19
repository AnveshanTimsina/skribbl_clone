# Deployment

Production topology — three independently-scaled tiers:

```
        ┌──────────────┐      WebSocket + REST       ┌─────────────────────┐
 users ─▶│ Static client │ ──────────────────────────▶│ Node server (N pods) │
        │  (CDN / SPA)  │     CLIENT_ORIGIN allow-list │  Fastify + Socket.IO │
        └──────────────┘                              └─────────┬───────────┘
                                                        adapter +│ owner-lock
                                              ┌──────────────────┴──────────────┐
                                              ▼                                  ▼
                                     managed Postgres 16                managed Redis 7
                                     (durable: users, games,           (hot state, Socket.IO
                                      stats, achievements)              adapter, rate limits)
```

## 1. Static client → CDN / static host
The client is a pure SPA (Vite build, no SSR), so it ships as static files on any
CDN (Vercel, Netlify, Cloudflare Pages, S3+CloudFront).

```bash
pnpm --filter @skribbl/shared build && pnpm --filter @skribbl/client build
# deploy packages/client/dist/** to the CDN
```

- SPA fallback is configured for both Vercel ([packages/client/vercel.json](packages/client/vercel.json))
  and Netlify ([packages/client/public/_redirects](packages/client/public/_redirects)).
- Set `VITE_SERVER_URL=https://api.skribbl.example.com` at build time.

## 2. Node server → Fly.io / Railway (WebSocket-friendly)
Use [infra/fly.server.toml](infra/fly.server.toml). It runs **≥2 machines** by
default and health-checks `/health`.

```bash
fly launch --copy-config --config infra/fly.server.toml --no-deploy
fly secrets set \
  JWT_SECRET="$(openssl rand -base64 48)" \
  COOKIE_SECRET="$(openssl rand -base64 48)" \
  DATABASE_URL="postgresql://…?sslmode=require" \
  REDIS_URL="rediss://…" \
  CLIENT_ORIGIN="https://skribbl.example.com"
fly deploy --config infra/fly.server.toml
fly ssh console -C "pnpm --filter @skribbl/server exec prisma migrate deploy"
```

Cross-instance correctness comes from the **Redis adapter** (emits reach sockets
on any pod) and the **Redis ownership lock** (only one pod runs a room's timers).
The Fly proxy adds sticky sessions as a backup; for a local multi-instance test
use [infra/proxy.mjs](infra/proxy.mjs) with `STICKY=1`.

## 3. Managed Postgres + Redis
- **Postgres 16**: Fly Postgres / Neon / Supabase / RDS. Run `prisma migrate deploy`
  once on release.
- **Redis 7**: Upstash or Fly Redis. The same instance backs hot game state, the
  Socket.IO adapter, and the (cluster-shared) rate limiters.

## Secrets (none in the repo)
`JWT_SECRET` and `COOKIE_SECRET` are **required in production**: the server refuses
to boot if they are unset or left at a dev placeholder ([packages/server/src/infra/env.ts](packages/server/src/infra/env.ts)).
Cookies are `Secure` + `SameSite=Lax` when `NODE_ENV=production`. See
[.env.production.example](.env.production.example) for the full key list.

## Observability
- `GET /health` — liveness probe (used by the LB / container healthcheck).
- `GET /metrics` — `{ activeRooms, connectedSockets, uptimeS, instanceId }`.
- Structured `pino` logs (set `LOG_LEVEL`).
