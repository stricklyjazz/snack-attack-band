import Phaser from 'phaser';
import { onWindowKey } from './keys';

/*
 * Snack Attack Band - the "HOW TO PLAY" card shown before every boss fight.
 *
 * A dimmed screen with a big card: a pink title, three short lines (each with
 * a picture on the left) and a yellow "Let's go!" button (or Enter / Space).
 * Nothing in the fight moves until the button is pressed.
 *
 *   showHowToPlay(this, root, 'BOSS CONCERT!', [
 *     { picture: (box) => ..., text: 'Type the key in the star.' },
 *     ...
 *   ], () => startTheFight());
 */

const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';

export type HowToRow = {
  picture: (box: Phaser.GameObjects.Container) => void; // draw a picture centered at (0, 0), about 120 px
  text: string;
};

export function showHowToPlay(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  title: string,
  rows: HowToRow[],
  onStart: () => void,
) {
  const layer = scene.add.container(0, 0);
  root.add(layer);
  layer.add(scene.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.78));

  const cardW = 1320;
  const cardH = 230 + rows.length * 150 + 120;
  const top = 540 - cardH / 2;
  const card = scene.add.graphics();
  card.fillStyle(PANEL, 0.98);
  card.fillRoundedRect(960 - cardW / 2, top, cardW, cardH, 44);
  card.lineStyle(6, 0xffffff, 1);
  card.strokeRoundedRect(960 - cardW / 2, top, cardW, cardH, 44);
  layer.add(card);

  // Title banner
  const bw = 720;
  const bh = 104;
  const bg = scene.add.graphics();
  bg.fillStyle(PINK, 1);
  bg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
  bg.lineStyle(6, 0xffffff, 1);
  bg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
  const bt = scene.add.text(0, 3, title, { fontFamily: FONT, fontSize: '64px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
  if (bt.width > bw - 60) bt.setScale((bw - 60) / bt.width);
  layer.add(scene.add.container(960, top, [bg, bt]));
  layer.add(
    scene.add
      .text(960, top + 100, 'HOW TO PLAY', { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: '#ffd633' })
      .setOrigin(0.5),
  );

  // The rows: picture on the left, short big text on the right
  rows.forEach((row, i) => {
    const y = top + 220 + i * 150;
    const num = scene.add.graphics();
    num.fillStyle(YELLOW, 1);
    num.fillCircle(395, y, 30);
    layer.add(num);
    layer.add(scene.add.text(395, y + 2, String(i + 1), { fontFamily: FONT, fontSize: '36px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5));
    const pic = scene.add.container(535, y);
    row.picture(pic);
    layer.add(pic);
    const t = scene.add
      .text(640, y, row.text, { fontFamily: FONT, fontSize: '40px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0, 0.5);
    if (t.width > 930) t.setScale(930 / t.width); // keep every line on one row
    layer.add(t);
    // rows appear one after another
    for (const o of [num, pic, t]) {
      o.setAlpha(0);
      scene.tweens.add({ targets: o, alpha: 1, duration: 250, delay: 250 + i * 300 });
    }
  });

  // Let's go!
  const w = 400;
  const h = 96;
  const btn = scene.add.container(960, top + cardH - 70);
  const g = scene.add.graphics();
  g.fillStyle(YELLOW, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.lineStyle(5, 0xffffff, 1);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  btn.add([g, scene.add.text(0, 1, "Let's go!", { fontFamily: FONT, fontSize: '50px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5)]);
  btn.setSize(w, h);
  btn.setInteractive({ useHandCursor: true });
  layer.add(btn);
  scene.tweens.add({ targets: btn, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    scene.tweens.add({
      targets: layer,
      alpha: 0,
      duration: 250,
      onComplete: () => {
        layer.destroy();
        onStart();
      },
    });
  };
  btn.on('pointerdown', go);
  onWindowKey(scene, (e) => {
    if (!done && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      go();
    }
  });
}

/** Picture helpers for the rows. */
export const pics = {
  /** The yellow star with a letter in it. */
  star(scene: Phaser.Scene, letter = 'F') {
    return (box: Phaser.GameObjects.Container) => {
      const g = scene.add.graphics();
      g.fillStyle(YELLOW, 1);
      const pts: Phaser.Math.Vector2[] = [];
      for (let k = 0; k < 10; k++) {
        const r = k % 2 === 0 ? 62 : 30;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
      }
      g.fillPoints(pts, true);
      box.add([g, scene.add.text(0, 6, letter, { fontFamily: FONT, fontSize: '54px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5)]);
    };
  },
  /** A loaded picture, fit into about 120 x 120. */
  image(scene: Phaser.Scene, key: string, size = 120) {
    return (box: Phaser.GameObjects.Container) => {
      const img = scene.add.image(0, 0, key);
      img.setScale(Math.min(size / img.width, size / img.height));
      box.add(img);
    };
  },
  /** A big smiley "no losing" heart. */
  heart(scene: Phaser.Scene) {
    return (box: Phaser.GameObjects.Container) => {
      const g = scene.add.graphics();
      g.fillStyle(PINK, 1);
      g.fillCircle(-24, -14, 30);
      g.fillCircle(24, -14, 30);
      g.fillTriangle(-52, -2, 52, -2, 0, 52);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(-14, -14, 6);
      g.fillCircle(14, -14, 6);
      g.lineStyle(5, 0xffffff, 1);
      g.beginPath();
      g.arc(0, 2, 16, 0.2, Math.PI - 0.2, false);
      g.strokePath();
      box.add(g);
    };
  },
  /** A frozen letter: the star inside an ice block. */
  frozenStar(scene: Phaser.Scene, letter = 'K') {
    return (box: Phaser.GameObjects.Container) => {
      pics.star(scene, letter)(box);
      const g = scene.add.graphics();
      g.fillStyle(0xbfe9ff, 0.55);
      g.fillRoundedRect(-60, -56, 120, 116, 18);
      g.lineStyle(5, 0xffffff, 1);
      g.strokeRoundedRect(-60, -56, 120, 116, 18);
      box.add(g);
    };
  },
};
