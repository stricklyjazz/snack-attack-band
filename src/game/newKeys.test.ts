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
  spaceLearned,
  SPACE,
  SPACE_LESSON,
  PHRASES,
  SENTENCES,
  wordsFrom,
  lessonLabel,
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
          const ok = spaceLearned(step) ? [...learned, SPACE] : learned;
          expect(plan.letters.every((k) => ok.includes(k))).toBe(true);
          // never a space at the start or end of a phrase, or two in a row
          plan.words.forEach((w) => expect(w.trim() === w && !w.includes('  ')).toBe(true));
          expect(plan.wordOf).toHaveLength(plan.letters.length);
          if (plan.kind === 'warmup' || plan.kind === 'mix' || plan.kind === 'challenge') {
            expect(tripled(plan.letters.filter((k) => k !== SPACE))).toBe(false);
          }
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
        expect(plan.letters.every((k) => k === SPACE || stepKeys(step).includes(k))).toBe(true); // the space bar lesson adds spaces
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

describe('space bar, phrases and sentences', () => {
  const stepOfLesson = (n: number) => COURSE.findIndex((s) => s.kind === 'lesson' && s.lesson === n);

  it('no spaces before the space bar lesson', () => {
    COURSE.forEach((step, i) => {
      if (spaceLearned(step)) return;
      for (let song = 0; song < 3; song++) expect(makeStepSong(i, song).letters.includes(SPACE)).toBe(false);
    });
  });

  it('the space bar lesson warm-up has little groups with spaces between', () => {
    for (let n = 0; n < 20; n++) {
      const plan = makeStepSong(stepOfLesson(SPACE_LESSON), 0);
      expect(plan.letters.includes(SPACE)).toBe(true);
      expect(plan.letters[0] === SPACE).toBe(false);
      expect(plan.letters[plan.letters.length - 1] === SPACE).toBe(false);
      expect(plan.letters.join('').includes('  ')).toBe(false);
    }
  });

  it('after the space bar, song 2 and 3 are phrases with spaces', () => {
    for (const lesson of [6, 9, 12, 15]) {
      for (const song of [1, 2]) {
        const plan = makeStepSong(stepOfLesson(lesson), song);
        expect(plan.kind).toBe('phrases');
        expect(plan.letters.includes(SPACE)).toBe(true);
      }
    }
  });

  it('the Sentence stage in the Grand Concert Hall is real sentences', () => {
    const i = COURSE.findIndex((s) => s.kind === 'review' && !!s.sentences);
    expect(COURSE[i].world).toBe('grand_concert_hall');
    for (let song = 0; song < 3; song++) {
      const plan = makeStepSong(i, song);
      expect(plan.kind).toBe('sentences');
      plan.words.forEach((w) => expect(SENTENCES).toContain(w));
    }
  });

  it('phrases and sentences are plain lowercase letters and single spaces', () => {
    for (const p of [...PHRASES, ...SENTENCES]) expect(/^[a-z]+( [a-z]+)+$/.test(p) || /^[a-z]+$/.test(p)).toBe(true);
  });

  it("every lesson's word and phrase songs use that lesson's new letters (each at least twice)", () => {
    for (const l of LESSONS) {
      const i = COURSE.findIndex((s) => s.kind === 'lesson' && s.lesson === l.number);
      for (let run = 0; run < 40; run++) {
        for (const song of [1, 2]) {
          const plan = makeStepSong(i, song);
          if (plan.kind !== 'words' && plan.kind !== 'phrases') continue;
          plan.words.forEach((w) => expect(l.keys.some((k) => w.toUpperCase().includes(k))).toBe(true));
          for (const k of l.keys) expect(plan.letters.filter((x) => x === k).length).toBeGreaterThan(1);
        }
      }
    }
  });

  it('lesson names are their letters, never a row name', () => {
    expect(lessonLabel(LESSONS[8])).toBe('W and O');
    expect(lessonLabel(LESSONS[5])).toBe('E, I and space bar');
    expect(lessonLabel(LESSONS[11])).toBe('C');
  });
});
