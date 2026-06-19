import {
  FIRST_GUESS_BONUS,
  GUESS_BONUS_STEP,
  MAX_GUESS_POINTS,
  MIN_GUESS_POINTS,
} from '@skribbl/shared';

export interface GuesserScore {
  score: number;
  /** Time-only component, feeds the drawer's reward (excludes order bonus). */
  base: number;
}

// Time-based base (clamped 50..300) plus a decaying earlier-guess order bonus.
export function computeGuesserScore(params: {
  timeRemainingMs: number;
  drawTimeS: number;
  rank: number; // 0-based order among this turn's correct guessers
}): GuesserScore {
  const total = params.drawTimeS * 1000;
  const timeFrac = total > 0 ? Math.max(0, Math.min(1, params.timeRemainingMs / total)) : 0;
  const base = MIN_GUESS_POINTS + Math.round((MAX_GUESS_POINTS - MIN_GUESS_POINTS) * timeFrac);
  const orderBonus = Math.max(0, FIRST_GUESS_BONUS - params.rank * GUESS_BONUS_STEP);
  return { score: base + orderBonus, base };
}

// Average guesser base scaled by non-drawer count; zero guessers -> zero.
export function computeDrawerScore(params: {
  guesserBases: number[];
  nonDrawerCount: number;
}): number {
  if (params.guesserBases.length === 0 || params.nonDrawerCount <= 0) return 0;
  const sum = params.guesserBases.reduce((a, b) => a + b, 0);
  return Math.round(sum / params.nonDrawerCount);
}
