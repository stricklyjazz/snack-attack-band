import Phaser from 'phaser';

/*
 * Snack Attack Band - shared pieces for the menus drawn on a big vinyl
 * record (Pause and Settings). Everything uses the 1920 x 1080 design canvas.
 */

export const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
export const MENU_PURPLE = '#481b6f';

const DESIGN_W = 1920;
const DESIGN_H = 1080;

/** A dark see-through layer over the whole window, then a scaled 1920x1080 container. */
export function makeMenuRoot(scene: Phaser.Scene, dimAlpha = 0.72): Phaser.GameObjects.Container {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x0e0626, dimAlpha);
  dim.setInteractive(); // catches clicks so the game underneath can't be clicked
  const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
  const root = scene.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
  root.setScale(fit);
  return root;
}

/** The big record: yellow rim, black grooves, cream label with a pink ring, and a pink title banner. */
export function drawVinylMenu(scene: Phaser.Scene, root: Phaser.GameObjects.Container, title: string, bannerW = 556) {
  const cx = 960;
  const cy = 540;
  const record = scene.add.container(cx, cy);
  const g = scene.add.graphics();

  g.fillStyle(0xffd633, 1);
  g.fillCircle(0, 0, 500); // yellow rim
  g.fillStyle(0x1c1231, 1);
  g.fillCircle(0, 0, 490); // vinyl
  // grooves
  for (let r = 470; r > 400; r -= 7) {
    g.lineStyle(1.5, 0x3a2d5c, 0.55);
    g.strokeCircle(0, 0, r);
  }
  // shine: two soft light wedges
  g.fillStyle(0xffffff, 0.06);
  g.slice(0, 0, 488, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(-25), false);
  g.fillPath();
  g.slice(0, 0, 488, Phaser.Math.DegToRad(120), Phaser.Math.DegToRad(155), false);
  g.fillPath();
  // label
  g.fillStyle(0xff50a5, 1);
  g.fillCircle(0, 0, 382);
  g.fillStyle(0xffe095, 1);
  g.fillCircle(0, 0, 376);
  g.fillStyle(0xfff6d6, 1);
  g.fillCircle(0, 0, 370);
  record.add(g);
  root.add(record);

  // Pop in
  record.setScale(0.85).setAlpha(0);
  scene.tweens.add({ targets: record, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });

  // Pink title banner
  const h = 110;
  const banner = scene.add.container(cx, 95);
  const b = scene.add.graphics();
  b.fillStyle(0xff4f9a, 1);
  b.fillRoundedRect(-bannerW / 2, -h / 2, bannerW, h, h / 2);
  b.lineStyle(6, 0xffffff, 1);
  b.strokeRoundedRect(-bannerW / 2, -h / 2, bannerW, h, h / 2);
  const t = scene.add
    .text(0, 2, title, { fontFamily: FONT, fontSize: '68px', fontStyle: '700', color: '#ffffff' })
    .setOrigin(0.5);
  banner.add([b, t]);
  root.add(banner);
  banner.setScale(0);
  scene.tweens.add({ targets: banner, scale: 1, duration: 350, delay: 80, ease: 'Back.easeOut' });
}

/** A chunky rounded button with a darker bottom edge (looks pressable). */
export function makeMenuButton(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    fill: number;
    edge: number;
    text: string;
    textColor: string;
    fontSize: number;
    icon?: (g: Phaser.GameObjects.Graphics, color: number) => void;
    iconColor?: number;
    iconX?: number;
  },
) {
  const { x, y, w, h } = opts;
  const btn = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(opts.edge, 1);
  g.fillRoundedRect(-w / 2, -h / 2 + 8, w, h, h / 2);
  g.fillStyle(opts.fill, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.lineStyle(4, 0xffffff, 0.9);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  btn.add(g);

  const t = scene.add
    .text(0, 1, opts.text, { fontFamily: FONT, fontSize: `${opts.fontSize}px`, fontStyle: '700', color: opts.textColor })
    .setOrigin(0.5);

  if (opts.icon) {
    const icon = scene.add.graphics();
    opts.icon(icon, opts.iconColor ?? 0x3c145a);
    // put the icon and the text side by side, centered together
    const gap = 26;
    const iconW = 56;
    const total = iconW + gap + t.width;
    icon.setX(-total / 2 + iconW / 2);
    t.setX(-total / 2 + iconW + gap + t.width / 2);
    btn.add(icon);
  }
  btn.add(t);

  btn.setSize(w, h);
  btn.setInteractive({ useHandCursor: true });
  btn.on('pointerover', () => scene.tweens.add({ targets: btn, scale: 1.04, duration: 100 }));
  btn.on('pointerout', () => scene.tweens.add({ targets: btn, scale: 1, duration: 100 }));
  root.add(btn);
  return btn;
}

// ---------- Simple icons (drawn around 0,0, about 56 px big) ----------

export function iconPlay(g: Phaser.GameObjects.Graphics, color: number) {
  g.fillStyle(color, 1);
  g.fillTriangle(-20, -26, -20, 26, 24, 0);
}

export function iconRestart(g: Phaser.GameObjects.Graphics, color: number) {
  g.lineStyle(7, color, 1);
  g.beginPath();
  g.arc(0, 0, 21, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(260), false);
  g.strokePath();
  g.fillStyle(color, 1);
  g.fillTriangle(6, -30, 22, -14, 2, -10);
}

export function iconGear(g: Phaser.GameObjects.Graphics, color: number) {
  g.fillStyle(color, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.fillCircle(Math.cos(a) * 22, Math.sin(a) * 22, 7);
  }
  g.fillCircle(0, 0, 21);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(0, 0, 8);
}

export function iconHouse(g: Phaser.GameObjects.Graphics, color: number) {
  g.fillStyle(color, 1);
  g.fillTriangle(-30, -2, 0, -30, 30, -2);
  g.fillRect(-20, -4, 40, 30);
}
