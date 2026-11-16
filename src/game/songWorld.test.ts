import { describe, expect, it } from 'vitest';
import { keysLearnedBy } from './newKeys';
import { beatBoss, emptySave } from './save';
import { GENRES, genreUnlocked, instrumentUnlocked, INSTRUMENTS, defaultSongSetup, makeCustomSong, songWorldUnlocked, surpriseStage } from './songWorld';

describe('my song world', () => {
  it('has 25 music styles (Dubstep is a prize) and 6 instruments', () => {
    expect(GENRES).toHaveLength(25);
    expect(new Set(GENRES).size).toBe(25);
    expect(genreUnlocked('Dubstep', [])).toBe(false);
    expect(genreUnlocked('Dubstep', ['ice_cream_disco'])).toBe(true);
    expect(genreUnlocked('Pop', [])).toBe(true);
    expect(INSTRUMENTS).toHaveLength(8);
    expect(instrumentUnlocked('Ice drums', ['cheese_jazz'])).toBe(false);
    expect(instrumentUnlocked('Ice drums', ['grand_concert_hall'])).toBe(true);
    expect(instrumentUnlocked('Trumpet', [])).toBe(false);
    expect(instrumentUnlocked('Trumpet', ['cheese_jazz'])).toBe(true);
    expect(instrumentUnlocked('Mic', [])).toBe(true);
  });

  it('opens after Brain Freeze is beaten', () => {
    expect(songWorldUnlocked(emptySave())).toBe(false);
    expect(songWorldUnlocked(beatBoss(emptySave(), 'disco_club'))).toBe(true);
  });

  it('easy songs are 16 single letters, only learned ones', () => {
    const home = keysLearnedBy(5);
    const song = makeCustomSong('easy', home);
    expect(song.letters).toHaveLength(16);
    for (const k of song.letters) expect(home).toContain(k);
  });

  it('medium uses short words, hard uses longer words, all from learned letters', () => {
    const home = keysLearnedBy(5);
    const ok = new Set(home);
    const med = makeCustomSong('medium', home);
    expect(med.words).toHaveLength(6);
    for (const w of med.words) expect(w.length).toBeLessThanOrEqual(4);
    const hard = makeCustomSong('hard', home);
    expect(hard.words).toHaveLength(7);
    for (const w of hard.words) expect(w.length).toBeGreaterThanOrEqual(4);
    for (const k of [...med.letters, ...hard.letters]) expect(ok.has(k)).toBe(true);
    expect(hard.wordOf).toHaveLength(hard.letters.length);
  });

  it('with only F and J there are no words, so it uses letters', () => {
    const song = makeCustomSong('hard', ['F', 'J']);
    expect(song.words).toEqual([]);
    expect(song.letters.length).toBeGreaterThan(0);
  });

  it('Surprise me! changes only the stage', () => {
    const s = surpriseStage({ ...defaultSongSetup(), genre: 'Jazz', instrument: 'Drums' });
    expect(s.genre).toBe('Jazz');
    expect(s.instrument).toBe('Drums');
  });
});
