import { bossOf } from './boss';
import type { Character } from './character';
import type { SongSetup } from './songWorld';
import { COURSE, SONGS_PER_STEP } from './newKeys';

/*
 * Snack Attack Band - the save system.
 *
 * One save only, kept on this computer in the browser's own storage
 * (IndexedDB). No accounts, nothing goes online.
 *
 * The game keeps the current save in Phaser's registry under 'save':
 *   const save = getSave(this);                     // read it
 *   updateSave(this, (s) => recordSong(s, 0, 0, 3)); // change it (saves automatically)
 *
 * The functions in the middle of this file are "pure" (they only work
 * with the data you give them), so they are easy to test in save.test.ts.
 */

export type Settings = {
  music: number; // 0 to 1
  sounds: number; // 0 to 1
  fingerGuide: boolean;
  showKeyboard: boolean;
  bigLetters: boolean;
  handColor: string; // like '#aa704c'
};

export type SaveData = {
  version: 1;
  songsDone: Record<string, number>; // step index -> how many of its 3 songs are done (0-3)
  stars: Record<string, number>; // "step-song" -> best stars for that song (0-3)
  bossesBeaten: string[]; // worlds whose boss is beaten, like ['disco_club']
  nicknames: Record<string, string>; // Snackimal names the player typed, like { F: 'Foxy' }
  songSetup?: SongSetup; // last My Song World choices
  character?: Character; // the player's own character (Character Maker)
  soundOn: boolean;
  settings: Settings;
};

export function defaultSettings(): Settings {
  return { music: 0.8, sounds: 0.6, fingerGuide: true, showKeyboard: true, bigLetters: false, handColor: '#aa704c' };
}

export function emptySave(): SaveData {
  return { version: 1, songsDone: {}, stars: {}, bossesBeaten: [], nicknames: {}, soundOn: true, settings: defaultSettings() };
}

/** Start over: forget all progress, but keep the settings and sound choice. */
export function startOver(save: SaveData): SaveData {
  return { ...emptySave(), soundOn: save.soundOn, settings: { ...save.settings } };
}

// ======================= Worlds in order =======================

/** The worlds in play order, taken from the course. */
export const WORLD_ORDER: string[] = [...new Set(COURSE.map((s) => s.world))];

function stepsOfWorld(world: string): number[] {
  return COURSE.flatMap((s, i) => (s.world === world ? [i] : []));
}

// ======================= Pure logic (tested) =======================

/** A song was finished: remember it (keeps the best stars). Returns a NEW save. */
export function recordSong(save: SaveData, step: number, song: number, stars: number): SaveData {
  const key = String(step);
  const starKey = `${step}-${song}`;
  return {
    ...save,
    songsDone: { ...save.songsDone, [key]: Math.max(save.songsDone[key] ?? 0, song + 1) },
    stars: { ...save.stars, [starKey]: Math.max(save.stars[starKey] ?? 0, stars) },
  };
}

export function isStepDone(save: SaveData, step: number): boolean {
  return (save.songsDone[String(step)] ?? 0) >= SONGS_PER_STEP;
}

export function isWorldDone(save: SaveData, world: string): boolean {
  const steps = stepsOfWorld(world);
  return steps.length > 0 && steps.every((i) => isStepDone(save, i));
}

/** The boss of this world was beaten. Returns a NEW save. */
export function beatBoss(save: SaveData, world: string): SaveData {
  const beaten = save.bossesBeaten ?? [];
  if (beaten.includes(world)) return save;
  return { ...save, bossesBeaten: [...beaten, world] };
}

/** TESTING ONLY: every song done (3 stars) and every boss beaten. Returns a NEW save. */
export function unlockAll(save: SaveData): SaveData {
  let next = save;
  COURSE.forEach((step, i) => {
    for (let song = 0; song < SONGS_PER_STEP; song++) next = recordSong(next, i, song, 3);
    next = beatBoss(next, step.world);
  });
  return next;
}

export function isBossBeaten(save: SaveData, world: string): boolean {
  return (save.bossesBeaten ?? []).includes(world);
}

/** Every song of the world is done, and its boss is waiting to be beaten. */
export function bossWaiting(save: SaveData, world: string): boolean {
  return bossOf(world) !== undefined && isWorldDone(save, world) && !isBossBeaten(save, world);
}

/**
 * Worlds you can play: the first one always, then each next one once the
 * world before it is finished AND its boss is beaten (worlds without a boss
 * yet only need to be finished).
 */
export function unlockedWorlds(save: SaveData): string[] {
  const out: string[] = [];
  for (const w of WORLD_ORDER) {
    out.push(w);
    if (!isWorldDone(save, w) || bossWaiting(save, w)) break;
  }
  return out;
}

/** How much of a world is done, from 0 to 1 (counting songs). */
export function worldProgress(save: SaveData, world: string): number {
  const steps = stepsOfWorld(world);
  if (steps.length === 0) return 0;
  const done = steps.reduce((sum, i) => sum + Math.min(save.songsDone[String(i)] ?? 0, SONGS_PER_STEP), 0);
  return done / (steps.length * SONGS_PER_STEP);
}

/** Stars under a world's record: 1 at a third done, 2 at two thirds, 3 when finished. */
export function worldStars(save: SaveData, world: string): number {
  const p = worldProgress(save, world);
  if (p >= 1) return 3;
  if (p >= 2 / 3) return 2;
  if (p >= 1 / 3) return 1;
  return 0;
}

/**
 * Where to continue in a world: the first song not played yet.
 * A finished world starts again from its first step.
 */
export function nextPlace(save: SaveData, world: string): { step: number; song: number } {
  const steps = stepsOfWorld(world);
  for (const i of steps) {
    const done = save.songsDone[String(i)] ?? 0;
    if (done < SONGS_PER_STEP) return { step: i, song: done };
  }
  return { step: steps[0] ?? 0, song: 0 };
}

// ======================= Storage (IndexedDB) =======================

const DB_NAME = 'snack-attack-band';
const STORE = 'save';
const KEY = 'main';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Load the save. If there is none (or anything goes wrong), start a fresh one. */
export async function loadSave(): Promise<SaveData> {
  try {
    const db = await openDb();
    const data = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (data && typeof data === 'object' && (data as SaveData).version === 1) {
      const saved = data as SaveData;
      // Fill in anything an older save doesn't have yet (like settings)
      return { ...emptySave(), ...saved, settings: { ...defaultSettings(), ...(saved.settings ?? {}) } };
    }
  } catch (err) {
    console.warn('Could not load the save, starting fresh.', err);
  }
  return emptySave();
}

/** Write the save to the browser's storage. */
export async function writeSave(data: SaveData): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('Could not save the game.', err);
  }
}

// ======================= Helpers for scenes =======================

type HasRegistry = { registry: { get(key: string): unknown; set(key: string, value: unknown): unknown } };

/** The current save (a fresh one if the title screen hasn't loaded it yet). */
export function getSave(scene: HasRegistry): SaveData {
  return (scene.registry.get('save') as SaveData | undefined) ?? emptySave();
}

/** Change the save and write it to storage right away. */
export function updateSave(scene: HasRegistry, change: (s: SaveData) => SaveData): SaveData {
  const next = change(getSave(scene));
  scene.registry.set('save', next);
  void writeSave(next);
  return next;
}
