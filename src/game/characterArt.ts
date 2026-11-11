import Phaser from 'phaser';
import {
  BODIES,
  HATS,
  HEADS,
  INSTRUMENT_ART,
  colorKey,
  hatFit,
  swatchFor,
  type Character,
  type ColorZone,
  type Swatch,
} from './character';
import { recolorData } from './characterColor';

/*
 * Snack Attack Band - drawing the player's character.
 *
 *   preloadCharacterArt(this)                 // in preload()
 *   const c = makeCharacter(this, character, 'Guitar', 520)   // a container
 *   c.setPosition(x, feetY)                   // (0, 0) is between the feet
 *
 * Recolored pictures are made once on a canvas and kept as textures.
 */

const PARTS = [
  ...HEADS.map((h) => h.id),
  ...BODIES.flatMap((b) => [b.id, `${b.id}_nogloves`]),
  ...HATS.map((h) => h.id),
  ...Object.values(INSTRUMENT_ART).flatMap((i) => [
    i.id,
    ...(i.parts.length > 0 ? [`${i.id}_body`] : []),
    ...i.parts.map((p) => `${i.id}_${p.name}`),
  ]),
];

export function preloadCharacterArt(scene: Phaser.Scene) {
  for (const id of PARTS) {
    if (!scene.textures.exists(`ch_${id}`)) scene.load.image(`ch_${id}`, `character/${id}.png`);
  }
}

/** The texture key of a part, recolored (made once, then reused). */
function partTexture(scene: Phaser.Scene, id: string, steps: { zone: ColorZone; swatch: Swatch }[]): string {
  const key = colorKey(id, steps);
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(`ch_${id}`).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  recolorData(img.data, canvas.width, canvas.height, steps);
  ctx.putImageData(img, 0, 0);
  scene.textures.addCanvas(key, canvas);
  return key;
}

function steps(...list: [ColorZone | undefined, Swatch | undefined][]) {
  return list.filter(([z, s]) => z && s).map(([zone, swatch]) => ({ zone: zone!, swatch: swatch! }));
}

// ---------- The whole character ----------

/** Texture keys for a character's parts (with its colors). */
export function characterTextures(scene: Phaser.Scene, c: Character, holding: boolean) {
  const body = BODIES.find((b) => b.id === c.body) ?? BODIES[0];
  const head = HEADS.find((h) => h.id === c.head) ?? HEADS[0];
  const hat = HATS.find((h) => h.id === c.hat);
  const bodyId = holding ? `${body.id}_nogloves` : body.id;
  return {
    body: partTexture(
      scene,
      bodyId,
      steps([body.shirt, swatchFor(c, 'shirt')], [body.pants, swatchFor(c, 'pants')], [body.shoes, swatchFor(c, 'shoes')]),
    ),
    head: partTexture(scene, head.id, steps([head.flavor, swatchFor(c, 'flavor')])),
    hat: hat ? partTexture(scene, hat.id, steps([hat.color, swatchFor(c, 'hat')])) : null,
  };
}

/**
 * The character as one container, standing with its feet at (0, 0).
 * `instrument` is a My Song World instrument name (or null for empty hands).
 * `bodyHeight` = height of the body from neck to feet (the head adds more).
 * Call playNote(container) to make it play one note (on every right key).
 */
export function makeCharacter(
  scene: Phaser.Scene,
  c: Character,
  instrument: string | null,
  bodyHeight = 520,
): Phaser.GameObjects.Container {
  const art = instrument ? INSTRUMENT_ART[instrument] : undefined;
  const tex = characterTextures(scene, c, !!art);
  const bodyPart = BODIES.find((b) => b.id === c.body) ?? BODIES[0];
  const headPart = HEADS.find((h) => h.id === c.head) ?? HEADS[0];
  const box = scene.add.container(0, 0);

  const body = scene.add.image(0, 0, tex.body).setOrigin(0.5, 1);
  const s = bodyHeight / body.height;
  body.setScale(s);
  const BW = body.displayWidth;
  const top = -bodyHeight;

  const head = scene.add.image(0, top + bodyHeight * (headPart.sink ?? 0.07), tex.head).setOrigin(0.5, 1);
  head.setScale((BW * 1.08) / head.width);
  const headTop = head.y - head.displayHeight;
  let highest = headTop;

  box.add([body, head]);

  if (tex.hat && c.hat) {
    const fit = hatFit(c.head, c.hat);
    const hat = scene.add.image(0, 0, tex.hat).setOrigin(0.5, 0);
    hat.setScale((head.displayWidth * fit.width) / hat.width);
    hat.setY(headTop - hat.displayHeight * fit.above);
    box.add(hat);
    highest = Math.min(highest, hat.y);
  }

  if (art) {
    const k = (BW * art.scale) / art.w;
    let left: number;
    let instTop: number;
    if (art.mouth) {
      // blown or sung into: this point of the picture goes to the mouth
      const mx = art.mouth.dx * BW;
      const my = headTop + head.displayHeight * headPart.mouth + art.mouth.below * head.displayHeight;
      left = mx - art.mouth.ax * k;
      instTop = my - art.mouth.ay * k;
    } else {
      // held in the hands
      left = -BW / 2 + bodyPart.hands[0] * s - (art.w * k) / 2;
      instTop = top + bodyPart.hands[1] * s + art.dy * bodyHeight - art.h * k * 0.55;
    }
    // the instrument is its own little container, centered, so it can tilt
    const inst = scene.add.container(left + (art.w * k) / 2, instTop + (art.h * k) / 2);
    inst.setScale(k);
    const bodyKey = art.parts.length > 0 ? `ch_${art.id}_body` : `ch_${art.id}`;
    inst.add(scene.add.image(-art.w / 2, -art.h / 2, bodyKey).setOrigin(0, 0));
    const pieces = art.parts.map((p) => {
      const img = scene.add.image(p.px - art.w / 2, p.py - art.h / 2, `ch_${art.id}_${p.name}`);
      img.setOrigin((p.px - p.x) / img.width, (p.py - p.y) / img.height);
      inst.add(img);
      return { img, part: p, x: img.x, y: img.y };
    });
    box.add(inst);
    highest = Math.min(highest, instTop);

    // ---- playing one note ----
    let count = 0;
    const baseY = inst.y;
    const fxX = left + art.fx[0] * k;
    const fxY = instTop + art.fx[1] * k;
    box.setData('play', () => {
      const which = count++;
      pieces.forEach((pc, i) => {
        if (art.alternate && i !== which % pieces.length) return;
        scene.tweens.killTweensOf(pc.img);
        pc.img.setPosition(pc.x, pc.y).setAngle(0);
        scene.tweens.add({
          targets: pc.img,
          angle: pc.part.rotate ?? 0,
          x: pc.x + (pc.part.dx ?? 0),
          y: pc.y + (pc.part.dy ?? 0),
          duration: 80,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      });
      scene.tweens.killTweensOf(inst);
      inst.setAngle(0).setY(baseY);
      scene.tweens.add({
        targets: inst,
        angle: art.whole.rotate ?? 0,
        y: baseY + (art.whole.dy ?? 0) * k * 3,
        duration: 90,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      if (art.effect === 'bam') bam(scene, box, fxX, fxY, BW);
      else musicNote(scene, box, fxX, fxY, BW, which);
    });
  }
  box.setData('height', -highest);
  return box;
}

/** Make the character play one note (does nothing without an instrument). */
export function playNote(box: Phaser.GameObjects.Container | undefined) {
  const play = box?.getData('play') as (() => void) | undefined;
  play?.();
}

/** A yellow music note that floats up and fades. */
function musicNote(scene: Phaser.Scene, box: Phaser.GameObjects.Container, x: number, y: number, BW: number, n: number) {
  const size = BW * 0.09;
  const g = scene.add.graphics({ x: x + (n % 2 ? size : -size * 0.4), y });
  g.fillStyle(0x3c145a, 1);
  g.fillEllipse(0, 0, size * 1.25, size);
  g.fillRect(size * 0.42, -size * 2.4, size * 0.3, size * 2.4);
  g.fillStyle(0xffd633, 1);
  g.fillEllipse(0, 0, size * 1.0, size * 0.75);
  g.fillRect(size * 0.47, -size * 2.3, size * 0.2, size * 2.3);
  box.add(g);
  scene.tweens.add({
    targets: g,
    y: y - BW * 0.5,
    x: g.x + (n % 2 ? 1 : -1) * BW * 0.12,
    alpha: 0,
    angle: n % 2 ? 15 : -15,
    duration: 650,
    ease: 'Sine.easeOut',
    onComplete: () => g.destroy(),
  });
}

/** Little yellow lines bursting out where the drum is hit. */
function bam(scene: Phaser.Scene, box: Phaser.GameObjects.Container, x: number, y: number, BW: number) {
  const g = scene.add.graphics({ x, y });
  g.lineStyle(BW * 0.025, 0xffd633, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.lineBetween(Math.cos(a) * BW * 0.12, Math.sin(a) * BW * 0.06, Math.cos(a) * BW * 0.22, Math.sin(a) * BW * 0.11);
  }
  g.setScale(0.6);
  box.add(g);
  scene.tweens.add({ targets: g, scale: 1.3, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
}

/** How tall the whole character is (feet to the top of the hat or instrument). */
export function characterHeight(box: Phaser.GameObjects.Container): number {
  return (box.getData('height') as number) ?? 600;
}
