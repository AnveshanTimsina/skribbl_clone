import { describe, expect, it } from 'vitest';
import { censor, isProfane } from './profanity.js';

describe('profanity (SPEC Phase 8.2)', () => {
  it('flags profane text and passes clean text', () => {
    expect(isProfane('you are an ass')).toBe(true);
    expect(isProfane('a happy little tree')).toBe(false);
  });

  it('leaves clean chat untouched', () => {
    const clean = 'is it a house?';
    expect(censor(clean)).toBe(clean);
  });

  it('masks profanity in chat without dropping the message', () => {
    const out = censor('you ass');
    expect(out).not.toContain('ass');
    expect(out.startsWith('you ')).toBe(true);
    expect(out.length).toBe('you ass'.length);
  });
});
