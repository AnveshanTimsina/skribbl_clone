import { randomInt } from 'node:crypto';
import { getWords, type Language } from '@skribbl/shared';

export function pickWords(count: number, language: Language, customWords?: string[] | null): string[] {
  const source = customWords && customWords.length > 0 ? customWords : getWords(language);
  const pool = [...new Set(source)];
  const n = Math.min(count, pool.length);
  // Partial Fisher–Yates: shuffle the first `n` slots using crypto randomness.
  for (let i = 0; i < n; i++) {
    const j = i + randomInt(pool.length - i);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, n);
}
