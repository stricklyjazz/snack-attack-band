/*
 * Snack Attack Band - words of encouragement.
 *
 * When a song (or a boss concert) is finished, the star shows one of these
 * instead of "YES!". It never picks the same word twice in a row.
 */

export const CHEERS = ['YAY!', 'GREAT!', 'AWESOME!', 'WOW!', 'SUPER!', 'NICE!', 'AMAZING!', 'YOU ROCK!'];

/** Pick a cheer word that is different from the last one shown. */
export function pickCheer(last?: string, random: () => number = Math.random): string {
  const choices = CHEERS.filter((w) => w !== last);
  return choices[Math.floor(random() * choices.length)] ?? CHEERS[0];
}
