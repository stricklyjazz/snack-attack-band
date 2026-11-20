import { describe, expect, it } from 'vitest';
import { ALL_TUNES, genreBeat, lessonSong, readTune, tuneName } from './sound';
import { GENRES } from './songWorld';

describe('music', () => {
  it('every famous tune has the right number of beats in every bar, and a chord for every bar', () => {
    for (const tune of Object.values(ALL_TUNES)) {
      const t = readTune(tune);
      for (const beats of t.barBeats) expect(beats).toBeCloseTo(t.meter);
      expect(t.chords.length).toBe(t.bars);
      for (const n of t.notes.values()) expect(n.m).toBeGreaterThan(30);
    }
  });

  it('every My Song World genre has its own famous tune', () => {
    const names = GENRES.map((g) => genreBeat(g));
    expect(new Set(names).size).toBe(GENRES.length);
    for (const g of GENRES) expect(tuneName(g)).not.toBe('');
  });

  it('every lesson song has its own name', () => {
    const names = new Set<string>();
    for (let step = 0; step < 24; step++) for (let song = 0; song < 3; song++) names.add(lessonSong('disco_club', step, song));
    expect(names.size).toBe(72);
  });
});
