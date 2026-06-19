import {
  ChangeSettingsInputSchema,
  CUSTOM_WORD_LIST_MAX,
  CUSTOM_WORD_LIST_MIN,
  CUSTOM_WORD_MAX_LEN,
  CUSTOM_WORD_MIN_LEN,
  GuessInputSchema,
  PLAYERS_MIN,
  SelectWordInputSchema,
} from '@skribbl/shared';
import {
  allNonDrawersGuessed,
  setPhase,
  startGame as engineStartGame,
} from '../../game/engine.js';
import { computeGuesserScore } from '../../game/scoring.js';
import { isCloseGuess, isExactGuess } from '../../game/guess.js';
import { censor, isProfane } from '../../auth/profanity.js';
import { tryConsume } from '../../infra/rateLimiters.js';
import type { Room } from '../../store/RoomStore.js';
import { broadcastRoomState } from '../broadcast.js';
import type { AppSocket, SocketContext } from '../types.js';

function validateCustomWords(words: string[]): string | null {
  if (words.length < CUSTOM_WORD_LIST_MIN || words.length > CUSTOM_WORD_LIST_MAX) {
    return `Word list must have ${CUSTOM_WORD_LIST_MIN}–${CUSTOM_WORD_LIST_MAX} words.`;
  }
  for (const w of words) {
    const t = w.trim();
    if (t.length < CUSTOM_WORD_MIN_LEN || t.length > CUSTOM_WORD_MAX_LEN) {
      return `Each word must be ${CUSTOM_WORD_MIN_LEN}–${CUSTOM_WORD_MAX_LEN} characters.`;
    }
    if (isProfane(t)) return 'Word list contains inappropriate words.';
  }
  return null;
}

async function memberRoom(ctx: SocketContext, socket: AppSocket): Promise<Room | undefined> {
  const code = socket.data.roomCode;
  if (!code) return undefined;
  const room = await ctx.store.get(code);
  if (!room || !room.players.has(socket.data.user.id)) return undefined;
  return room;
}

export function registerGameHandlers(ctx: SocketContext, socket: AppSocket): void {
  socket.on('startGame', async () => {
    const room = await memberRoom(ctx, socket);
    if (!room) return;
    if (socket.data.user.id !== room.hostId) {
      socket.emit('errorMsg', { code: 'NOT_HOST', message: 'Only the host can start the game.' });
      return;
    }
    if (room.phase !== 'LOBBY') return;
    if (room.players.size < PLAYERS_MIN) {
      socket.emit('errorMsg', { code: 'NEED_PLAYERS', message: `Need at least ${PLAYERS_MIN} players.` });
      return;
    }
    await engineStartGame(ctx, room);
  });

  socket.on('changeSettings', async (input) => {
    const parsed = ChangeSettingsInputSchema.safeParse(input);
    if (!parsed.success) {
      socket.emit('errorMsg', { code: 'INVALID_SETTINGS', message: 'Invalid settings.' });
      return;
    }
    const room = await memberRoom(ctx, socket);
    if (!room) return;
    if (socket.data.user.id !== room.hostId) {
      socket.emit('errorMsg', { code: 'NOT_HOST', message: 'Only the host can change settings.' });
      return;
    }
    if (room.phase !== 'LOBBY') {
      socket.emit('errorMsg', { code: 'IN_GAME', message: 'Settings are locked during a game.' });
      return;
    }
    const next = parsed.data;
    if (next.customWords) {
      const err = validateCustomWords(next.customWords);
      if (err) {
        socket.emit('errorMsg', { code: 'BAD_WORDLIST', message: err });
        return;
      }
    }
    room.settings = { ...room.settings, ...next };
    await ctx.store.update(room);
    ctx.io.to(room.code).emit('settingsChanged', { settings: room.settings });
  });

  socket.on('selectWord', async (input) => {
    const parsed = SelectWordInputSchema.safeParse(input);
    if (!parsed.success) return;
    const room = await memberRoom(ctx, socket);
    if (!room || room.phase !== 'WORD_SELECTION' || socket.data.user.id !== room.drawerId) return;
    if (!room.wordChoices?.includes(parsed.data.word)) return;
    room.word = parsed.data.word;
    await setPhase(ctx, room, 'DRAWING');
  });

  socket.on('guess', async (input) => {
    const parsed = GuessInputSchema.safeParse(input);
    if (!parsed.success) return;
    const room = await memberRoom(ctx, socket);
    if (!room) return;

    const userId = socket.data.user.id;
    if (room.phase !== 'DRAWING') {
      socket.emit('guessFail', { reason: 'tooLate' });
      return;
    }
    if (userId === room.drawerId) {
      socket.emit('guessFail', { reason: 'drawer' });
      return;
    }
    const me = room.players.get(userId);
    if (!me) return;
    if (me.hasGuessed) {
      socket.emit('guessFail', { reason: 'alreadyGuessed' });
      return;
    }

    if (!(await tryConsume(ctx.messageLimiter, socket.id))) return;

    const word = room.word ?? '';
    const text = parsed.data.text;

    if (isExactGuess(text, word)) {
      me.hasGuessed = true;
      const timeRemainingMs = Math.max(0, (room.endsAt ?? Date.now()) - Date.now());
      const rank = room.turnGuessRank;
      room.turnGuessRank += 1;
      const { score, base } = computeGuesserScore({
        timeRemainingMs,
        drawTimeS: room.settings.drawTimeS,
        rank,
      });
      me.score += score;
      me.wordsGuessed += 1;
      const timeTakenMs = room.settings.drawTimeS * 1000 - timeRemainingMs;
      me.fastestGuessMs = me.fastestGuessMs === null ? timeTakenMs : Math.min(me.fastestGuessMs, timeTakenMs);
      room.turnGuesserBases.push(base);
      room.turnDeltas.set(userId, (room.turnDeltas.get(userId) ?? 0) + score);
      await ctx.store.update(room);

      // Broadcast without the word; reveal it privately to this guesser only.
      ctx.io.to(room.code).emit('guessed', { playerId: userId, name: me.name });
      socket.emit('wordChosen', { word });

      if (allNonDrawersGuessed(room)) await setPhase(ctx, room, 'TURN_END');
      else broadcastRoomState(ctx, room);
      return;
    }

    if (isCloseGuess(text, word)) {
      socket.emit('closeGuess', { text });
      return;
    }

    // Wrong but genuine attempt -> visible to everyone as chat (censored).
    ctx.io.to(room.code).emit('chat', { playerId: userId, name: me.name, text: censor(text) });
  });
}
