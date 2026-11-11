import type { ColorTest, ColorZone, Swatch } from './character';

/*
 * Snack Attack Band - recoloring pictures pixel by pixel (no Phaser here, so
 * it can be tested). Used by characterArt.ts.
 */


export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = (((g - b) / d) % 6) * 60;
    else if (mx === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  if (h < 0) h += 360;
  return [h, mx === 0 ? 0 : d / mx, mx];
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = v - c;
  const [r, g, b] =
    hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

/** Does this pixel belong to the colored area? (h 0-360, s and v 0-1) */
export function matches(test: ColorTest, h: number, s: number, v: number): boolean {
  switch (test) {
    case 'red':
      return (h < 18 || h > 340) && s > 0.45;
    case 'blue':
      return h > 200 && h < 250 && s > 0.3;
    case 'pink':
      return h > 295 && h < 348 && s > 0.32 && v > 0.4; // frosting, not the tongue or cheeks
    case 'mint':
      return h > 90 && h < 170 && s > 0.15;
    case 'teal':
      return h > 160 && h < 200 && s > 0.3;
    case 'brown':
      return h > 10 && h < 40 && s > 0.4 && v > 0.2;
    case 'gold':
      return h >= 35 && h < 58 && s > 0.5 && v > 0.5;
  }
}

/** Recolor the pixels (RGBA bytes) of a picture in place. */
export function recolorData(data: Uint8ClampedArray, width: number, height: number, steps: { zone: ColorZone; swatch: Swatch }[]) {
  for (let y = 0; y < height; y++) {
    const fy = y / height;
    const active = steps.filter((s) => fy >= s.zone.y0 && fy < s.zone.y1);
    if (active.length === 0) continue;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 25) continue;
      const [h, s, v] = rgbToHsv(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
      for (const step of active) {
        if (!matches(step.zone.test, h, s, v)) continue;
        const sw = step.swatch;
        const s2 = sw.sat !== undefined ? Math.min(s, sw.sat) : s;
        const v2 = v * (sw.val ?? 1);
        const [r, g, b] = hsvToRgb(sw.hue, s2, v2);
        data[i] = r * 255;
        data[i + 1] = g * 255;
        data[i + 2] = b * 255;
        break;
      }
    }
  }
}

