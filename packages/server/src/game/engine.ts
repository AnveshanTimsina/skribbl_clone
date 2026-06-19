import { randomInt } from 'node:crypto';
import {
  GAME_OVER_HOLD_MS,
  RECONNECT_GRACE_MS,
  TURN_END_REVEAL_MS,
  WORD_CHOICES,
  WORD_SELECT_TIMEOUT_MS,
  type GamePhase,
} from '@skribbl/shared';
import { broadcastRoomState } from '../socket/broadcast.js';
import type { SocketContext } from '../socket/types.js';
import type { Room } from '../store/RoomStore.js';
import { computeHintPositions } from './hints.js';
import { computeDrawerScore } from './scoring.js';
import { pickWords } from './words.js';

// Server-local timer handles, never serialized. Armed only by the room's owner
// and re-derived purely from room state, so any owner can reconstruct them.
const roomTimers = new Map<string, NodeJS.Timeout>();
const graceTimers = new Map<string, NodeJS.Timeout>();
const graceKey = (code: string, playerId: string): string => `${code}:${playerId}`;

function clearRoomTimer(code: string): void {
  const h = roomTimers.get(code);
  if (h) {
    clearTimeout(h);
    roomTimers.delete(code);
  }
}

function clearRoomGrace(code: string): void {
  for (const key of [...graceTimers.keys()]) {
    if (key.startsWith(`${code}:`)) {
      clearTimeout(graceTimers.get(key)!);
      graceTimers.delete(key);
    }
  }
}

function armAt(ctx: SocketContext, code: string, at: number | null, fn: (room: Room) => Promise<void>): void {
  clearRoomTimer(code);
  const delay = Math.max(0, (at ?? Date.now()) - Date.now());
  const h = setTimeout(() => {
    roomTimers.delete(code);
    // Hold the room lock so this get→mutate→update can't interleave with a
    // concurrent handler cycle for the same room.
    void ctx.coordinator.withLock(code, async () => {
      const room = await ctx.store.get(code);
      if (room) await fn(room);
    }).catch((err) => ctx.log.error({ err, code }, 'room timer callback failed'));
  }, delay);
  roomTimers.set(code, h);
}

function drawerSocketId(room: Room): string | null {
  if (!room.drawerId) return null;
  return room.players.get(room.drawerId)?.socketId ?? null;
}

export function allNonDrawersGuessed(room: Room): boolean {
  // Only connected non-drawers count, else a disconnect blocks early end.
  const nonDrawers = [...room.players.values()].filter((p) => p.id !== room.drawerId && p.connected);
  return nonDrawers.length > 0 && nonDrawers.every((p) => p.hasGuessed);
}

function connectedCount(room: Room): number {
  return [...room.players.values()].filter((p) => p.connected).length;
}

// Re-arm this instance's timers to match room state, but only if we own the room.
export async function reconcileNow(ctx: SocketContext, code: string): Promise<void> {
  const owned = await ctx.coordinator.ensureOwner(code);
  if (!owned) {
    clearRoomTimer(code);
    clearRoomGrace(code);
    return;
  }
  const room = await ctx.store.get(code);
  if (!room) {
    clearRoomTimer(code);
    clearRoomGrace(code);
    return;
  }
  armRoomTimers(ctx, room);
}

function armRoomTimers(ctx: SocketContext, room: Room): void {
  const code = room.code;
  switch (room.phase) {
    case 'WORD_SELECTION':
      armAt(ctx, code, room.endsAt, async (r) => {
        if (r.phase !== 'WORD_SELECTION') return;
        const picks = r.wordChoices ?? [];
        const word = picks[randomInt(picks.length || 1)] ?? picks[0];
        if (!word) return;
        r.word = word; // auto-pick one of the 3
        await setPhase(ctx, r, 'DRAWING');
      });
      break;
    case 'DRAWING': {
      const end = room.endsAt ?? Date.now();
      const hintAt = room.hintSchedule[room.revealedHintIndices.length];
      if (hintAt !== undefined && hintAt < end) {
        armAt(ctx, code, hintAt, async (r) => {
          if (r.phase !== 'DRAWING') return;
          const pos = r.hintPositions[r.revealedHintIndices.length];
          if (pos !== undefined) r.revealedHintIndices.push(pos);
          await ctx.store.update(r);
          broadcastRoomState(ctx, r);
          armRoomTimers(ctx, r); // re-arm the single handle for the next hint/end
        });
      } else {
        armAt(ctx, code, end, async (r) => {
          if (r.phase === 'DRAWING') await setPhase(ctx, r, 'TURN_END');
        });
      }
      break;
    }
    case 'TURN_END':
      armAt(ctx, code, room.endsAt, async (r) => {
        if (r.phase === 'TURN_END') await advanceTurn(ctx, r);
      });
      break;
    case 'GAME_OVER':
      armAt(ctx, code, room.endsAt, async (r) => {
        resetGameState(r);
        await setPhase(ctx, r, 'LOBBY');
      });
      break;
    case 'LOBBY':
      clearRoomTimer(code);
      break;
  }
  reconcileGraceTimers(ctx, room);
}

function reconcileGraceTimers(ctx: SocketContext, room: Room): void {
  const code = room.code;
  const want = new Set<string>();
  for (const p of room.players.values()) {
    if (!p.connected && p.disconnectedAt != null) {
      want.add(p.id);
      const key = graceKey(code, p.id);
      if (!graceTimers.has(key)) {
        const at = p.disconnectedAt + RECONNECT_GRACE_MS;
        const h = setTimeout(() => {
          graceTimers.delete(key);
          void ctx.coordinator.withLock(code, () => finalizeRemoval(ctx, code, p.id)).catch((err) =>
            ctx.log.error({ err, code }, 'grace removal failed'),
          );
        }, Math.max(0, at - Date.now()));
        graceTimers.set(key, h);
      }
    }
  }
  for (const key of [...graceTimers.keys()]) {
    if (key.startsWith(`${code}:`)) {
      const pid = key.slice(code.length + 1);
      if (!want.has(pid)) {
        clearTimeout(graceTimers.get(key)!);
        graceTimers.delete(key);
      }
    }
  }
}

// Single authoritative state transition: every phase change goes through here.
export async function setPhase(ctx: SocketContext, room: Room, next: GamePhase): Promise<void> {
  room.phase = next;
  switch (next) {
    case 'WORD_SELECTION':
      enterWordSelection(ctx, room);
      break;
    case 'DRAWING':
      enterDrawing(ctx, room);
      break;
    case 'TURN_END':
      enterTurnEnd(ctx, room);
      break;
    case 'GAME_OVER':
      enterGameOver(ctx, room);
      break;
    case 'LOBBY':
      room.endsAt = null;
      break;
  }
  await ctx.store.update(room);
  broadcastRoomState(ctx, room);
  await reconcileNow(ctx, room.code);
}

function enterWordSelection(ctx: SocketContext, room: Room): void {
  room.word = null;
  room.turnGuessRank = 0;
  room.turnGuesserBases = [];
  room.turnDeltas = new Map();
  room.hintPositions = [];
  room.hintSchedule = [];
  room.revealedHintIndices = [];
  room.players.forEach((p) => {
    p.hasGuessed = false;
  });

  const choices = pickWords(WORD_CHOICES, room.settings.language, room.settings.customWords);
  room.wordChoices = choices;
  room.endsAt = Date.now() + WORD_SELECT_TIMEOUT_MS;

  const sid = drawerSocketId(room);
  if (sid) ctx.io.to(sid).emit('chooseWord', { choices }); // private to the drawer
}

function enterDrawing(ctx: SocketContext, room: Room): void {
  const drawMs = room.settings.drawTimeS * 1000;
  room.endsAt = Date.now() + drawMs;
  room.drawBuffer = [];
  room.drawSegmentCount = 0;
  room.turnNonDrawerCount = Math.max(0, [...room.players.values()].filter((p) => p.id !== room.drawerId).length);

  const seed = `${room.code}:${room.round}:${room.turnIndex}`;
  const positions = computeHintPositions(room.word ?? '', room.settings.hintCount, seed);
  const start = room.endsAt - drawMs;
  const H = positions.length;
  room.hintPositions = positions;
  room.revealedHintIndices = [];
  room.hintSchedule = positions.map((_, idx) => {
    const i = idx + 1;
    return Math.round(start + drawMs * (0.5 + (0.5 * i) / (H + 1)));
  });

  if (room.drawerId) {
    const drawer = room.players.get(room.drawerId);
    if (drawer) drawer.wordsDrawn += 1;
  }

  ctx.io.to(room.code).emit('drawData', { clear: true });
  const sid = drawerSocketId(room);
  if (sid && room.word) ctx.io.to(sid).emit('wordChosen', { word: room.word }); // private word
}

function enterTurnEnd(ctx: SocketContext, room: Room): void {
  if (room.drawerId) {
    const drawer = room.players.get(room.drawerId);
    if (drawer) {
      const ds = computeDrawerScore({
        guesserBases: room.turnGuesserBases,
        nonDrawerCount: room.turnNonDrawerCount,
      });
      if (ds > 0) {
        drawer.score += ds;
        room.turnDeltas.set(drawer.id, (room.turnDeltas.get(drawer.id) ?? 0) + ds);
      }
    }
  }

  room.endsAt = Date.now() + TURN_END_REVEAL_MS;
  const deltas = [...room.players.values()].map((p) => ({
    playerId: p.id,
    delta: room.turnDeltas.get(p.id) ?? 0,
  }));
  ctx.io.to(room.code).emit('turnEnded', { word: room.word ?? '', deltas });
}

function enterGameOver(ctx: SocketContext, room: Room): void {
  const players = [...room.players.values()];
  const scoreboard = players
    .slice()
    .sort((a, b) => b.score - a.score)
    .map((p) => ({ playerId: p.id, name: p.name, score: p.score }));
  ctx.io.to(room.code).emit('gameEnded', { scoreboard });
  room.endsAt = Date.now() + GAME_OVER_HOLD_MS;

  // Snapshot synchronously (the room is reset after the hold), then persist out
  // of band so play is never blocked.
  if (ctx.onGameEnd) {
    const snapshot = {
      roomCode: room.code,
      settings: room.settings,
      numRounds: room.settings.rounds,
      startedAt: room.gameStartedAt,
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        isGuest: p.isGuest,
        score: p.score,
        wordsDrawn: p.wordsDrawn,
        wordsGuessed: p.wordsGuessed,
        fastestGuessMs: p.fastestGuessMs,
        socketId: p.socketId,
      })),
    };
    const socketOf = new Map(snapshot.players.map((p) => [p.id, p.socketId]));
    void ctx
      .onGameEnd(snapshot)
      .then((unlocked) => {
        for (const u of unlocked) {
          const sid = socketOf.get(u.userId);
          if (sid) ctx.io.to(sid).emit('achievementUnlocked', { key: u.key, name: u.name });
        }
      })
      .catch((err) => ctx.log.error({ err, code: room.code }, 'persistGameEnd failed'));
  }
}

function resetGameState(room: Room): void {
  room.drawerId = null;
  room.word = null;
  room.wordChoices = null;
  room.endsAt = null;
  room.turnOrder = [];
  room.turnIndex = 0;
  room.turnNonDrawerCount = 0;
  room.turnGuessRank = 0;
  room.turnGuesserBases = [];
  room.turnDeltas = new Map();
  room.hintPositions = [];
  room.hintSchedule = [];
  room.revealedHintIndices = [];
  room.drawBuffer = [];
  room.drawSegmentCount = 0;
  room.gameStartedAt = null;
  room.players.forEach((p) => {
    p.score = 0;
    p.hasGuessed = false;
    p.wordsDrawn = 0;
    p.wordsGuessed = 0;
    p.fastestGuessMs = null;
  });
}

// Start the turn at the current turnIndex, skipping absent/disconnected players.
async function startTurnAt(ctx: SocketContext, room: Room): Promise<void> {
  const present = (id: string | undefined): boolean => !!id && (room.players.get(id)?.connected ?? false);
  while (room.turnIndex < room.turnOrder.length && !present(room.turnOrder[room.turnIndex])) {
    room.turnIndex++;
  }
  if (room.turnIndex < room.turnOrder.length) {
    room.drawerId = room.turnOrder[room.turnIndex]!;
    await setPhase(ctx, room, 'WORD_SELECTION');
    return;
  }

  if (connectedCount(room) < 2) {
    resetGameState(room);
    await setPhase(ctx, room, 'LOBBY');
    return;
  }
  room.round++;
  if (room.round > room.settings.rounds) {
    await setPhase(ctx, room, 'GAME_OVER');
    return;
  }
  room.turnOrder = [...room.players.keys()];
  room.turnIndex = 0;
  await startTurnAt(ctx, room);
}

async function advanceTurn(ctx: SocketContext, room: Room): Promise<void> {
  room.turnIndex++;
  await startTurnAt(ctx, room);
}

export async function startGame(ctx: SocketContext, room: Room): Promise<void> {
  room.round = 1;
  room.turnOrder = [...room.players.keys()];
  room.turnIndex = 0;
  room.gameStartedAt = Date.now();
  room.players.forEach((p) => {
    p.score = 0;
    p.hasGuessed = false;
    p.wordsDrawn = 0;
    p.wordsGuessed = 0;
    p.fastestGuessMs = null;
  });
  await startTurnAt(ctx, room);
}

function promoteHostIfNeeded(room: Room, leftId: string): void {
  if (room.hostId !== leftId) return;
  const players = [...room.players.values()];
  // Promote a RANDOM remaining player (preferring connected ones).
  const pool = players.filter((p) => p.connected);
  const candidates = pool.length > 0 ? pool : players;
  if (candidates.length === 0) return;
  const next = candidates[randomInt(candidates.length)];
  if (next) room.hostId = next.id;
}

async function applyMidGameEffects(ctx: SocketContext, room: Room, playerId: string): Promise<void> {
  if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return;
  if (connectedCount(room) < 2) {
    resetGameState(room);
    await setPhase(ctx, room, 'LOBBY');
    return;
  }
  if (room.drawerId === playerId && (room.phase === 'WORD_SELECTION' || room.phase === 'DRAWING')) {
    await setPhase(ctx, room, 'TURN_END');
    return;
  }
  if (room.phase === 'DRAWING' && allNonDrawersGuessed(room)) {
    await setPhase(ctx, room, 'TURN_END');
  }
}

// Disconnect keeps the seat and score; the owner arms a grace timer via reconcile.
export async function markDisconnected(
  ctx: SocketContext,
  room: Room,
  playerId: string,
  socketId: string,
): Promise<void> {
  const p = room.players.get(playerId);
  if (!p) return;
  if (p.socketId && p.socketId !== socketId) return; // a newer socket owns this seat
  p.connected = false;
  p.disconnectedAt = Date.now();
  p.socketId = null;
  await ctx.store.update(room);
  broadcastRoomState(ctx, room);
  await applyMidGameEffects(ctx, room, playerId);
  await reconcileNow(ctx, room.code);
}

// Remove a player for good: explicit leave (force) or grace window elapsed.
export async function finalizeRemoval(
  ctx: SocketContext,
  code: string,
  playerId: string,
  opts: { force?: boolean } = {},
): Promise<void> {
  const room = await ctx.store.get(code);
  if (!room || !room.players.has(playerId)) return;
  const p = room.players.get(playerId);
  if (!opts.force && p && p.connected) return; // reconnected during grace -> keep

  const wasHost = room.hostId === playerId;
  room.players.delete(playerId); // mutate the local snapshot, then persist below
  ctx.io.to(code).emit('playerLeft', { playerId });

  const disband =
    room.players.size === 0 || (wasHost && room.players.size === 1);
  if (disband) {
    // Host left with a single player remaining -> tell that player the room is
    // gone and send them home (an empty room is just deleted silently).
    if (wasHost && room.players.size === 1) {
      ctx.io.to(code).emit('roomDisbanded', { reason: 'hostLeft' });
    }
    clearRoomTimer(code);
    clearRoomGrace(code);
    await ctx.store.delete(code);
    await ctx.coordinator.release(code);
    return;
  }

  promoteHostIfNeeded(room, playerId); // random promotion among the rest
  await ctx.store.update(room);
  broadcastRoomState(ctx, room);
  await applyMidGameEffects(ctx, room, playerId);
  await reconcileNow(ctx, code);
}
