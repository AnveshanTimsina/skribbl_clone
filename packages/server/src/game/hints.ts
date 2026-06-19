// Hint positions are seeded by (roomCode+round+turnIndex) so every instance and
// the masked broadcast agree on the same reveal.

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  const rng = mulberry32(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function computeHintPositions(word: string, hintCount: number, seedStr: string): number[] {
  const letters: number[] = [];
  for (let i = 0; i < word.length; i++) {
    const c = word[i];
    if (c !== ' ' && c !== '-') letters.push(i);
  }
  const maxReveal = Math.max(0, letters.length - 1); // strictly below word length
  const count = Math.min(Math.max(0, Math.floor(hintCount)), maxReveal);
  if (count <= 0) return [];
  return seededShuffle(letters, hashSeed(seedStr)).slice(0, count);
}
