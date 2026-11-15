import Phaser from 'phaser';
import { FINGERS, type Zone } from './newKeys';
import { ensureHandTextures, preloadHands } from './handColor';

/*
 * Snack Attack Band - the Finger Guide.
 *
 * A big keyboard (keys colored by which finger types them) with two hands
 * under it. The finger that should type the glowing key stretches up onto
 * it, and Chip says which finger to use. It pops up over the level when the
 * player needs help, and hides again once the right key is typed.
 *
 *   FingerGuide.preload(this);                   // in the scene's preload
 *   const guide = new FingerGuide(this, root, '#aa704c'); // root = the 1920x1080 container
 *   guide.setColor('#78c3ff');                   // change the hand color
 *   guide.show('F');
 *   guide.pressAndHide();                        // after the right key was typed
 *
 * The hand pictures (public/hands/pieces_light) are each hand's palm ("base")
 * plus 4 separate fingers, so a finger can stretch on its own. The thumbs
 * are part of the palm.
 */

const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

// Finger-zone colors (the same as the New Keys screen)
const ZONE: Record<Zone, { border: number; fill: number }> = {
  pinky: { border: 0xf08ac0, fill: 0x6f4b5c },
  ring: { border: 0xf0a14a, fill: 0x6f573c },
  middle: { border: 0xf2d65a, fill: 0x6f663e },
  pointer: { border: 0x78dc8c, fill: 0x446048 },
};

// Keyboard layout inside the guide (key centers, design pixels)
const ROWS = [
  { keys: 'QWERTYUIOP', x: 542, y: 530 },
  { keys: 'ASDFGHJKL;', x: 564, y: 618 },
  { keys: 'ZXCVBNM', x: 608, y: 706 },
];
const KEY = 76;
const STEP = 88;
const PANEL = { x: 472, y: 472, w: 976, h: 512 };
const SPACE_BAR = { x: 960, y: 880, w: 260, h: 50 }; // right above the two thumbs

// Where each finger piece sits on its palm picture (from L_meta.json / R_meta.json)
type Piece = { id: string; x: number; y: number; tipX: number };
const LEFT: Piece[] = [
  { id: 'lp', x: 98, y: 210, tipX: 144 },
  { id: 'lr', x: 212, y: 88, tipX: 267 },
  { id: 'lm', x: 338, y: 28, tipX: 403 },
  { id: 'li', x: 452, y: 95, tipX: 553 },
];
const RIGHT: Piece[] = [
  { id: 'ri', x: 226, y: 94, tipX: 279 },
  { id: 'rm', x: 362, y: 26, tipX: 422 },
  { id: 'rr', x: 489, y: 88, tipX: 560 },
  { id: 'rp', x: 599, y: 210, tipX: 685 },
];
const HAND_SCALE = 0.65;
const LEFT_HAND_AT = { x: 468, y: 644 }; // top-left of the left palm picture
const RIGHT_HAND_AT = { x: 911, y: 644 };
const PIECE_ID: Record<string, string> = {
  'left-pinky': 'lp', 'left-ring': 'lr', 'left-middle': 'lm', 'left-pointer': 'li',
  'right-pointer': 'ri', 'right-middle': 'rm', 'right-ring': 'rr', 'right-pinky': 'rp',
};

type FingerSprite = {
  img: Phaser.GameObjects.Image;
  knuckle: Phaser.Math.Vector2; // where it bends (bottom middle of the piece)
  tip: Phaser.Math.Vector2; // fingertip when resting
};

export default class FingerGuide {
  /** Call this from the scene's preload(). */
  static preload(scene: Phaser.Scene) {
    preloadHands(scene);
    scene.load.image('chip_idle', 'characters/chip/chip_idle.png');
  }

  private scene: Phaser.Scene;
  private layer: Phaser.GameObjects.Container;
  private keys: Record<string, { box: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; x: number; y: number }> = {};
  private fingers: Record<string, FingerSprite> = {};
  private bubbleText!: Phaser.GameObjects.Text;
  private glow!: Phaser.GameObjects.Graphics;
  private current: string | null = null;
  private spaceBar!: Phaser.GameObjects.Graphics;
  private spaceLabel!: Phaser.GameObjects.Text;
  private activeFinger: FingerSprite | null = null;
  showing = false;
  private colorKey: (key: string) => string = (k) => k;
  private palms: { img: Phaser.GameObjects.Image; side: string; cropH: number }[] = [];
  private fingerKeys: Record<string, string> = {};

  constructor(scene: Phaser.Scene, root: Phaser.GameObjects.Container, color: string) {
    this.scene = scene;
    this.colorKey = ensureHandTextures(scene, color);
    this.layer = scene.add.container(0, 0);
    root.add(this.layer);

    // Dim the game behind the guide
    this.layer.add(scene.add.rectangle(960, 540, 1920, 1080, 0x0e0626, 0.62));

    // Panel
    const panel = scene.add.graphics();
    panel.fillStyle(0x140a33, 0.97);
    panel.fillRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 40);
    this.layer.add(panel);

    // Soft glow behind the target key
    this.glow = scene.add.graphics();
    for (let r = KEY / 2 + 30; r > KEY / 2; r -= 6) {
      this.glow.fillStyle(0xffd633, 0.12);
      this.glow.fillRoundedRect(-r, -r, r * 2, r * 2, 24);
    }
    this.layer.add(this.glow);
    scene.tweens.add({ targets: this.glow, scale: 1.12, alpha: 0.6, duration: 450, yoyo: true, repeat: -1 });

    // Keys
    for (const row of ROWS) {
      row.keys.split('').forEach((k, i) => {
        const x = row.x + i * STEP;
        const y = row.y;
        const box = scene.add.graphics({ x, y });
        const label = scene.add
          .text(x, y - 1, k, { fontFamily: FONT, fontSize: '38px', fontStyle: '700', color: '#ffffff' })
          .setOrigin(0.5);
        this.layer.add([box, label]);
        this.keys[k] = { box, label, x, y };
        this.drawKey(k, false);
      });
    }

    // Space bar (moved on top of the hands below, so it can be seen)
    this.spaceBar = scene.add.graphics({ x: SPACE_BAR.x, y: SPACE_BAR.y });
    this.spaceLabel = scene.add
      .text(SPACE_BAR.x, SPACE_BAR.y - 1, 'space', { fontFamily: FONT, fontSize: '28px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    this.layer.add([this.spaceBar, this.spaceLabel]);
    this.drawSpace(false);

    // Hands (the palms are cropped so they stop at the bottom of the panel)
    const hands = scene.add.container(0, 0);
    this.addHand(hands, 'L', LEFT, LEFT_HAND_AT);
    this.addHand(hands, 'R', RIGHT, RIGHT_HAND_AT);
    this.layer.add(hands);
    // the palms cover the bottom of the panel: put the space bar on top of them, right under the thumbs
    this.layer.bringToTop(this.spaceBar);
    this.layer.bringToTop(this.spaceLabel);

    // Panel border on top of everything inside it
    const border = scene.add.graphics();
    border.lineStyle(4, 0xffffff, 1);
    border.strokeRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 40);
    this.layer.add(border);

    // Chip and his speech bubble
    const chip = scene.add.image(245, 1010, 'chip_idle').setOrigin(0.5, 1);
    chip.setScale(420 / chip.height);
    const bubble = scene.add.graphics();
    bubble.fillStyle(0x571025, 1);
    bubble.fillRoundedRect(51, 251, 538, 178, 44);
    bubble.fillTriangle(186, 420, 262, 420, 250, 520);
    bubble.fillStyle(0xffffff, 1);
    bubble.fillRoundedRect(57, 257, 526, 166, 40);
    bubble.fillTriangle(194, 416, 256, 416, 248, 508);
    this.bubbleText = scene.add
      .text(320, 340, '', {
        fontFamily: FONT,
        fontSize: '38px',
        fontStyle: '700',
        color: '#3a1670',
        align: 'center',
        wordWrap: { width: 470 },
        lineSpacing: 10,
      })
      .setOrigin(0.5);
    this.layer.add([chip, bubble, this.bubbleText]);

    this.layer.setVisible(false).setAlpha(0);
  }

  private addHand(parent: Phaser.GameObjects.Container, side: string, pieces: Piece[], at: { x: number; y: number }) {
    const s = HAND_SCALE;
    const palm = this.scene.add.image(at.x, at.y, this.colorKey(`hand_${side}_base`)).setOrigin(0, 0).setScale(s);
    // show only the part of the palm above the bottom edge of the panel (minus the border)
    const visibleH = (PANEL.y + PANEL.h - 4 - at.y) / s;
    palm.setCrop(0, 0, palm.width, visibleH);
    parent.add(palm);
    this.palms.push({ img: palm, side, cropH: visibleH });
    for (const p of pieces) {
      const tex = this.scene.textures.get(`hand_${p.id}`).getSourceImage() as HTMLImageElement;
      const w = tex.width;
      const h = tex.height;
      // knuckle = bottom middle of the finger piece (2 px lower hides the seam)
      const knuckle = new Phaser.Math.Vector2(at.x + (p.x + w / 2) * s, at.y + (p.y + h + 2) * s);
      const tip = new Phaser.Math.Vector2(at.x + p.tipX * s, at.y + (p.y + 18) * s);
      const img = this.scene.add.image(knuckle.x, knuckle.y, this.colorKey(`hand_${p.id}`)).setOrigin(0.5, 1).setScale(s);
      this.fingerKeys[p.id] = `hand_${p.id}`;
      parent.add(img);
      this.fingers[p.id] = { img, knuckle, tip };
    }
  }

  private drawKey(k: string, lit: boolean) {
    const key = this.keys[k];
    if (!key) return;
    const z = ZONE[FINGERS[k].zone];
    const h = KEY / 2;
    key.box.clear();
    key.box.fillStyle(lit ? 0xffd633 : z.fill, 1);
    key.box.fillRoundedRect(-h, -h, KEY, KEY, 14);
    key.box.lineStyle(4, lit ? 0xfff2a8 : z.border, 1);
    key.box.strokeRoundedRect(-h, -h, KEY, KEY, 14);
    key.label.setColor(lit ? '#3c145a' : '#ffffff');
  }

  /** Change the hand color (Settings > Hand Color). */
  setColor(hex: string) {
    this.colorKey = ensureHandTextures(this.scene, hex);
    for (const p of this.palms) {
      p.img.setTexture(this.colorKey(`hand_${p.side}_base`));
      p.img.setCrop(0, 0, p.img.width, p.cropH);
    }
    for (const [id, f] of Object.entries(this.fingers)) f.img.setTexture(this.colorKey(this.fingerKeys[id]));
  }

  private drawSpace(lit: boolean) {
    const g = this.spaceBar;
    const hw = SPACE_BAR.w / 2;
    const hh = SPACE_BAR.h / 2;
    g.clear();
    g.fillStyle(lit ? 0xffd633 : 0x3a2d6a, 1);
    g.fillRoundedRect(-hw, -hh, SPACE_BAR.w, SPACE_BAR.h, 14);
    g.lineStyle(4, lit ? 0xfff2a8 : 0x8f80c8, 1);
    g.strokeRoundedRect(-hw, -hh, SPACE_BAR.w, SPACE_BAR.h, 14);
    this.spaceLabel.setColor(lit ? '#3c145a' : '#ffffff');
  }

  /** The space bar: light it up and tell which finger (a thumb). No finger stretches. */
  private showSpace() {
    if (this.current) this.drawKey(this.current, false);
    this.current = null;
    this.drawSpace(true);
    this.glow.setPosition(SPACE_BAR.x, SPACE_BAR.y);
    this.bubbleText.setText('Use your thumb for the space bar!');
    for (const f of Object.values(this.fingers)) {
      this.scene.tweens.killTweensOf(f.img);
      f.img.setAngle(0).setScale(HAND_SCALE);
    }
    this.activeFinger = null;
    if (!this.showing) {
      this.showing = true;
      this.scene.tweens.killTweensOf(this.layer);
      this.layer.setVisible(true);
      this.scene.tweens.add({ targets: this.layer, alpha: 1, duration: 220 });
    }
  }

  /** Show the guide for one letter: light the key, stretch the finger, Chip explains. */
  show(letter: string) {
    if (letter === ' ') {
      this.showSpace();
      return;
    }
    this.drawSpace(false);
    const k = letter.toUpperCase();
    const finger = FINGERS[k];
    const key = this.keys[k];
    if (!finger || !key) return;

    if (this.current && this.current !== k) this.drawKey(this.current, false);
    this.current = k;
    this.drawKey(k, true);
    this.glow.setPosition(key.x, key.y);
    this.bubbleText.setText(`Use your ${finger.zone} finger for ${k}!`);

    // Relax every finger, then stretch the right one onto the key
    for (const f of Object.values(this.fingers)) {
      this.scene.tweens.killTweensOf(f.img);
      f.img.setAngle(0).setScale(HAND_SCALE);
    }
    const sprite = this.fingers[PIECE_ID[`${finger.hand}-${finger.zone}`]];
    this.activeFinger = sprite;
    if (sprite) {
      const toTip = sprite.tip.clone().subtract(sprite.knuckle);
      // aim the fingertip at the bottom of the key, so the letter stays visible
      const toKey = new Phaser.Math.Vector2(key.x, key.y + 34).subtract(sprite.knuckle);
      const angle = Phaser.Math.RadToDeg(toKey.angle() - toTip.angle());
      const stretch = Phaser.Math.Clamp(toKey.length() / toTip.length(), 0.7, 3.4);
      this.scene.tweens.add({
        targets: sprite.img,
        angle,
        scaleY: HAND_SCALE * stretch,
        duration: 380,
        delay: 150,
        ease: 'Back.easeOut',
      });
    }

    if (!this.showing) {
      this.showing = true;
      this.scene.tweens.killTweensOf(this.layer);
      this.layer.setVisible(true);
      this.scene.tweens.add({ targets: this.layer, alpha: 1, duration: 220 });
    }
  }

  /** The right key was typed: a quick tap of the finger, then fade away. */
  pressAndHide() {
    if (!this.showing) return;
    this.showing = false;
    const f = this.activeFinger;
    if (f) {
      this.scene.tweens.add({ targets: f.img, scaleY: f.img.scaleY * 0.92, duration: 80, yoyo: true });
    }
    this.scene.tweens.add({
      targets: this.layer,
      alpha: 0,
      delay: 180,
      duration: 220,
      onComplete: () => {
        if (!this.showing) this.layer.setVisible(false);
      },
    });
  }

  /** Hide right away (end of song, etc.). */
  hide() {
    this.showing = false;
    this.scene.tweens.killTweensOf(this.layer);
    this.layer.setVisible(false).setAlpha(0);
  }
}
