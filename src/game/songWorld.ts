import { makeLetters, wordsFrom, type SongPlan } from './newKeys';
import { WORLD_ORDER, isBossBeaten, type SaveData } from './save';

/*
 * Snack Attack Band - MY SONG WORLD (Brain Freeze's prize).
 *
 * After beating Brain Freeze in Disco Club, the player can make their own
 * song: pick a music style, a level, build a stage and pick Chip's instrument.
 * The songs only use letters already learned (the Snackimals earned).
 */

export const GENRES = [
  'Pop', 'Rock', 'Hip-Hop', 'Rap', 'R&B', 'Country', 'Jazz', 'Blues',
  'Reggae', 'Classical', 'Electronic', 'EDM', 'Dance', 'Disco', 'Funk', 'Soul',
  'Gospel', 'Punk', 'Metal', 'Indie', 'Latin', 'K-Pop', 'Techno', 'Reggaeton',
  'Dubstep', // a prize: unlocked by beating Brain Freeze in Ice-Cream Disco
];

/** Genres that are prizes: genre -> the world whose boss unlocks it. */
export const PRIZE_GENRES: Record<string, string> = { Dubstep: 'ice_cream_disco' };

/** Can this genre be picked yet? */
export function genreUnlocked(genre: string, bossesBeaten: string[]): boolean {
  const world = PRIZE_GENRES[genre];
  return !world || bossesBeaten.includes(world);
}

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: { id: Level; name: string; about: string }[] = [
  { id: 'easy', name: 'Easy', about: 'Single letters' },
  { id: 'medium', name: 'Medium', about: 'Short words' },
  { id: 'hard', name: 'Hard', about: 'Longer words' },
];

export const INSTRUMENTS = ['Mic', 'Guitar', 'Drums', 'Keyboard', 'Saxophone', 'DJ decks', 'Trumpet', 'Ice drums'];

/** Instruments that are prizes: instrument -> the world whose boss unlocks it. */
export const PRIZE_INSTRUMENTS: Record<string, string> = { Trumpet: 'cheese_jazz', 'Ice drums': 'grand_concert_hall' };

/** Can this instrument be picked yet? */
export function instrumentUnlocked(instrument: string, bossesBeaten: string[]): boolean {
  const world = PRIZE_INSTRUMENTS[instrument];
  return !world || bossesBeaten.includes(world);
}

/** Stage light colors. */
export const LIGHTS = [0xff4f9a, 0x7fd8ff, 0x78dc8c, 0xffd633, 0xb68cff, 0xff8a3d];

export type SongSetup = {
  genre: string;
  level: Level;
  backdrop: string; // a world id: its stage picture is the backdrop
  light: number; // index into LIGHTS
  confetti: boolean;
  instrument: string;
};

export function defaultSongSetup(): SongSetup {
  return { genre: 'Pop', level: 'easy', backdrop: 'disco_club', light: 0, confetti: true, instrument: 'Mic' };
}

/** My Song World opens after Brain Freeze is beaten in Disco Club. */
export function songWorldUnlocked(save: SaveData): boolean {
  return isBossBeaten(save, 'disco_club');
}

/** "Surprise me!": a random backdrop, light color and confetti. */
export function surpriseStage(setup: SongSetup, random: () => number = Math.random): SongSetup {
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  return {
    ...setup,
    backdrop: pick(WORLD_ORDER),
    light: Math.floor(random() * LIGHTS.length),
    confetti: random() < 0.75,
  };
}

/**
 * Make a song for My Song World from the letters learned so far.
 * Easy = 16 single letters. Medium = 6 short words (2-4 letters).
 * Hard = 7 longer words (4-6 letters). If there aren't enough words yet
 * (like with only F and J), it uses single letters instead.
 */
export function makeCustomSong(level: Level, learned: string[], random: () => number = Math.random): SongPlan {
  const keys = learned.length > 0 ? learned : ['F', 'J'];
  const letterSong = (): SongPlan => {
    const letters = makeLetters(keys, [], level === 'easy' ? 16 : 20, random, 1, 0);
    return { kind: 'mix', letters, words: [], wordOf: letters.map(() => -1) };
  };
  if (level === 'easy') return letterSong();

  const all = wordsFrom(keys);
  const pool = level === 'medium' ? all.filter((w) => w.length <= 4) : all.filter((w) => w.length >= 4);
  if (pool.length < 3) return letterSong();

  const count = level === 'medium' ? 6 : 7;
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    let w = pool[Math.floor(random() * pool.length)];
    if (pool.length > 1 && w === words[words.length - 1]) w = pool[(pool.indexOf(w) + 1) % pool.length];
    words.push(w);
  }
  const letters: string[] = [];
  const wordOf: number[] = [];
  words.forEach((w, i) => {
    for (const ch of w) {
      letters.push(ch.toUpperCase());
      wordOf.push(i);
    }
  });
  return { kind: 'words', letters, words, wordOf };
}
