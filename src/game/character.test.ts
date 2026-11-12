import { describe, expect, it } from 'vitest';
import {
  BODIES,
  FLAVORS,
  HATS,
  HEADS,
  INSTRUMENT_ART,
  defaultCharacter,
  hatFit,
  partUnlocked,
  randomCharacter,
  swatchFor,
  validCharacter,
} from './character';
import { INSTRUMENTS } from './songWorld';

describe('character', () => {
  it('has the parts that were drawn (plus the Pizza Rock prizes)', () => {
    expect(HEADS).toHaveLength(5);
    expect(BODIES).toHaveLength(5);
    expect(HATS).toHaveLength(9);
  });

  it('prize parts stay locked until Brain Freeze is beaten in Pizza Rock', () => {
    const chef = HATS.find((h) => h.id === 'hat_chef')!;
    expect(partUnlocked(chef, [])).toBe(false);
    expect(partUnlocked(chef, ['disco_club', 'pizza_rock'])).toBe(true);
    for (let i = 0; i < 50; i++) {
      const c = randomCharacter('Zoe');
      expect(c.body === 'body_rockjacket' || c.body === 'body_tropical' || c.hat === 'hat_chef' || c.hat === 'hat_bandana' || c.hat === 'hat_rasta' || c.hat === 'hat_straw').toBe(false);
    }
  });

  it('every instrument in My Song World has art', () => {
    for (const n of INSTRUMENTS) expect(INSTRUMENT_ART[n]).toBeDefined();
  });

  it('Surprise me! always makes a valid character and keeps the name', () => {
    for (let i = 0; i < 50; i++) {
      const c = randomCharacter('Zoe');
      expect(validCharacter(c)).toEqual({ ...c, colors: c.colors });
      expect(c.name).toBe('Zoe');
      if (c.colors.flavor !== undefined) expect(FLAVORS[c.head]).toBeDefined();
    }
  });

  it('an old or broken save turns into a valid character', () => {
    expect(validCharacter(undefined)).toEqual(defaultCharacter());
    const c = validCharacter({ head: 'head_banana', body: 'body_hoodie', hat: null, name: 'super long name 123' });
    expect(c.head).toBe('head_cookie');
    expect(c.hat).toBeNull();
    expect(c.name).toBe('Super Long');
  });

  it('flavors only count for the donut and ice cream heads', () => {
    const donut = { ...defaultCharacter(), head: 'head_donut', colors: { flavor: 1 } };
    expect(swatchFor(donut, 'flavor')?.name).toBe('Blueberry');
    const cookie = { ...defaultCharacter(), colors: { flavor: 1 } };
    expect(swatchFor(cookie, 'flavor')).toBeUndefined();
  });

  it('every moving instrument part sits inside its picture', () => {
    for (const art of Object.values(INSTRUMENT_ART)) {
      for (const p of art.parts) {
        expect(p.x >= 0 && p.y >= 0 && p.x < art.w && p.y < art.h).toBe(true);
        expect(p.px >= 0 && p.px <= art.w && p.py >= 0 && p.py <= art.h).toBe(true);
      }
    }
    expect(INSTRUMENT_ART.Drums.alternate).toBe(true);
    expect(INSTRUMENT_ART.Saxophone.mouth).toBeDefined(); // blown at the mouth
  });

  it('hats on the pizza cover its wide crust', () => {
    expect(hatFit('head_pizza', 'hat_cap').width).toBe(1.0);
    expect(hatFit('head_pizza', 'hat_bow').width).toBe(0.72);
    expect(hatFit('head_donut', 'hat_cap').width).toBe(0.72);
  });
});
