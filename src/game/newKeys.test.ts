import { describe, expect, it } from 'vitest';
import {
  COURSE,
  LESSONS,
  fingerName,
  firstStepOfWorld,
  keysLearnedBy,
  makeSong,
  makeStepSong,
  stepKeys,
  stepLearned,
  wordsFrom,
} from './newKeys';

const tripled = (s: string[]) => s.some((k, i) => i >= 2 && s[i - 1] === k && s[i - 2] === k);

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

  it('never repeats a letter 3 times in a row (lesson songs)', () => {
    for (const lesson of LESSONS) {
      for (let n = 0; n < 20; n++) expect(tripled(makeSong(lesson.number))).toBe(false);
    }
  });
});

describe('course', () => {
  it('has every lesson once, in order', () => {
    const lessons = COURSE.flatMap((s) => (s.kind === 'lesson' ? [s.lesson] : []));
    expect(lessons).toEqual(LESSONS.map((l) => l.number));
  });

  it('Disco Club is F J, D K, S L, review, A, G H, home row review', () => {
    const disco = COURSE.filter((s) => s.world === 'disco_club');
    expect(disco.map((s) => (s.kind === 'lesson' ? `L${s.lesson}` : 'R'))).toEqual([
      'L1', 'L2', 'L3', 'R', 'L4', 'L5', 'R',
    ]);
    expect(firstStepOfWorld('disco_club')).toBe(0);
  });

  it('every world ends with a review lesson', () => {
    const worlds = [...new Set(COURSE.map((s) => s.world))];
    for (const w of worlds) {
      const steps = COURSE.filter((s) => s.world === w);
      expect(steps[steps.length - 1].kind).toBe('review');
    }
  });

  it('every song only uses letters already learned, and is at least 10 letters', () => {
    COURSE.forEach((step, i) => {
      const learned = stepLearned(step);
      for (let song = 0; song < 3; song++) {
        for (let n = 0; n < 30; n++) {
          const plan = makeStepSong(i, song);
          expect(plan.letters.length).toBeGreaterThanOrEqual(10);
          expect(plan.letters.every((k) => learned.includes(k))).toBe(true);
          expect(plan.wordOf).toHaveLength(plan.letters.length);
          if (plan.kind !== 'words') expect(tripled(plan.letters)).toBe(false);
        }
      }
    });
  });

  it('warm-ups for 2-letter lessons use only the new letters', () => {
    COURSE.forEach((step, i) => {
      if (step.kind !== 'lesson' || stepKeys(step).length < 2) return;
      for (let n = 0; n < 30; n++) {
        const plan = makeStepSong(i, 0);
        expect(plan.kind).toBe('warmup');
        expect(plan.letters.every((k) => stepKeys(step).includes(k))).toBe(true);
      }
    });
  });

  it('word songs start once A is learned, and use the new letters', () => {
    expect(wordsFrom(keysLearnedBy(3))).toHaveLength(0); // no vowels yet
    expect(makeStepSong(4, 2).kind).toBe('words'); // lesson 4 (A)
    COURSE.forEach((step, i) => {
      const plan = makeStepSong(i, 2);
      if (plan.kind !== 'words' || step.kind !== 'lesson') return;
      const focus = stepKeys(step);
      expect(plan.letters.some((k) => focus.includes(k))).toBe(true);
    });
  });
});
