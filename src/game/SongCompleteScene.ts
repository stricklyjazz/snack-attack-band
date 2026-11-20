import Phaser from 'phaser';
import { sfx } from './sound';
import { COURSE, SONGS_PER_STEP, lessonByNumber, stepKeys, type Step } from './newKeys';
import { bossOf } from './boss';
import { newlyEarned } from './snackimals';
import { WORLD_ORDER, bossWaiting, getSave, isWorldDone, recordSong, updateSave } from './save';

const WORLD_NAMES: Record<string, string> = {
  disco_club: 'Disco Club',
  pizza_rock: 'Pizza Rock',
  ice_cream_disco: 'Ice-Cream Disco',
  fruit_reggae: 'Fruit Reggae',
  cheese_jazz: 'Cheese Jazz',
  grand_concert_hall: 'Grand Concert Hall',
};

/*
 * Snack Attack Band - "SONG COMPLETE!" screen (silent for now).
 *
 * Shown after every song. Three stars pop in one by one with sparkles,
 * confetti falls, it shows the letters and how many notes were played,
 * and Chip pops up in the middle and dances a little routine to the beat
 * (perform, dab left, dab right, cheer...).
 *
 * The big yellow button says "Next level!" and goes to the next song,
 * or after song 3 to the next lesson. After the last step of a world it
 * says "Boss concert!" if the world's boss is waiting, otherwise "Back to stages".
 *
 * Start it with:
 *   this.scene.start('SongCompleteScene', { step: 0, song: 0, stars: 3, notes: 10 })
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

// Chip's dance routine on this screen: one pose per beat.
// flip = mirror the pose (so the dab goes the other way), dx = step sideways.
const DANCE_POSES = ['dab', 'cheer', 'perform'] as const;
const ROUTINE = [
  { pose: 'perform', flip: false, dx: 0 },
  { pose: 'dab', flip: false, dx: -34 },
  { pose: 'dab', flip: true, dx: 34 },
  { pose: 'cheer', flip: false, dx: 0 },
  { pose: 'perform', flip: true, dx: 0 },
  { pose: 'dab', flip: true, dx: 34 },
  { pose: 'dab', flip: false, dx: -34 },
  { pose: 'cheer', flip: false, dx: 0 },
];
const BEAT_MS = 450;

type Data = { step?: number; song?: number; stars?: number; notes?: number };

export default class SongCompleteScene extends Phaser.Scene {
  private stepIndex = 0;
  private step!: Step;
  private songNumber = 0;
  private stars = 3;
  private notesPlayed = 0;
  private worldJustFinished = false;
  private newSnackimals: string[] = [];
  private leaving = false;

  constructor() {
    super('SongCompleteScene');
  }

  init(data: Data) {
    this.stepIndex = Phaser.Math.Clamp(data?.step ?? 0, 0, COURSE.length - 1);
    this.step = COURSE[this.stepIndex];
    this.songNumber = data?.song ?? 0;
    this.stars = Phaser.Math.Clamp(data?.stars ?? 3, 0, 3);
    this.notesPlayed = data?.notes ?? 10;
    this.leaving = false;

    // Save this song (automatically, every time)
    const world = this.step.world;
    const before = getSave(this);
    const wasDone = isWorldDone(before, world);
    const after = updateSave(this, (save) => recordSong(save, this.stepIndex, this.songNumber, this.stars));
    this.worldJustFinished = !wasDone && isWorldDone(after, world);
    // Finished a lesson? Its letters' Snackimals are earned (F and J after Lesson 1)
    this.newSnackimals = newlyEarned(before, after);
  }

  preload() {
    this.load.image(`stage_${this.step.world}`, `backgrounds/${this.step.world}.png`);
    for (const pose of DANCE_POSES) this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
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

    const bg = this.add.image(W / 2, H / 2, `stage_${this.step.world}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0e092f, 0.45);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addConfetti(root);
    this.addPanel(root);
    this.addStars(root);
    this.addTexts(root);
    this.addDancer(root);
    this.addButtons(root);

    this.cameras.main.fadeIn(300, 0, 0, 0);

    // New Snackimals? Show the "NEW SNACKIMAL!" pop-up on top after a moment
    if (this.newSnackimals.length > 0) {
      this.time.delayedCall(1300, () => {
        if (this.leaving) return;
        this.scene.launch('SnackimalPopupScene', {
          letters: this.newSnackimals,
          from: 'SongCompleteScene',
          world: this.step.world,
        });
        this.scene.pause();
      });
    }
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
      .text(0, 2, this.bannerText(), { fontFamily: FONT, fontSize: '74px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    if (t.width > w - 70) t.setScale((w - 70) / t.width); // shrink longer titles to fit
    banner.add([b, t]);
    root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });
  }

  private lastSong() {
    return this.songNumber >= SONGS_PER_STEP - 1;
  }

  private bannerText() {
    if (!this.lastSong()) return 'SONG COMPLETE!';
    return this.step.kind === 'lesson' ? 'LESSON COMPLETE!' : 'REVIEW COMPLETE!';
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
        onStart: () => {
          if (earned) sfx('twinkle'); // a twinkle for each star earned
        },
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
    let message: string;
    const nextWorld = WORLD_ORDER[WORLD_ORDER.indexOf(this.step.world) + 1];
    const boss = bossOf(this.step.world);
    if (this.worldJustFinished && boss && bossWaiting(getSave(this), this.step.world)) {
      message = `You finished ${WORLD_NAMES[this.step.world]}! Uh oh... ${boss.name} is crashing the party!`;
    } else if (this.worldJustFinished && nextWorld) {
      message = `You finished ${WORLD_NAMES[this.step.world]}! ${WORLD_NAMES[nextWorld]} is unlocked!`;
    } else if (this.worldJustFinished) message = 'You finished every stage!';
    else if (!this.lastSong()) message = `Great singing! Song ${this.songNumber + 1} of ${SONGS_PER_STEP} done!`;
    else if (this.step.kind === 'lesson') message = 'You finished the whole lesson!';
    else message = 'You finished the review!';
    const msg = this.add
      .text(960, 470, message, { fontFamily: FONT, fontSize: '40px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    if (msg.width > 1150) msg.setScale(1150 / msg.width); // long messages shrink to fit the panel
    root.add(msg);
    const letters =
      this.step.kind === 'lesson'
        ? `New letters: ${lessonByNumber(this.step.lesson).keys.join('  ')}`
        : `Review: ${stepKeys(this.step).length} letters`;
    this.addPill(root, 700, 545, letters);
    this.addPill(root, 1220, 545, `Notes played: ${this.notesPlayed}`);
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

  // ---------- Chip in the middle, dancing ----------
  private addDancer(root: Phaser.GameObjects.Container) {
    const FEET_Y = 878;
    const chip = this.add.image(960, FEET_Y, 'chip_perform').setOrigin(0.5, 1);
    const base = 275 / chip.height; // much bigger than before
    root.add(chip);

    // Pop up after the stars, then start the routine
    chip.setScale(0);
    this.tweens.add({
      targets: chip,
      scale: base,
      delay: 1500,
      duration: 450,
      ease: 'Back.easeOut',
      onComplete: () => this.dance(chip),
    });
  }

  /** One pose per beat, stepping side to side, over and over. */
  private dance(chip: Phaser.GameObjects.Image) {
    let beat = 0;
    const next = () => {
      const move = ROUTINE[beat % ROUTINE.length];
      chip.setTexture(`chip_${move.pose}`).setFlipX(move.flip);
      this.tweens.add({ targets: chip, x: 960 + move.dx, duration: 140, ease: 'Quad.easeOut' });
      beat++;
      this.time.delayedCall(BEAT_MS, next);
    };
    next();
  }

  // ---------- Replay / Next level! / Stages ----------
  private addButtons(root: Phaser.GameObjects.Container) {
    const { label, go } = this.nextAction();
    const replay = this.makeButton(root, 480, 940, 238, 78, 'Replay', false, 36);
    const next = this.makeButton(root, 960, 940, 520, 108, label, true, 46);
    const stages = this.makeButton(root, 1440, 940, 238, 78, 'Stages', false, 36);

    replay.on('pointerdown', () => this.goTo('LessonScene', { step: this.stepIndex, song: this.songNumber }));
    next.on('pointerdown', go);
    stages.on('pointerdown', () => this.goTo('WorldPickerScene'));

    // The big yellow button gently pulses so it's clear what to press
    this.tweens.add({ targets: next, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.input.keyboard?.on('keydown-ENTER', go);
    this.input.keyboard?.on('keydown-ESC', () => this.goTo('WorldPickerScene'));
  }

  /** What the big yellow button says and does. */
  private nextAction(): { label: string; go: () => void } {
    if (!this.lastSong()) {
      return {
        label: 'Next level!',
        go: () => this.goTo('LessonScene', { step: this.stepIndex, song: this.songNumber + 1 }),
      };
    }
    const nextIndex = this.stepIndex + 1;
    const nextStep = COURSE[nextIndex];
    if (nextStep && nextStep.world === this.step.world) {
      return { label: 'Next level!', go: () => this.goToStep(nextIndex) };
    }
    // End of the world: the boss concert, if the boss is still waiting
    if (bossWaiting(getSave(this), this.step.world)) {
      const b = bossOf(this.step.world)!;
      return {
        label: b.scene === 'BossScene' ? 'Boss concert!' : 'Boss fight!',
        go: () => this.goTo(b.scene, { world: this.step.world }),
      };
    }
    return { label: 'Back to stages', go: () => this.goTo('WorldPickerScene') };
  }

  /** Lessons start with the NEW KEYS! intro; reviews go straight to the first song. */
  private goToStep(index: number) {
    const step = COURSE[index];
    if (step.kind === 'lesson') this.goTo('NewKeysScene', { step: index });
    else this.goTo('LessonScene', { step: index, song: 0 });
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

  private goTo(sceneKey: string, data?: object) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(sceneKey, data);
    });
  }
}
