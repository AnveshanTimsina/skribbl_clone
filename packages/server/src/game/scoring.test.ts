import { describe, expect, it } from 'vitest';
import { computeDrawerScore, computeGuesserScore } from './scoring';

describe('computeGuesserScore', () => {
  it('awards more points for guessing with more time remaining', () => {
    const fast = computeGuesserScore({ timeRemainingMs: 80_000, drawTimeS: 80, rank: 0 });
    const slow = computeGuesserScore({ timeRemainingMs: 4_000, drawTimeS: 80, rank: 0 });
    expect(fast.score).toBeGreaterThan(slow.score);
  });

  it('gives the full base (300) at full time and the floor (50) at zero time', () => {
    expect(computeGuesserScore({ timeRemainingMs: 80_000, drawTimeS: 80, rank: 0 }).base).toBe(300);
    expect(computeGuesserScore({ timeRemainingMs: 0, drawTimeS: 80, rank: 0 }).base).toBe(50);
  });

  it('decays the order bonus by 10 per earlier guesser (floor 0)', () => {
    const at = (rank: number) => computeGuesserScore({ timeRemainingMs: 0, drawTimeS: 80, rank });
    expect(at(0).score).toBe(50 + 50); // base 50 + first bonus 50
    expect(at(1).score).toBe(50 + 40);
    expect(at(5).score).toBe(50 + 0); // bonus floored at 0
    expect(at(10).score).toBe(50 + 0);
  });

  it('clamps overshoot time to the full base', () => {
    expect(computeGuesserScore({ timeRemainingMs: 999_999, drawTimeS: 80, rank: 0 }).base).toBe(300);
  });
});

describe('computeDrawerScore', () => {
  it('is zero when nobody guessed', () => {
    expect(computeDrawerScore({ guesserBases: [], nonDrawerCount: 4 })).toBe(0);
  });

  it('rewards the drawer more as more players guess', () => {
    const few = computeDrawerScore({ guesserBases: [200], nonDrawerCount: 3 });
    const many = computeDrawerScore({ guesserBases: [200, 200, 200], nonDrawerCount: 3 });
    expect(many).toBeGreaterThan(few);
  });

  it('averages guesser base over the non-drawer count', () => {
    expect(computeDrawerScore({ guesserBases: [300, 300], nonDrawerCount: 3 })).toBe(200);
  });

  it('is zero with a non-positive denominator', () => {
    expect(computeDrawerScore({ guesserBases: [100], nonDrawerCount: 0 })).toBe(0);
  });
});
