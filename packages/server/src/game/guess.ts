import { CLOSE_GUESS_MAX_DISTANCE } from '@skribbl/shared';

// Normalize for comparison: lowercase, trim, collapse internal whitespace.
export function normalize(text: string): string {
  return text.toLowerCase().trim().replace(/\s+/g, ' ');
}

// Levenshtein edit distance, used for the close-guess threshold.
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

export function isExactGuess(guess: string, word: string): boolean {
  return normalize(guess) === normalize(word);
}

// Close but not exact: edit distance within the threshold.
export function isCloseGuess(guess: string, word: string): boolean {
  const g = normalize(guess);
  const w = normalize(word);
  if (g === w) return false;
  return levenshtein(g, w) <= CLOSE_GUESS_MAX_DISTANCE;
}

// Mask every letter as '_', leaving spaces, hyphens, and revealed hints visible.
export function maskWord(word: string, revealedIndices: number[] = []): string {
  const revealed = new Set(revealedIndices);
  return [...word]
    .map((ch, i) => (ch === ' ' || ch === '-' || revealed.has(i) ? ch : '_'))
    .join('');
}
