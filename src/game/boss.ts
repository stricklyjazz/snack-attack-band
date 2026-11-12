import { LESSONS, keysLearnedBy, makeLetters } from './newKeys';

/*
 * Snack Attack Band - the boss concerts.
 *
 * After the last song of a world, its boss crashes the party.
 * Disco Club: Brain Freeze's frozen-letter concert (BossScene).
 * Pizza Rock: a fight! Chip plays Slice King's pizza guitar and fires
 * pepperonis, Brain Freeze throws snowballs (PizzaBossScene).
 * Ice-Cream Disco: the ice cream tower. Stack 16 scoops to reach Rocky,
 * Brain Freeze throws ice cubes at the tower (IceCreamBossScene).
 *
 * The fight is one long song (20 notes) using every letter learned in the
 * world. Every 5th letter Brain Freeze blows frost and that letter is FROZEN:
 * it has to be typed twice (the first press cracks the ice, the second melts it).
 * There is no losing: wrong keys just make him tease, and he waits.
 */

export type Boss = {
  id: string; // art folder name in public/characters
  name: string;
  world: string;
  upToLesson: number; // letters used: everything learned up to this lesson
  length: number; // how many letters in the fight
  frozenEvery: number; // every Nth letter is frozen
  newMember: Member; // who joins the band after this boss is beaten
  scene: string; // the scene that plays this boss fight
};

export type Member = {
  id: string; // art folder name in public/characters
  name: string;
  role: string;
  style: string;
};

export const BOSSES: Record<string, Boss> = {
  disco_club: {
    id: 'brain_freeze',
    name: 'Brain Freeze',
    world: 'disco_club',
    upToLesson: 5,
    length: 20,
    frozenEvery: 5,
    newMember: { id: 'dottie', name: 'Dottie Dough', role: 'Backup singer', style: 'Pop' },
    scene: 'BossScene',
  },
  pizza_rock: {
    id: 'brain_freeze',
    name: 'Brain Freeze',
    world: 'pizza_rock',
    upToLesson: 8,
    length: 28, // Pizza Rock's 6 new letters at least twice each, home row letters fill in
    frozenEvery: 0, // no frozen letters: snowballs instead
    newMember: { id: 'slice', name: 'Slice King', role: 'Lead guitar', style: 'Rock and Roll' },
    scene: 'PizzaBossScene',
  },
  ice_cream_disco: {
    id: 'brain_freeze',
    name: 'Brain Freeze',
    world: 'ice_cream_disco',
    upToLesson: 10,
    length: 40, // plenty of letters: knocked-off scoops have to be stacked again
    frozenEvery: 0,
    newMember: { id: 'rocky', name: 'Rocky', role: 'Keyboard', style: 'R&B' },
    scene: 'IceCreamBossScene',
  },
  fruit_reggae: {
    id: 'brain_freeze',
    name: 'Brain Freeze',
    world: 'fruit_reggae',
    upToLesson: 12,
    length: 40, // plenty of letters: splashed-out smoothie has to be filled again
    frozenEvery: 0,
    newMember: { id: 'nana', name: 'Nana Jam', role: 'Ukulele', style: 'Reggae' },
    scene: 'FruitBossScene',
  },
  cheese_jazz: {
    id: 'brain_freeze',
    name: 'Brain Freeze',
    world: 'cheese_jazz',
    upToLesson: 15,
    length: 40, // plenty of letters: a cooled-down pot has to be heated again
    frozenEvery: 0,
    newMember: { id: 'gus', name: 'Gouda Gus', role: 'Saxophone', style: 'Jazz' },
    scene: 'CheeseBossScene',
  },
};

/** The boss of a world (or undefined if that world has no boss yet). */
export function bossOf(world: string): Boss | undefined {
  return BOSSES[world];
}

export type BossFight = {
  letters: string[];
  frozen: boolean[]; // frozen[i] = letter i must be typed twice
};

/** Make the letters for a boss fight. Every learned letter shows up at least twice. */
export function makeBossFight(world: string, random: () => number = Math.random): BossFight {
  const boss = bossOf(world) ?? BOSSES.disco_club;
  const keys = keysLearnedBy(boss.upToLesson);
  // This world's own new letters always show up at least twice; earlier letters fill in.
  const worldKeys = LESSONS.filter((l) => l.world === world && l.number <= boss.upToLesson).flatMap((l) => l.keys);
  const earlier = keys.filter((k) => !worldKeys.includes(k));
  const letters =
    earlier.length === 0
      ? makeLetters(keys, [], boss.length, random, 1, 2) // Disco Club: the whole home row
      : makeLetters(worldKeys, earlier, boss.length, random, 0.6, 2);
  const frozen = letters.map((_, i) => boss.frozenEvery > 0 && (i + 1) % boss.frozenEvery === 0);
  return { letters, frozen };
}

/** How many key presses it takes to win (frozen letters count twice). */
export function bossHits(fight: BossFight): number {
  return fight.letters.length + fight.frozen.filter(Boolean).length;
}
