import { describe, expect, it } from 'vitest';
import { computeHintPositions } from './hints';

describe('computeHintPositions', () => {
  it('reveals at most hintCount letters', () => {
    const pos = computeHintPositions('elephant', 3, 'r:1:0');
    expect(pos.length).toBe(3);
  });

  it('never reveals the entire word (caps strictly below letter count)', () => {
    const pos = computeHintPositions('cat', 99, 'r:1:0');
    expect(pos.length).toBe(2); // 3 letters -> at most 2 revealed
    expect(pos.length).toBeLessThan('cat'.length);
  });

  it('is deterministic for the same seed and varies by seed', () => {
    const a = computeHintPositions('elephant', 3, 'ROOM:1:0');
    const b = computeHintPositions('elephant', 3, 'ROOM:1:0');
    const c = computeHintPositions('elephant', 3, 'ROOM:2:1');
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('only targets letter indices (skips spaces and hyphens)', () => {
    const word = 'ice cream';
    const pos = computeHintPositions(word, 4, 's:1:0');
    for (const i of pos) expect(word[i]).not.toBe(' ');
  });

  it('returns nothing for a single-letter word (cannot reveal without exposing all)', () => {
    expect(computeHintPositions('a', 2, 's:1:0')).toEqual([]);
  });
});
