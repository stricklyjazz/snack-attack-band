import { describe, expect, it } from 'vitest';
import { hsvToRgb, matches, recolorData, rgbToHsv } from './characterColor';

describe('character colors', () => {
  it('turns colors into hue/saturation/brightness and back', () => {
    const [h, s, v] = rgbToHsv(0.9, 0.1, 0.15);
    const [r, g, b] = hsvToRgb(h, s, v);
    expect(Math.abs(r - 0.9)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(g - 0.1)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(b - 0.15)).toBeLessThanOrEqual(0.001);
  });

  it('knows red, blue and white apart', () => {
    expect(matches('red', ...rgbToHsv(0.9, 0.1, 0.1))).toBe(true);
    expect(matches('red', ...rgbToHsv(0.2, 0.3, 0.6))).toBe(false);
    expect(matches('blue', ...rgbToHsv(0.2, 0.3, 0.6))).toBe(true);
    expect(matches('red', ...rgbToHsv(0.98, 0.97, 0.97))).toBe(false); // white stays
  });

  it('recolors only the matching pixels in the zone', () => {
    // 1 x 2 picture: a red pixel on top, a red pixel at the bottom
    const data = new Uint8ClampedArray([230, 25, 30, 255, 230, 25, 30, 255]);
    recolorData(data, 1, 2, [{ zone: { test: 'red', y0: 0, y1: 0.5 }, swatch: { name: 'Blue', hue: 215, show: 0 } }]);
    expect(data[2]).toBeGreaterThan(200); // top pixel is now blue
    expect(data[4]).toBe(230); // bottom pixel still red
  });
});
