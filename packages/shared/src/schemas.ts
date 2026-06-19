import { z } from 'zod';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DRAW_BATCH_MAX,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  DRAW_TOOLS,
  DRAW_TIME_MAX_S,
  DRAW_TIME_MIN_S,
  GAME_PHASES,
  GUESS_FAIL_REASONS,
  HINT_COUNT_MIN,
  LANGUAGES,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PLAYERS_MAX,
  PLAYERS_MIN,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  ROUNDS_MAX,
  ROUNDS_MIN,
  USERNAME_MAX,
  USERNAME_MIN,
} from './constants.js';

// Types are inferred via z.infer, never hand-written.

const roomCodeRegex = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

export const RoomCodeSchema = z.string().regex(roomCodeRegex, 'invalid room code');
export const DisplayNameSchema = z.string().trim().min(DISPLAY_NAME_MIN).max(DISPLAY_NAME_MAX);
export const GamePhaseSchema = z.enum(GAME_PHASES);
export const LanguageSchema = z.enum(LANGUAGES);
export const DrawToolSchema = z.enum(DRAW_TOOLS);
export const GuessFailReasonSchema = z.enum(GUESS_FAIL_REASONS);

export type RoomCode = z.infer<typeof RoomCodeSchema>;
export type GamePhase = z.infer<typeof GamePhaseSchema>;
export type Language = z.infer<typeof LanguageSchema>;
export type DrawTool = z.infer<typeof DrawToolSchema>;
export type GuessFailReason = z.infer<typeof GuessFailReasonSchema>;

/** Coordinates live in logical canvas space (fixed 800×600). */
export const PointSchema = z.object({
  x: z.number().min(0).max(CANVAS_WIDTH),
  y: z.number().min(0).max(CANVAS_HEIGHT),
});

export const DrawSegmentSchema = z.object({
  from: PointSchema,
  to: PointSchema,
  color: z.string(),
  width: z.number().positive(),
  tool: DrawToolSchema,
});

/** Flood-fill is a single command, not a stream of segments. */
export const FillCommandSchema = z.object({
  fill: z.literal(true),
  x: z.number().min(0).max(CANVAS_WIDTH),
  y: z.number().min(0).max(CANVAS_HEIGHT),
  color: z.string(),
});

export type Point = z.infer<typeof PointSchema>;
export type DrawSegment = z.infer<typeof DrawSegmentSchema>;
export type FillCommand = z.infer<typeof FillCommandSchema>;

export const RoomSettingsSchema = z.object({
  rounds: z.number().int().min(ROUNDS_MIN).max(ROUNDS_MAX),
  drawTimeS: z.number().int().min(DRAW_TIME_MIN_S).max(DRAW_TIME_MAX_S),
  maxPlayers: z.number().int().min(PLAYERS_MIN).max(PLAYERS_MAX),
  language: LanguageSchema,
  hintCount: z.number().int().min(HINT_COUNT_MIN),
  isPublic: z.boolean(),
  customWords: z.array(z.string()).nullable(),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

export const PublicPlayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  isHost: z.boolean(),
  isGuest: z.boolean(),
  score: z.number().int(),
  hasGuessed: z.boolean(),
  connected: z.boolean(),
});
export type PublicPlayer = z.infer<typeof PublicPlayerSchema>;

// PublicGameState (broadcast, masked word) and DrawerPrivateState (drawer-only,
// real word) deliberately share no required field, so neither is assignable to
// the other.
export const PublicGameStateSchema = z
  .object({
    roomCode: RoomCodeSchema,
    phase: GamePhaseSchema,
    hostId: z.string(),
    settings: RoomSettingsSchema,
    players: z.array(PublicPlayerSchema),
    round: z.number().int(),
    totalRounds: z.number().int(),
    drawerId: z.string().nullable(),
    /** Underscores for hidden letters; spaces/hyphens/revealed hints shown. */
    maskedWord: z.string(),
    wordLength: z.number().int(),
    /** Unix ms deadline of the current phase, or null if untimed. */
    endsAt: z.number().int().nullable(),
  })
  .strict();

export const DrawerPrivateStateSchema = z
  .object({
    /** The secret word. Exists ONLY in this shape; never in PublicGameState. */
    word: z.string(),
  })
  .strict();

export type PublicGameState = z.infer<typeof PublicGameStateSchema>;
export type DrawerPrivateState = z.infer<typeof DrawerPrivateStateSchema>;

export const PingSchema = z.object({ t: z.number() });
export const PongSchema = z.object({ t: z.number(), serverTime: z.number() });
export type Ping = z.infer<typeof PingSchema>;
export type Pong = z.infer<typeof PongSchema>;

export const GuestAuthRequestSchema = z.object({ name: DisplayNameSchema });
export const GuestAuthResponseSchema = z.object({ token: z.string() });
export type GuestAuthRequest = z.infer<typeof GuestAuthRequestSchema>;
export type GuestAuthResponse = z.infer<typeof GuestAuthResponseSchema>;

export const RegisterRequestSchema = z.object({
  username: z.string().trim().min(USERNAME_MIN).max(USERNAME_MAX),
  email: z.string().email().max(255),
  password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
});
export const LoginRequestSchema = z.object({
  usernameOrEmail: z.string().min(1).max(255),
  password: z.string().min(1).max(PASSWORD_MAX),
});
export const AuthUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  isGuest: z.boolean(),
});
/** Access token returned in the body; refresh token is an httpOnly cookie. */
export const AuthResponseSchema = z.object({ accessToken: z.string(), user: AuthUserSchema });

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type AuthUser = z.infer<typeof AuthUserSchema>;
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const PlayerStatsSchema = z.object({
  gamesPlayed: z.number().int(),
  wins: z.number().int(),
  totalPoints: z.number().int(),
  wordsGuessedCorrect: z.number().int(),
  fastestGuessMs: z.number().int().nullable(),
  avgPlacement: z.number().nullable(),
});
export const MatchHistoryEntrySchema = z.object({
  gameId: z.string(),
  endedAt: z.string().nullable(),
  finalScore: z.number().int(),
  placement: z.number().int(),
  numRounds: z.number().int(),
});
export const MatchHistorySchema = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  entries: z.array(MatchHistoryEntrySchema),
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;
export type MatchHistoryEntry = z.infer<typeof MatchHistoryEntrySchema>;
export type MatchHistory = z.infer<typeof MatchHistorySchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int(),
  userId: z.string(),
  username: z.string(),
  points: z.number().int(),
});
export const LeaderboardSchema = z.object({
  type: z.enum(['alltime', 'weekly']),
  entries: z.array(LeaderboardEntrySchema),
});
export const AchievementDtoSchema = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string(),
  unlockedAt: z.string().nullable(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;
export type Leaderboard = z.infer<typeof LeaderboardSchema>;
export type AchievementDto = z.infer<typeof AchievementDtoSchema>;

export const PublicRoomSchema = z.object({
  code: RoomCodeSchema,
  playerCount: z.number().int(),
  maxPlayers: z.number().int(),
});
export const PublicRoomsSchema = z.object({ rooms: z.array(PublicRoomSchema) });
export type PublicRoom = z.infer<typeof PublicRoomSchema>;

// Client -> Server payloads
export const CreateRoomInputSchema = z.object({}).strict();
export const JoinRoomInputSchema = z.object({ code: RoomCodeSchema }).strict();
export const LeaveRoomInputSchema = z.object({}).strict();
export const StartGameInputSchema = z.object({}).strict();
export const SelectWordInputSchema = z.object({ word: z.string() }).strict();
// A `draw` event carries either a batch of segments or a single fill command;
// the server discriminates by `Array.isArray`.
export const DrawInputSchema = z.union([
  z.array(DrawSegmentSchema).min(1).max(DRAW_BATCH_MAX),
  FillCommandSchema,
]);
export const ClearCanvasInputSchema = z.object({}).strict();
export const GuessInputSchema = z.object({ text: z.string().min(1).max(100) }).strict();
export const ChatMessageInputSchema = z.object({ text: z.string().min(1).max(200) }).strict();
export const ChangeSettingsInputSchema = RoomSettingsSchema.partial();
export const ReauthInputSchema = z.object({ token: z.string() }).strict();

export type CreateRoomInput = z.infer<typeof CreateRoomInputSchema>;
export type JoinRoomInput = z.infer<typeof JoinRoomInputSchema>;
export type LeaveRoomInput = z.infer<typeof LeaveRoomInputSchema>;
export type StartGameInput = z.infer<typeof StartGameInputSchema>;
export type SelectWordInput = z.infer<typeof SelectWordInputSchema>;
export type DrawInput = z.infer<typeof DrawInputSchema>;
export type ClearCanvasInput = z.infer<typeof ClearCanvasInputSchema>;
export type GuessInput = z.infer<typeof GuessInputSchema>;
export type ChatMessageInput = z.infer<typeof ChatMessageInputSchema>;
export type ChangeSettingsInput = z.infer<typeof ChangeSettingsInputSchema>;
export type ReauthInput = z.infer<typeof ReauthInputSchema>;

export const ErrorResultSchema = z.object({ ok: z.literal(false), error: z.string() });
export const CreateRoomResultSchema = z.union([
  z.object({ ok: z.literal(true), code: RoomCodeSchema }),
  ErrorResultSchema,
]);
export const JoinRoomResultSchema = z.union([
  z.object({ ok: z.literal(true) }),
  ErrorResultSchema,
]);
export type CreateRoomResult = z.infer<typeof CreateRoomResultSchema>;
export type JoinRoomResult = z.infer<typeof JoinRoomResultSchema>;

// Server -> Client payloads
export const RoomStateSchema = PublicGameStateSchema;
export const PlayerJoinedSchema = z.object({ player: PublicPlayerSchema });
export const PlayerLeftSchema = z.object({ playerId: z.string() });
export const GameStartedSchema = z.object({ state: PublicGameStateSchema });
export const GameEndedSchema = z.object({
  scoreboard: z.array(z.object({ playerId: z.string(), name: z.string(), score: z.number().int() })),
});
/** Drawer-only: the 3 word choices. */
export const ChooseWordSchema = z.object({ choices: z.array(z.string()).length(3) });
/** Drawer-only secret word; also sent privately to a guesser on a correct guess. */
export const WordChosenSchema = DrawerPrivateStateSchema;
export const DrawDataSchema = z.union([
  z.object({ segments: z.array(DrawSegmentSchema) }),
  z.object({ fill: FillCommandSchema }),
  z.object({ clear: z.literal(true) }),
]);
export const GuessedSchema = z.object({ playerId: z.string(), name: z.string() });
export const GuessFailSchema = z.object({ reason: GuessFailReasonSchema });
/** Private to the sender only. */
export const CloseGuessSchema = z.object({ text: z.string() });
export const TurnEndedSchema = z.object({
  word: z.string(),
  deltas: z.array(z.object({ playerId: z.string(), delta: z.number().int() })),
});
export const SettingsChangedSchema = z.object({ settings: RoomSettingsSchema });
export const AchievementUnlockedSchema = z.object({ key: z.string(), name: z.string() });
export const ErrorMsgSchema = z.object({ code: z.string(), message: z.string() });
/** Room closed for everyone (e.g. host left with only one player remaining). */
export const RoomDisbandedSchema = z.object({ reason: z.enum(['hostLeft']) });
/** Broadcast chat line (also used for wrong-but-genuine guesses). */
export const ChatBroadcastSchema = z.object({
  playerId: z.string(),
  name: z.string(),
  text: z.string(),
});

export type RoomState = z.infer<typeof RoomStateSchema>;
export type PlayerJoined = z.infer<typeof PlayerJoinedSchema>;
export type PlayerLeft = z.infer<typeof PlayerLeftSchema>;
export type GameStarted = z.infer<typeof GameStartedSchema>;
export type GameEnded = z.infer<typeof GameEndedSchema>;
export type ChooseWord = z.infer<typeof ChooseWordSchema>;
export type WordChosen = z.infer<typeof WordChosenSchema>;
export type DrawData = z.infer<typeof DrawDataSchema>;
export type Guessed = z.infer<typeof GuessedSchema>;
export type GuessFail = z.infer<typeof GuessFailSchema>;
export type CloseGuess = z.infer<typeof CloseGuessSchema>;
export type TurnEnded = z.infer<typeof TurnEndedSchema>;
export type SettingsChanged = z.infer<typeof SettingsChangedSchema>;
export type AchievementUnlocked = z.infer<typeof AchievementUnlockedSchema>;
export type ErrorMsg = z.infer<typeof ErrorMsgSchema>;
export type RoomDisbanded = z.infer<typeof RoomDisbandedSchema>;
export type ChatBroadcast = z.infer<typeof ChatBroadcastSchema>;
