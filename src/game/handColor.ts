import Phaser from 'phaser';

/*
 * Snack Attack Band - recoloring the Finger Guide hands.
 *
 * The hand pictures are drawn in one light skin tone. To show any color,
 * every SKIN pixel is recolored:  new = chosen color x (pixel / reference skin)
 * so the shading and creases stay. The dark outline and the colored nails
 * are left exactly as they are.
 */

/** The 14 quick colors: 10 skin tones from fair to very deep, then lavender, sky, mint, pink. */
export const SWATCHES = [
  '#ffe2ce', '#fecbae', '#f0be8c', '#dea578', '#c68a60', '#aa704c', '#8c5a3c',
  '#69422e', '#4c3023', '#34211a', '#c49cf5', '#78c3ff', '#7de4af', '#ff96c8',
];
export const DEFAULT_HAND_COLOR = '#aa704c';

// The average skin color in the hand pictures
const REF = [253, 199, 170];

// Every hand picture the game uses (texture key -> file)
export const HAND_TEXTURES: Record<string, string> = {
  hand_L_base: 'hands/pieces_light/L_light_base.png',
  hand_R_base: 'hands/pieces_light/R_light_base.png',
  hand_lp: 'hands/pieces_light/L_light_lp.png',
  hand_lr: 'hands/pieces_light/L_light_lr.png',
  hand_lm: 'hands/pieces_light/L_light_lm.png',
  hand_li: 'hands/pieces_light/L_light_li.png',
  hand_ri: 'hands/pieces_light/R_light_ri.png',
  hand_rm: 'hands/pieces_light/R_light_rm.png',
  hand_rr: 'hands/pieces_light/R_light_rr.png',
  hand_rp: 'hands/pieces_light/R_light_rp.png',
};

export function preloadHands(scene: Phaser.Scene) {
  for (const [key, file] of Object.entries(HAND_TEXTURES)) scene.load.image(key, file);
}

export function hexToRgb(hex: string): [number, number, number] {
  const c = Phaser.Display.Color.HexStringToColor(hex);
  return [c.red, c.green, c.blue];
}

/** Is this pixel skin? (soft peach colors; not the dark outline, not the bright nails) */
export function isSkin(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 140) return false; // too dark: outline
  const s = (max - min) / max;
  if (s > 0.56) return false; // too colorful: outline or nail
  const d = max - min || 1;
  let h: number;
  if (max === r) h = (((g - b) / d) % 6) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  if (h < 0) h += 360;
  return h <= 40 || h >= 345;
}

/** Recolor the skin of a picture (canvas pixels are changed in place). */
export function recolorPixels(data: Uint8ClampedArray, hex: string) {
  const [tr, tg, tb] = hexToRgb(hex);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 10) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (!isSkin(r, g, b)) continue;
    data[i] = Math.min(255, (tr * r) / REF[0]);
    data[i + 1] = Math.min(255, (tg * g) / REF[1]);
    data[i + 2] = Math.min(255, (tb * b) / REF[2]);
  }
}

/** A recolored copy of a picture, as a canvas (optionally smaller). */
export function recoloredCanvas(src: CanvasImageSource & { width: number; height: number }, hex: string, scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(src.width * scale));
  canvas.height = Math.max(1, Math.round(src.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  recolorPixels(img.data, hex);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Make sure recolored copies of all hand pictures exist for this color.
 * Returns a function that gives the texture key to use for a hand picture.
 */
export function ensureHandTextures(scene: Phaser.Scene, hex: string): (key: string) => string {
  const tag = hex.replace('#', '').toLowerCase();
  for (const key of Object.keys(HAND_TEXTURES)) {
    const colored = `${key}_${tag}`;
    if (scene.textures.exists(colored) || !scene.textures.exists(key)) continue;
    const src = scene.textures.get(key).getSourceImage() as HTMLImageElement;
    scene.textures.addCanvas(colored, recoloredCanvas(src, hex));
  }
  return (key: string) => (scene.textures.exists(`${key}_${tag}`) ? `${key}_${tag}` : key);
}
