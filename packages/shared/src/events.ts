import type {
  AchievementUnlocked,
  ChangeSettingsInput,
  ChatBroadcast,
  ChatMessageInput,
  ChooseWord,
  ClearCanvasInput,
  CloseGuess,
  CreateRoomInput,
  CreateRoomResult,
  DrawData,
  DrawInput,
  ErrorMsg,
  GameEnded,
  GameStarted,
  Guessed,
  GuessFail,
  GuessInput,
  JoinRoomInput,
  JoinRoomResult,
  LeaveRoomInput,
  Ping,
  PlayerJoined,
  PlayerLeft,
  Pong,
  ReauthInput,
  RoomDisbanded,
  RoomState,
  SelectWordInput,
  SettingsChanged,
  StartGameInput,
  TurnEnded,
  WordChosen,
} from './schemas.js';

export const CLIENT_TO_SERVER_EVENTS = [
  'createRoom',
  'joinRoom',
  'leaveRoom',
  'startGame',
  'selectWord',
  'draw',
  'clearCanvas',
  'guess',
  'chatMessage',
  'changeSettings',
  'reauth',
  'ping',
] as const;

export const SERVER_TO_CLIENT_EVENTS = [
  'roomState',
  'playerJoined',
  'playerLeft',
  'roomDisbanded',
  'gameStarted',
  'gameEnded',
  'chooseWord',
  'wordChosen',
  'drawData',
  'guessed',
  'guessFail',
  'closeGuess',
  'turnEnded',
  'settingsChanged',
  'achievementUnlocked',
  'errorMsg',
  'chat',
  'pong',
] as const;

export type ClientToServerEventName = (typeof CLIENT_TO_SERVER_EVENTS)[number];
export type ServerToClientEventName = (typeof SERVER_TO_CLIENT_EVENTS)[number];

export interface ClientToServerEvents {
  ping: (payload: Ping) => void;
  createRoom: (payload: CreateRoomInput, ack: (result: CreateRoomResult) => void) => void;
  joinRoom: (payload: JoinRoomInput, ack: (result: JoinRoomResult) => void) => void;
  leaveRoom: (payload: LeaveRoomInput, ack: () => void) => void;
  startGame: (payload: StartGameInput) => void;
  selectWord: (payload: SelectWordInput) => void;
  draw: (payload: DrawInput) => void;
  clearCanvas: (payload: ClearCanvasInput) => void;
  guess: (payload: GuessInput) => void;
  chatMessage: (payload: ChatMessageInput) => void;
  changeSettings: (payload: ChangeSettingsInput) => void;
  reauth: (payload: ReauthInput) => void;
}

export interface ServerToClientEvents {
  pong: (payload: Pong) => void;
  roomState: (payload: RoomState) => void;
  playerJoined: (payload: PlayerJoined) => void;
  playerLeft: (payload: PlayerLeft) => void;
  roomDisbanded: (payload: RoomDisbanded) => void;
  gameStarted: (payload: GameStarted) => void;
  gameEnded: (payload: GameEnded) => void;
  chooseWord: (payload: ChooseWord) => void;
  wordChosen: (payload: WordChosen) => void;
  drawData: (payload: DrawData) => void;
  guessed: (payload: Guessed) => void;
  guessFail: (payload: GuessFail) => void;
  closeGuess: (payload: CloseGuess) => void;
  turnEnded: (payload: TurnEnded) => void;
  settingsChanged: (payload: SettingsChanged) => void;
  achievementUnlocked: (payload: AchievementUnlocked) => void;
  errorMsg: (payload: ErrorMsg) => void;
  chat: (payload: ChatBroadcast) => void;
}

export type InterServerEvents = Record<string, never>;

/** Per-socket server-side context (never transmitted). */
export interface SocketData {
  user: {
    id: string;
    isGuest: boolean;
    name: string;
  };
  roomCode?: string;
}
