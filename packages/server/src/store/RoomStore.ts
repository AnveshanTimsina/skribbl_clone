import type { DrawData, GamePhase, RoomSettings } from '@skribbl/shared';

// Keyed by token sub (not socket id) so a reconnecting socket restores its seat.
export interface ServerPlayer {
  id: string; // token sub
  name: string;
  isGuest: boolean;
  socketId: string | null;
  connected: boolean;
  /** Unix ms when this player disconnected (for the grace window). */
  disconnectedAt: number | null;
  joinedAt: number; // join-order tiebreak / host promotion
  score: number;
  hasGuessed: boolean;
  // Per-game stats accumulated for the game-end persistence checkpoint.
  wordsDrawn: number;
  wordsGuessed: number;
  /** Fastest correct-guess time this game in ms (null if never guessed). */
  fastestGuessMs: number | null;
}

// Server-internal hot room state, held in the RoomStore.
export interface Room {
  code: string;
  hostId: string;
  phase: GamePhase;
  settings: RoomSettings;
  /** Insertion order == join order. */
  players: Map<string, ServerPlayer>;
  round: number;
  createdAt: number;
  /** Unix ms when the current game started (for the persisted games row). */
  gameStartedAt: number | null;

  /** Active drawer for the current turn (null outside a turn). */
  drawerId: string | null;
  /** Secret word. Lives only here + DrawerPrivateState, never in PublicGameState. */
  word: string | null;
  /** The choices offered to the drawer this turn (for selectWord + auto-pick). */
  wordChoices: string[] | null;
  /** Unix-ms deadline of the current phase. */
  endsAt: number | null;
  /** Drawing rotation for the current round (player ids, join order). */
  turnOrder: string[];
  turnIndex: number;
  /** Non-drawer count captured at DRAWING entry (drawer-score denominator). */
  turnNonDrawerCount: number;
  /** Next correct-guesser rank (0-based) this turn. */
  turnGuessRank: number;
  /** Base points of each correct guesser this turn (drawer reward input). */
  turnGuesserBases: number[];
  /** Per-player score delta accumulated this turn. */
  turnDeltas: Map<string, number>;
  /** Letter indices to reveal as hints this turn (reveal order). */
  hintPositions: number[];
  /** Unix-ms reveal time for each hint position. */
  hintSchedule: number[];
  /** Hint letter indices revealed so far (drives maskedWord). */
  revealedHintIndices: number[];
  // Per-turn ordered draw commands, replayed to late/reconnecting sockets and
  // reset on clearCanvas. drawSegmentCount enforces the per-turn segment cap.
  drawBuffer: DrawData[];
  drawSegmentCount: number;
}

// Storage seam for hot room state. Async so RedisRoomStore is a drop-in swap.
export interface RoomStore {
  create(room: Room): Promise<Room>;
  get(code: string): Promise<Room | undefined>;
  update(room: Room): Promise<Room>;
  delete(code: string): Promise<void>;
  addPlayer(code: string, player: ServerPlayer): Promise<Room | undefined>;
  removePlayer(code: string, playerId: string): Promise<Room | undefined>;
  listPlayers(code: string): Promise<ServerPlayer[]>;
  /** Open, joinable public rooms in LOBBY. */
  listOpenPublicRooms(): Promise<OpenPublicRoom[]>;
  /** Active room count for the metrics endpoint. */
  countRooms(): Promise<number>;
}

export interface OpenPublicRoom {
  code: string;
  playerCount: number;
  maxPlayers: number;
}
