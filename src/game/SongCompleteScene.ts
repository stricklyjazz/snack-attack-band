import Phaser from 'phaser';
import { LESSONS, type Lesson } from './newKeys';

/*
 * Snack Attack Band - "SONG COMPLETE!" screen (silent for now).
 *
 * Shown after the last note of a song. Three stars pop in one by one with
 * sparkles, confetti falls, and it shows the new letters, how many notes
 * were played, and the band so far (with a "???" shadow for who's next).
 *
 * Start it with:
 *   this.scene.start('SongCompleteScene', { lesson: 1, stars: 3, notes: 10 })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

const PINK = 0xff4f9a;
const YELLOW = 0xffd633;
const GOLD_SHADOW = 0xb07a10;
const PANEL = 0x140b38;
const NAVY = 0x12082d;
const NAVY_TEXT = '#3c145a';

// Who joins the band after each world (Chip is there from the start).
// The "???" shadow shows the next one.
const NEXT_MEMBER: Record<string, string> = {
  disco_club: 'dottie',
  pizza_rock: 'slice',
  ice_cream_disco: 'rocky',
  fruit_reggae: 'nana',
  cheese_jazz: 'gus',
  grand_concert_hall: 'shelly',
};

type Data = { lesson?: number; stars?: number; notes?: number };

export default class SongCompleteScene extends Phaser.Scene {
  private lesson!: Lesson;
  private stars = 3;
  private notesPlayed = 0;
  private nextMember = 'dottie';
  private leaving = false;

  constructor() {
    super('SongCompleteScene');
  }

  init(data: Data) {
    const n = data?.lesson ?? 1;
    this.lesson = LESSONS.find((l) => l.number === n) ?? LESSONS[0];
    this.stars = Phaser.Math.Clamp(data?.stars ?? 3, 0, 3);
    this.notesPlayed = data?.notes ?? 10;
    this.nextMember = NEXT_MEMBER[this.lesson.world] ?? 'dottie';
    this.leaving = false;
  }

  preload() {
    this.load.image(`stage_${this.lesson.world}`, `backgrounds/${this.lesson.world}.png`);
    this.load.image('chip_cheer', 'characters/chip/chip_cheer.png');
    this.load.image(`${this.nextMember}_idle`, `characters/${this.nextMember}/${this.nextMember}_idle.png`);
  }

  create() {
    // A small white rectangle texture for confetti
    if (!this.textures.exists('confetti')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 16, 9, 3);
      g.generateTexture('confetti', 16, 9);
      g.destroy();
    }

    document.fonts
      .load('700 48px Poppins')
      .catch(() => undefined)
      .finally(() => this.buildScreen());
  }

  private buildScreen() {
    const W = this.scale.width;
    const H = this.scale.height;

    const bg = this.add.image(W / 2, H / 2, `stage_${this.lesson.world}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0e092f, 0.45);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addConfetti(root);
    this.addPanel(root);
    this.addStars(root);
    this.addTexts(root);
    this.addBand(root);
    this.addButtons(root);

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ---------- Falling confetti (behind the panel) ----------
  private addConfetti(root: Phaser.GameObjects.Container) {
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xffb257];
    for (let i = 0; i < 46; i++) {
      const c = this.add.image(Phaser.Math.Between(0, DESIGN_W), Phaser.Math.Between(-1080, 1080), 'confetti');
      c.setTint(colors[i % colors.length]).setAngle(Phaser.Math.Between(0, 180));
      root.add(c);
      const fall = () => {
        this.tweens.add({
          targets: c,
          y: DESIGN_H + 30,
          angle: c.angle + Phaser.Math.Between(180, 540),
          duration: Phaser.Math.Between(4000, 8000) * ((DESIGN_H + 30 - c.y) / (DESIGN_H + 60)),
          onComplete: () => {
            c.setPosition(Phaser.Math.Between(0, DESIGN_W), -30);
            fall();
          },
        });
      };
      fall();
    }
  }

  // ---------- Dark rounded panel + pink banner ----------
  private addPanel(root: Phaser.GameObjects.Container) {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(333, 42, 1255, 996, 62);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(333, 42, 1255, 996, 62);
    root.add(g);

    const w = 798;
    const h = 112;
    const banner = this.add.container(960, 128);
    const b = this.add.graphics();
    b.fillStyle(PINK, 1);
    b.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    b.lineStyle(6, 0xffffff, 1);
    b.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 2, 'SONG COMPLETE!', { fontFamily: FONT, fontSize: '74px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    banner.add([b, t]);
    root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });
  }

  // ---------- Three big stars that pop in one by one ----------
  private addStars(root: Phaser.GameObjects.Container) {
    const spots = [
      { x: 620, y: 325, size: 78 },
      { x: 958, y: 290, size: 112 },
      { x: 1292, y: 325, size: 78 },
    ];
    spots.forEach((s, i) => {
      const earned = i < this.stars;
      const star = this.add.container(s.x, s.y);
      const g = this.add.graphics();
      // gold shadow, white outline, yellow star (dim purple if not earned)
      g.fillStyle(earned ? GOLD_SHADOW : 0x2a1d5c, 1);
      g.fillPoints(this.starPoints(s.size, s.size * 0.45, 8, 10), true);
      g.fillStyle(0xffffff, earned ? 1 : 0.25);
      g.fillPoints(this.starPoints(s.size + 6, (s.size + 6) * 0.45), true);
      g.fillStyle(earned ? YELLOW : 0x3a2a78, 1);
      g.fillPoints(this.starPoints(s.size, s.size * 0.45), true);
      star.add(g);
      root.add(star);

      star.setScale(0).setAngle(-90);
      this.tweens.add({
        targets: star,
        scale: 1,
        angle: i === 1 ? 0 : i === 0 ? -8 : 8,
        delay: 500 + i * 350,
        duration: 500,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (earned) this.addTwinkles(root, s.x, s.y, s.size);
        },
      });
    });
  }

  private starPoints(outer: number, inner: number, dx = 0, dy = 0) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(dx + Math.cos(a) * r, dy + Math.sin(a) * r));
    }
    return pts;
  }

  /** Little white 4-point sparkles that twinkle around a star. */
  private addTwinkles(root: Phaser.GameObjects.Container, x: number, y: number, size: number) {
    const offsets = [
      [size * 0.95, -size * 0.75, 1],
      [-size * 1.05, size * 0.2, 0.7],
      [size * 1.0, size * 0.1, 0.6],
      [-size * 0.55, size * 0.9, 0.9],
    ];
    offsets.forEach(([ox, oy, s], i) => {
      const tw = this.add.graphics({ x: x + ox, y: y + oy });
      tw.fillStyle(0xffffff, 1);
      const r = 18 * s;
      tw.fillPoints(
        [
          new Phaser.Math.Vector2(0, -r),
          new Phaser.Math.Vector2(r * 0.25, -r * 0.25),
          new Phaser.Math.Vector2(r, 0),
          new Phaser.Math.Vector2(r * 0.25, r * 0.25),
          new Phaser.Math.Vector2(0, r),
          new Phaser.Math.Vector2(-r * 0.25, r * 0.25),
          new Phaser.Math.Vector2(-r, 0),
          new Phaser.Math.Vector2(-r * 0.25, -r * 0.25),
        ],
        true,
      );
      root.add(tw);
      tw.setScale(0);
      this.tweens.add({
        targets: tw,
        scale: { from: 0.3, to: 1.1 },
        alpha: { from: 0.4, to: 1 },
        duration: 600,
        delay: i * 180,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
  }

  // ---------- Message and the two yellow pills ----------
  private addTexts(root: Phaser.GameObjects.Container) {
    const message = this.stars === 3 ? 'Great singing! You played every note!' : 'Nice singing! Keep practicing!';
    root.add(
      this.add
        .text(960, 470, message, { fontFamily: FONT, fontSize: '40px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
    this.addPill(root, 700, 545, `New letters: ${this.lesson.keys.join('  ')}`);
    this.addPill(root, 1220, 545, `Notes played: ${this.notesPlayed}`);
    root.add(
      this.add
        .text(960, 610, 'Your band so far', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
  }

  private addPill(root: Phaser.GameObjects.Container, x: number, y: number, text: string) {
    const t = this.add
      .text(0, 1, text, { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    const w = t.width + 44;
    const h = 52;
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(4, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    root.add(this.add.container(x, y, [g, t]));
  }

  // ---------- Your band so far: Chip cheering + "???" for who's next ----------
  private addBand(root: Phaser.GameObjects.Container) {
    const chip = this.add.image(840, 830, 'chip_cheer').setOrigin(0.5, 1);
    const base = 165 / chip.height;
    chip.setScale(base);
    root.add(chip);
    this.tweens.add({ targets: chip, y: 815, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const next = this.add.image(1078, 830, `${this.nextMember}_idle`).setOrigin(0.5, 1);
    next.setScale(165 / next.height);
    next.setTintFill(0x241552);
    next.setAlpha(0.7);
    root.add(next);
    root.add(
      this.add
        .text(1078, 850, '???', { fontFamily: FONT, fontSize: '28px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
  }

  // ---------- Replay / Another band member is waiting! / Stages ----------
  private addButtons(root: Phaser.GameObjects.Container) {
    const replay = this.makeButton(root, 480, 940, 238, 78, 'Replay', false, 36);
    const next = this.makeButton(root, 960, 940, 656, 108, 'Another band member is waiting!', true, 35);
    const stages = this.makeButton(root, 1440, 940, 238, 78, 'Stages', false, 36);

    replay.on('pointerdown', () => this.goTo('LessonScene', { lesson: this.lesson.number }));
    next.on('pointerdown', () => this.goNext());
    stages.on('pointerdown', () => this.goTo('WorldPickerScene'));

    // The big yellow button gently pulses so it's clear what to press
    this.tweens.add({ targets: next, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.input.keyboard?.on('keydown-ENTER', () => this.goNext());
    this.input.keyboard?.on('keydown-ESC', () => this.goTo('WorldPickerScene'));
  }

  private makeButton(
    root: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    yellow: boolean,
    size: number,
  ) {
    const btn = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(yellow ? YELLOW : NAVY, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 1, text, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        fontStyle: '700',
        color: yellow ? NAVY_TEXT : '#ffffff',
      })
      .setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    if (!yellow) {
      btn.on('pointerover', () => this.tweens.add({ targets: btn, scale: 1.06, duration: 100 }));
      btn.on('pointerout', () => this.tweens.add({ targets: btn, scale: 1, duration: 100 }));
    }
    root.add(btn);
    return btn;
  }

  private goNext() {
    // TEMPORARY: the "New band member!" screen and the save system aren't
    // built yet, so for now this goes on to the next lesson's New Keys intro.
    const nextLesson = LESSONS.find((l) => l.number === this.lesson.number + 1);
    if (nextLesson) this.goTo('NewKeysScene', { lesson: nextLesson.number });
    else this.goTo('WorldPickerScene');
  }

  private goTo(sceneKey: string, data?: object) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(sceneKey, data);
    });
  }
}
