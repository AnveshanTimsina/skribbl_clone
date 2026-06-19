# Build context = repo root (see docker-compose.yml).
FROM node:20-slim

# openssl is required by Prisma; curl is used by the compose healthcheck.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@9.6.0 --activate

WORKDIR /app

# Manifests first for layer caching.
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/

RUN pnpm install --filter @skribbl/shared... --filter @skribbl/server...

# Sources.
COPY packages/shared packages/shared
COPY packages/server packages/server

# Build the shared package (imported at runtime) and generate the Prisma client.
RUN pnpm --filter @skribbl/shared build \
  && pnpm --filter @skribbl/server exec prisma generate

EXPOSE 3001

# Run via tsx (TypeScript at runtime); Prisma client is generated above.
CMD ["pnpm", "--filter", "@skribbl/server", "exec", "tsx", "src/index.ts"]
