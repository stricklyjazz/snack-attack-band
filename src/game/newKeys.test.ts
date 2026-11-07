import { describe, expect, it } from 'vitest';
import { LESSONS, fingerName, keysLearnedBy, makeSong } from './newKeys';

describe('newKeys', () => {
  it('teaches all 26 letters exactly once', () => {
    const all = LESSONS.flatMap((l) => l.keys).sort().join('');
    expect(all).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  });

  it('names the right finger', () => {
    expect(fingerName('F')).toBe('left pointer finger');
    expect(fingerName('I')).toBe('right middle finger');
  });

  it('lesson 1 songs only use F and J', () => {
    for (let n = 0; n < 50; n++) {
      const song = makeSong(1);
      expect(song).toHaveLength(10);
      expect(song.every((k) => k === 'F' || k === 'J')).toBe(true);
    }
  });

  it('songs only use letters already learned, and include the new ones', () => {
    for (const lesson of LESSONS) {
      const learned = keysLearnedBy(lesson.number);
      for (let n = 0; n < 20; n++) {
        const song = makeSong(lesson.number);
        expect(song.every((k) => learned.includes(k))).toBe(true);
        for (const k of lesson.keys) expect(song.filter((s) => s === k).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('never repeats a letter 3 times in a row', () => {
    for (const lesson of LESSONS) {
      for (let n = 0; n < 20; n++) {
        const song = makeSong(lesson.number);
        const tripled = song.some((k, i) => i >= 2 && song[i - 1] === k && song[i - 2] === k);
        expect(tripled).toBe(false);
      }
    }
  });
});
