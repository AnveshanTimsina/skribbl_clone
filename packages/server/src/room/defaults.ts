import {
  DEFAULT_LANGUAGE,
  DRAW_TIME_DEFAULT_S,
  HINT_COUNT_DEFAULT,
  PLAYERS_MAX,
  ROUNDS_DEFAULT,
  type RoomSettings,
} from '@skribbl/shared';
import type { Room, ServerPlayer } from '../store/RoomStore.js';
import type { SocketData } from '@skribbl/shared';

export function defaultSettings(): RoomSettings {
  return {
    rounds: ROUNDS_DEFAULT,
    drawTimeS: DRAW_TIME_DEFAULT_S,
    maxPlayers: PLAYERS_MAX,
    language: DEFAULT_LANGUAGE,
    hintCount: HINT_COUNT_DEFAULT,
    isPublic: false,
    customWords: null,
  };
}

export function newPlayer(user: SocketData['user'], socketId: string, now: number): ServerPlayer {
  return {
    id: user.id,
    name: user.name,
    isGuest: user.isGuest,
    socketId,
    connected: true,
    disconnectedAt: null,
    joinedAt: now,
    score: 0,
    hasGuessed: false,
    wordsDrawn: 0,
    wordsGuessed: 0,
    fastestGuessMs: null,
  };
}

export function newRoom(code: string, hostId: string, now: number): Room {
  return {
    code,
    hostId,
    phase: 'LOBBY',
    settings: defaultSettings(),
    players: new Map(),
    round: 0,
    createdAt: now,
    gameStartedAt: null,
    drawBuffer: [],
    drawSegmentCount: 0,
    drawerId: null,
    word: null,
    wordChoices: null,
    endsAt: null,
    turnOrder: [],
    turnIndex: 0,
    turnNonDrawerCount: 0,
    turnGuessRank: 0,
    turnGuesserBases: [],
    turnDeltas: new Map(),
    hintPositions: [],
    hintSchedule: [],
    revealedHintIndices: [],
  };
}
