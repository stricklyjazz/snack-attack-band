import Phaser from 'phaser';
import DJKeyboard from './DJKeyboard';
import { LESSONS, makeSong, type Lesson } from './newKeys';

/*
 * Snack Attack Band - the level (gameplay) screen.
 *
 * PIECE 2 of 3: typing!
 * - A song is 10 letters. The letter to type is in the big yellow star,
 *   and only that key glows on the DJ keyboard (all others stay dim).
 * - Right key: the star does a little spin-bounce, sparkles, Chip sings,
 *   a music note turns gold, next letter.
 * - Wrong key: nothing bad happens (no sound, no penalty). It just waits.
 * - Stars fill in as the song goes: 1 star at 4 notes, 2 at 7, 3 at 10.
 * After the last note Chip cheers, then the "SONG COMPLETE!" screen opens.
 * (Sound comes later, designed together with you.)
 *
 * Start it with:  this.scene.start('LessonScene', { lesson: 1 })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

const YELLOW = 0xffd633;
const NAVY_TEXT = '#3c145a';
const PANEL = 0x12082d;
const NOTES_IN_SONG = 10;
const STAR_AT = [4, 7, 10]; // notes needed for star 1, 2 and 3

export default class LessonScene extends Phaser.Scene {
  private lesson!: Lesson;
  private keyboard!: DJKeyboard;
  private root!: Phaser.GameObjects.Container;
  private chip!: Phaser.GameObjects.Image;
  private chipSinging = false;
  private notes: Phaser.GameObjects.Graphics[] = [];
  private stars: Phaser.GameObjects.Graphics[] = [];
  private target!: Phaser.GameObjects.Container;
  private targetLetter!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;

  private song: string[] = [];
  private position = 0; // how many letters are done
  private finished = false;
  private changing = false; // true while one letter swaps to the next
  private leaving = false;

  constructor() {
    super('LessonScene');
  }

  init(data: { lesson?: number }) {
    const n = data?.lesson ?? 1;
    this.lesson = LESSONS.find((l) => l.number === n) ?? LESSONS[0];
    this.notes = [];
    this.stars = [];
    this.song = makeSong(this.lesson.number, NOTES_IN_SONG);
    this.position = 0;
    this.finished = false;
    this.changing = false;
    this.leaving = false;
    this.chipSinging = false;
  }

  preload() {
    this.load.image(`stage_${this.lesson.world}`, `backgrounds/${this.lesson.world}.png`);
    for (const pose of ['idle', 'blink', 'sing_open', 'cheer']) {
      this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
    }
  }

  create() {
    // A tiny white dot texture for the sparkles
    if (!this.textures.exists('sparkle')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(8, 8, 8);
      g.generateTexture('sparkle', 16, 16);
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

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    this.addChip(root);
    this.keyboard = new DJKeyboard(this, root);
    this.addStars(root);
    this.addNotes(root);
    this.addLevelLabel(root);
    this.addTarget(root);
    this.addPauseButton(root);

    this.showLetter();
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ===================== The typing game =====================

  private onKey(e: KeyboardEvent) {
    if (e.key.length !== 1 || e.repeat) return; // ignore Shift, arrows, held keys...
    const typed = e.key.toUpperCase();
    this.keyboard.press(typed);
    if (this.finished || this.leaving || this.changing) return;

    if (typed === this.song[this.position]) {
      this.correct();
    }
    // Wrong key: on purpose, nothing happens. The glowing key keeps waiting.
  }

  private correct() {
    this.changing = true;
    this.position++;
    this.starHop();
    this.burstSparkles(1300, 250);
    this.chipSings();
    this.setProgress(this.position, true);
    this.setStars(STAR_AT.filter((n) => this.position >= n).length);

    // Pop the letter, then show the next one
    this.tweens.add({
      targets: this.targetLetter,
      scale: 1.35,
      alpha: 0,
      duration: 160,
      onComplete: () => {
        if (this.position >= this.song.length) this.songDone();
        else this.showLetter();
      },
    });
  }

  private showLetter() {
    const letter = this.song[this.position];
    this.targetLetter.setText(letter).setScale(0.4).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.keyboard.setTarget(letter);
    this.changing = false;
  }

  private songDone() {
    this.finished = true;
    this.keyboard.setTarget(null);
    this.targetLetter.setText('');
    this.tweens.add({ targets: this.target, angle: 360, duration: 700, ease: 'Cubic.easeOut' });
    this.prompt.setText('You did it!');
    this.chip.setTexture('chip_cheer');
    this.chipSinging = true; // stop blinking while cheering
    this.burstSparkles(790, 600);

    // After a short cheer, show the "SONG COMPLETE!" screen
    this.time.delayedCall(1400, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('SongCompleteScene', {
          lesson: this.lesson.number,
          stars: STAR_AT.filter((n) => this.position >= n).length,
          notes: this.song.length,
        });
      });
    });
  }

  // ===================== Effects =====================

  private burstSparkles(x: number, y: number) {
    const colors = [0xffd633, 0xffffff, 0xff8fc8, 0x78dc8c, 0x7fd8ff];
    for (let i = 0; i < 14; i++) {
      const p = this.add.image(x, y, 'sparkle');
      p.setTint(colors[i % colors.length]);
      p.setScale(Phaser.Math.FloatBetween(0.8, 1.6));
      this.root.add(p);
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const dist = Phaser.Math.Between(150, 260);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.2,
        duration: Phaser.Math.Between(450, 700),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private chipSings() {
    if (this.finished) return;
    this.chipSinging = true;
    this.chip.setTexture('chip_sing_open');
    // little hop to the beat
    this.tweens.add({ targets: this.chip, y: 1040 - 22, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
    this.time.delayedCall(220, () => {
      if (this.finished) return; // keep cheering at the end
      this.chip.setTexture('chip_idle');
      this.chipSinging = false;
    });
  }

  // ===================== Screen pieces =====================

  private addChip(root: Phaser.GameObjects.Container) {
    const chip = this.add.image(790, 1040, 'chip_idle').setOrigin(0.5, 1);
    const base = 635 / chip.height;
    chip.setScale(base);
    root.add(chip);
    this.chip = chip;
    this.tweens.add({
      targets: chip,
      scaleY: base * 1.025,
      scaleX: base * 0.99,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const blink = () => {
      if (!this.chipSinging) {
        chip.setTexture('chip_blink');
        this.time.delayedCall(140, () => {
          if (!this.chipSinging) chip.setTexture('chip_idle');
        });
      }
      this.time.delayedCall(Phaser.Math.Between(2200, 4200), blink);
    };
    this.time.delayedCall(1500, blink);
  }

  private addStars(root: Phaser.GameObjects.Container) {
    for (let i = 0; i < 3; i++) {
      const g = this.add.graphics({ x: 60 + i * 70, y: 57 });
      root.add(g);
      this.stars.push(g);
    }
    this.setStars(0);
  }

  /** Show how many stars are earned (0 to 3). New stars pop. */
  private setStars(earned: number) {
    this.stars.forEach((g, i) => {
      const wasGold = g.getData('gold') === true;
      const gold = i < earned;
      g.setData('gold', gold);
      g.clear();
      g.fillStyle(gold ? YELLOW : 0xffffff, 1);
      const pts: Phaser.Math.Vector2[] = [];
      for (let k = 0; k < 10; k++) {
        const r = k % 2 === 0 ? 30 : 13;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
      }
      g.fillPoints(pts, true);
      if (gold && !wasGold) {
        this.tweens.add({ targets: g, scale: 1.6, duration: 160, yoyo: true, ease: 'Back.easeOut' });
      }
    });
  }

  private addNotes(root: Phaser.GameObjects.Container) {
    for (let i = 0; i < NOTES_IN_SONG; i++) {
      const g = this.add.graphics({ x: 502 + i * 62, y: 60 });
      root.add(g);
      this.notes.push(g);
    }
    this.setProgress(0, false);
  }

  /** Color the first `done` notes gold; the newest one hops. */
  private setProgress(done: number, animate: boolean) {
    this.notes.forEach((g, i) => {
      g.clear();
      g.fillStyle(i < done ? YELLOW : 0xffffff, 1);
      g.fillEllipse(0, 0, 46, 40); // note head
      g.fillRect(17, -52, 6, 50); // stem
    });
    const newest = this.notes[done - 1];
    if (animate && newest) {
      this.tweens.add({ targets: newest, y: 40, duration: 120, yoyo: true, ease: 'Sine.easeOut' });
    }
  }

  private addLevelLabel(root: Phaser.GameObjects.Container) {
    const text = `Level ${this.lesson.number}: ${this.lesson.rowName} ${this.lesson.keys.join(' and ')}`;
    const t = this.add.text(60, 138, text, {
      fontFamily: FONT,
      fontSize: '30px',
      fontStyle: '700',
      color: '#ffffff',
      stroke: '#12082d',
      strokeThickness: 6,
    });
    t.setOrigin(0, 0.5);
    root.add(t);
  }

  private addTarget(root: Phaser.GameObjects.Container) {
    this.target = this.add.container(1300, 250);

    // Big yellow star (no outline) with a soft glow behind it
    const glow = this.add.graphics();
    glow.fillStyle(YELLOW, 0.18);
    glow.fillPoints(this.starPoints(205, 120), true);
    const star = this.add.graphics();
    star.fillStyle(YELLOW, 1);
    star.fillPoints(this.starPoints(180, 100), true);

    this.targetLetter = this.add
      .text(0, 14, '', { fontFamily: FONT, fontSize: '150px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    this.target.add([glow, star, this.targetLetter]);
    root.add(this.target);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 800, yoyo: true, repeat: -1 });

    this.prompt = this.add
      .text(1300, 455, 'Type the glowing key!', {
        fontFamily: FONT,
        fontSize: '38px',
        fontStyle: '700',
        color: '#ffffff',
        stroke: '#12082d',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    root.add(this.prompt);
  }

  /** Points of a 5-pointed star centered on 0,0 (a bit chubby so a letter fits). */
  private starPoints(outer: number, inner: number) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return pts;
  }

  /** The star's small motion on a correct key: a quick spin and bounce. */
  private starHop() {
    this.tweens.add({
      targets: this.target,
      angle: { from: -12, to: 0 },
      scale: { from: 1.15, to: 1 },
      duration: 260,
      ease: 'Back.easeOut',
    });
  }

  private addPauseButton(root: Phaser.GameObjects.Container) {
    const w = 140;
    const h = 72;
    const btn = this.add.container(1810, 63);
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.lineStyle(4, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
    const t = this.add
      .text(0, 1, 'Pause', { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => this.tweens.add({ targets: btn, scale: 1.06, duration: 100 }));
    btn.on('pointerout', () => this.tweens.add({ targets: btn, scale: 1, duration: 100 }));
    btn.on('pointerdown', () => this.pause());
    this.input.keyboard?.on('keydown-ESC', () => this.pause());
    root.add(btn);
  }

  private pause() {
    // TEMPORARY: the Pause menu isn't built yet, so for now Pause goes
    // back to the World picker.
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('WorldPickerScene');
    });
  }
}
