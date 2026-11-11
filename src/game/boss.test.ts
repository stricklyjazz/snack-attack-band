import { describe, expect, it } from 'vitest';
import { bossHits, bossOf, makeBossFight } from './boss';
import { keysLearnedBy } from './newKeys';

describe('boss', () => {
  it('Disco Club and Pizza Rock have bosses, later worlds not yet', () => {
    expect(bossOf('disco_club')?.name).toBe('Brain Freeze');
    expect(bossOf('pizza_rock')?.scene).toBe('PizzaBossScene');
    expect(bossOf('ice_cream_disco')).toBeUndefined();
  });

  it('the Pizza Rock fight uses the top row letters too, with no frozen letters', () => {
    const { letters, frozen } = makeBossFight('pizza_rock');
    expect(letters).toHaveLength(28);
    for (const k of ['E', 'I', 'R', 'U', 'T', 'Y']) expect(letters).toContain(k);
    expect(frozen.some(Boolean)).toBe(false);
  });

  it('beating Brain Freeze in Pizza Rock brings Slice King', () => {
    expect(bossOf('pizza_rock')?.newMember.name).toBe('Slice King');
  });

  it('beating Brain Freeze brings Dottie Dough into the band', () => {
    expect(bossOf('disco_club')?.newMember.name).toBe('Dottie Dough');
    expect(bossOf('disco_club')?.newMember.id).toBe('dottie');
  });

  it('the fight is 20 letters, all from the home row', () => {
    const home = keysLearnedBy(5);
    for (let t = 0; t < 30; t++) {
      const { letters } = makeBossFight('disco_club');
      expect(letters).toHaveLength(20);
      for (const k of letters) expect(home).toContain(k);
    }
  });

  it('every home row letter shows up at least twice', () => {
    for (let t = 0; t < 30; t++) {
      const { letters } = makeBossFight('disco_club');
      for (const k of keysLearnedBy(5)) {
        expect(letters.filter((x) => x === k).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('never the same letter 3 times in a row', () => {
    for (let t = 0; t < 30; t++) {
      const { letters } = makeBossFight('disco_club');
      for (let i = 2; i < letters.length; i++) {
        expect(letters[i] === letters[i - 1] && letters[i] === letters[i - 2]).toBe(false);
      }
    }
  });

  it('every 5th letter is frozen, so it takes 24 presses to win', () => {
    const fight = makeBossFight('disco_club');
    expect(fight.frozen.filter(Boolean)).toHaveLength(4);
    expect(fight.frozen[0]).toBe(false);
    expect(fight.frozen[4]).toBe(true);
    expect(fight.frozen[19]).toBe(true);
    expect(bossHits(fight)).toBe(24);
  });
});
