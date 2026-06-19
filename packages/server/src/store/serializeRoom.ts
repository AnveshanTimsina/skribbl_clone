import type { DrawData } from '@skribbl/shared';
import type { Room, ServerPlayer } from './RoomStore.js';

// JSON-safe room snapshot: Maps become arrays, draw buffer is stored separately.
export interface RoomSnapshot {
  code: string;
  hostId: string;
  phase: Room['phase'];
  settings: Room['settings'];
  players: ServerPlayer[];
  round: number;
  createdAt: number;
  gameStartedAt: number | null;
  drawSegmentCount: number;
  drawerId: string | null;
  word: string | null;
  wordChoices: string[] | null;
  endsAt: number | null;
  turnOrder: string[];
  turnIndex: number;
  turnNonDrawerCount: number;
  turnGuessRank: number;
  turnGuesserBases: number[];
  turnDeltas: [string, number][];
  hintPositions: number[];
  hintSchedule: number[];
  revealedHintIndices: number[];
}

export function toSnapshot(room: Room): RoomSnapshot {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    players: [...room.players.values()],
    round: room.round,
    createdAt: room.createdAt,
    gameStartedAt: room.gameStartedAt,
    drawSegmentCount: room.drawSegmentCount,
    drawerId: room.drawerId,
    word: room.word,
    wordChoices: room.wordChoices,
    endsAt: room.endsAt,
    turnOrder: room.turnOrder,
    turnIndex: room.turnIndex,
    turnNonDrawerCount: room.turnNonDrawerCount,
    turnGuessRank: room.turnGuessRank,
    turnGuesserBases: room.turnGuesserBases,
    turnDeltas: [...room.turnDeltas.entries()],
    hintPositions: room.hintPositions,
    hintSchedule: room.hintSchedule,
    revealedHintIndices: room.revealedHintIndices,
  };
}

export function fromSnapshot(snap: RoomSnapshot, drawBuffer: DrawData[]): Room {
  return {
    code: snap.code,
    hostId: snap.hostId,
    phase: snap.phase,
    settings: snap.settings,
    players: new Map(snap.players.map((p) => [p.id, p])),
    round: snap.round,
    createdAt: snap.createdAt,
    gameStartedAt: snap.gameStartedAt,
    drawBuffer,
    drawSegmentCount: snap.drawSegmentCount,
    drawerId: snap.drawerId,
    word: snap.word,
    wordChoices: snap.wordChoices,
    endsAt: snap.endsAt,
    turnOrder: snap.turnOrder,
    turnIndex: snap.turnIndex,
    turnNonDrawerCount: snap.turnNonDrawerCount,
    turnGuessRank: snap.turnGuessRank,
    turnGuesserBases: snap.turnGuesserBases,
    turnDeltas: new Map(snap.turnDeltas),
    hintPositions: snap.hintPositions,
    hintSchedule: snap.hintSchedule,
    revealedHintIndices: snap.revealedHintIndices,
  };
}
