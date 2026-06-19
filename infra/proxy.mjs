// Minimal reverse proxy for running N server instances locally behind one
// endpoint. Cross-instance correctness comes from the Redis adapter, so the
// proxy does not need affinity; STICKY=1 pins each client IP to one backend as
// a backup, while the default round-robin exercises the adapter path in dev.
//
//   BACKENDS=http://localhost:3001,http://localhost:3002 PROXY_PORT=8080 \
//   STICKY=1 node infra/proxy.mjs
import http from 'node:http';
import { createHash } from 'node:crypto';
import httpProxy from 'http-proxy';

const backends = (process.env.BACKENDS ?? 'http://localhost:3001,http://localhost:3002')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const port = Number(process.env.PROXY_PORT ?? 8080);
const sticky = process.env.STICKY === '1';

const proxy = httpProxy.createProxyServer({ ws: true, changeOrigin: true });
proxy.on('error', (err, _req, res) => {
  if (res && 'writeHead' in res && !res.headersSent) {
    res.writeHead(502);
    res.end('bad gateway');
  }
});

// Client IP, honoring an upstream LB's X-Forwarded-For.
function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress ?? '0.0.0.0';
}

let rr = 0;
function pick(req) {
  if (!sticky) return backends[rr++ % backends.length];
  const h = createHash('sha1').update(clientIp(req)).digest();
  return backends[h.readUInt32BE(0) % backends.length];
}

const server = http.createServer((req, res) => proxy.web(req, res, { target: pick(req) }));
server.on('upgrade', (req, socket, head) => proxy.ws(req, socket, head, { target: pick(req) }));
server.listen(port, () =>
  console.log(`proxy on :${port} -> ${backends.join(', ')} (${sticky ? 'sticky' : 'round-robin'})`),
);
