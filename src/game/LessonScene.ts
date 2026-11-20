import Phaser from 'phaser';
import { duckMusic, genreBeat, lessonSong, playMusic, sfx } from './sound';
import { pickCheer } from './cheers';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import {
  COURSE,
  SONGS_PER_STEP,
  SONG_NAMES,
  SPACE,
  showsWords,
  lessonByNumber,
  lessonLabel,
  makeStepSong,
  stepKeys,
  type SongPlan,
  type Step,
} from './newKeys';
import { bandLayout, drumsInsteadOfPoses, poseFile, poseKey, stageBand, type BandMember } from './band';
import { validCharacter } from './character';
import { characterHeight, makeCharacter, playNote, preloadCharacterArt } from './characterArt';
import { getSave } from './save';
import { SNACKIMALS, earnedLetters } from './snackimals';
import { LEVELS, LIGHTS, defaultSongSetup, makeCustomSong, type SongSetup } from './songWorld';

/*
 * Snack Attack Band - the level (gameplay) screen. Plays ONE song of a step.
 *
 * A step is a lesson or a review lesson (see COURSE in newKeys.ts).
 * Every step has 3 songs:  song 0 = warm-up/mix, 1 = mix, 2 = words or challenge.
 *
 * - The letter to type is in the big yellow star, and only that key glows
 *   on the DJ keyboard (all others stay dim).
 * - Word songs also show the whole word under the star.
 * - Right key: the star spin-bounces, sparkles, Chip sings and hops,
 *   a music note turns gold, next letter.
 * - Wrong key: nothing bad happens (no sound, no penalty). It just waits.
 * - Stars fill in as the song goes (at about 40%, 70% and 100%).
 * After the last note: the lights dim like a disco party (sweeping colored
 * beams, floating disco-ball spots, confetti, a spotlight on Chip), the star
 * shows a cheer word (YAY!, AWESOME!, GREAT!...), Chip cheers, then the Song complete screen opens.
 * (Sound comes later, designed together with you.)
 *
 * Settings used here: Show Keyboard (hides the DJ keyboard), Big Letters
 * (bigger letter in the star and bigger words) and Finger Guide: when it's
 * on, a big keyboard with two hands pops up to show which finger to use
 * after a wrong key or about 3 seconds without the right key.
 * Pause (or Esc) freezes the level and opens the Pause menu on top.
 *
 * Start it with:  this.scene.start('LessonScene', { step: 0, song: 0 })
 *
 * MY SONG WORLD: this.scene.start('LessonScene', { custom: true }) plays the
 * player's own song (choices from save.songSetup): their backdrop, colored
 * light beams, confetti, Chip with his instrument, and the earned Snackimals
 * as the audience. It doesn't change course progress; at the end it goes to
 * MySongCompleteScene.
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const NAVY_TEXT = '#3c145a';
const PANEL = 0x12082d;

// Snackimal picture file for each letter (for the My Song World audience)
const SNACK_FILES: Record<string, string> = Object.fromEntries(
  SNACKIMALS.map((s) => [s.letter, s.file]),
);

type Data = { step?: number; song?: number; lesson?: number; custom?: boolean };

export default class LessonScene extends Phaser.Scene {
  private stepIndex = 0;
  private step!: Step;
  private songNumber = 0;
  private plan!: SongPlan;
  private starAt: number[] = [];

  private keyboard!: DJKeyboard;
  private guide!: FingerGuide;
  private helpTimer?: Phaser.Time.TimerEvent;
  private root!: Phaser.GameObjects.Container;
  private chip!: Phaser.GameObjects.Image;
  private chipSinging = false;
  private chipFeetY = 1040;
  private band: { id: string; img: Phaser.GameObjects.Image; feetY: number; busy: boolean }[] = [];
  private notes: Phaser.GameObjects.Graphics[] = [];
  private stars: Phaser.GameObjects.Graphics[] = [];
  private target!: Phaser.GameObjects.Container;
  private targetLetter!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private wordDone?: Phaser.GameObjects.Text;
  private wordRest?: Phaser.GameObjects.Text;

  private position = 0; // how many letters are done
  private finished = false;
  private changing = false; // true while one letter swaps to the next (or during the intro banner)
  private leaving = false;
  private bigLetters = false;
  private resumedAt = 0;
  private custom?: SongSetup; // set when playing a My Song World song
  private fans: Phaser.GameObjects.Image[] = [];
  private player?: Phaser.GameObjects.Container; // the player's character (My Song World)

  constructor() {
    super('LessonScene');
  }

  init(data: Data) {
    // Accept { step, song } (new) or { lesson } (old)
    let index = data?.step ?? 0;
    if (data?.step === undefined && data?.lesson !== undefined) {
      index = Math.max(0, COURSE.findIndex((s) => s.kind === 'lesson' && s.lesson === data.lesson));
    }
    this.stepIndex = Phaser.Math.Clamp(index, 0, COURSE.length - 1);
    this.step = COURSE[this.stepIndex];
    this.songNumber = Phaser.Math.Clamp(data?.song ?? 0, 0, SONGS_PER_STEP - 1);
    this.custom = undefined;
    this.fans = [];
    this.player = undefined;
    if (data?.custom) {
      // My Song World: the player's own song from the letters learned so far
      this.custom = { ...defaultSongSetup(), ...(getSave(this).songSetup ?? {}) };
      this.plan = makeCustomSong(this.custom.level, earnedLetters(getSave(this)));
    } else {
      this.plan = makeStepSong(this.stepIndex, this.songNumber);
    }
    const n = this.plan.letters.length;
    this.starAt = [Math.ceil(n * 0.4), Math.ceil(n * 0.7), n];

    this.notes = [];
    this.stars = [];
    this.wordDone = undefined;
    this.wordRest = undefined;
    this.position = 0;
    this.finished = false;
    this.changing = false;
    this.leaving = false;
    this.chipSinging = false;
    this.band = [];
    this.bigLetters = getSave(this).settings.bigLetters;
  }

  /** The world whose stage picture is the background. */
  private get stageWorld() {
    return this.custom ? this.custom.backdrop : this.step.world;
  }

  preload() {
    this.load.image(`stage_${this.stageWorld}`, `backgrounds/${this.stageWorld}.png`);
    if (this.custom) {
      preloadCharacterArt(this);
      for (const l of earnedLetters(getSave(this)).slice(0, 5)) {
        this.load.image(`snack_${l}`, `snackimals/${this.snackFile(l)}.png`);
      }
    }
    for (const pose of ['idle', 'blink', 'sing_open', 'cheer']) {
      this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
      // the friends who joined the band play along with Chip
      if (!this.custom) {
        for (const m of stageBand(getSave(this))) this.load.image(poseKey(m.id, pose), poseFile(m.id, pose));
      }
    }
    FingerGuide.preload(this);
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
    // this lesson's own song plays quietly while he types (My Song World: the genre he picked)
    duckMusic(true);
    playMusic(this.custom ? genreBeat(this.custom.genre) : lessonSong(this.step.world, this.stepIndex, this.songNumber));
    const W = this.scale.width;
    const H = this.scale.height;

    const bg = this.add.image(W / 2, H / 2, `stage_${this.stageWorld}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    if (this.custom) this.addStageLights(root);
    if (!this.custom) this.addBand(root);
    this.addChip(root);
    if (this.custom) this.addFansAndInstrument(root);
    this.keyboard = new DJKeyboard(this, root);
    this.keyboard.setVisible(getSave(this).settings.showKeyboard);
    this.addStars(root);
    this.addNotes(root);
    this.addLevelLabel(root);
    this.addSongTag(root);
    this.addTarget(root);
    this.addPauseButton(root);
    this.guide = new FingerGuide(this, root, getSave(this).settings.handColor); // hidden until it's needed

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    const onResume = () => {
      this.resumedAt = this.time.now;
      // Settings may have changed in the Pause menu (Big Letters takes effect next song)
      this.keyboard.setVisible(getSave(this).settings.showKeyboard);
      if (!getSave(this).settings.fingerGuide) this.guide.hide();
      this.guide.setColor(getSave(this).settings.handColor);
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    // remove it when this level closes, so a restarted level doesn't run the old one
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, onResume));
    this.cameras.main.fadeIn(300, 0, 0, 0);

    // Review lessons start with a "REVIEW TIME!" banner
    if (!this.custom && this.step.kind === 'review' && this.songNumber === 0) {
      this.showReviewBanner(root);
    } else {
      this.showLetter();
    }
  }

  // ===================== The typing game =====================

  private onKey(e: KeyboardEvent) {
    if (e.key.length !== 1 || e.repeat) return; // ignore Shift, arrows, held keys...
    if (e.key === SPACE) e.preventDefault(); // the space bar must not scroll the page
    const typed = e.key.toUpperCase();
    this.keyboard.press(typed);
    if (this.finished || this.leaving || this.changing) return;

    if (typed === this.plan.letters[this.position]) {
      this.correct();
    } else {
      // Wrong key: a soft boop, no penalty. With Finger Guide on, show which finger to use.
      sfx('boop');
      this.offerHelp();
    }
  }

  private correct() {
    sfx(this.plan.letters[this.position] === SPACE ? 'whoosh' : 'pop');
    this.helpTimer?.remove();
    this.guide.pressAndHide();
    this.changing = true;
    this.position++;
    this.starHop();
    this.burstSparkles(1300, 250);
    this.chipSings();
    playNote(this.player); // My Song World: bang the drum, strum, toot the sax...
    this.fansCheer();
    this.setProgress(this.position, true);
    this.setStars(this.starAt.filter((n) => this.position >= n).length);
    this.updateWord();

    // Pop the letter, then show the next one
    this.tweens.add({
      targets: this.targetLetter,
      scale: 1.35,
      alpha: 0,
      duration: 160,
      onComplete: () => {
        if (this.position >= this.plan.letters.length) this.songDone();
        else this.showLetter();
      },
    });
  }

  private showLetter() {
    const letter = this.plan.letters[this.position];
    // the space bar shows the word "space" (smaller) in the star
    const base = this.bigLetters ? 190 : 150;
    if (letter === SPACE) this.targetLetter.setText('space').setFontSize(Math.round(base * 0.42));
    else this.targetLetter.setText(letter).setFontSize(base);
    this.targetLetter.setScale(0.4).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.keyboard.setTarget(letter);
    this.updateWord();
    this.changing = false;

    // If the right key doesn't come within about 3 seconds, offer help
    this.helpTimer?.remove();
    this.helpTimer = this.time.delayedCall(3000, () => this.offerHelp());
  }

  /** Show the Finger Guide for the current letter (only if it's turned on in Settings). */
  private offerHelp() {
    if (this.finished || this.leaving || this.changing) return;
    if (!getSave(this).settings.fingerGuide) return;
    const letter = this.plan.letters[this.position];
    if (letter) this.guide.show(letter);
  }

  private songDone() {
    sfx('chime');
    this.finished = true;
    this.helpTimer?.remove();
    this.guide.hide();
    this.keyboard.setTarget(null);
    this.prompt.setText('You did it!');
    this.chip.setTexture('chip_cheer');
    this.chipSinging = true; // stop blinking while cheering
    for (const b of this.band) {
      b.busy = true;
      b.img.setTexture(poseKey(b.id, 'cheer'));
    }

    this.discoParty();

    // The star shows a word of encouragement (a different one each time) and spins.
    // Long words get a white outline and shrink to fit.
    const cheer = pickCheer(this.registry.get('lastCheer'));
    this.registry.set('lastCheer', cheer);
    this.targetLetter.setText(cheer).setFontSize(96).setStroke('#ffffff', 10);
    this.targetLetter.setFontSize(Math.min(96, Math.floor((96 * 360) / this.targetLetter.width)));
    this.targetLetter.setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.target, angle: 360, scale: this.bigLetters ? 1.25 : 1.15, duration: 800, ease: 'Cubic.easeOut' });
    this.burstSparkles(1300, 250);

    // After a short cheer, show the "SONG COMPLETE!" screen
    this.time.delayedCall(2800, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        if (this.custom) {
          this.scene.start('MySongCompleteScene', {
            stars: this.starAt.filter((n) => this.position >= n).length,
            notes: this.plan.letters.length,
          });
          return;
        }
        this.scene.start('SongCompleteScene', {
          step: this.stepIndex,
          song: this.songNumber,
          stars: this.starAt.filter((n) => this.position >= n).length,
          notes: this.plan.letters.length,
        });
      });
    });
  }

  // ===================== Disco party (end of a song) =====================

  private discoParty() {
    const root = this.root;

    // 1. Lights dim (everything except Chip and the star)
    const dim = this.add.rectangle(960, 540, 1920, 1080, 0x07031a, 0).setOrigin(0.5);
    root.add(dim);
    this.tweens.add({ targets: dim, fillAlpha: 0.62, duration: 500 });

    // 2. A soft spotlight on Chip
    const spot = this.add.graphics();
    for (let r = 340; r > 120; r -= 20) {
      spot.fillStyle(0xfff3c4, 0.035);
      spot.fillEllipse(this.chip.x, this.chipFeetY - 280, r * 2, r * 2.3);
    }
    spot.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    root.add(spot);
    this.tweens.add({ targets: spot, alpha: 1, duration: 600 });

    // 3. Colored beams sweeping from the top, like stage lights
    const beamColors = [0xff4f9a, 0x7fd8ff, 0xffd633, 0x9b7bff];
    [260, 700, 1220, 1660].forEach((x, i) => {
      const beam = this.add.graphics({ x, y: -30 });
      beam.fillStyle(beamColors[i], 0.22);
      beam.fillTriangle(0, 0, -150, 1100, 150, 1100);
      beam.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      beam.setAngle(i % 2 === 0 ? -22 : 22);
      root.add(beam);
      this.tweens.add({ targets: beam, alpha: 1, duration: 500 });
      this.tweens.add({
        targets: beam,
        angle: i % 2 === 0 ? 22 : -22,
        duration: 1100 + i * 120,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    // 4. Disco-ball light spots drifting around
    const spotColors = [0xff8fc8, 0x7fd8ff, 0xffd633, 0x78dc8c, 0xffffff];
    for (let i = 0; i < 26; i++) {
      const dot = this.add.circle(
        Phaser.Math.Between(80, 1840),
        Phaser.Math.Between(80, 1000),
        Phaser.Math.Between(10, 24),
        spotColors[i % spotColors.length],
        0.55,
      );
      dot.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      root.add(dot);
      this.tweens.add({ targets: dot, alpha: 1, duration: 400, delay: Phaser.Math.Between(0, 400) });
      this.tweens.add({
        targets: dot,
        x: dot.x + Phaser.Math.Between(-260, 260),
        y: dot.y + Phaser.Math.Between(-120, 120),
        duration: Phaser.Math.Between(1400, 2400),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // 5. Confetti falling
    const confettiColors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xffb257];
    for (let i = 0; i < 70; i++) {
      const c = this.add.image(Phaser.Math.Between(0, 1920), Phaser.Math.Between(-600, -20), 'confetti');
      c.setTint(confettiColors[i % confettiColors.length]).setAngle(Phaser.Math.Between(0, 180));
      root.add(c);
      this.tweens.add({
        targets: c,
        y: 1120,
        x: c.x + Phaser.Math.Between(-120, 120),
        angle: c.angle + Phaser.Math.Between(240, 720),
        duration: Phaser.Math.Between(1800, 3000),
        ease: 'Sine.easeIn',
      });
    }

    // Chip and the star stay bright on top of the party
    for (const b of this.band) root.bringToTop(b.img); // the band parties too
    root.bringToTop(this.chip);
    root.bringToTop(this.target);
    root.bringToTop(this.prompt);
  }

  // ===================== Word songs =====================

  /** Under the star: the current word, with the letters already typed in yellow. */
  private updateWord() {
    if (!showsWords(this.plan.kind) || !this.wordDone || !this.wordRest) return;
    const i = Math.min(this.position, this.plan.letters.length - 1);
    const w = this.plan.wordOf[i];
    const word = this.plan.words[w] ?? '';
    const startOfWord = this.plan.wordOf.indexOf(w);
    const typed = this.position >= this.plan.letters.length ? word.length : this.position - startOfWord;
    const done = word.slice(0, typed).toUpperCase();
    const rest = word.slice(typed).toUpperCase();
    this.wordDone.setText(done).setScale(1);
    this.wordRest.setText(rest).setScale(1);
    // long sentences shrink so they fit above the keyboard
    const fit = Math.min(1, 900 / Math.max(1, this.wordDone.width + this.wordRest.width));
    this.wordDone.setScale(fit);
    this.wordRest.setScale(fit);
    const total = (this.wordDone.width + this.wordRest.width) * fit;
    this.wordDone.setX(1300 - total / 2);
    this.wordRest.setX(1300 - total / 2 + this.wordDone.width * fit);
  }

  // ===================== Review intro =====================

  private showReviewBanner(root: Phaser.GameObjects.Container) {
    this.changing = true;
    const w = 640;
    const h = 110;
    const banner = this.add.container(1300, 300);
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 2, 'REVIEW TIME!', { fontFamily: FONT, fontSize: '70px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    banner.add([g, t]);
    root.add(banner);
    this.target.setVisible(false);
    banner.setScale(0);
    this.tweens.add({
      targets: banner,
      scale: 1,
      duration: 450,
      ease: 'Back.easeOut',
      hold: 1100,
      yoyo: true,
      onComplete: () => {
        banner.destroy();
        this.target.setVisible(true);
        this.showLetter();
      },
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
    // little hop to the beat (the player's own character hops in My Song World)
    this.tweens.add({ targets: this.player ?? this.chip, y: (this.player ? 1040 : this.chipFeetY) - 22, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
    // the band sings along with a smaller hop
    for (const b of this.band) {
      b.busy = true;
      b.img.setTexture(poseKey(b.id, 'sing_open'));
      this.tweens.add({ targets: b.img, y: b.feetY - 12, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
      // Brain Freeze bangs his drums (a quick squash) since his picture doesn't change
      if (drumsInsteadOfPoses(b.id)) this.tweens.add({ targets: b.img, scaleY: b.img.scaleY * 0.93, duration: 80, yoyo: true });
    }
    this.time.delayedCall(220, () => {
      if (this.finished) return; // keep cheering at the end
      this.chip.setTexture('chip_idle');
      this.chipSinging = false;
      for (const b of this.band) {
        b.img.setTexture(poseKey(b.id, 'idle'));
        b.busy = false;
      }
    });
  }

  /** Everyone who has joined the band stands to Chip's left (back row first). */
  private addBand(root: Phaser.GameObjects.Container) {
    this.band = [];
    const members = stageBand(getSave(this));
    const slots = bandLayout(members.length).friends;
    const placed = members.map((m: BandMember, i) => ({ m, slot: slots[i] }));
    placed.sort((a, b) => a.slot.y - b.slot.y); // back row drawn first
    for (const { m, slot } of placed) {
      const img = this.add.image(slot.x, slot.y, poseKey(m.id, 'idle')).setOrigin(0.5, 1);
      const base = slot.h / img.height;
      img.setScale(base);
      root.add(img);
      const b = { id: m.id, img, feetY: slot.y, busy: false };
      this.band.push(b);
      this.tweens.add({
        targets: img,
        scaleY: base * 1.025,
        scaleX: base * 0.99,
        duration: 450,
        delay: Phaser.Math.Between(0, 400),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      const blink = () => {
        if (!b.busy) {
          img.setTexture(poseKey(m.id, 'blink'));
          this.time.delayedCall(140, () => {
            if (!b.busy) img.setTexture(poseKey(m.id, 'idle'));
          });
        }
        this.time.delayedCall(Phaser.Math.Between(2400, 5000), blink);
      };
      this.time.delayedCall(Phaser.Math.Between(800, 3000), blink);
    }
  }

  // ===================== Screen pieces =====================

  private addChip(root: Phaser.GameObjects.Container) {
    // Chip's spot depends on how many friends are on stage (My Song World: always the middle)
    const spot = this.custom ? { x: 790, y: 1040, h: 635 } : bandLayout(stageBand(getSave(this)).length).chip;
    this.chipFeetY = spot.y;
    const chip = this.add.image(spot.x, spot.y, 'chip_idle').setOrigin(0.5, 1);
    const base = spot.h / chip.height;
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
      g.fillPoints(this.starPoints(30, 13), true);
      if (gold && !wasGold) {
        this.tweens.add({ targets: g, scale: 1.6, duration: 160, yoyo: true, ease: 'Back.easeOut' });
      }
    });
  }

  /** One music note per letter, spread across the top. */
  private addNotes(root: Phaser.GameObjects.Container) {
    const n = this.plan.letters.length;
    const step = Math.min(62, 620 / Math.max(1, n - 1));
    for (let i = 0; i < n; i++) {
      const g = this.add.graphics({ x: 502 + i * step, y: 60 });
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
    let text: string;
    if (this.custom) {
      text = `My Song: ${this.custom.genre} on ${this.custom.instrument}`;
    } else if (this.step.kind === 'lesson') {
      const lesson = lessonByNumber(this.step.lesson);
      text = `Level ${lesson.number}: ${lessonLabel(lesson)}`;
    } else {
      const keys = stepKeys(this.step);
      text = keys.length <= 10 ? `${this.step.title}: ${keys.join(' ')}` : `${this.step.title}: all ${keys.length} letters`;
    }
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

  /** Small pill under the label: "Song 1 of 3 · Warm-up" */
  private addSongTag(root: Phaser.GameObjects.Container) {
    const t = this.add
      .text(0, 1, this.songTagText(), {
        fontFamily: FONT,
        fontSize: '24px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0, 0.5);
    const w = t.width + 40;
    const h = 42;
    const g = this.add.graphics();
    g.fillStyle(PANEL, 0.9);
    g.fillRoundedRect(0, -h / 2, w, h, h / 2);
    g.lineStyle(3, 0xffffff, 0.9);
    g.strokeRoundedRect(0, -h / 2, w, h, h / 2);
    t.setX(20);
    root.add(this.add.container(56, 192, [g, t]));
  }

  private songTagText() {
    if (this.custom) {
      const level = LEVELS.find((l) => l.id === this.custom!.level)!;
      return `${this.custom.genre} · ${level.name} · ${this.plan.words.length > 0 ? 'Words' : 'Letters'}`;
    }
    return `Song ${this.songNumber + 1} of ${SONGS_PER_STEP} · ${SONG_NAMES[this.plan.kind]}`;
  }

  // ===================== My Song World extras =====================

  private snackFile(letter: string) {
    // F -> F_french_fry_fox (same names as snackimals.ts)
    return SNACK_FILES[letter];
  }

  /** Colored light beams swaying from the top, and confetti if it's on. */
  private addStageLights(root: Phaser.GameObjects.Container) {
    const color = LIGHTS[this.custom!.light] ?? LIGHTS[0];
    [0.12, 0.34, 0.66, 0.88].forEach((bx, i) => {
      const beam = this.add.graphics({ x: 1920 * bx, y: -20 });
      beam.fillStyle(color, 0.22);
      beam.fillTriangle(-16, 0, 16, 0, (i - 1.5) * 140 + 150, 1100);
      beam.fillTriangle(-16, 0, (i - 1.5) * 140 + 150, 1100, (i - 1.5) * 140 - 150, 1100);
      beam.setBlendMode(Phaser.BlendModes.ADD);
      root.add(beam);
      this.tweens.add({ targets: beam, angle: { from: -7, to: 7 }, duration: 1500 + i * 220, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    if (!this.custom!.confetti) return;
    const layer = this.add.container(0, 0);
    root.add(layer);
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xb68cff, 0xff8a3d];
    const drop = (startY: number) => {
      const p = this.add.image(Phaser.Math.Between(0, 1920), startY, 'confetti');
      p.setTint(Phaser.Utils.Array.GetRandom(colors)).setAngle(Phaser.Math.Between(0, 180)).setAlpha(0.85);
      layer.add(p);
      this.tweens.add({
        targets: p,
        y: 1110,
        x: p.x + Phaser.Math.Between(-120, 120),
        angle: p.angle + Phaser.Math.Between(240, 720),
        duration: Phaser.Math.Between(4500, 7000) * ((1110 - startY) / 1130),
        onComplete: () => p.destroy(),
      });
    };
    for (let i = 0; i < 40; i++) drop(Phaser.Math.Between(-40, 1050));
    this.time.addEvent({ delay: 160, loop: true, callback: () => drop(-20) });
  }

  /** The player's character with its instrument (instead of Chip), and the Snackimals cheering. */
  private addFansAndInstrument(root: Phaser.GameObjects.Container) {
    this.chip.setVisible(false);
    const player = makeCharacter(this, validCharacter(getSave(this).character), this.custom!.instrument, 400);
    const tall = characterHeight(player);
    if (tall > 680) player.setScale(680 / tall);
    player.setPosition(790, 1040);
    root.addAt(player, root.getIndex(this.chip) + 1);
    this.player = player;

    earnedLetters(getSave(this))
      .slice(0, 5)
      .forEach((l, i) => {
        const img = this.add.image(78 + i * 100, 1066, `snack_${l}`).setOrigin(0.5, 1);
        const size = Math.sqrt(img.width * img.height);
        img.setScale(Math.min(125 / size, 130 / img.height, 165 / img.width));
        root.add(img);
        this.fans.push(img);
      });
  }

  /** The Snackimal audience jumps on every right key. */
  private fansCheer() {
    this.fans.forEach((f, i) => {
      this.tweens.add({ targets: f, y: 1040, duration: 110, delay: i * 30, yoyo: true, ease: 'Sine.easeOut' });
    });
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
    if (this.bigLetters) this.target.setScale(1.12); // a bigger star for big letters

    this.targetLetter = this.add
      .text(0, 14, '', { fontFamily: FONT, fontSize: this.bigLetters ? '190px' : '150px', fontStyle: '700', color: NAVY_TEXT })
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

    // Word songs: the whole word under the prompt (typed part turns yellow)
    if (showsWords(this.plan.kind)) {
      const style = {
        fontFamily: FONT,
        fontSize: this.bigLetters ? '88px' : '64px',
        fontStyle: '700',
        stroke: '#12082d',
        strokeThickness: 8,
      };
      this.wordDone = this.add.text(1300, 535, '', { ...style, color: '#ffd633' }).setOrigin(0, 0.5);
      this.wordRest = this.add.text(1300, 535, '', { ...style, color: '#ffffff' }).setOrigin(0, 0.5);
      root.add([this.wordDone, this.wordRest]);
    }
  }

  /** Points of a 5-pointed star centered on 0,0. */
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
      scale: { from: this.bigLetters ? 1.28 : 1.15, to: this.bigLetters ? 1.12 : 1 },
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
    // Freeze this level and open the Pause menu on top of it
    if (this.leaving || this.finished) return;
    if (this.time.now - this.resumedAt < 300) return; // the Esc that closed the menu
    this.scene.launch('PauseScene', { step: this.stepIndex, song: this.songNumber, custom: !!this.custom });
    this.scene.pause();
  }
}

