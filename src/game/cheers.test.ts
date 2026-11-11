import { describe, expect, it } from 'vitest';
import { CHEERS, pickCheer } from './cheers';

describe('cheers', () => {
  it('always picks one of the cheer words', () => {
    for (let i = 0; i < 50; i++) expect(CHEERS).toContain(pickCheer());
  });

  it('never repeats the last word', () => {
    let last: string | undefined;
    for (let i = 0; i < 100; i++) {
      const w = pickCheer(last);
      expect(w === last).toBe(false);
      last = w;
    }
  });

  it('can pick every word', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) seen.add(pickCheer());
    expect(seen.size).toBe(CHEERS.length);
  });
});
