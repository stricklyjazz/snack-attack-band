import { NAME_MAX, cleanName } from './snackimals';

/*
 * Snack Attack Band - the player's own character (built from parts).
 *
 * Layers, bottom to top: outfit body, snack head, hat, instrument (held by
 * two white cartoon gloves). All art is in public/character/.
 * Colors: anything with a clear color can be recolored (shirt, pants, shoe
 * stripes, hat) and the donut and ice cream heads come in flavors.
 * White and black parts keep their color.
 *
 * This file has the rules only (no drawing), so it can be tested.
 * characterArt.ts does the drawing.
 */

/** Which pixels a color change touches. */
export type ColorTest = 'red' | 'blue' | 'pink' | 'mint' | 'teal' | 'brown' | 'gold';

/** One recolor step: pixels of this kind, between these heights (0 = top, 1 = bottom). */
export type ColorZone = { test: ColorTest; y0: number; y1: number };

export type PartColors = { shirt?: number; pants?: number; shoes?: number; hat?: number; flavor?: number };

export type Character = {
  head: string;
  body: string;
  hat: string | null;
  colors: PartColors; // swatch index for each part (missing = the art's own color)
  name: string;
};

export type BodyPart = {
  id: string;
  name: string;
  hands: [number, number]; // where the hands are, in the picture's pixels
  shirt: ColorZone;
  pants: ColorZone;
  shoes: ColorZone;
  unlock?: string; // world whose boss must be beaten first (a prize)
};

export const BODIES: BodyPart[] = [
  {
    id: 'body_hoodie',
    name: 'Hoodie',
    hands: [407, 553],
    shirt: { test: 'red', y0: 0, y1: 0.575 },
    pants: { test: 'blue', y0: 0.5, y1: 0.86 },
    shoes: { test: 'red', y0: 0.79, y1: 1.01 },
  },
  {
    id: 'body_jersey',
    name: 'Jersey',
    hands: [388, 486],
    shirt: { test: 'red', y0: 0, y1: 0.515 },
    pants: { test: 'red', y0: 0.515, y1: 0.72 }, // the red stripes on the black shorts
    shoes: { test: 'red', y0: 0.76, y1: 1.01 },
  },
  {
    id: 'body_tracksuit',
    name: 'Tracksuit',
    hands: [403, 436],
    shirt: { test: 'red', y0: 0, y1: 0.555 },
    pants: { test: 'red', y0: 0.555, y1: 0.8 },
    shoes: { test: 'red', y0: 0.8, y1: 1.01 },
  },
  {
    id: 'body_rockjacket',
    name: 'Rock jacket',
    hands: [220, 253],
    shirt: { test: 'red', y0: 0, y1: 0.56 }, // the jacket (black jeans and white shoes stay)
    pants: { test: 'red', y0: 0.56, y1: 0.8 },
    shoes: { test: 'red', y0: 0.8, y1: 1.01 },
    unlock: 'pizza_rock',
  },
  {
    id: 'body_tropical',
    name: 'Tropical shirt',
    hands: [367, 465],
    shirt: { test: 'red', y0: 0, y1: 0.58 },
    pants: { test: 'blue', y0: 0.5, y1: 0.7 },
    shoes: { test: 'red', y0: 0.66, y1: 1.01 },
    unlock: 'fruit_reggae',
  },
];

export type HeadPart = { id: string; name: string; mouth: number; flavor?: ColorZone; sink?: number }; // mouth: how far down the head the mouth is (0-1)

export const HEADS: HeadPart[] = [
  { id: 'head_cookie', name: 'Cookie', mouth: 0.8 },
  { id: 'head_donut', name: 'Donut', mouth: 0.8, flavor: { test: 'pink', y0: 0, y1: 1.01 } },
  { id: 'head_pizza', name: 'Pizza', mouth: 0.6, sink: 0.15 },
  { id: 'head_taco', name: 'Taco', mouth: 0.82 },
  { id: 'head_icecream', name: 'Ice cream', mouth: 0.78, flavor: { test: 'mint', y0: 0, y1: 1.01 } },
];

export type HatPart = { id: string; name: string; color: ColorZone; unlock?: string };

export const HATS: HatPart[] = [
  { id: 'hat_cap', name: 'Cap', color: { test: 'red', y0: 0, y1: 1.01 } },
  { id: 'hat_beanie', name: 'Beanie', color: { test: 'teal', y0: 0, y1: 1.01 } },
  { id: 'hat_crown', name: 'Crown', color: { test: 'gold', y0: 0, y1: 1.01 } },
  { id: 'hat_cowboy', name: 'Cowboy hat', color: { test: 'brown', y0: 0, y1: 1.01 } },
  { id: 'hat_bow', name: 'Bow', color: { test: 'pink', y0: 0, y1: 1.01 } },
  { id: 'hat_chef', name: 'Chef hat', color: { test: 'red', y0: 0, y1: 1.01 }, unlock: 'pizza_rock' },
  { id: 'hat_bandana', name: 'Bandana', color: { test: 'red', y0: 0, y1: 1.01 }, unlock: 'pizza_rock' },
  { id: 'hat_rasta', name: 'Rasta beanie', color: { test: 'red', y0: 0, y1: 1.01 }, unlock: 'fruit_reggae' },
  { id: 'hat_straw', name: 'Straw hat', color: { test: 'red', y0: 0, y1: 1.01 }, unlock: 'fruit_reggae' }, // the ribbon
];

/** Is this part free to use? (prize parts need their world's boss beaten) */
export function partUnlocked(part: { unlock?: string }, bossesBeaten: string[]): boolean {
  return !part.unlock || bossesBeaten.includes(part.unlock);
}

/** A new color: hue (0-360), and optional saturation/brightness changes. */
export type Swatch = { name: string; hue: number; sat?: number; val?: number; show: number };

export const SWATCHES: Swatch[] = [
  { name: 'Red', hue: 0, show: 0xe8202a },
  { name: 'Orange', hue: 28, show: 0xff8a1a },
  { name: 'Yellow', hue: 52, show: 0xffd620 },
  { name: 'Green', hue: 130, show: 0x22c83a },
  { name: 'Teal', hue: 182, show: 0x1cc8d0 },
  { name: 'Blue', hue: 215, show: 0x1e70ff },
  { name: 'Purple', hue: 275, show: 0x8a2cff },
  { name: 'Pink', hue: 322, show: 0xff2cb0 },
  { name: 'Brown', hue: 25, sat: 0.75, val: 0.55, show: 0x7a4420 },
  { name: 'Black', hue: 240, sat: 0.12, val: 0.28, show: 0x26232e },
];

export const FLAVORS: Record<string, Swatch[]> = {
  head_donut: [
    { name: 'Strawberry', hue: 330, show: 0xff4fa0 },
    { name: 'Blueberry', hue: 205, show: 0x3aa8ff },
    { name: 'Grape', hue: 275, show: 0x9a4cff },
    { name: 'Lemon', hue: 52, show: 0xffe040 },
    { name: 'Lime', hue: 110, show: 0x7ad83a },
    { name: 'Chocolate', hue: 22, sat: 0.7, val: 0.45, show: 0x6a3a1c },
  ],
  head_icecream: [
    { name: 'Mint', hue: 140, show: 0x8ee6b0 },
    { name: 'Strawberry', hue: 340, show: 0xffa0c0 },
    { name: 'Blueberry', hue: 225, show: 0x9ab8ff },
    { name: 'Orange', hue: 28, show: 0xffb070 },
    { name: 'Cookie dough', hue: 35, sat: 0.35, show: 0xe8c89a },
    { name: 'Grape', hue: 280, show: 0xc8a0ff },
  ],
};

/** One moving piece of an instrument (a glove or a drumstick), in the instrument picture's pixels. */
export type MovingPart = {
  name: string; // file: <instrument id>_<name>.png
  x: number; // where the piece sits in the full picture
  y: number;
  px: number; // the point it turns around (wrist)
  py: number;
  rotate?: number; // degrees when a note is played
  dx?: number; // pixels it slides when a note is played
  dy?: number;
};

export type InstrumentArt = {
  id: string;
  w: number; // full picture size
  h: number;
  scale: number; // width = scale x body width
  dy: number; // held at the hands: shift down/up (x body height)
  mouth?: { ax: number; ay: number; below: number; dx: number }; // held at the mouth: picture point (ax, ay) goes to the mouth
  parts: MovingPart[]; // empty = the whole instrument moves
  alternate?: boolean; // drums: left stick, then right stick
  whole: { rotate?: number; dy?: number }; // how the whole instrument moves on a note
  fx: [number, number]; // where notes (or the BAM) come out
  effect: 'notes' | 'bam';
};

/** Instrument art and how it is played. */
export const INSTRUMENT_ART: Record<string, InstrumentArt> = {
  Mic: {
    id: 'inst_mic', w: 320, h: 434, scale: 0.75, dy: 0,
    mouth: { ax: 100, ay: 70, below: 0.24, dx: 0.06 },
    parts: [], whole: { rotate: -7 }, fx: [100, 10], effect: 'notes',
  },
  Guitar: {
    id: 'inst_guitar', w: 464, h: 477, scale: 1.05, dy: 0,
    parts: [], whole: { rotate: -5 }, fx: [330, 330], effect: 'notes',
  },
  Drums: {
    id: 'inst_drums', w: 468, h: 413, scale: 1.0, dy: 0.06,
    parts: [
      { name: 'stickL', x: 0, y: 2, px: 80, py: 115, rotate: 38 },
      { name: 'stickR', x: 257, y: 0, px: 392, py: 120, rotate: -38 },
    ],
    alternate: true, whole: { dy: 4 }, fx: [234, 200], effect: 'bam',
  },
  Keyboard: {
    id: 'inst_keytar', w: 459, h: 441, scale: 1.1, dy: 0,
    parts: [], whole: { rotate: 3, dy: 8 }, fx: [200, 230], effect: 'notes',
  },
  Saxophone: {
    id: 'inst_saxophone', w: 376, h: 488, scale: 1.0, dy: 0,
    mouth: { ax: 10, ay: 14, below: 0, dx: -0.08 },
    parts: [{ name: 'fingers', x: 182, y: 81, px: 250, py: 140, dy: 7 }],
    whole: { rotate: 5 }, fx: [300, 330], effect: 'notes',
  },
  'Ice drums': {
    // Brain Freeze's prize: the same drums, recolored ice blue (public/character/inst_icedrums*.png)
    id: 'inst_icedrums', w: 468, h: 413, scale: 1.0, dy: 0.06,
    parts: [
      { name: 'stickL', x: 0, y: 2, px: 80, py: 115, rotate: 38 },
      { name: 'stickR', x: 257, y: 0, px: 392, py: 120, rotate: -38 },
    ],
    alternate: true, whole: { dy: 4 }, fx: [234, 200], effect: 'bam',
  },
  Trumpet: {
    id: 'inst_trumpet', w: 1517, h: 833, scale: 1.1, dy: 0,
    mouth: { ax: 20, ay: 374, below: 0, dx: -0.05 },
    parts: [], whole: { rotate: -6 }, fx: [1480, 380], effect: 'notes',
  },
  'DJ decks': {
    id: 'inst_dj', w: 488, h: 361, scale: 1.05, dy: 0.02,
    parts: [{ name: 'scratch', x: 305, y: 0, px: 385, py: 125, dx: -16, rotate: -10 }],
    whole: { dy: 2 }, fx: [385, 150], effect: 'notes',
  },
};

/** How a hat sits: width (x head width) and how much of the hat is above the head top. */
export function hatFit(head: string, hat: string): { width: number; above: number } {
  if (hat === 'hat_bandana') return head === 'head_pizza' ? { width: 1.05, above: 0.6 } : { width: 0.9, above: 0.55 };
  if (hat === 'hat_chef' && head === 'head_pizza') return { width: 1.0, above: 0.75 };
  if (hat === 'hat_straw') return head === 'head_pizza' ? { width: 1.15, above: 0.5 } : { width: 0.95, above: 0.48 };
  if (hat === 'hat_rasta') return head === 'head_pizza' ? { width: 1.0, above: 0.72 } : { width: 0.78, above: 0.5 };
  if (head === 'head_pizza') {
    if (hat === 'hat_beanie') return { width: 1.0, above: 0.78 };
    if (hat !== 'hat_bow') return { width: 1.0, above: 0.62 }; // cover the wide crust
  }
  return { width: 0.72, above: 0.62 };
}

export function defaultCharacter(): Character {
  return { head: 'head_cookie', body: 'body_hoodie', hat: 'hat_cap', colors: {}, name: '' };
}

/** Make sure a saved character only uses parts that exist. */
export function validCharacter(c: Partial<Character> | undefined): Character {
  const d = defaultCharacter();
  if (!c) return d;
  return {
    head: HEADS.some((h) => h.id === c.head) ? c.head! : d.head,
    body: BODIES.some((b) => b.id === c.body) ? c.body! : d.body,
    hat: c.hat === null ? null : HATS.some((h) => h.id === c.hat) ? c.hat! : d.hat,
    colors: { ...(c.colors ?? {}) },
    name: cleanName(c.name ?? '').trim(),
  };
}

/** "Surprise me!": random parts and colors (the name stays). Only unlocked prize parts. */
export function randomCharacter(name: string, random: () => number = Math.random, bossesBeaten: string[] = []): Character {
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const head = pick(HEADS).id;
  const hats = HATS.filter((h) => partUnlocked(h, bossesBeaten));
  const bodies = BODIES.filter((b) => partUnlocked(b, bossesBeaten));
  const hat = random() < 0.2 ? null : pick(hats).id;
  const colorIndex = () => Math.floor(random() * SWATCHES.length);
  const flavors = FLAVORS[head];
  return {
    head,
    body: pick(bodies).id,
    hat,
    colors: {
      shirt: colorIndex(),
      pants: colorIndex(),
      shoes: colorIndex(),
      hat: hat ? colorIndex() : undefined,
      flavor: flavors ? Math.floor(random() * flavors.length) : undefined,
    },
    name,
  };
}

/** The swatch chosen for a part (or undefined = the art's own color). */
export function swatchFor(c: Character, part: keyof PartColors): Swatch | undefined {
  const i = c.colors[part];
  if (i === undefined) return undefined;
  if (part === 'flavor') return FLAVORS[c.head]?.[i];
  return SWATCHES[i];
}

/** A short key naming one recolored picture, so it's only made once. */
export function colorKey(id: string, steps: { zone: ColorZone; swatch: Swatch }[]): string {
  if (steps.length === 0) return `ch_${id}`;
  return `ch_${id}__${steps.map((s) => `${s.zone.test}${s.zone.y0}-${s.zone.y1}:${s.swatch.hue},${s.swatch.sat ?? ''},${s.swatch.val ?? ''}`).join('|')}`;
}

export const CHARACTER_NAME_MAX = NAME_MAX;
