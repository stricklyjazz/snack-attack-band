import Phaser from 'phaser';
import { bossBeat, duckMusic, jingle, playMusic, sfx, stopMusic } from './sound';
import { pickCheer } from './cheers';
import { bossHits, bossOf, makeBossFight, type Boss, type BossFight } from './boss';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import { pics, showHowToPlay } from './howToPlay';
import { beatBoss, getSave, updateSave } from './save';

/*
 * Snack Attack Band - the BOSS CONCERT (end of a world).
 *
 * Chip vs. Brain Freeze on the Disco Club stage. One long song (20 notes).
 * - The letter to type is in the yellow star; the DJ keyboard is frozen into
 *   ice blocks, only the glowing key shows its letter.
 * - Each right key fires a melt blast at Brain Freeze: he flinches (hurt pose)
 *   and his health bar goes down.
 * - Every 5th letter he blows frost and the letter gets FROZEN in an ice block.
 *   It must be typed twice: the 1st press cracks the ice, the 2nd melts it.
 * - Wrong key: he teases (taunt pose). No penalty, no losing. He just waits.
 * - Finger Guide works here too (when it's on in Settings).
 * When his health is gone: he melts down (defeated pose), confetti, the star
 * shows a cheer word (AWESOME!, YOU ROCK!...), then the "YOU BEAT BRAIN FREEZE!" screen opens (BossDefeatedScene).
 * (Sound comes later, designed together with you.)
 *
 * Start it with:  this.scene.start('BossScene', { world: 'disco_club' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

const YELLOW = 0xffd633;
const NAVY_TEXT = '#3c145a';
const PANEL = 0x12082d;
const ICE = 0x7fcdff;
const GRAY_STAR = 0x4a4560;

// Where things are (mockup pixels)
const STAR = { x: 900, y: 340 };
const BOSS_FEET = { x: 1470, y: 588 };
const BOSS_HEIGHT = 440;
const CHIP_FEET = { x: 425, y: 1045 };
const CHIP_HEIGHT = 590;
const BAR = { x: 940, y: 50, w: 730, h: 27 };
const NOTE_COUNT = 10;

// Short words only during the fight (the HOW TO PLAY card explains everything first)
const PROMPT_NORMAL = '';
const PROMPT_FROZEN = 'Type it twice!';
const PROMPT_CRACKED = 'One more time!';

type Data = { world?: string };

export default class BossScene extends Phaser.Scene {
  private world = 'disco_club';
  private boss!: Boss;
  private fight!: BossFight;
  private totalHits = 0;

  private root!: Phaser.GameObjects.Container;
  private keyboard!: DJKeyboard;
  private guide!: FingerGuide;
  private helpTimer?: Phaser.Time.TimerEvent;
  private chip!: Phaser.GameObjects.Image;
  private chipBusy = false;
  private villain!: Phaser.GameObjects.Image;
  private villainScale = 1;
  private villainBusy = false;
  private lastTaunt = 0;

  private target!: Phaser.GameObjects.Container;
  private targetLetter!: Phaser.GameObjects.Text;
  private ice!: Phaser.GameObjects.Graphics;
  private cracks!: Phaser.GameObjects.Graphics;
  private promptText!: Phaser.GameObjects.Text;
  private promptBox!: Phaser.GameObjects.Graphics;
  private barFill!: Phaser.GameObjects.Graphics;
  private barShown = 1; // how full the health bar looks (0 to 1)
  private notes: Phaser.GameObjects.Graphics[] = [];
  private stars: Phaser.GameObjects.Graphics[] = [];

  private position = 0; // letters done
  private hits = 0; // right presses so far (frozen letters count twice)
  private cracked = false; // the current frozen letter has been cracked once
  private finished = false;
  private changing = false;
  private leaving = false;
  private resumedAt = 0;

  constructor() {
    super('BossScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'disco_club';
    this.boss = bossOf(this.world)!;
    this.fight = makeBossFight(this.world);
    this.totalHits = bossHits(this.fight);
    this.notes = [];
    this.stars = [];
    this.position = 0;
    this.hits = 0;
    this.cracked = false;
    this.finished = false;
    this.changing = false;
    this.leaving = false;
    this.chipBusy = false;
    this.villainBusy = false;
    this.barShown = 1;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    for (const pose of ['idle', 'blink', 'sing_open', 'cheer']) {
      this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
    }
    const id = this.boss.id;
    for (const pose of ['idle', 'taunt', 'hurt', 'defeated']) {
      this.load.image(`${id}_${pose}`, `characters/${id}/${id}_${pose}.png`);
    }
    FingerGuide.preload(this);
  }

  create() {
    if (!this.textures.exists('sparkle')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(8, 8, 8);
      g.generateTexture('sparkle', 16, 16);
      g.destroy();
    }
    if (!this.textures.exists('confetti')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 16, 9, 3);
      g.generateTexture('confetti', 16, 9);
      g.destroy();
    }
    // A little ice shard (a triangle) for cracking ice
    if (!this.textures.exists('shard')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillTriangle(0, 18, 9, 0, 16, 14);
      g.generateTexture('shard', 16, 18);
      g.destroy();
    }

    document.fonts
      .load('700 48px Poppins')
      .catch(() => undefined)
      .finally(() => this.buildScreen());
  }

  private buildScreen() {
    duckMusic(false);
    playMusic(bossBeat(this.world)); // a different beat for every boss
    const W = this.scale.width;
    const H = this.scale.height;
    const bg = this.add.image(W / 2, H / 2, `stage_${this.world}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    this.keyboard = new DJKeyboard(this, root);
    this.keyboard.setFrozen(true);
    this.keyboard.setVisible(getSave(this).settings.showKeyboard);
    this.addIcePuddles(root);
    this.addVillain(root);
    this.addPrompt(root);
    this.addChip(root);
    this.addTarget(root);
    this.addStarsPill(root);
    this.addBossTag(root);
    this.addNotes(root);
    this.addHealthBar(root);
    this.addPauseButton(root);
    this.guide = new FingerGuide(this, root, getSave(this).settings.handColor);

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    const onResume = () => {
      this.resumedAt = this.time.now;
      this.keyboard.setVisible(getSave(this).settings.showKeyboard);
      if (!getSave(this).settings.fingerGuide) this.guide.hide();
      this.guide.setColor(getSave(this).settings.handColor);
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, onResume));
    this.cameras.main.fadeIn(300, 0, 0, 0);

    this.showIntro(root);
  }

  // ===================== The fight =====================

  private onKey(e: KeyboardEvent) {
    if (e.key.length !== 1 || e.repeat) return;
    const typed = e.key.toUpperCase();
    this.keyboard.press(typed);
    if (this.finished || this.leaving || this.changing) return;

    if (typed === this.fight.letters[this.position]) {
      this.correct();
    } else {
      this.villainTaunts();
      this.offerHelp();
    }
  }

  private correct() {
    sfx('pop');
    this.helpTimer?.remove();
    this.guide.pressAndHide();
    this.hits++;
    this.chipSings();
    this.meltBlast();
    this.setStars(this.earnedStars());

    // 1st press on a frozen letter: crack the ice, same letter again
    if (this.fight.frozen[this.position] && !this.cracked) {
      this.cracked = true;
      this.crackIce();
      this.setPrompt(PROMPT_CRACKED);
      this.restartHelpTimer();
      return;
    }

    // Letter melted: move on
    this.changing = true;
    const wasFrozen = this.fight.frozen[this.position];
    this.position++;
    this.cracked = false;
    this.setNotes(true);
    if (wasFrozen) this.shatterIce();
    this.starHop();
    this.burstSparkles(STAR.x, STAR.y);
    this.tweens.add({
      targets: this.targetLetter,
      scale: 1.35,
      alpha: 0,
      duration: 160,
      onComplete: () => {
        if (this.position >= this.fight.letters.length) this.won();
        else this.nextLetter();
      },
    });
  }

  /** Show the next letter. Frozen letters get a frost blast first. */
  private nextLetter() {
    if (this.fight.frozen[this.position]) {
      this.changing = true;
      this.frostBlast(() => this.showLetter());
    } else {
      this.showLetter();
    }
  }

  private showLetter() {
    const letter = this.fight.letters[this.position];
    const frozen = this.fight.frozen[this.position];
    this.targetLetter.setText(letter).setScale(0.4).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.keyboard.setTarget(letter);
    this.setPrompt(frozen ? PROMPT_FROZEN : PROMPT_NORMAL);
    this.changing = false;
    this.restartHelpTimer();
  }

  private restartHelpTimer() {
    this.helpTimer?.remove();
    this.helpTimer = this.time.delayedCall(3000, () => this.offerHelp());
  }

  private offerHelp() {
    if (this.finished || this.leaving || this.changing) return;
    if (!getSave(this).settings.fingerGuide) return;
    const letter = this.fight.letters[this.position];
    if (letter) this.guide.show(letter);
  }

  private earnedStars() {
    const p = this.hits / this.totalHits;
    return (p >= 0.4 ? 1 : 0) + (p >= 0.7 ? 1 : 0) + (p >= 1 ? 1 : 0);
  }

  // ===================== Brain Freeze =====================

  private addVillain(root: Phaser.GameObjects.Container) {
    const id = this.boss.id;
    const v = this.add.image(BOSS_FEET.x, BOSS_FEET.y, `${id}_idle`).setOrigin(0.5, 1);
    this.villainScale = BOSS_HEIGHT / v.height;
    v.setScale(this.villainScale);
    root.add(v);
    this.villain = v;
    // Flexing / breathing
    this.tweens.add({
      targets: v,
      scaleY: this.villainScale * 1.03,
      scaleX: this.villainScale * 0.985,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Show a pose for a moment, then go back to idle. */
  private villainPose(pose: string, ms: number) {
    if (this.finished) return;
    this.villainBusy = true;
    this.villain.setTexture(`${this.boss.id}_${pose}`);
    this.time.delayedCall(ms, () => {
      if (this.finished) return;
      this.villain.setTexture(`${this.boss.id}_idle`);
      this.villainBusy = false;
    });
  }

  /** Wrong key: he teases (not more than once every 1.5 seconds). */
  private villainTaunts() {
    sfx('boop');
    if (this.villainBusy || this.time.now - this.lastTaunt < 1500) return;
    this.lastTaunt = this.time.now;
    this.villainPose('taunt', 700);
    this.tweens.add({ targets: this.villain, y: BOSS_FEET.y - 24, duration: 120, yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
  }

  /** A warm blast flies from the star to Brain Freeze; he flinches and loses health. */
  private meltBlast() {
    sfx('blast');
    const colors = [0xffd633, 0xffb257, 0xff8f5a, 0xffffff];
    const toX = BOSS_FEET.x - 10;
    const toY = BOSS_FEET.y - BOSS_HEIGHT * 0.6;
    for (let i = 0; i < 7; i++) {
      const p = this.add.image(STAR.x + 60, STAR.y, 'sparkle');
      p.setTint(colors[i % colors.length]).setScale(Phaser.Math.FloatBetween(1.2, 2.2));
      this.root.add(p);
      this.tweens.add({
        targets: p,
        x: toX + Phaser.Math.Between(-50, 50),
        y: toY + Phaser.Math.Between(-60, 60),
        scale: 0.5,
        duration: 260,
        delay: i * 22,
        ease: 'Quad.easeIn',
        onComplete: () => p.destroy(),
      });
    }
    this.time.delayedCall(250, () => {
      if (!this.finished) this.villainPose('hurt', 380);
      this.villain.setTintFill(0xffffff);
      this.time.delayedCall(70, () => this.villain.clearTint());
      this.tweens.add({ targets: this.villain, x: BOSS_FEET.x + 18, duration: 50, yoyo: true, repeat: 2 });
      this.setHealth(1 - this.hits / this.totalHits);
    });
  }

  /** He blows frost at the star and the letter freezes. */
  private frostBlast(then: () => void) {
    sfx('icy');
    this.villainPose('taunt', 900);
    this.keyboard.setTarget(null);
    this.setPrompt('');
    const fromX = BOSS_FEET.x - 80;
    const fromY = BOSS_FEET.y - BOSS_HEIGHT * 0.72;
    for (let i = 0; i < 16; i++) {
      const p = this.add.image(fromX, fromY, 'sparkle');
      p.setTint(i % 2 ? 0xffffff : 0xbfe9ff).setScale(Phaser.Math.FloatBetween(0.8, 1.8)).setAlpha(0.9);
      this.root.add(p);
      this.tweens.add({
        targets: p,
        x: STAR.x + Phaser.Math.Between(-90, 90),
        y: STAR.y + Phaser.Math.Between(-90, 90),
        duration: 420,
        delay: i * 25,
        ease: 'Sine.easeOut',
        onComplete: () => p.destroy(),
      });
    }
    this.time.delayedCall(600, () => {
      this.drawIce();
      this.ice.setVisible(true).setScale(0.2).setAlpha(1);
      this.tweens.add({ targets: this.ice, scale: 1, duration: 260, ease: 'Back.easeOut' });
      this.tweens.add({ targets: this.target, x: STAR.x + 8, duration: 45, yoyo: true, repeat: 3 });
      this.time.delayedCall(320, then);
    });
  }

  // ===================== Ice on the star =====================

  private drawIce() {
    const g = this.ice;
    const s = 210;
    g.clear();
    g.fillStyle(0xbfe9ff, 0.62);
    g.fillRoundedRect(-s / 2, -s / 2 + 10, s, s, 30);
    g.lineStyle(6, 0xffffff, 0.95);
    g.strokeRoundedRect(-s / 2, -s / 2 + 10, s, s, 30);
    // shine
    g.lineStyle(8, 0xffffff, 0.9);
    g.beginPath();
    g.moveTo(-s / 2 + 22, -s / 2 + 52);
    g.lineTo(-s / 2 + 40, -s / 2 + 30);
    g.lineTo(-s / 2 + 92, -s / 2 + 30);
    g.strokePath();
    g.lineStyle(5, 0xffffff, 0.7);
    g.lineBetween(s / 2 - 34, s / 2 - 30, s / 2 - 60, s / 2 - 14);
    this.cracks.clear().setVisible(false);
  }

  private crackIce() {
    sfx('shatter');
    const c = this.cracks;
    c.clear();
    c.lineStyle(5, 0xffffff, 1);
    const lines = [
      [-10, -20, -40, -60, -30, -88],
      [-10, -20, 40, -50, 70, -40],
      [-10, -20, -50, 20, -88, 30],
      [-10, -20, 20, 40, 30, 90],
      [-10, -20, 60, 10, 92, 30],
    ];
    for (const l of lines) {
      c.beginPath();
      c.moveTo(l[0], l[1]);
      c.lineTo(l[2], l[3]);
      c.lineTo(l[4], l[5]);
      c.strokePath();
    }
    c.setVisible(true);
    this.tweens.add({ targets: this.target, x: STAR.x + 10, duration: 40, yoyo: true, repeat: 3 });
    this.flyShards(5);
  }

  private shatterIce() {
    sfx('shatter');
    this.ice.setVisible(false);
    this.cracks.setVisible(false);
    this.flyShards(16);
  }

  private flyShards(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(STAR.x, STAR.y, 'shard');
      p.setTint(i % 2 ? 0xffffff : 0xbfe9ff).setScale(Phaser.Math.FloatBetween(1, 2)).setAngle(Phaser.Math.Between(0, 360));
      this.root.add(p);
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const d = Phaser.Math.Between(120, 240);
      this.tweens.add({
        targets: p,
        x: STAR.x + Math.cos(a) * d,
        y: STAR.y + Math.sin(a) * d + 60,
        angle: p.angle + 240,
        alpha: 0,
        duration: Phaser.Math.Between(450, 700),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  // ===================== Winning =====================

  private won() {
    stopMusic();
    jingle('trap_bells'); // YOU BEAT BRAIN FREEZE!
    this.finished = true;
    this.helpTimer?.remove();
    this.guide.hide();
    this.keyboard.setTarget(null);
    this.keyboard.setFrozen(false); // the frost melts off the keyboard
    this.setHealth(0);
    updateSave(this, (s) => beatBoss(s, this.world));

    this.setPrompt(`You melted ${this.boss.name}!`);
    this.chip.setTexture('chip_cheer');
    this.chipBusy = true;

    // Brain Freeze melts down
    this.villain.setTexture(`${this.boss.id}_defeated`);
    this.tweens.killTweensOf(this.villain);
    this.villain.setScale(this.villainScale).setX(BOSS_FEET.x);
    this.tweens.add({ targets: this.villain, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 4 });

    // The ice puddles melt away
    this.tweens.add({ targets: this.puddles, alpha: 0, duration: 900 });

    // The star shows a word of encouragement, with confetti
    const cheer = pickCheer(this.registry.get('lastCheer'));
    this.registry.set('lastCheer', cheer);
    this.targetLetter.setText(cheer).setFontSize(80).setStroke('#ffffff', 9);
    this.targetLetter.setFontSize(Math.min(80, Math.floor((80 * 300) / this.targetLetter.width)));
    this.targetLetter.setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.target, angle: 360, scale: 1.15, duration: 800, ease: 'Cubic.easeOut' });
    this.burstSparkles(STAR.x, STAR.y);
    this.confetti();

    this.time.delayedCall(3000, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('BossDefeatedScene', { world: this.world });
      });
    });
  }

  private confetti() {
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xffb257];
    for (let i = 0; i < 80; i++) {
      const c = this.add.image(Phaser.Math.Between(0, 1920), Phaser.Math.Between(-600, -20), 'confetti');
      c.setTint(colors[i % colors.length]).setAngle(Phaser.Math.Between(0, 180));
      this.root.add(c);
      this.tweens.add({
        targets: c,
        y: 1120,
        x: c.x + Phaser.Math.Between(-120, 120),
        angle: c.angle + Phaser.Math.Between(240, 720),
        duration: Phaser.Math.Between(1800, 3000),
        ease: 'Sine.easeIn',
      });
    }
  }

  // ===================== Intro =====================

  /** HOW TO PLAY card, then the "BOSS CONCERT!" banner, then the first letter. */
  private showIntro(root: Phaser.GameObjects.Container) {
    this.changing = true;
    this.target.setVisible(false);
    showHowToPlay(
      this,
      root,
      'BOSS CONCERT!',
      [
        { picture: pics.star(this, 'F'), text: 'Type the key in the star to melt Brain Freeze!' },
        { picture: pics.frozenStar(this, 'K'), text: 'A frozen letter? Type it two times!' },
        { picture: pics.heart(this), text: "You can't lose. Take your time!" },
      ],
      () => this.showBanner(root),
    );
  }

  private showBanner(root: Phaser.GameObjects.Container) {
    const w = 700;
    const h = 120;
    const banner = this.add.container(STAR.x, STAR.y);
    const g = this.add.graphics();
    g.fillStyle(0xff4f9a, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 2, 'BOSS CONCERT!', { fontFamily: FONT, fontSize: '74px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    banner.add([g, t]);
    root.add(banner);
    banner.setScale(0);
    this.villainPose('taunt', 1500);
    this.tweens.add({
      targets: banner,
      scale: 1,
      duration: 450,
      ease: 'Back.easeOut',
      hold: 1200,
      yoyo: true,
      onComplete: () => {
        banner.destroy();
        this.target.setVisible(true);
        this.nextLetter();
      },
    });
  }

  // ===================== Effects =====================

  private burstSparkles(x: number, y: number) {
    const colors = [0xffd633, 0xffffff, 0xff8fc8, 0x78dc8c, 0x7fd8ff];
    for (let i = 0; i < 14; i++) {
      const p = this.add.image(x, y, 'sparkle');
      p.setTint(colors[i % colors.length]).setScale(Phaser.Math.FloatBetween(0.8, 1.6));
      this.root.add(p);
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const dist = Phaser.Math.Between(140, 230);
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
    this.chipBusy = true;
    this.chip.setTexture('chip_sing_open');
    this.tweens.add({ targets: this.chip, y: CHIP_FEET.y - 22, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
    this.time.delayedCall(220, () => {
      if (this.finished) return;
      this.chip.setTexture('chip_idle');
      this.chipBusy = false;
    });
  }

  private starHop() {
    this.tweens.add({
      targets: this.target,
      angle: { from: -12, to: 0 },
      scale: { from: 1.15, to: 1 },
      duration: 260,
      ease: 'Back.easeOut',
    });
  }

  // ===================== Screen pieces =====================

  private puddles!: Phaser.GameObjects.Graphics;

  /** Ice puddles along the top of the keyboard, where Brain Freeze stands. */
  private addIcePuddles(root: Phaser.GameObjects.Container) {
    const g = this.add.graphics();
    const spots = [
      [1250, 590, 80],
      [1335, 604, 80],
      [1420, 617, 82],
      [1505, 590, 80],
      [1590, 604, 80],
      [1675, 617, 82],
      [1760, 590, 80],
    ];
    for (const [x, y, w] of spots) {
      g.fillStyle(0xd6effa, 1);
      g.fillEllipse(x, y, w, 26);
      g.fillStyle(0xffffff, 0.8);
      g.fillEllipse(x - 10, y - 4, w * 0.45, 7);
    }
    root.add(g);
    this.puddles = g;
  }

  private addChip(root: Phaser.GameObjects.Container) {
    const chip = this.add.image(CHIP_FEET.x, CHIP_FEET.y, 'chip_idle').setOrigin(0.5, 1);
    const base = CHIP_HEIGHT / chip.height;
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
      if (!this.chipBusy) {
        chip.setTexture('chip_blink');
        this.time.delayedCall(140, () => {
          if (!this.chipBusy) chip.setTexture('chip_idle');
        });
      }
      this.time.delayedCall(Phaser.Math.Between(2200, 4200), blink);
    };
    this.time.delayedCall(1500, blink);
  }

  private addTarget(root: Phaser.GameObjects.Container) {
    this.target = this.add.container(STAR.x, STAR.y);
    const glow = this.add.graphics();
    glow.fillStyle(YELLOW, 0.18);
    glow.fillPoints(this.starPoints(140, 82), true);
    const star = this.add.graphics();
    star.fillStyle(YELLOW, 1);
    star.fillPoints(this.starPoints(122, 68), true);
    this.targetLetter = this.add
      .text(0, 12, '', { fontFamily: FONT, fontSize: '112px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    this.ice = this.add.graphics().setVisible(false);
    this.cracks = this.add.graphics().setVisible(false);
    // the letter sits on top of the ice so it's always easy to read
    this.target.add([glow, star, this.ice, this.targetLetter, this.cracks]);
    root.add(this.target);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 800, yoyo: true, repeat: -1 });
  }

  private addPrompt(root: Phaser.GameObjects.Container) {
    this.promptBox = this.add.graphics();
    this.promptText = this.add
      .text(900, 558, '', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    root.add([this.promptBox, this.promptText]);
    this.setPrompt(PROMPT_NORMAL);
  }

  /** The dark pill under the star grows or shrinks to fit its text. */
  private setPrompt(text: string) {
    this.promptText.setText(text);
    if (!text) {
      this.promptBox.clear(); // nothing to read: no pill
      return;
    }
    const w = this.promptText.width + 64;
    const h = 60;
    const g = this.promptBox;
    g.clear();
    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(900 - w / 2, 558 - h / 2, w, h, h / 2);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(900 - w / 2, 558 - h / 2, w, h, h / 2);
  }

  /** A dark rounded pill with a white border (used across the top). */
  private pill(root: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number) {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 0.95);
    g.fillRoundedRect(x, y, w, h, h / 2);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(x, y, w, h, h / 2);
    root.add(g);
  }

  private addStarsPill(root: Phaser.GameObjects.Container) {
    this.pill(root, 32, 26, 256, 72);
    for (let i = 0; i < 3; i++) {
      const g = this.add.graphics({ x: 78 + i * 76, y: 63 });
      root.add(g);
      this.stars.push(g);
    }
    this.setStars(0);
  }

  private setStars(earned: number) {
    this.stars.forEach((g, i) => {
      const wasGold = g.getData('gold') === true;
      const gold = i < earned;
      g.setData('gold', gold);
      g.clear();
      g.fillStyle(gold ? YELLOW : GRAY_STAR, 1);
      g.fillPoints(this.starPoints(25, 11), true);
      if (gold && !wasGold) this.tweens.add({ targets: g, scale: 1.6, duration: 160, yoyo: true, ease: 'Back.easeOut' });
    });
  }

  private addBossTag(root: Phaser.GameObjects.Container) {
    this.pill(root, 312, 26, 200, 72);
    root.add(
      this.add
        .text(412, 63, 'Boss concert', { fontFamily: FONT, fontSize: '24px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
  }

  /** 10 notes; one turns gold every 2 letters. */
  private addNotes(root: Phaser.GameObjects.Container) {
    this.pill(root, 32, 117, 506, 58);
    for (let i = 0; i < NOTE_COUNT; i++) {
      const g = this.add.graphics({ x: 68 + i * 48, y: 156 });
      root.add(g);
      this.notes.push(g);
    }
    this.setNotes(false);
  }

  private setNotes(animate: boolean) {
    const done = Math.floor((this.position / this.fight.letters.length) * NOTE_COUNT);
    this.notes.forEach((g, i) => {
      const wasGold = g.getData('gold') === true;
      g.setData('gold', i < done);
      g.clear();
      g.fillStyle(i < done ? YELLOW : 0xffffff, 1);
      g.fillEllipse(0, 0, 24, 19); // note head
      g.fillRect(8, -30, 4, 30); // stem
      if (animate && i < done && !wasGold) {
        this.tweens.add({ targets: g, y: 140, duration: 120, yoyo: true, ease: 'Sine.easeOut' });
      }
    });
  }

  private addHealthBar(root: Phaser.GameObjects.Container) {
    this.pill(root, 622, 26, 1076, 72);
    root.add(
      this.add
        .text(660, 63, this.boss.name, { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0, 0.5),
    );
    const track = this.add.graphics();
    track.fillStyle(0x1f1047, 1);
    track.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    track.lineStyle(3, 0x6f5aa6, 1);
    track.strokeRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    this.barFill = this.add.graphics();
    root.add([track, this.barFill]);
    this.drawBar(1);
  }

  private drawBar(f: number) {
    const g = this.barFill;
    g.clear();
    const w = Math.max(0, BAR.w * f);
    if (w < 2) return;
    g.fillStyle(ICE, 1);
    g.fillRoundedRect(BAR.x, BAR.y, Math.max(w, BAR.h), BAR.h, BAR.h / 2);
    g.fillStyle(0xffffff, 0.35);
    g.fillRoundedRect(BAR.x + 8, BAR.y + 4, Math.max(w - 16, 4), 7, 3);
  }

  /** Slide the health bar down to `f` (0 to 1). */
  private setHealth(f: number) {
    const from = { v: this.barShown };
    this.barShown = f;
    this.tweens.add({
      targets: from,
      v: f,
      duration: 260,
      ease: 'Quad.easeOut',
      onUpdate: () => this.drawBar(from.v),
    });
  }

  private starPoints(outer: number, inner: number) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return pts;
  }

  private addPauseButton(root: Phaser.GameObjects.Container) {
    const w = 140;
    const h = 72;
    const btn = this.add.container(1810, 62);
    const g = this.add.graphics();
    g.fillStyle(PANEL, 0.95);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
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
    if (this.leaving || this.finished) return;
    if (this.time.now - this.resumedAt < 300) return;
    this.scene.launch('PauseScene', { from: 'BossScene', world: this.world });
    this.scene.pause();
  }
}
