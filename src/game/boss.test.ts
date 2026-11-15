import { describe, expect, it } from 'vitest';
import { FINALE_WORDS, bossHits, bossOf, makeBossFight, makeFinaleFight } from './boss';
import { keysLearnedBy } from './newKeys';

describe('boss', () => {
  it('all six worlds have a boss', () => {
    expect(bossOf('disco_club')?.name).toBe('Brain Freeze');
    expect(bossOf('pizza_rock')?.scene).toBe('PizzaBossScene');
    expect(bossOf('ice_cream_disco')?.scene).toBe('IceCreamBossScene');
    expect(bossOf('grand_concert_hall')?.scene).toBe('FinaleBossScene');
  });

  it('the Pizza Rock fight uses the top row letters too, with no frozen letters', () => {
    for (let run = 0; run < 200; run++) {
      const { letters } = makeBossFight('pizza_rock');
      for (const k of ['E', 'I', 'R', 'U', 'T', 'Y']) expect(letters.filter((x) => x === k).length).toBeGreaterThan(1);
    }
    const { letters, frozen } = makeBossFight('pizza_rock');
    expect(letters).toHaveLength(28);
    for (const k of ['E', 'I', 'R', 'U', 'T', 'Y']) expect(letters).toContain(k);
    expect(frozen.some(Boolean)).toBe(false);
  });

  it('the ice cream tower uses W, O, Q and P too, and Rocky joins after', () => {
    const { letters } = makeBossFight('ice_cream_disco');
    for (const k of ['W', 'O', 'Q', 'P']) expect(letters).toContain(k);
    expect(bossOf('ice_cream_disco')?.newMember.name).toBe('Rocky');
  });

  it('the fruit smoothie uses V, M and C at least twice, and Nana Jam joins after', () => {
    for (let run = 0; run < 100; run++) {
      const { letters } = makeBossFight('fruit_reggae');
      for (const k of ['V', 'M', 'C']) expect(letters.filter((x) => x === k).length).toBeGreaterThan(1);
    }
    expect(bossOf('fruit_reggae')?.newMember.name).toBe('Nana Jam');
    expect(bossOf('fruit_reggae')?.scene).toBe('FruitBossScene');
  });

  it('the cheese fondue uses X, Z, B and N at least twice, and Gouda Gus joins after', () => {
    for (let run = 0; run < 100; run++) {
      const { letters } = makeBossFight('cheese_jazz');
      for (const k of ['X', 'Z', 'B', 'N']) expect(letters.filter((x) => x === k).length).toBeGreaterThan(1);
    }
    expect(bossOf('cheese_jazz')?.newMember.name).toBe('Gouda Gus');
    expect(bossOf('cheese_jazz')?.scene).toBe('CheeseBossScene');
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

  it('the grand finale is 12 different words, every 3rd with one frozen letter', () => {
    for (let run = 0; run < 50; run++) {
      const { words, frozenAt } = makeFinaleFight();
      expect(words).toHaveLength(12);
      expect(new Set(words).size).toBe(12);
      words.forEach((w, i) => {
        expect(FINALE_WORDS).toContain(w);
        if ((i + 1) % 3 === 0) {
          expect(frozenAt[i]).toBeGreaterThan(0);
          expect(frozenAt[i]).toBeLessThanOrEqual(w.length - 1);
        } else expect(frozenAt[i]).toBe(-1);
      });
    }
  });

  it('finale words are plain capital letters', () => {
    for (const w of FINALE_WORDS) expect(/^[A-Z]+$/.test(w)).toBe(true);
  });
});
