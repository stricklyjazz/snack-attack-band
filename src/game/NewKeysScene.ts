import Phaser from 'phaser';
import { COURSE, FINGERS, LESSONS, fingerName, lessonLabel, type Lesson, type Zone } from './newKeys';

/*
 * Snack Attack Band - "NEW KEYS!" intro, shown before each lesson.
 *
 * Shows the lesson's new letters as big glowing keycaps (colored by which
 * finger types them), the whole keyboard with the new keys lit up yellow,
 * Chip with a speech bubble, and a "Let's play!" button.
 *
 * Start it with:  this.scene.start('NewKeysScene', { step: 0 })   (a step from COURSE)
 * Bonus: pressing one of the new keys on the real keyboard makes it bounce.
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

const NAVY_TEXT = '#2a1a6b';
const NAVY = 0x2a1a6b;
const PINK = 0xff4f9a;
const YELLOW = 0xffd633;

// Finger-zone colors (from the mockup)
const ZONE: Record<Zone, { border: number; fill: number; top: number; mid: number }> = {
  pinky: { border: 0xf08ac0, fill: 0x6f4b5c, top: 0xffc4e2, mid: 0xff8fc8 },
  ring: { border: 0xf0a14a, fill: 0x6f573c, top: 0xffdcae, mid: 0xffb257 },
  middle: { border: 0xf2d65a, fill: 0x6f663e, top: 0xffff91, mid: 0xffe15a },
  pointer: { border: 0x78dc8c, fill: 0x446048, top: 0xafffc3, mid: 0x78dc8c },
};
// the space bar is for the thumbs: its own purple color
const THUMB = { border: 0xb69cff, fill: 0x3a2d6a, top: 0xdccfff, mid: 0x9b7bff };

// Keyboard layout: rows of keys and where each row starts (key centers)
const ROWS = [
  { keys: 'QWERTYUIOP'.split(''), x: 542, y: 530 },
  { keys: 'ASDFGHJKL;'.split(''), x: 564, y: 618 },
  { keys: 'ZXCVBNM'.split(''), x: 608, y: 706 },
];
const KEY_SIZE = 76;
const KEY_STEP = 88;

export default class NewKeysScene extends Phaser.Scene {
  private lesson!: Lesson;
  private stepIndex = 0;
  private bigKeys: Record<string, Phaser.GameObjects.Container> = {};
  private leaving = false;

  constructor() {
    super('NewKeysScene');
  }

  init(data: { step?: number; lesson?: number }) {
    // Accept { step } (new) or { lesson } (old)
    let index = data?.step;
    if (index === undefined) {
      const n = data?.lesson ?? 1;
      index = Math.max(0, COURSE.findIndex((s) => s.kind === 'lesson' && s.lesson === n));
    }
    this.stepIndex = index;
    const step = COURSE[index];
    const n = step && step.kind === 'lesson' ? step.lesson : 1;
    this.lesson = LESSONS.find((l) => l.number === n) ?? LESSONS[0];
    this.bigKeys = {};
    this.leaving = false;
  }

  preload() {
    this.load.image(`stage_${this.lesson.world}`, `backgrounds/${this.lesson.world}.png`);
    this.load.image('chip_idle', 'characters/chip/chip_idle.png');
    this.load.image('chip_blink', 'characters/chip/chip_blink.png');
  }

  create() {
    document.fonts
      .load('700 48px Poppins')
      .catch(() => undefined)
      .finally(() => this.buildScreen());
  }

  private buildScreen() {
    const W = this.scale.width;
    const H = this.scale.height;

    // The world's stage, dimmed, behind everything
    const bg = this.add.image(W / 2, H / 2, `stage_${this.lesson.world}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0e092f, 0.86);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addBanner(root);
    this.addLessonTag(root);
    this.addBigKeys(root);
    this.addKeyboard(root);
    this.addChip(root);
    this.addLetsPlay(root);
    this.listenForKeys();

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ---------- Pink "NEW KEYS!" banner ----------
  private addBanner(root: Phaser.GameObjects.Container) {
    const w = 795;
    const h = 95;
    const banner = this.add.container(960, 87);
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 2, 'NEW KEYS!', { fontFamily: FONT, fontSize: '62px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    banner.add([g, t]);
    root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });
  }

  // ---------- "Lesson 1 · F and J" ----------
  private addLessonTag(root: Phaser.GameObjects.Container) {
    const t = this.add
      .text(0, 1, `Lesson ${this.lesson.number} · ${lessonLabel(this.lesson)}`, {
        fontFamily: FONT,
        fontSize: '23px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    const w = t.width + 48;
    const h = 40;
    const g = this.add.graphics();
    g.fillStyle(0x130c2c, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(3, 0xd6e8d9, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    root.add(this.add.container(960, 164, [g, t]));
  }

  // ---------- Big glowing keycaps + finger labels ----------
  private addBigKeys(root: Phaser.GameObjects.Container) {
    // the space bar lesson shows a third, wide keycap for SPACE
    const keys = this.lesson.space ? [...this.lesson.keys, ' '] : this.lesson.keys;
    const xs = keys.length === 1 ? [960] : keys.length === 2 ? [790, 1130] : [620, 870, 1230];

    keys.forEach((key, i) => {
      const zone = key === ' ' ? THUMB : ZONE[FINGERS[key].zone];
      const x = xs[i];
      const y = 298;
      const s = 170; // keycap size
      const sw = key === ' ' ? 330 : s; // keycap width

      const cap = this.add.container(x, y);

      // Glow
      const glow = this.add.graphics();
      for (let r = 135; r > 70; r -= 8) {
        glow.fillStyle(zone.mid, 0.06);
        glow.fillCircle(0, 0, r);
      }
      this.tweens.add({ targets: glow, alpha: { from: 0.6, to: 1 }, duration: 900, yoyo: true, repeat: -1 });

      // Keycap: dark base, colored body, light top shine
      const body = this.add.graphics();
      body.fillStyle(0x030635, 1);
      body.fillRoundedRect(-sw / 2 - 6, -s / 2 - 6, sw + 12, s + 22, 34);
      body.fillStyle(Phaser.Display.Color.ValueToColor(zone.mid).darken(25).color, 1);
      body.fillRoundedRect(-sw / 2, -s / 2 + 10, sw, s, 28);
      body.fillStyle(zone.mid, 1);
      body.fillRoundedRect(-sw / 2, -s / 2, sw, s - 6, 28);
      body.fillStyle(zone.top, 1);
      body.fillRoundedRect(-sw / 2 + 10, -s / 2 + 8, sw - 20, 34, 16);

      const letter = this.add
        .text(0, 4, key === ' ' ? 'SPACE' : key, {
          fontFamily: FONT,
          fontSize: key === ' ' ? '64px' : '120px',
          fontStyle: '700',
          color: '#ffffff',
          stroke: '#030635',
          strokeThickness: 14,
        })
        .setOrigin(0.5);

      cap.add([glow, body, letter]);
      root.add(cap);
      this.bigKeys[key] = cap;

      // Pop in, one after the other, then gently float
      cap.setScale(0);
      this.tweens.add({
        targets: cap,
        scale: 1,
        duration: 500,
        delay: 250 + i * 200,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.tweens.add({
            targets: cap,
            y: y - 8,
            duration: 1100 + i * 150,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        },
      });

      // Finger label pill
      const label = this.add
        .text(0, 1, fingerName(key), { fontFamily: FONT, fontSize: '25px', fontStyle: '700', color: NAVY_TEXT })
        .setOrigin(0.5);
      const lw = label.width + 50;
      const lh = 42;
      const lg = this.add.graphics();
      lg.fillStyle(zone.mid, 1);
      lg.fillRoundedRect(-lw / 2, -lh / 2, lw, lh, lh / 2);
      lg.lineStyle(3, 0xffffff, 0.9);
      lg.strokeRoundedRect(-lw / 2, -lh / 2, lw, lh, lh / 2);
      root.add(this.add.container(x, 430, [lg, label]));
    });
  }

  // ---------- The whole keyboard, new keys lit yellow ----------
  private addKeyboard(root: Phaser.GameObjects.Container) {
    const panel = this.add.graphics();
    panel.fillStyle(0x150b33, 0.95);
    panel.fillRoundedRect(472, 472, 976, 356, 40);
    panel.lineStyle(3, 0xeeedf0, 1);
    panel.strokeRoundedRect(472, 472, 976, 356, 40);
    root.add(panel);

    // the space bar (lit yellow in the space bar lesson)
    const sp = this.add.container(960, 790);
    const sg = this.add.graphics();
    const lit = !!this.lesson.space;
    if (lit) {
      for (let r = 26; r > 0; r -= 6) {
        sg.fillStyle(YELLOW, 0.08);
        sg.fillRoundedRect(-210 - r, -24 - r, 420 + r * 2, 48 + r * 2, 22);
      }
    }
    sg.fillStyle(lit ? YELLOW : THUMB.fill, 1);
    sg.fillRoundedRect(-210, -24, 420, 48, 14);
    sg.lineStyle(3, lit ? 0xfff2a8 : THUMB.border, 1);
    sg.strokeRoundedRect(-210, -24, 420, 48, 14);
    const st = this.add.text(0, -1, 'space', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: lit ? NAVY_TEXT : '#ffffff' }).setOrigin(0.5);
    sp.add([sg, st]);
    root.add(sp);
    if (lit) this.tweens.add({ targets: sp, scale: 1.05, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    for (const row of ROWS) {
      row.keys.forEach((key, i) => {
        const x = row.x + i * KEY_STEP;
        const y = row.y;
        const isNew = this.lesson.keys.includes(key);
        const zone = ZONE[FINGERS[key].zone];
        const h = KEY_SIZE / 2;

        const k = this.add.container(x, y);
        const g = this.add.graphics();
        if (isNew) {
          // soft yellow glow
          for (let r = 62; r > 36; r -= 6) {
            g.fillStyle(YELLOW, 0.08);
            g.fillRoundedRect(-r, -r, r * 2, r * 2, 22);
          }
          g.fillStyle(YELLOW, 1);
        } else {
          g.fillStyle(zone.fill, 1);
        }
        g.fillRoundedRect(-h, -h, KEY_SIZE, KEY_SIZE, 14);
        g.lineStyle(3, isNew ? 0xfff2a8 : zone.border, 1);
        g.strokeRoundedRect(-h, -h, KEY_SIZE, KEY_SIZE, 14);

        // Little bumps under F and J (like a real keyboard)
        if (key === 'F' || key === 'J') {
          g.fillStyle(isNew ? NAVY : 0xffffff, 1);
          g.fillRoundedRect(-14, 24, 28, 4, 2);
        }

        const t = this.add
          .text(0, -1, key, {
            fontFamily: FONT,
            fontSize: '36px',
            fontStyle: '700',
            color: isNew ? NAVY_TEXT : '#ffffff',
          })
          .setOrigin(0.5);
        k.add([g, t]);
        root.add(k);

        if (isNew) {
          this.tweens.add({ targets: k, scale: 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      });
    }
  }

  // ---------- Chip and his speech bubble ----------
  private addChip(root: Phaser.GameObjects.Container) {
    const chip = this.add.image(230, 1045, 'chip_idle').setOrigin(0.5, 1);
    const base = 430 / chip.height;
    chip.setScale(base);
    root.add(chip);
    this.tweens.add({
      targets: chip,
      scaleY: base * 1.03,
      scaleX: base * 0.985,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const blink = () => {
      chip.setTexture('chip_blink');
      this.time.delayedCall(140, () => chip.setTexture('chip_idle'));
      this.time.delayedCall(Phaser.Math.Between(2200, 4200), blink);
    };
    this.time.delayedCall(1500, blink);

    // Speech bubble with a tail pointing down at Chip
    const bubble = this.add.container(0, 0);
    const g = this.add.graphics();
    g.fillStyle(0x571025, 1);
    g.fillRoundedRect(41, 301, 498, 168, 42);
    g.fillTriangle(146, 462, 266, 462, 200, 572);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(47, 307, 486, 156, 38);
    g.fillTriangle(156, 458, 256, 458, 200, 561);
    const t = this.add
      .text(290, 383, this.lesson.chipSays, {
        fontFamily: FONT,
        fontSize: '35px',
        fontStyle: '700',
        color: '#3a1670',
        align: 'center',
        wordWrap: { width: 440 },
        lineSpacing: 12,
      })
      .setOrigin(0.5);
    bubble.add([g, t]);
    root.add(bubble);
    bubble.setAlpha(0);
    this.tweens.add({ targets: bubble, alpha: 1, duration: 300, delay: 700 });
  }

  // ---------- "Let's play!" ----------
  private addLetsPlay(root: Phaser.GameObjects.Container) {
    const w = 435;
    const h = 95;
    const button = this.add.container(960, 890);
    const glow = this.add.graphics();
    glow.fillStyle(0xffe066, 0.16);
    glow.fillRoundedRect(-w / 2 - 22, -h / 2 - 18, w + 44, h + 36, (h + 36) / 2);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 800, yoyo: true, repeat: -1 });
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0x4b1a86, 1);
    g.fillTriangle(-110, -24, -110, 24, -70, 0);
    const t = this.add
      .text(78, 1, "Let's play!", { fontFamily: FONT, fontSize: '48px', fontStyle: '700', color: '#4b1a86' })
      .setOrigin(0.5);
    button.add([glow, g, t]);
    button.setSize(w, h);
    button.setInteractive({ useHandCursor: true });
    button.on('pointerover', () => this.tweens.add({ targets: button, scale: 1.05, duration: 120 }));
    button.on('pointerout', () => this.tweens.add({ targets: button, scale: 1, duration: 120 }));
    button.on('pointerdown', () => this.start(button));
    root.add(button);

    this.input.keyboard?.on('keydown-ENTER', () => this.start(button));
    // (in the space bar lesson, SPACE is for trying the new key, so only Enter starts)
    if (!this.lesson.space) this.input.keyboard?.on('keydown-SPACE', () => this.start(button));
  }

  // Pressing a new key on the real keyboard makes its big keycap bounce
  private listenForKeys() {
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const cap = this.bigKeys[e.key.toUpperCase()];
      if (!cap) return;
      this.tweens.add({ targets: cap, scaleX: 1.15, scaleY: 0.88, duration: 90, yoyo: true, ease: 'Sine.easeOut' });
    });
  }

  private start(button: Phaser.GameObjects.Container) {
    if (this.leaving) return;
    this.leaving = true;
    this.tweens.add({ targets: button, scale: 0.92, duration: 90, yoyo: true });
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      // On to the level itself
      this.scene.start('LessonScene', { step: this.stepIndex, song: 0 });
    });
  }
}
