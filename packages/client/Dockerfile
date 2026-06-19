# Build context = repo root (see docker-compose.yml).
FROM node:20-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@9.6.0 --activate

WORKDIR /app

COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/
COPY packages/client/package.json packages/client/

RUN pnpm install --filter @skribbl/shared... --filter @skribbl/client...

COPY packages/shared packages/shared
COPY packages/client packages/client

# Client imports the built shared package.
RUN pnpm --filter @skribbl/shared build

EXPOSE 5173

# Dev server for the compose stack; Vite is bound to 0.0.0.0 in config.
CMD ["pnpm", "--filter", "@skribbl/client", "dev"]
