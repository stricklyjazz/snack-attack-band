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
 * Make a random run of letters.
 * - Each "must" letter shows up at least `minEach` times.
 * - Otherwise `mainShare` of the letters come from `main`, the rest from `extra`.
 * - The same letter never comes 3 times in a row.
 */
function makeLetters(
  main: string[],
  extra: string[],
  length: number,
  random: () => number,
  mainShare = 0.6,
  minEach = 2,
): string[] {
  const all = [...new Set([...extra, ...main])];
  const pick = (pool: string[]) => pool[Math.floor(random() * pool.length)];
  const need: Record<string, number> = {};
  for (const k of main) need[k] = minEach;

  const song: string[] = [];
  for (let i = 0; i < length; i++) {
    const stillNeeded = main.reduce((sum, k) => sum + need[k], 0);
    const slotsLeft = length - i;
    let pool: string[];
    if (stillNeeded >= slotsLeft) pool = main.filter((k) => need[k] > 0);
    else if (extra.length === 0 || random() < mainShare) pool = main;
    else pool = extra;

    const wouldTriple = (k: string) => i >= 2 && song[i - 1] === k && song[i - 2] === k;
    let choices = pool.filter((k) => !wouldTriple(k));
    if (choices.length === 0) choices = all.filter((k) => !wouldTriple(k));

    const k = pick(choices);
    song.push(k);
    if (need[k] > 0) need[k]--;
  }
  return song;
}

/* One song for a lesson: mostly its new letters, some earlier ones mixed in. */
export function makeSong(lessonNumber: number, length = 10, random: () => number = Math.random): string[] {
  const lesson = LESSONS.find((l) => l.number === lessonNumber) ?? LESSONS[0];
  return makeLetters(lesson.keys, keysLearnedBy(lesson.number - 1), length, random);
}

// ======================= The course path =======================

/*
 * The whole game in order. Each world is a few lessons with review lessons
 * in between. (After a world's last step will come the Brain Freeze boss
 * and the new band member, once those screens are built.)
 */
export type Step =
  | { kind: 'lesson'; world: string; lesson: number }
  | { kind: 'review'; world: string; title: string; upToLesson: number };

export const COURSE: Step[] = [
  // Disco Club
  { kind: 'lesson', world: 'disco_club', lesson: 1 },
  { kind: 'lesson', world: 'disco_club', lesson: 2 },
  { kind: 'lesson', world: 'disco_club', lesson: 3 },
  { kind: 'review', world: 'disco_club', title: 'Review', upToLesson: 3 },
  { kind: 'lesson', world: 'disco_club', lesson: 4 },
  { kind: 'lesson', world: 'disco_club', lesson: 5 },
  { kind: 'review', world: 'disco_club', title: 'Home row review', upToLesson: 5 },
  // Pizza Rock
  { kind: 'lesson', world: 'pizza_rock', lesson: 6 },
  { kind: 'lesson', world: 'pizza_rock', lesson: 7 },
  { kind: 'review', world: 'pizza_rock', title: 'Review', upToLesson: 7 },
  { kind: 'lesson', world: 'pizza_rock', lesson: 8 },
  { kind: 'review', world: 'pizza_rock', title: 'Top row review', upToLesson: 8 },
  // Ice-Cream Disco
  { kind: 'lesson', world: 'ice_cream_disco', lesson: 9 },
  { kind: 'lesson', world: 'ice_cream_disco', lesson: 10 },
  { kind: 'review', world: 'ice_cream_disco', title: 'Top row review', upToLesson: 10 },
  // Fruit Reggae
  { kind: 'lesson', world: 'fruit_reggae', lesson: 11 },
  { kind: 'lesson', world: 'fruit_reggae', lesson: 12 },
  { kind: 'review', world: 'fruit_reggae', title: 'Review', upToLesson: 12 },
  // Cheese Jazz
  { kind: 'lesson', world: 'cheese_jazz', lesson: 13 },
  { kind: 'lesson', world: 'cheese_jazz', lesson: 14 },
  { kind: 'lesson', world: 'cheese_jazz', lesson: 15 },
  { kind: 'review', world: 'cheese_jazz', title: 'Bottom row review', upToLesson: 15 },
  // Grand Concert Hall: no new letters, just the big review
  { kind: 'review', world: 'grand_concert_hall', title: 'Grand review', upToLesson: 15 },
];

export const SONGS_PER_STEP = 3;

/** Index of the first step in a world (or -1). */
export function firstStepOfWorld(world: string): number {
  return COURSE.findIndex((s) => s.world === world);
}

/** The letters a step practices: a lesson's new letters, or everything so far for a review. */
export function stepKeys(step: Step): string[] {
  return step.kind === 'lesson' ? lessonByNumber(step.lesson).keys : keysLearnedBy(step.upToLesson);
}

/** Every letter learned once this step starts. */
export function stepLearned(step: Step): string[] {
  return keysLearnedBy(step.kind === 'lesson' ? step.lesson : step.upToLesson);
}

export function lessonByNumber(n: number): Lesson {
  return LESSONS.find((l) => l.number === n) ?? LESSONS[0];
}

// ======================= Words =======================

// Simple kid-friendly words. A word is only used once every letter in it has been learned.
export const WORDS = (
  'ad as add ask all dad sad lad fad had has gas fall hall salad flask alas glad flag lag sag ' +
  'dash flash half shall see fee feel feed seed sell fell deal she he egg leg keg desk lake fake sale ' +
  'if is kid lid hid did fig dig jig hill fill skid slid dish fish side hide like life file idea ' +
  'red read ride rug hug jug fur sure use us hurry fudge judge ' +
  'at it sat hat that tall tell tea tree treat kite tiger yes yet try tray stay day say they the toy ' +
  'yard dirt shirt sit fit hit kitty yeti ' +
  'wow low slow show owl how out two toe old gold fold hold told look good food dog frog log jog fog ' +
  'hot dot lot got wolf word world wet west wish swim ' +
  'pop top hop pet pig pie pup up ship shop stop drop happy puppy apple play pool soup quit quiet ' +
  'van vet move love five gave have mom map me my more milk moo mud jump ' +
  'cat cut cup car cake cook ice cold cool music ' +
  'fox six fix mix wax ox zoo zap zip fizz jazz lazy ' +
  'bun bat bed big bus band nap net nut sun run fun ten snow banana bubble and an in on no'
)
  .split(' ')
  .filter((w) => w.length > 0);

/** Words that use only these letters. */
export function wordsFrom(letters: string[]): string[] {
  const ok = new Set(letters.map((l) => l.toLowerCase()));
  return [...new Set(WORDS)].filter((w) => w.length <= 6 && [...w].every((c) => ok.has(c)));
}

// ======================= Songs for a step =======================

export type SongKind = 'warmup' | 'mix' | 'challenge' | 'words';

export type SongPlan = {
  kind: SongKind;
  letters: string[]; // what to type, in order (UPPERCASE)
  words: string[]; // for word songs: the words, in order (else empty)
  wordOf: number[]; // for each letter: which word it belongs to (-1 if none)
};

export const SONG_NAMES: Record<SongKind, string> = {
  warmup: 'Warm-up',
  mix: 'Mix',
  challenge: 'Challenge',
  words: 'Words',
};

const MIN_WORDS_NEEDED = 6;

/*
 * Make song number `song` (0, 1 or 2) for a step of the course.
 *   Lesson:  0 = warm-up (only the new letters), 1 = mix, 2 = words (or a challenge mix)
 *   Review:  0 = mix, 1 = mix, 2 = words (or a challenge mix)
 */
export function makeStepSong(stepIndex: number, song: number, random: () => number = Math.random): SongPlan {
  const step = COURSE[stepIndex] ?? COURSE[0];
  const learned = stepLearned(step);
  const plain = (kind: SongKind, letters: string[]): SongPlan => ({
    kind,
    letters,
    words: [],
    wordOf: letters.map(() => -1),
  });

  if (step.kind === 'lesson') {
    const lesson = lessonByNumber(step.lesson);
    const earlier = keysLearnedBy(lesson.number - 1);
    if (song === 0) {
      // Warm-up: only the new letters. A single new letter gets the
      // previous lesson's letters as partners so it never repeats 3 times.
      if (lesson.keys.length >= 2 || lesson.number === 1) {
        return plain('warmup', makeLetters(lesson.keys, [], 10, random));
      }
      const partners = lessonByNumber(lesson.number - 1).keys;
      return plain('warmup', makeLetters(lesson.keys, partners, 10, random, 0.6, 4));
    }
    if (song === 1) return plain('mix', makeLetters(lesson.keys, earlier, 10, random));
  } else if (song < 2) {
    return plain('mix', makeLetters(learned, [], 10, random, 1, 1));
  }

  // Song 3: real words if we know enough, otherwise a longer challenge mix
  const words = wordsFrom(learned);
  if (words.length >= MIN_WORDS_NEEDED) return makeWordSong(words, stepKeys(step), random);
  return plain('challenge', makeLetters(stepKeys(step), learned.filter((k) => !stepKeys(step).includes(k)), 12, random, 0.5));
}

/*
 * Pick words until there are at least 10 letters.
 * The first word always uses one of the focus letters (when such a word exists),
 * and after that most words do too.
 */
function makeWordSong(words: string[], focus: string[], random: () => number): SongPlan {
  const f = new Set(focus.map((k) => k.toLowerCase()));
  const focusWords = words.filter((w) => [...w].some((c) => f.has(c)));
  const pick = (pool: string[]) => pool[Math.floor(random() * pool.length)];
  const chosen: string[] = [];
  let count = 0;
  let guard = 0;
  while (count < 10 && guard++ < 200) {
    const useFocus = focusWords.length > 0 && (chosen.length === 0 || random() < 0.6);
    const w = pick(useFocus ? focusWords : words);
    if (chosen.includes(w) && guard < 150) continue; // try not to repeat a word
    chosen.push(w);
    count += w.length;
  }
  const letters: string[] = [];
  const wordOf: number[] = [];
  chosen.forEach((w, i) => {
    for (const c of w) {
      letters.push(c.toUpperCase());
      wordOf.push(i);
    }
  });
  return { kind: 'words', letters, words: chosen, wordOf };
}
