// Abuse / hardening checks: chat spam is rate-limited, oversized draw payloads
// are rejected at the boundary, and neither crashes the server.
//   SERVER_URL=http://localhost:3009 tsx abuse-check.ts
import { io, type Socket } from 'socket.io-client';
import { DRAW_BATCH_MAX, RATE_LIMIT_MESSAGES } from '@skribbl/shared';
import type { ClientToServerEvents, ServerToClientEvents } from '@skribbl/shared';

type S = Socket<ServerToClientEvents, ClientToServerEvents>;
const SERVER_URL = process.env.SERVER_URL ?? 'http://localhost:3009';
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok: boolean, msg: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${msg}`);
  if (!ok) failures++;
};

async function token(name: string): Promise<string> {
  const res = await fetch(`${SERVER_URL}/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return ((await res.json()) as { token: string }).token;
}
const connect = (t: string): Promise<S> =>
  new Promise((resolve, reject) => {
    const s: S = io(SERVER_URL, { auth: { token: t }, transports: ['websocket'] });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

async function main(): Promise<void> {
  const a = await connect(await token('Spammer'));
  const b = await connect(await token('Watcher'));

  const code = await new Promise<string>((res, rej) =>
    a.emit('createRoom', {}, (r) => (r.ok ? res(r.code) : rej(new Error('createRoom')))),
  );
  await new Promise<void>((res, rej) =>
    b.emit('joinRoom', { code }, (r) => (r.ok ? res() : rej(new Error('join')))),
  );
  await sleep(200);

  // Chat spam: blast 12 messages; the watcher should receive only the
  // rate-limit budget, the rest dropped server-side.
  let received = 0;
  b.on('chat', () => received++);
  for (let i = 0; i < 12; i++) a.emit('chatMessage', { text: `spam ${i}` });
  await sleep(1500);
  check(
    received <= RATE_LIMIT_MESSAGES,
    `chat spam rate-limited: watcher saw ${received}/12 (budget ${RATE_LIMIT_MESSAGES})`,
  );

  // Oversized draw payload: a batch larger than DRAW_BATCH_MAX is dropped at
  // the Zod boundary; server stays healthy.
  const huge = Array.from({ length: DRAW_BATCH_MAX + 5_000 }, (_, i) => ({
    from: { x: i % 800, y: 0 },
    to: { x: (i + 1) % 800, y: 1 },
    color: '#000000',
    width: 2,
    tool: 'pen' as const,
  }));
  a.emit('draw', huge);
  await sleep(300);

  const health = await fetch(`${SERVER_URL}/health`).then((r) => r.json() as Promise<{ status: string }>);
  check(health.status === 'ok', `server healthy after oversized-payload + spam (status=${health.status})`);

  a.disconnect();
  b.disconnect();
  console.log(failures === 0 ? '\nALL ABUSE CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('abuse-check error:', err);
  process.exit(1);
});
