import { describe, expect, it } from 'vitest';
import { COURSE, SONGS_PER_STEP } from './newKeys';
import {
  WORLD_ORDER,
  beatBoss,
  bossWaiting,
  emptySave,
  isBossBeaten,
  isStepDone,
  isWorldDone,
  nextPlace,
  recordSong,
  startOver,
  unlockedWorlds,
  worldProgress,
  worldStars,
  unlockAll,
  type SaveData,
} from './save';

/** Pretend every song of every step in a world was played (boss not beaten yet). */
function playWorld(save: SaveData, world: string): SaveData {
  let s = save;
  COURSE.forEach((step, i) => {
    if (step.world !== world) return;
    for (let song = 0; song < SONGS_PER_STEP; song++) s = recordSong(s, i, song, 3);
  });
  return s;
}

/** Pretend a whole world was finished, boss included. */
function finishWorld(save: SaveData, world: string): SaveData {
  return beatBoss(playWorld(save, world), world);
}

describe('save', () => {
  it('a new save starts at the very first song', () => {
    expect(nextPlace(emptySave(), 'disco_club')).toEqual({ step: 0, song: 0 });
  });

  it('only Disco Club is unlocked at the start', () => {
    expect(unlockedWorlds(emptySave())).toEqual(['disco_club']);
  });

  it('remembers songs and continues from the next one', () => {
    let s = recordSong(emptySave(), 0, 0, 3);
    expect(nextPlace(s, 'disco_club')).toEqual({ step: 0, song: 1 });
    s = recordSong(s, 0, 1, 3);
    s = recordSong(s, 0, 2, 3);
    expect(isStepDone(s, 0)).toBe(true);
    expect(nextPlace(s, 'disco_club')).toEqual({ step: 1, song: 0 });
  });

  it('replaying an old song does not move you backwards', () => {
    let s = recordSong(emptySave(), 0, 0, 3);
    s = recordSong(s, 0, 1, 3);
    s = recordSong(s, 0, 0, 2); // replay song 1
    expect(nextPlace(s, 'disco_club')).toEqual({ step: 0, song: 2 });
  });

  it('keeps the best stars', () => {
    let s = recordSong(emptySave(), 0, 0, 3);
    s = recordSong(s, 0, 0, 1);
    expect(s.stars['0-0']).toBe(3);
  });

  it('does not change the old save (makes a new one)', () => {
    const before = emptySave();
    recordSong(before, 0, 0, 3);
    expect(before.songsDone).toEqual({});
  });

  it('finishing Disco Club unlocks Pizza Rock', () => {
    const s = finishWorld(emptySave(), 'disco_club');
    expect(isWorldDone(s, 'disco_club')).toBe(true);
    expect(unlockedWorlds(s)).toEqual(['disco_club', 'pizza_rock']);
    expect(nextPlace(s, 'pizza_rock')).toEqual({ step: 7, song: 0 });
  });

  it('after the last Disco Club song, Brain Freeze is waiting and Pizza Rock stays locked', () => {
    const s = playWorld(emptySave(), 'disco_club');
    expect(isWorldDone(s, 'disco_club')).toBe(true);
    expect(bossWaiting(s, 'disco_club')).toBe(true);
    expect(unlockedWorlds(s)).toEqual(['disco_club']);
    const won = beatBoss(s, 'disco_club');
    expect(bossWaiting(won, 'disco_club')).toBe(false);
    expect(unlockedWorlds(won)).toEqual(['disco_club', 'pizza_rock']);
    expect(beatBoss(won, 'disco_club').bossesBeaten).toEqual(['disco_club']); // only once
  });

  it('an old save without bossesBeaten still works', () => {
    const old = playWorld(emptySave(), 'disco_club') as Partial<SaveData>;
    delete old.bossesBeaten;
    expect(bossWaiting(old as SaveData, 'disco_club')).toBe(true);
  });

  it('a finished world starts again from its first step', () => {
    const s = finishWorld(emptySave(), 'disco_club');
    expect(nextPlace(s, 'disco_club')).toEqual({ step: 0, song: 0 });
  });

  it('world stars grow with progress', () => {
    let s = emptySave();
    expect(worldStars(s, 'disco_club')).toBe(0);
    // Disco Club has 7 steps x 3 songs = 21 songs; 7 songs is one third
    for (let i = 0; i < 7; i++) s = recordSong(s, Math.floor(i / 3), i % 3, 3);
    expect(worldProgress(s, 'disco_club')).toBeCloseTo(1 / 3);
    expect(worldStars(s, 'disco_club')).toBe(1);
    expect(worldStars(finishWorld(s, 'disco_club'), 'disco_club')).toBe(3);
  });

  it('all six worlds unlock one after another', () => {
    let s = emptySave();
    for (const w of WORLD_ORDER) s = finishWorld(s, w);
    expect(unlockedWorlds(s)).toEqual(WORLD_ORDER);
    expect(WORLD_ORDER).toHaveLength(6);
  });

  it('start over forgets progress but keeps settings', () => {
    let s = finishWorld(emptySave(), 'disco_club');
    s = { ...s, soundOn: false, settings: { ...s.settings, bigLetters: true } };
    const fresh = startOver(s);
    expect(unlockedWorlds(fresh)).toEqual(['disco_club']);
    expect(nextPlace(fresh, 'disco_club')).toEqual({ step: 0, song: 0 });
    expect(fresh.soundOn).toBe(false);
    expect(fresh.settings.bigLetters).toBe(true);
  });

  it('unlock everything (testing) finishes every world and beats every boss', () => {
    const s = unlockAll(emptySave());
    for (const w of ['disco_club', 'pizza_rock', 'ice_cream_disco', 'fruit_reggae', 'cheese_jazz', 'grand_concert_hall']) {
      expect(isWorldDone(s, w)).toBe(true);
      expect(isBossBeaten(s, w)).toBe(true);
    }
  });
});
