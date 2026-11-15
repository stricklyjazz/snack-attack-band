import Phaser from 'phaser';

/*
 * Snack Attack Band - the DJ-style on-screen keyboard (bottom right of the
 * gameplay screen). It's its own file so other screens can reuse it later.
 *
 *   const kb = new DJKeyboard(this, root);   // root = the 1920x1080 container
 *   kb.setTarget('F');                       // only this key glows yellow ("press me!")
 *   kb.press('F');                           // flash a key (when it's typed)
 *   kb.setVisible(false);                    // hide it (Settings > Show Keyboard OFF)
 *   kb.setFrozen(true);                      // boss concert: keys become ice blocks
 *
 * All other keys stay dim, as designed.
 */

const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

// Colors picked from the mockup
const PANEL = 0x12082d;
const KEY_FILL = 0x462882;
const KEY_BORDER = 0x966edc;
const KEY_TEXT = '#c8b9f0';
const KEY_PRESSED = 0x8a5ce0;
const YELLOW = 0xffd633;
const NAVY_TEXT = '#3c145a';
const ICE_FILL = 0xd3effb;
const ICE_PRESSED = 0xffffff;
const ICE_BORDER = 0x9ed6ee;
const ICE_SHINE = 0x8cc6e0;

// Panel and key layout (mockup pixels)
const PANEL_X = 1015;
const PANEL_Y = 612;
const PANEL_W = 853;
const PANEL_H = 416;
const KEY = 70; // key size
const STEP = 80; // distance between keys
const ROWS = [
  { keys: 'QWERTYUIOP', x: 1080, y: 680 },
  { keys: 'ASDFGHJKL', x: 1138, y: 768 },
  { keys: 'ZXCVBNM', x: 1236, y: 856 },
];
const SPACE = { x: 1441, y: 939, w: 458, h: 54 };

type KeyParts = {
  box: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  frame: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  lesson: boolean;
  w?: number; // wide keys (the space bar); normal keys are KEY x KEY
  h?: number;
};

export default class DJKeyboard {
  private scene: Phaser.Scene;
  private keys: Record<string, KeyParts> = {};
  private ring: Phaser.GameObjects.Graphics;
  private ringTween?: Phaser.Tweens.Tween;
  private target: string | null = null;
  private frozen = false;
  private parts: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Container)[] = [];

  constructor(scene: Phaser.Scene, root: Phaser.GameObjects.Container) {
    this.scene = scene;

    // Dark panel with a white border
    const panel = scene.add.graphics();
    panel.fillStyle(PANEL, 1);
    panel.fillRoundedRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 40);
    panel.lineStyle(4, 0xffffff, 1);
    panel.strokeRoundedRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 40);
    root.add(panel);
    this.parts.push(panel);

    for (const row of ROWS) {
      row.keys.split('').forEach((k, i) => this.makeKey(root, k, row.x + i * STEP, row.y));
    }

    // Space bar: a wide key named ' ' (it glows like any other key when it's the target)
    this.makeKey(root, ' ', SPACE.x, SPACE.y, SPACE.w, SPACE.h);

    // Soft pulsing yellow glow behind the target key
    this.ring = scene.add.graphics();
    for (let r = KEY / 2 + 26; r > KEY / 2; r -= 5) {
      this.ring.fillStyle(YELLOW, 0.12);
      this.ring.fillRoundedRect(-r, -r, r * 2, r * 2, 22);
    }
    this.ring.setVisible(false);
    // put the glow underneath all the keys
    root.addAt(this.ring, root.getIndex(panel) + 1);
  }

  private makeKey(root: Phaser.GameObjects.Container, k: string, x: number, y: number, w = KEY, h = KEY) {
    const s = this.scene;
    const box = s.add.container(x, y);
    const frame = s.add.graphics(); // yellow frame for lesson keys (hidden until needed)
    const face = s.add.graphics();
    const label = s.add
      .text(0, -1, k === ' ' ? 'space' : k, { fontFamily: FONT, fontSize: k === ' ' ? '26px' : '38px', fontStyle: '700', color: KEY_TEXT })
      .setOrigin(0.5);
    box.add([frame, face, label]);
    root.add(box);
    this.parts.push(box);
    this.keys[k] = { box, face, frame, label, lesson: false, w, h };
    this.drawKey(k, false);
  }

  private drawKey(k: string, pressed: boolean) {
    const p = this.keys[k];
    const W = p.w ?? KEY;
    const H = p.h ?? KEY;
    const h = H / 2;
    const hw = W / 2;
    p.face.clear();
    p.frame.clear();
    if (p.lesson) {
      // Yellow glow frame around the key, then a yellow key with a white edge
      p.frame.fillStyle(YELLOW, 0.35);
      p.frame.fillRoundedRect(-hw - 14, -h - 14, W + 28, H + 28, 22);
      p.frame.fillStyle(0xffdc3c, 1);
      p.frame.fillRoundedRect(-hw - 8, -h - 8, W + 16, H + 16, 18);
      p.face.fillStyle(pressed ? 0xfff3a6 : YELLOW, 1);
      p.face.fillRoundedRect(-hw, -h, W, H, 12);
      p.face.lineStyle(4, 0xffffff, 1);
      p.face.strokeRoundedRect(-hw + 4, -h + 4, W - 8, H - 8, 10);
      p.label.setColor(NAVY_TEXT).setVisible(true);
    } else if (this.frozen) {
      // An ice block with no letter: light blue, a white shine on top, a small glint
      p.face.fillStyle(pressed ? ICE_PRESSED : ICE_FILL, 1);
      p.face.fillRoundedRect(-hw, -h, W, H, 12);
      p.face.lineStyle(3, ICE_BORDER, 1);
      p.face.strokeRoundedRect(-hw, -h, W, H, 12);
      p.face.lineStyle(3, 0xffffff, 0.95);
      p.face.beginPath();
      p.face.moveTo(-hw + 10, -h + 14);
      p.face.lineTo(-hw + 22, -h + 7);
      p.face.lineTo(hw - 12, -h + 7);
      p.face.strokePath();
      p.face.lineStyle(2, ICE_SHINE, 0.9);
      p.face.lineBetween(-hw + 12, h - 14, -hw + 28, h - 22);
      p.label.setVisible(false);
    } else {
      p.label.setVisible(true);
      p.face.fillStyle(pressed ? KEY_PRESSED : KEY_FILL, 1);
      p.face.fillRoundedRect(-hw, -h, W, H, 12);
      p.face.lineStyle(3, KEY_BORDER, 1);
      p.face.strokeRoundedRect(-hw, -h, W, H, 12);
      p.label.setColor(pressed ? '#ffffff' : KEY_TEXT);
    }
  }

  /** Put yellow frames on this lesson's keys (e.g. ['F', 'J']). */
  setLessonKeys(lessonKeys: string[]) {
    for (const k of Object.keys(this.keys)) {
      this.keys[k].lesson = lessonKeys.includes(k);
      this.drawKey(k, false);
    }
  }

  /** Boss concert: every key except the glowing one turns into an ice block. */
  setFrozen(frozen: boolean) {
    this.frozen = frozen;
    for (const k of Object.keys(this.keys)) this.drawKey(k, false);
  }

  /** Show or hide the whole keyboard. */
  setVisible(visible: boolean) {
    for (const p of this.parts) p.setVisible(visible);
    if (visible && !this.target) this.ring.setVisible(false);
  }

  /** Make one key glow yellow (or pass null so no key glows). */
  setTarget(k: string | null) {
    this.ringTween?.stop();
    if (this.target) {
      this.keys[this.target].lesson = false;
      this.drawKey(this.target, false);
    }
    const key = k ? k.toUpperCase() : null;
    const p = key ? this.keys[key] : undefined;
    this.target = p && key ? key : null;
    if (!p || !key) {
      this.ring.setVisible(false);
      return;
    }
    p.lesson = true;
    this.drawKey(key, false);
    // the glow is drawn for a square key: stretch it for the space bar
    const sx = (p.w ?? KEY) / KEY;
    const sy = (p.h ?? KEY) / KEY;
    this.ring.setPosition(p.box.x, p.box.y).setScale(sx, sy).setAlpha(1).setVisible(true);
    this.ringTween = this.scene.tweens.add({
      targets: this.ring,
      scaleX: sx * (sx > 1 ? 1.04 : 1.15),
      scaleY: sy * 1.15,
      alpha: 0.5,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Flash a key as if it was pressed. */
  press(k: string) {
    const p = this.keys[k.toUpperCase()];
    if (!p) return;
    const key = k.toUpperCase();
    this.drawKey(key, true);
    this.scene.tweens.add({
      targets: p.box,
      scale: 0.88,
      duration: 70,
      yoyo: true,
      onComplete: () => this.drawKey(key, false),
    });
  }
}
