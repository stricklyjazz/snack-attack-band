import { describe, expect, it } from 'vitest';
import { BAND, bandSoFar, joinerOf } from './band';
import { BOSSES } from './boss';
import { beatBoss, emptySave } from './save';

describe('band', () => {
  it('has 7 members, starting with Young Chip', () => {
    expect(BAND).toHaveLength(7);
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
});
