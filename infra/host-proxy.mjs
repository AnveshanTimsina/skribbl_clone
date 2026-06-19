// Single-origin host proxy for sharing the game over one public URL (a tunnel).
//
// Serves the built client (packages/client/dist) and reverse-proxies the API +
// Socket.IO to the local server (:3001), so the whole app lives behind ONE
// origin. That avoids cross-origin CORS/cookie issues entirely. The browser
// sends the tunnel origin on the WS handshake, which the server's CORS list
// doesn't know about, so we rewrite the Origin header to a value the server
// already allows (http://localhost:5173) before forwarding.
//
//   HOST_PROXY_PORT=8088 SERVER_ORIGIN=http://localhost:3001 node infra/host-proxy.mjs
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import httpProxy from 'http-proxy';

const PORT = Number(process.env.HOST_PROXY_PORT ?? 8088);
const SERVER_ORIGIN = process.env.SERVER_ORIGIN ?? 'http://localhost:3001';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? 'http://localhost:5173';
const DIST = fileURLToPath(new URL('../packages/client/dist', import.meta.url));

// Paths owned by the backend; everything else is the static SPA.
const API_PREFIXES = ['/socket.io', '/auth', '/health', '/metrics', '/leaderboard', '/me', '/public-rooms'];
const isApi = (url) => API_PREFIXES.some((p) => url === p || url.startsWith(`${p}/`) || url.startsWith(`${p}?`));

const proxy = httpProxy.createProxyServer({ target: SERVER_ORIGIN, changeOrigin: true, ws: true });
proxy.on('proxyReq', (pr) => pr.setHeader('origin', ALLOWED_ORIGIN));
proxy.on('proxyReqWs', (pr) => pr.setHeader('origin', ALLOWED_ORIGIN));
proxy.on('error', (err, _req, res) => {
  if (res && 'writeHead' in res && !res.headersSent) {
    res.writeHead(502);
    res.end('backend unavailable');
  }
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = normalize(join(DIST, urlPath));
  if (!file.startsWith(DIST)) {
    res.writeHead(403);
    return res.end('forbidden');
  }
  // SPA fallback: unknown paths (e.g. /room/ABC123) serve index.html.
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  const type = MIME[extname(file)] ?? 'application/octet-stream';
  const cache = file.includes(`${DIST}/assets/`) ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { 'content-type': type, 'cache-control': cache });
  createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  if (isApi(req.url ?? '')) proxy.web(req, res);
  else serveStatic(req, res);
});
server.on('upgrade', (req, socket, head) => proxy.ws(req, socket, head));
server.listen(PORT, () => {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.warn(`WARNING: ${DIST}/index.html not found — build the client first.`);
  }
  console.log(`host proxy on :${PORT}  (SPA + ${SERVER_ORIGIN})`);
});
