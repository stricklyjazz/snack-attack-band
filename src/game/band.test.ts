import { describe, expect, it } from 'vitest';
import { BAND, bandSoFar, bandLayout, joinerOf, poseFile, poseKey, stageBand } from './band';
import { BOSSES } from './boss';
import { beatBoss, emptySave } from './save';

describe('band', () => {
  it('has 8 members, starting with Young Chip and ending with Brain Freeze', () => {
    expect(BAND).toHaveLength(8);
    expect(BAND[7].id).toBe('brain_freeze');
    expect(BAND[0].name).toBe('Young Chip');
  });

  it('a new game has only Chip in the band', () => {
    expect(bandSoFar(emptySave()).map((m) => m.id)).toEqual(['chip']);
  });

  it('beating Brain Freeze in Disco Club adds Dottie', () => {
    const s = beatBoss(emptySave(), 'disco_club');
    expect(bandSoFar(s).map((m) => m.id)).toEqual(['chip', 'dottie']);
  });

  it('every boss brings in a band member with the same name', () => {
    for (const world of Object.keys(BOSSES)) {
      expect(joinerOf(world)?.name).toBe(BOSSES[world].newMember.name);
    }
  });

  it('only friends who joined stand on stage with Chip in lessons', () => {
    expect(stageBand(emptySave())).toEqual([]);
    let s = beatBoss(emptySave(), 'disco_club');
    s = beatBoss(s, 'pizza_rock');
    s = beatBoss(s, 'ice_cream_disco');
    expect(stageBand(s).map((m) => m.id)).toEqual(['dottie', 'slice', 'rocky']);
  });

  it('every band member gets a spot, the same size as Chip, left of the keyboard', () => {
    for (let n = 0; n <= 7; n++) {
      const { chip, friends } = bandLayout(n);
      expect(friends).toHaveLength(n);
      for (const f of friends) {
        expect(f.h).toBe(chip.h);
        expect(f.x).toBeLessThanOrEqual(950);
      }
    }
  });

  it('Shelly joins as soon as Cheese Jazz is beaten, before the final fight', () => {
    let s = emptySave();
    for (const w of ['disco_club', 'pizza_rock', 'ice_cream_disco', 'fruit_reggae']) s = beatBoss(s, w);
    expect(stageBand(s).map((m) => m.id).includes('shelly')).toBe(false);
    s = beatBoss(s, 'cheese_jazz');
    expect(stageBand(s).map((m) => m.id)).toEqual(['dottie', 'slice', 'rocky', 'nana', 'gus', 'shelly']);
  });

  it("Brain Freeze's band pictures never use his angry boss poses", () => {
    expect(poseKey('brain_freeze', 'idle')).toBe('bf_band_idle');
    expect(poseFile('brain_freeze', 'idle')).toBe('characters/brain_freeze/brain_freeze_drums.png');
    expect(poseFile('brain_freeze', 'perform')).toBe('characters/brain_freeze/brain_freeze_drums.png'); // every pose = same picture: no jumping
    expect(poseFile('brain_freeze', 'happy')).toBe('characters/brain_freeze/brain_freeze_happy.png');
    expect(poseFile('shelly', 'perform')).toBe('characters/shelly/shelly_sing_open.png');
    expect(poseKey('dottie', 'dab')).toBe('dottie_dab');
  });
});
