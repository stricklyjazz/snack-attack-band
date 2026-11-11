import { COURSE, lessonByNumber } from './newKeys';
import { isStepDone, type SaveData } from './save';

/*
 * Snack Attack Band - the 26 Snackimals (one food animal per letter).
 *
 * A letter's Snackimal is earned when the lesson that teaches that letter is
 * finished (all 3 songs). So F and J come after Lesson 1, D and K after
 * Lesson 2, and so on. Earned Snackimals are worked out from the save, so
 * older saves get theirs automatically.
 * The player can give each one a nickname (letters and spaces, up to 10).
 */

export type Snackimal = {
  letter: string;
  name: string;
  file: string; // file name in public/snackimals (without .png)
};

const NAMES: Record<string, string> = {
  A: 'Avocado Alligator',
  B: 'Bagel Bear',
  C: 'Chocolate Chip Chimpanzee',
  D: 'Dumpling Dolphin',
  E: 'Eggplant Elephant',
  F: 'French Fry Fox',
  G: 'Grape Giraffe',
  H: 'Hamburger Hippo',
  I: 'Ice Pop Iguana',
  J: 'Jelly Bean Jaguar',
  K: 'Kiwi Kangaroo',
  L: 'Lemon Lion',
  M: 'Muffin Moose',
  N: 'Noodle Narwhal',
  O: 'Orange Octopus',
  P: 'Popcorn Penguin',
  Q: 'Quesadilla Quail',
  R: 'Raspberry Rabbit',
  S: 'Sprinkle Sloth',
  T: 'Toast Tiger',
  U: 'Ube Unicorn',
  V: 'Vanilla Velociraptor',
  W: 'Watermelon Walrus',
  X: 'X-ray Fish',
  Y: 'Yogurt Yak',
  Z: 'Zucchini Zebra',
};

/** All 26, A to Z. File names look like F_french_fry_fox. */
export const SNACKIMALS: Snackimal[] = Object.entries(NAMES).map(([letter, name]) => ({
  letter,
  name,
  file: `${letter}_${name.toLowerCase().replace(/-/g, '_').replace(/ /g, '_')}`,
}));

export function snackimalOf(letter: string): Snackimal | undefined {
  return SNACKIMALS.find((s) => s.letter === letter.toUpperCase());
}

/** Letters whose Snackimal is earned, in the order they were learned. */
export function earnedLetters(save: SaveData): string[] {
  const out: string[] = [];
  COURSE.forEach((step, i) => {
    if (step.kind === 'lesson' && isStepDone(save, i)) out.push(...lessonByNumber(step.lesson).keys);
  });
  return out;
}

/** Letters earned in `after` that weren't earned in `before`. */
export function newlyEarned(before: SaveData, after: SaveData): string[] {
  const had = new Set(earnedLetters(before));
  return earnedLetters(after).filter((l) => !had.has(l));
}

export const NAME_MAX = 10;

/**
 * Tidy a typed name: letters and spaces only, no double spaces, each word
 * starts with a capital letter, at most 10 characters.
 */
export function cleanName(raw: string): string {
  const letters = raw.replace(/[^a-zA-Z ]/g, '').replace(/ +/g, ' ').trimStart();
  const capped = letters.replace(/(^|\s)([a-z])/g, (_, sp: string, c: string) => sp + c.toUpperCase());
  return capped.slice(0, NAME_MAX);
}

/** The nickname the player gave this Snackimal (or undefined). */
export function nicknameOf(save: SaveData, letter: string): string | undefined {
  return (save.nicknames ?? {})[letter.toUpperCase()];
}

/** Give a Snackimal a nickname (an empty name removes it). Returns a NEW save. */
export function setNickname(save: SaveData, letter: string, name: string): SaveData {
  const clean = cleanName(name).trim();
  const nicknames = { ...(save.nicknames ?? {}) };
  if (clean) nicknames[letter.toUpperCase()] = clean;
  else delete nicknames[letter.toUpperCase()];
  return { ...save, nicknames };
}
