export const PLAYERS_MIN = 2;
export const PLAYERS_MAX = 12;

export const ROUNDS_DEFAULT = 3;
export const ROUNDS_MIN = 2;
export const ROUNDS_MAX = 10;

export const DRAW_TIME_DEFAULT_S = 80;
export const DRAW_TIME_MIN_S = 30;
export const DRAW_TIME_MAX_S = 180;

export const WORD_SELECT_TIMEOUT_MS = 15_000;
export const WORD_CHOICES = 3;
export const TURN_END_REVEAL_MS = 5_000;
export const GAME_OVER_HOLD_MS = 10_000;

export const ROOM_CODE_LENGTH = 6;
/** No 0/O/1/I/L to avoid visual ambiguity. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;
export const DRAW_FLUSH_MS = 50;
export const DRAW_FLUSH_POINTS = 16;
export const DRAW_BUFFER_CAP = 5_000;
/** Max segments in a single `draw` event (boundary guard vs oversized payloads). */
export const DRAW_BATCH_MAX = 256;

export const RATE_LIMIT_MESSAGES = 5;
export const RATE_LIMIT_WINDOW_MS = 3_000;
export const AUTH_RATE_LIMIT_POINTS = 10;
export const AUTH_RATE_LIMIT_WINDOW_S = 60;
export const AUTH_RATE_LIMIT_BLOCK_S = 60;

export const ACCESS_TOKEN_TTL_S = 15 * 60; // 15 min
export const REFRESH_TOKEN_TTL_S = 30 * 24 * 60 * 60; // 30 days
export const GUEST_TOKEN_TTL_S = 24 * 60 * 60; // 24h

export const RECONNECT_GRACE_MS = 30_000;
export const ABANDONED_ROOM_TTL_MS = 60 * 60 * 1_000; // 1h

export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 20;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

export const MAX_GUESS_POINTS = 300;
export const MIN_GUESS_POINTS = 50;
export const FIRST_GUESS_BONUS = 50;
export const GUESS_BONUS_STEP = 10;

export const LANGUAGES = ['en'] as const;
export const DEFAULT_LANGUAGE = 'en';
export const CUSTOM_WORD_LIST_MIN = 10;
export const CUSTOM_WORD_LIST_MAX = 5_000;
export const CUSTOM_WORD_MIN_LEN = 1;
export const CUSTOM_WORD_MAX_LEN = 32;
export const CLOSE_GUESS_MAX_DISTANCE = 1;

export const HINT_COUNT_DEFAULT = 2;
export const HINT_COUNT_MIN = 0;

export const GAME_PHASES = [
  'LOBBY',
  'WORD_SELECTION',
  'DRAWING',
  'TURN_END',
  'GAME_OVER',
] as const;

export const DRAW_TOOLS = ['pen', 'eraser'] as const;

export const GUESS_FAIL_REASONS = ['drawer', 'alreadyGuessed', 'muted', 'tooLate'] as const;

export const OAUTH_PROVIDERS = ['google', 'discord'] as const;
