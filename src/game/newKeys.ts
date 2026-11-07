/*
 * Snack Attack Band - which keys each lesson teaches, and which finger
 * types every key. Used by the New Keys intro screen (and later the game).
 *
 * Lesson order follows the approved lesson plan:
 * F J, D K, S L, A, G H, E I, R U, T Y, W O, Q P, V M, C, X, Z, B N
 */

export type Zone = 'pinky' | 'ring' | 'middle' | 'pointer';
export type Hand = 'left' | 'right';

export type Finger = { hand: Hand; zone: Zone };

// Which finger presses each key (standard touch-typing).
export const FINGERS: Record<string, Finger> = {
  Q: { hand: 'left', zone: 'pinky' },
  A: { hand: 'left', zone: 'pinky' },
  Z: { hand: 'left', zone: 'pinky' },
  W: { hand: 'left', zone: 'ring' },
  S: { hand: 'left', zone: 'ring' },
  X: { hand: 'left', zone: 'ring' },
  E: { hand: 'left', zone: 'middle' },
  D: { hand: 'left', zone: 'middle' },
  C: { hand: 'left', zone: 'middle' },
  R: { hand: 'left', zone: 'pointer' },
  F: { hand: 'left', zone: 'pointer' },
  V: { hand: 'left', zone: 'pointer' },
  T: { hand: 'left', zone: 'pointer' },
  G: { hand: 'left', zone: 'pointer' },
  B: { hand: 'left', zone: 'pointer' },
  Y: { hand: 'right', zone: 'pointer' },
  H: { hand: 'right', zone: 'pointer' },
  N: { hand: 'right', zone: 'pointer' },
  U: { hand: 'right', zone: 'pointer' },
  J: { hand: 'right', zone: 'pointer' },
  M: { hand: 'right', zone: 'pointer' },
  I: { hand: 'right', zone: 'middle' },
  K: { hand: 'right', zone: 'middle' },
  O: { hand: 'right', zone: 'ring' },
  L: { hand: 'right', zone: 'ring' },
  P: { hand: 'right', zone: 'pinky' },
  ';': { hand: 'right', zone: 'pinky' },
};

export type Lesson = {
  number: number;
  world: string; // world id, matches the World picker
  keys: string[]; // 1 or 2 new letters
  rowName: string; // shown in the small lesson tag
  chipSays: string; // Chip's speech bubble (\n starts a new line)
};

export const LESSONS: Lesson[] = [
  { number: 1, world: 'disco_club', keys: ['F', 'J'], rowName: 'Home keys', chipSays: 'Meet your new\nkeys: F and J!' },
  { number: 2, world: 'disco_club', keys: ['D', 'K'], rowName: 'Home keys', chipSays: 'Meet your new\nkeys: D and K!' },
  { number: 3, world: 'disco_club', keys: ['S', 'L'], rowName: 'Home keys', chipSays: 'Meet your new\nkeys: S and L!' },
  { number: 4, world: 'disco_club', keys: ['A'], rowName: 'Home keys', chipSays: 'Meet your new\nkey: A!' },
  { number: 5, world: 'disco_club', keys: ['G', 'H'], rowName: 'Home keys', chipSays: 'Stretch over\nfor G and H!' },
  { number: 6, world: 'pizza_rock', keys: ['E', 'I'], rowName: 'Top row', chipSays: 'Reach up for\nE and I!' },
  { number: 7, world: 'pizza_rock', keys: ['R', 'U'], rowName: 'Top row', chipSays: 'Reach up for\nR and U!' },
  { number: 8, world: 'pizza_rock', keys: ['T', 'Y'], rowName: 'Top row', chipSays: 'Reach up for\nT and Y!' },
  { number: 9, world: 'ice_cream_disco', keys: ['W', 'O'], rowName: 'Top row', chipSays: 'Reach up for\nW and O!' },
  { number: 10, world: 'ice_cream_disco', keys: ['Q', 'P'], rowName: 'Top row', chipSays: 'Reach up for\nQ and P!' },
  { number: 11, world: 'fruit_reggae', keys: ['V', 'M'], rowName: 'Bottom row', chipSays: 'Reach down for\nV and M!' },
  { number: 12, world: 'fruit_reggae', keys: ['C'], rowName: 'Bottom row', chipSays: 'Reach down for\nC!' },
  { number: 13, world: 'cheese_jazz', keys: ['X'], rowName: 'Bottom row', chipSays: 'Reach down for\nX!' },
  { number: 14, world: 'cheese_jazz', keys: ['Z'], rowName: 'Bottom row', chipSays: 'Reach down for\nZ!' },
  { number: 15, world: 'cheese_jazz', keys: ['B', 'N'], rowName: 'Bottom row', chipSays: 'Reach down for\nB and N!' },
];

// "left pointer finger", "right middle finger", ...
export function fingerName(key: string): string {
  const f = FINGERS[key];
  return f ? `${f.hand} ${f.zone} finger` : '';
}

// Every letter learned up to and including lesson `n`.
export function keysLearnedBy(n: number): string[] {
  return LESSONS.filter((l) => l.number <= n).flatMap((l) => l.keys);
}

/*
 * Make a song: a list of letters to type.
 * - Each new letter of the lesson shows up at least twice.
 * - The rest is mostly new letters, with some earlier letters mixed in.
 * - The same letter never comes 3 times in a row.
 */
export function makeSong(lessonNumber: number, length = 10, random: () => number = Math.random): string[] {
  const lesson = LESSONS.find((l) => l.number === lessonNumber) ?? LESSONS[0];
  const newKeys = lesson.keys;
  const oldKeys = keysLearnedBy(lesson.number - 1);
  const allKeys = [...oldKeys, ...newKeys];
  const pick = (pool: string[]) => pool[Math.floor(random() * pool.length)];

  // How many more times each new letter still has to appear
  const need: Record<string, number> = {};
  for (const k of newKeys) need[k] = 2;

  const song: string[] = [];
  for (let i = 0; i < length; i++) {
    const stillNeeded = newKeys.reduce((sum, k) => sum + need[k], 0);
    const slotsLeft = length - i;

    let pool: string[];
    if (stillNeeded >= slotsLeft) {
      pool = newKeys.filter((k) => need[k] > 0); // must use the new letters now
    } else if (oldKeys.length === 0 || random() < 0.6) {
      pool = newKeys;
    } else {
      pool = oldKeys;
    }

    // Don't allow the same letter 3 times in a row
    const wouldTriple = (k: string) => i >= 2 && song[i - 1] === k && song[i - 2] === k;
    let choices = pool.filter((k) => !wouldTriple(k));
    if (choices.length === 0) choices = allKeys.filter((k) => !wouldTriple(k));

    const k = pick(choices);
    song.push(k);
    if (need[k] > 0) need[k]--;
  }
  return song;
}
