import { bossOf } from './boss';
import { isBossBeaten, type SaveData } from './save';

/*
 * Snack Attack Band - the band members, in the order they join.
 *
 * Chip is in the band from the start. Everyone else joins after the boss
 * of their world is beaten (Dottie after Disco Club's Brain Freeze, ...).
 */

export type BandMember = {
  id: string; // art folder name in public/characters
  name: string;
  style: string; // music style shown under the name
  joinsAfter: string | null; // the world whose boss must be beaten (null = from the start)
};

export const BAND: BandMember[] = [
  { id: 'chip', name: 'Young Chip', style: 'Hip Hop', joinsAfter: null },
  { id: 'dottie', name: 'Dottie Dough', style: 'Pop', joinsAfter: 'disco_club' },
  { id: 'slice', name: 'Slice King', style: 'Rock and Roll', joinsAfter: 'pizza_rock' },
  { id: 'rocky', name: 'Rocky', style: 'R&B', joinsAfter: 'ice_cream_disco' },
  { id: 'nana', name: 'Nana Jam', style: 'Reggae', joinsAfter: 'fruit_reggae' },
  { id: 'gus', name: 'Gouda Gus', style: 'Jazz', joinsAfter: 'cheese_jazz' },
  // Shelly is waiting at the Grand Concert Hall: she joins as soon as Cheese Jazz is beaten (before the final fight)
  { id: 'shelly', name: 'Shelly', style: 'Latin', joinsAfter: 'cheese_jazz' },
  // after the Grand Finale, Brain Freeze says sorry and becomes the drummer
  { id: 'brain_freeze', name: 'Brain Freeze', style: 'Ice Beat', joinsAfter: 'grand_concert_hall' },
];

/*
 * Pose pictures. Every member has idle, blink, sing_open, cheer, dab, perform
 * and oops pictures, except:
 *  - Shelly has no "perform" (she sings instead).
 *  - Brain Freeze only has villain poses + happy + drums. As a band member he
 *    plays his ice drum kit in every pose (one picture, so his size never jumps). His band pictures get their own texture
 *    names (bf_band_...) so they never mix with his angry boss-fight pictures.
 */
const POSE_FILES: Record<string, Record<string, string>> = {
  shelly: { perform: 'sing_open' },
  // in the band he ALWAYS plays his ice drum kit: every pose is the same drums picture, so his
  // size never jumps (he moves by drumming: squash + hop). 'happy' (no kit) is used on the
  // world record and the YOU DID IT page.
  brain_freeze: { idle: 'drums', blink: 'drums', sing_open: 'drums', cheer: 'drums', dab: 'drums', perform: 'drums', oops: 'drums' },
};

/** Members who don't swap pictures to dance: they move by drumming instead (squash + hop). */
export function drumsInsteadOfPoses(id: string): boolean {
  return id === 'brain_freeze';
}

/** Texture name for a band member's pose. */
export function poseKey(id: string, pose: string): string {
  return id === 'brain_freeze' ? `bf_band_${pose}` : `${id}_${pose}`;
}

/** Picture file for a band member's pose (in public/). */
export function poseFile(id: string, pose: string): string {
  const file = POSE_FILES[id]?.[pose] ?? pose;
  return `characters/${id}/${id}_${file}.png`;
}

/** Has this member joined the band yet? */
export function hasJoined(save: SaveData, member: BandMember): boolean {
  return member.joinsAfter === null || isBossBeaten(save, member.joinsAfter);
}

/** Everyone in the band right now. */
export function bandSoFar(save: SaveData): BandMember[] {
  return BAND.filter((m) => hasJoined(save, m));
}

/** The member who joins after this world's boss (from boss.ts). */
export function joinerOf(world: string): BandMember | undefined {
  const id = bossOf(world)?.newMember.id;
  return BAND.find((m) => m.id === id);
}

/** A spot on the lesson stage: feet x, feet y, height. */
export type BandSlot = { x: number; y: number; h: number };

/**
 * Where Chip and his band stand in a lesson, for n friends (0-7).
 * Everyone is the SAME size as Chip. Chip is the lead singer at the front;
 * with 3+ friends the others stand on a back riser, like a real band.
 * Everything stays left of the keyboard (x < 1000) and under the star.
 */
export function bandLayout(n: number): { chip: BandSlot; friends: BandSlot[] } {
  const friends = Math.max(0, Math.min(7, n));
  if (friends === 0) return { chip: { x: 790, y: 1040, h: 635 }, friends: [] };
  if (friends === 1) return { chip: { x: 700, y: 1045, h: 560 }, friends: [{ x: 265, y: 1045, h: 560 }] };
  if (friends === 2) {
    const h = 470;
    return { chip: { x: 500, y: 1050, h }, friends: [{ x: 165, y: 1050, h }, { x: 835, y: 1050, h }] };
  }
  const h = 420;
  const front = (x: number): BandSlot => ({ x, y: 1055, h });
  const back = (x: number): BandSlot => ({ x, y: 690, h });
  let backRow: BandSlot[];
  if (friends === 3) backRow = [back(470)];
  else if (friends === 4) backRow = [back(310), back(630)];
  else if (friends === 5) backRow = [back(310), back(630), back(950)];
  else {
    // 6 or 7 friends: spread the back riser from x 150 to 950
    const k = friends - 2;
    backRow = Array.from({ length: k }, (_, i) => back(Math.round(150 + (800 * i) / (k - 1))));
  }
  return { chip: front(470), friends: [front(150), front(790), ...backRow] };
}

/** The members who stand on stage with Chip (everyone who joined, except Chip). */
export function stageBand(save: SaveData): BandMember[] {
  return bandSoFar(save)
    .filter((m) => m.id !== 'chip')
    .slice(0, 7);
}
