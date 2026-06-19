import { create } from 'zustand';
import type { AuthResponse, AuthUser, GameEnded, PublicGameState, RoomSettings, TurnEnded } from '@skribbl/shared';
import { decodeSub } from '../api';
import { socket } from '../socket';
import { drawBus } from './drawBus';
import { playSound } from '../audio';

export interface ChatLine {
  id: number;
  kind: 'chat' | 'system' | 'correct';
  name?: string;
  text: string;
}
export interface Toast {
  id: number;
  kind: 'join' | 'points';
  text: string;
}

const TOKEN_KEY = 'skribbl_token';
const NAME_KEY = 'skribbl_name';

interface GameState {
  token: string | null; // socket auth token: guest JWT OR (logged-in) access token
  selfId: string | null;
  name: string | null;
  account: AuthUser | null;
  accessToken: string | null;
  connected: boolean;
  currentRoomCode: string | null;
  roomState: PublicGameState | null;
  messages: ChatLine[];
  toasts: Toast[];
  error: string | null;
  notice: string | null; // one-shot message shown on Home after a forced exit

  choices: string[] | null;
  myWord: string | null;
  turnEnd: TurnEnded | null;
  scoreboard: GameEnded['scoreboard'] | null;

  setAuth: (token: string, name: string) => void;
  setSession: (resp: AuthResponse) => void;
  clearSession: () => void;
  setConnected: (connected: boolean) => void;
  setCurrentRoom: (code: string | null) => void;
  setRoomState: (state: PublicGameState) => void;
  setChoices: (choices: string[] | null) => void;
  setMyWord: (word: string | null) => void;
  setTurnEnd: (turnEnd: TurnEnded | null) => void;
  setScoreboard: (scoreboard: GameEnded['scoreboard'] | null) => void;
  mergeSettings: (settings: RoomSettings) => void;
  addChat: (name: string, text: string) => void;
  addCorrect: (text: string) => void;
  addSystem: (text: string) => void;
  addToast: (kind: Toast['kind'], text: string) => void;
  removeToast: (id: number) => void;
  setError: (error: string | null) => void;
  setNotice: (notice: string | null) => void;
  resetRoom: () => void;
}

let nextId = 1;

export const useGameStore = create<GameState>((set) => ({
  token: null,
  selfId: null,
  name: null,
  account: null,
  accessToken: null,
  connected: false,
  currentRoomCode: null,
  roomState: null,
  messages: [],
  toasts: [],
  error: null,
  notice: null,
  choices: null,
  myWord: null,
  turnEnd: null,
  scoreboard: null,

  setAuth: (token, name) => {
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(NAME_KEY, name);
    } catch {
      /* sessionStorage may be unavailable */
    }
    set({ token, name, selfId: decodeSub(token) });
  },
  // Access token kept in memory only; the refresh cookie persists the session.
  setSession: (resp) => {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(NAME_KEY);
    } catch {
      /* */
    }
    set({
      account: resp.user,
      accessToken: resp.accessToken,
      token: resp.accessToken,
      name: resp.user.username,
      selfId: resp.user.id,
    });
  },
  clearSession: () => set({ account: null, accessToken: null, token: null, name: null, selfId: null }),
  setConnected: (connected) => set({ connected }),
  setCurrentRoom: (currentRoomCode) => set({ currentRoomCode }),
  setRoomState: (roomState) =>
    set((s) => {
      const p = roomState.phase;
      return {
        roomState,
        choices: p === 'WORD_SELECTION' ? s.choices : null,
        myWord: p === 'WORD_SELECTION' ? null : s.myWord,
        turnEnd: p === 'WORD_SELECTION' || p === 'DRAWING' ? null : s.turnEnd,
        scoreboard: p === 'WORD_SELECTION' ? null : s.scoreboard,
      };
    }),
  setChoices: (choices) => set({ choices }),
  setMyWord: (myWord) => set({ myWord }),
  setTurnEnd: (turnEnd) => set({ turnEnd }),
  setScoreboard: (scoreboard) => set({ scoreboard }),
  mergeSettings: (settings) =>
    set((s) => (s.roomState ? { roomState: { ...s.roomState, settings } } : {})),
  addChat: (name, text) =>
    set((s) => ({ messages: [...s.messages, { id: nextId++, kind: 'chat', name, text }] })),
  addCorrect: (text) =>
    set((s) => ({ messages: [...s.messages, { id: nextId++, kind: 'correct', text }] })),
  addSystem: (text) =>
    set((s) => ({ messages: [...s.messages, { id: nextId++, kind: 'system', text }] })),
  addToast: (kind, text) => set((s) => ({ toasts: [...s.toasts, { id: nextId++, kind, text }] })),
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setError: (error) => set({ error }),
  setNotice: (notice) => set({ notice }),
  resetRoom: () =>
    set({ roomState: null, messages: [], toasts: [], choices: null, myWord: null, turnEnd: null, scoreboard: null }),
}));

const GUESS_FAIL_TEXT: Record<string, string> = {
  alreadyGuessed: 'You already guessed it!',
  tooLate: 'Too late to guess.',
};

let lastYourTurnKey = '';

let wired = false;
export function initSocketListeners(): void {
  if (wired) return;
  wired = true;
  const store = useGameStore.getState;

  socket.on('connect', () => {
    store().setConnected(true);
    // On reconnect, rejoin the room to restore our seat (matched by token sub).
    const { currentRoomCode } = store();
    if (currentRoomCode) socket.emit('joinRoom', { code: currentRoomCode }, () => {});
  });
  socket.on('disconnect', () => store().setConnected(false));

  socket.on('roomState', (state) => {
    store().setRoomState(state);
    if (state.phase === 'WORD_SELECTION' && state.drawerId === store().selfId) {
      const key = `${state.round}:${state.drawerId}`;
      if (key !== lastYourTurnKey) {
        lastYourTurnKey = key;
        playSound('yourTurn');
      }
    }
  });

  socket.on('playerJoined', ({ player }) => {
    store().addSystem(`${player.name} joined`);
    store().addToast('join', `${player.name} joined`);
  });
  socket.on('playerLeft', ({ playerId }) => {
    const name = store().roomState?.players.find((p) => p.id === playerId)?.name ?? 'A player';
    store().addSystem(`${name} left`);
  });
  socket.on('roomDisbanded', () => {
    store().resetRoom();
    store().setCurrentRoom(null); // stop auto-rejoin to the deleted room
    store().setNotice('The host left, so the room was closed.');
  });

  socket.on('chat', ({ name, text }) => store().addChat(name, text));
  socket.on('errorMsg', ({ message }) => store().setError(message));
  socket.on('settingsChanged', ({ settings }) => store().mergeSettings(settings));

  socket.on('drawData', (cmd) => drawBus.push(cmd));

  socket.on('chooseWord', ({ choices }) => store().setChoices(choices));
  socket.on('wordChosen', ({ word }) => store().setMyWord(word));
  socket.on('guessed', ({ name }) => {
    store().addCorrect(`${name} guessed the word!`);
    playSound('correct');
  });
  socket.on('closeGuess', ({ text }) => store().addSystem(`"${text}" is close!`));
  socket.on('guessFail', ({ reason }) => {
    const t = GUESS_FAIL_TEXT[reason];
    if (t) store().addSystem(t);
  });
  socket.on('turnEnded', (payload) => {
    store().setTurnEnd(payload);
    if (payload.word) store().addSystem(`The word was: ${payload.word}`);
    playSound('turnEnd');
    const mine = payload.deltas.find((d) => d.playerId === store().selfId);
    if (mine && mine.delta > 0) store().addToast('points', `+${mine.delta}`);
  });
  socket.on('gameEnded', ({ scoreboard }) => store().setScoreboard(scoreboard));

  socket.on('achievementUnlocked', ({ name }) => {
    store().addToast('join', `🏆 Achievement unlocked: ${name}`);
    store().addSystem(`🏆 Achievement unlocked: ${name}`);
  });
}

export function storedSession(): { token: string; name: string } | null {
  try {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const name = sessionStorage.getItem(NAME_KEY);
    return token && name ? { token, name } : null;
  } catch {
    return null;
  }
}
