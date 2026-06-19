import { describe, expect, it } from 'vitest';
import { evaluate, type AchievementContext } from './achievements';

const ctx = (over: Partial<AchievementContext['stats']> = {}, game: Partial<AchievementContext['game']> = {}): AchievementContext => ({
  stats: { gamesPlayed: 1, wins: 0, totalPoints: 100, wordsGuessedCorrect: 3, fastestGuessMs: null, avgPlacement: 2, ...over },
  game: { score: 120, placement: 2, wordsGuessed: 2, wordsDrawn: 1, fastestGuessMs: null, ...game },
});

describe('evaluate (data-driven criteria)', () => {
  it('gte on a cumulative stat', () => {
    expect(evaluate({ metric: 'games_played', gte: 1 }, ctx())).toBe(true);
    expect(evaluate({ metric: 'wins', gte: 1 }, ctx({ wins: 0 }))).toBe(false);
    expect(evaluate({ metric: 'wins', gte: 1 }, ctx({ wins: 1 }))).toBe(true);
  });

  it('gte on a per-game metric', () => {
    expect(evaluate({ metric: 'game_score', gte: 300 }, ctx({}, { score: 350 }))).toBe(true);
    expect(evaluate({ metric: 'game_score', gte: 300 }, ctx({}, { score: 120 }))).toBe(false);
  });

  it('lte with a null metric never satisfies', () => {
    expect(evaluate({ metric: 'game_fastest_guess_ms', lte: 5000 }, ctx({}, { fastestGuessMs: null }))).toBe(false);
    expect(evaluate({ metric: 'game_fastest_guess_ms', lte: 5000 }, ctx({}, { fastestGuessMs: 4200 }))).toBe(true);
    expect(evaluate({ metric: 'game_fastest_guess_ms', lte: 5000 }, ctx({}, { fastestGuessMs: 9000 }))).toBe(false);
  });

  it('rejects malformed criteria (unknown metric / no comparator)', () => {
    expect(evaluate({ metric: 'nope', gte: 1 }, ctx())).toBe(false);
    expect(evaluate({ metric: 'wins' }, ctx({ wins: 5 }))).toBe(false);
    expect(evaluate(null, ctx())).toBe(false);
  });
});
