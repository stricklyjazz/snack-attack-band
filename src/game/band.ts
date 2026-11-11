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
  { id: 'slice', name: 'Slice King', style: 'Rock', joinsAfter: 'pizza_rock' },
  { id: 'rocky', name: 'Rocky', style: 'Disco', joinsAfter: 'ice_cream_disco' },
  { id: 'nana', name: 'Nana Jam', style: 'Reggae', joinsAfter: 'fruit_reggae' },
  { id: 'gus', name: 'Gouda Gus', style: 'Jazz', joinsAfter: 'cheese_jazz' },
  { id: 'shelly', name: 'Shelly', style: 'Classical', joinsAfter: 'grand_concert_hall' },
];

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
