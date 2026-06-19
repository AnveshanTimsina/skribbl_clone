// Bot-client stress script: spins up simulated players that join one room,
// draw, guess, and disconnect/reconnect. Exits 0 on a clean full game, non-zero
// on any crash / stuck room / scoreboard desync.
//
//   SERVER_URL=http://localhost:3001 BOTS=4 ROUNDS=2 tsx bot-client.ts
import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  GameEnded,
  PublicGameState,
  ServerToClientEvents,
} from '@skribbl/shared';

type BotSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SERVER_URL = process.env.SERVER_URL ?? 'http://localhost:3001';
const SERVER_URLS = (process.env.SERVER_URLS ?? SERVER_URL).split(',').map((s) => s.trim());
const urlFor = (i: number): string => SERVER_URLS[i % SERVER_URLS.length]!;
const N = Math.max(2, Math.min(12, Number(process.env.BOTS ?? 4)));
const ROUNDS = Math.max(2, Math.min(10, Number(process.env.ROUNDS ?? 2)));
const DRAW_TIME_S = 30;
const HARD_TIMEOUT_MS = 120_000;

// Bots cooperate, so the drawer hands the word to guessers out-of-band.
let sharedWord: string | null = null;
let sharedTurnKey = '';

async function guestToken(name: string, url: string): Promise<string> {
  const res = await fetch(`${url}/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`guest auth failed (${res.status})`);
  return ((await res.json()) as { token: string }).token;
}

function connect(token: string, url: string): Promise<BotSocket> {
  const socket: BotSocket = io(url, { auth: { token }, transports: ['websocket'] });
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (e) => reject(e));
  });
}

interface Bot {
  i: number;
  id: string;
  socket: BotSocket;
  token: string;
  url: string;
  finalScoreboard?: GameEnded['scoreboard'];
  guessedThisTurn: string;
}

function turnKey(s: PublicGameState): string {
  return `${s.round}:${s.drawerId}`;
}

function wireGameplay(bot: Bot): void {
  const socket = bot.socket;

  socket.on('chooseWord', ({ choices }) => {
    const word = choices[0]!;
    sharedWord = word;
    socket.emit('selectWord', { word });
  });

  socket.on('roomState', (state: PublicGameState) => {
    if (state.phase === 'DRAWING' && state.drawerId === bot.id) {
      for (let k = 0; k < 5; k++) {
        socket.emit('draw', [
          {
            from: { x: 10 + k * 10, y: 10 },
            to: { x: 20 + k * 10, y: 30 },
            color: '#000000',
            width: 4,
            tool: 'pen',
          },
        ]);
      }
    } else if (state.phase === 'DRAWING' && state.drawerId !== bot.id) {
      const tk = turnKey(state);
      if (sharedWord && sharedTurnKey !== '' && bot.guessedThisTurn !== tk) {
        bot.guessedThisTurn = tk;
        const word = sharedWord;
        setTimeout(() => socket.emit('guess', { text: word }), 100 + bot.i * 120);
      }
    }
  });

  socket.on('wordChosen', () => {
    /* ignored — drawer already set sharedWord */
  });

  socket.on('gameEnded', (payload: GameEnded) => {
    bot.finalScoreboard = payload.scoreboard;
  });

  socket.on('errorMsg', (e) => {
    if (e.code !== 'NOT_HOST') console.warn(`[bot ${bot.i}] errorMsg`, e);
  });
}

async function main(): Promise<void> {
  const bots: Bot[] = [];
  for (let i = 0; i < N; i++) {
    const url = urlFor(i);
    const token = await guestToken(`Bot${i}`, url);
    const socket = await connect(token, url);
    const sub = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).sub as string;
    bots.push({ i, id: sub, socket, token, url, guessedThisTurn: '' });
  }
  console.log(`${N} bots connected${SERVER_URLS.length > 1 ? ` across ${SERVER_URLS.length} instances` : ''}`);

  const host = bots[0]!;
  const code = await new Promise<string>((resolve, reject) => {
    host.socket.emit('createRoom', {}, (res) => {
      if (res.ok) resolve(res.code);
      else reject(new Error('createRoom failed'));
    });
  });
  console.log(`room ${code} created`);

  for (const bot of bots) wireGameplay(bot);
  let lastPhase = '';
  host.socket.on('roomState', (s) => {
    if (s.phase === 'DRAWING') sharedTurnKey = turnKey(s);
    // Clear only at TURN_END; clearing on WORD_SELECTION would race the drawer's
    // chooseWord and blank the word the guessers need.
    if (s.phase === 'TURN_END') sharedWord = null;
    if (process.env.VERBOSE && s.phase !== lastPhase) {
      const ppl = s.players.map((p) => `${p.name}:${p.connected ? 'c' : 'd'}:${p.hasGuessed ? 'G' : '-'}`).join(' ');
      console.log(`  phase=${s.phase} r=${s.round}/${s.totalRounds} drawer=${s.drawerId?.slice(0, 12)} [${ppl}]`);
      lastPhase = s.phase;
    }
  });

  await Promise.all(
    bots.slice(1).map(
      (bot) =>
        new Promise<void>((resolve, reject) =>
          bot.socket.emit('joinRoom', { code }, (res) =>
            res.ok ? resolve() : reject(new Error(`join failed: ${res.error}`)),
          ),
        ),
    ),
  );
  console.log(`${N - 1} bots joined`);

  host.socket.emit('changeSettings', { rounds: ROUNDS, drawTimeS: DRAW_TIME_S });
  await sleep(300);
  host.socket.emit('startGame', {});
  console.log(`game started (${ROUNDS} rounds, ${DRAW_TIME_S}s draw)`);

  // Mid-game churn: a non-host bot drops and reconnects within the grace window.
  if (process.env.CHURN !== '0') void churn(bots, code);

  const done = await Promise.race([
    allEnded(bots),
    sleep(HARD_TIMEOUT_MS).then(() => 'timeout' as const),
  ]);
  if (done === 'timeout') {
    throw new Error('stuck room: game did not end within timeout');
  }

  // Every bot's final scoreboard must be identical.
  const reference = JSON.stringify(sortBoard(bots[0]!.finalScoreboard!));
  for (const bot of bots) {
    const board = JSON.stringify(sortBoard(bot.finalScoreboard!));
    if (board !== reference) {
      throw new Error(`scoreboard desync: bot ${bot.i} differs from bot 0`);
    }
  }
  console.log('final scoreboard (identical across all bots):');
  console.table(sortBoard(bots[0]!.finalScoreboard!));

  bots.forEach((b) => b.socket.disconnect());
  console.log('OK — full game completed, no crash / stuck room / desync');
  process.exit(0);
}

async function churn(bots: Bot[], code: string): Promise<void> {
  await sleep(4000);
  const bot = bots[1];
  if (!bot || bot.finalScoreboard) return;
  console.log(`[churn] bot ${bot.i} disconnecting (grace-window reconnect)`);
  bot.socket.disconnect();
  await sleep(2000); // well inside the 30s grace window
  const socket = await connect(bot.token, bot.url);
  bot.socket = socket;
  bot.guessedThisTurn = '';
  wireGameplay(bot);
  socket.emit('joinRoom', { code }, (res) =>
    console.log(`[churn] bot ${bot.i} reconnected: ${res.ok ? 'seat restored' : res.error}`),
  );
}

function allEnded(bots: Bot[]): Promise<'done'> {
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      if (bots.every((b) => b.finalScoreboard)) {
        clearInterval(timer);
        resolve('done');
      }
    }, 200);
  });
}

const sortBoard = (b: GameEnded['scoreboard']): GameEnded['scoreboard'] =>
  [...b].sort((x, y) => (x.playerId < y.playerId ? -1 : 1));

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

main().catch((err) => {
  console.error('BOT STRESS FAILED:', err);
  process.exit(1);
});
