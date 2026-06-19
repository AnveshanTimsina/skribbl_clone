import { describe, expect, it } from 'vitest';
import { isCloseGuess, isExactGuess, levenshtein, maskWord, normalize } from './guess';

describe('normalize', () => {
  it('lowercases, trims, and collapses internal whitespace', () => {
    expect(normalize('  Hello   World ')).toBe('hello world');
    expect(normalize('CAT')).toBe('cat');
  });
});

describe('levenshtein', () => {
  it('computes edit distance', () => {
    expect(levenshtein('cat', 'cat')).toBe(0);
    expect(levenshtein('cat', 'bat')).toBe(1);
    expect(levenshtein('apple', 'aple')).toBe(1);
    expect(levenshtein('cat', 'dog')).toBe(3);
  });
});

describe('isExactGuess', () => {
  it('matches ignoring case and surrounding/extra whitespace', () => {
    expect(isExactGuess('  ICE  Cream ', 'ice cream')).toBe(true);
    expect(isExactGuess('cat', 'dog')).toBe(false);
  });
});

describe('isCloseGuess', () => {
  it('is true within edit distance 1 but not for an exact match', () => {
    expect(isCloseGuess('aple', 'apple')).toBe(true);
    expect(isCloseGuess('cat', 'cat')).toBe(false); // exact -> not "close"
    expect(isCloseGuess('xyz', 'apple')).toBe(false); // far
  });
});

describe('maskWord', () => {
  it('masks letters but reveals spaces and hyphens', () => {
    expect(maskWord('cat')).toBe('___');
    expect(maskWord('ice cream')).toBe('___ _____');
    expect(maskWord('t-rex')).toBe('_-___');
  });
});
