#!/usr/bin/env bash
#
# Share the game over a free public URL so friends can play from their devices.
# Serves the client + API/WebSocket behind ONE origin and opens a Cloudflare
# quick tunnel (no account needed). Keep this terminal open while playing;
# press Ctrl-C to stop sharing.
#
#   ./host.sh
#
set -euo pipefail
cd "$(dirname "$0")"

PORT="${HOST_PROXY_PORT:-8088}"
TUNNEL_LOG="/tmp/skribbl-tunnel.log"

# 1. The backend (Postgres/Redis/server) must already be running.
if ! curl -fsS http://localhost:3001/health >/dev/null 2>&1; then
  echo "Backend isn't running. Start it first with:  ./run.sh"
  exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "cloudflared not found. Install it with:  brew install cloudflared"
  exit 1
fi

# 2. Build the client to talk to the SAME origin it is served from.
echo "==> Building client (same-origin)..."
VITE_SERVER_URL='' pnpm --filter @skribbl/client build >/dev/null

# 3. Start the single-origin host proxy (static client + API/WS proxy).
echo "==> Starting host proxy on port ${PORT}..."
HOST_PROXY_PORT="${PORT}" node infra/host-proxy.mjs >/tmp/skribbl-host-proxy.log 2>&1 &
PROXY_PID=$!

# 4. Open the public tunnel.
echo "==> Opening public tunnel..."
: >"${TUNNEL_LOG}"
cloudflared tunnel --url "http://localhost:${PORT}" >"${TUNNEL_LOG}" 2>&1 &
TUNNEL_PID=$!

cleanup() { kill "${PROXY_PID}" "${TUNNEL_PID}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

# 5. Read the public URL from the tunnel log.
URL=""
for _ in $(seq 1 40); do
  URL=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "${TUNNEL_LOG}" | head -1 || true)
  [ -n "${URL}" ] && break
  sleep 1
done

if [ -z "${URL}" ]; then
  echo "Could not get the tunnel URL. See ${TUNNEL_LOG}"
  exit 1
fi

echo ""
echo "  Share this link with your friends:"
echo ""
echo "      ${URL}"
echo ""
echo "  Keep this terminal open while playing. Press Ctrl-C to stop sharing."
wait "${TUNNEL_PID}"
