#!/usr/bin/env bash
#
# One-command bootstrap for the Skribbl Clone.
# Brings up Postgres, Redis, the server, and the client (in Docker), applies the
# database migrations, and waits until the app is reachable.
#
#   ./run.sh
#
set -euo pipefail
cd "$(dirname "$0")"

CLIENT_URL="http://localhost:5173"
HEALTH_URL="http://localhost:3001/health"

# --- pick the docker compose command (v2 plugin or legacy binary) -------------
if docker compose version >/dev/null 2>&1; then
  DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  DC="docker-compose"
else
  echo "ERROR: Docker Compose not found. Install Docker Desktop (or the compose plugin) and retry." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "ERROR: the Docker daemon isn't running. Start Docker and retry." >&2
  exit 1
fi

step() { printf '\n\033[1;36m==>\033[0m %s\n' "$1"; }

# --- 1. environment -----------------------------------------------------------
step "Preparing environment (.env)"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "  created .env from .env.example"
else
  echo "  .env already present"
fi

# --- 2. data stores first -----------------------------------------------------
step "Starting Postgres + Redis"
$DC up -d postgres redis

wait_healthy() {
  local cid
  cid="$($DC ps -q "$1")"
  for _ in $(seq 1 60); do
    if [ "$(docker inspect -f '{{.State.Health.Status}}' "$cid" 2>/dev/null)" = "healthy" ]; then
      return 0
    fi
    sleep 2
  done
  echo "ERROR: '$1' did not become healthy in time." >&2
  return 1
}

echo "  waiting for Postgres to be healthy..."
wait_healthy postgres
echo "  Postgres is ready."

# --- 3. build the app images --------------------------------------------------
step "Building server + client images"
$DC build server client

# --- 4. apply database migrations (one-off, uses the in-network DB) -----------
step "Applying database migrations"
$DC run --rm --no-deps server pnpm --filter @skribbl/server exec prisma migrate deploy

# --- 5. start the app ---------------------------------------------------------
step "Starting server + client"
$DC up -d server client

echo "  waiting for the app to come online..."
for _ in $(seq 1 60); do
  if curl -fsS "$CLIENT_URL" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

if ! curl -fsS "$CLIENT_URL" >/dev/null 2>&1; then
  echo "ERROR: the client did not respond at $CLIENT_URL. Check '$DC logs'." >&2
  exit 1
fi

# --- done ---------------------------------------------------------------------
printf '\n\033[1;32m Skribbl Clone is live\033[0m\n\n'
printf '   Frontend:  \033[1;4m%s\033[0m\n' "$CLIENT_URL"
printf '   API health: %s\n\n' "$HEALTH_URL"
echo "   Open two browser tabs at the frontend URL to start a game."
echo "   Stop everything with:  $DC down"
