import Phaser from 'phaser';
import { bossBeat, duckMusic, jingle, playMusic, sfx, stopMusic } from './sound';
import { stageBand } from './band';
import { bossOf, makeFinaleFight, type Boss } from './boss';
import { pickCheer } from './cheers';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import { pics, showHowToPlay } from './howToPlay';
import { beatBoss, getSave, updateSave } from './save';

/*
 * Snack Attack Band - THE GRAND FINALE (Grand Concert Hall).
 *
 * The whole band is on stage against Brain Freeze, and this time it's WORDS.
 * The word shows under the star (like JAZZ); the star shows the next letter.
 * Every finished word, a band friend fires a big music blast at Brain Freeze
 * and his health bar drops. 12 words win.
 * He uses all his old tricks:
 *   - FROZEN LETTERS: every 3rd word has one icy letter: type it twice.
 *   - SNOWBALLS and ICE CUBES thrown at the band: type the next letter before
 *     it lands and it's ZAPPED. If it lands, that friend says "oops" and
 *     Brain Freeze's bar creeps up a little (the next blast knocks it back).
 * There is no losing.
 *
 * Start it with:  this.scene.start('FinaleBossScene', { world: 'grand_concert_hall' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';
const ICE_BLUE = 0x9fdcff;

const STAR = { x: 960, y: 262 };
const WORD_Y = 468; // the word under the star
const PROMPT_Y = 560;
const BF = { x: 1600, y: 1040, h: 520 };
const BF_HAND = { x: 1460, y: 640 };
const BF_CHEST = { x: 1580, y: 760 };
const BAR = { x: 800, y: 50, w: 530, h: 28 }; // Brain Freeze's health bar
const THROW_EVERY = 4600;
const THROW_FLIGHT = 2000;

// Where the band stands (feet x, feet y, height): Chip in front, friends around and behind him
const CHIP_SPOT = { x: 420, y: 1050, h: 320 };
const FRIEND_SPOTS = [
  { x: 125, y: 1050, h: 300 },
  { x: 610, y: 1050, h: 300 },
  { x: 270, y: 1050, h: 300 },
  { x: 195, y: 800, h: 280 },
  { x: 365, y: 800, h: 280 },
  { x: 535, y: 800, h: 280 },
];
const NOTE_COLORS = ['#ffd633', '#ff8fc8', '#7fd8ff', '#9be27a', '#ffb257', '#c8a6ff'];

type Data = { world?: string };
type Player = { id: string; img: Phaser.GameObjects.Image; feetY: number; h: number; busy: boolean };

export default class FinaleBossScene extends Phaser.Scene {
  private world = 'grand_concert_hall';
  private boss!: Boss;
  private words: string[] = [];
  private frozenAt: number[] = [];
  private root!: Phaser.GameObjects.Container;
  private keyboard!: DJKeyboard;
  private guide!: FingerGuide;
  private helpTimer?: Phaser.Time.TimerEvent;

  private band: Player[] = []; // band[0] is Chip
  private blastTurn = 0;
  private villain!: Phaser.GameObjects.Image;
  private villainScale = 1;
  private villainBusy = false;
  private lastTaunt = 0;

  private target!: Phaser.GameObjects.Container;
  private targetLetter!: Phaser.GameObjects.Text;
  private iceOnStar!: Phaser.GameObjects.Graphics;
  private promptText!: Phaser.GameObjects.Text;
  private promptBox!: Phaser.GameObjects.Graphics;
  private wordBox?: Phaser.GameObjects.Container;
  private wordLetters: Phaser.GameObjects.Text[] = [];
  private barFill!: Phaser.GameObjects.Graphics;
  private counter!: Phaser.GameObjects.Text;

  private wordIndex = 0; // which word
  private position = 0; // which letter in the word
  private cracked = false; // the frozen letter was hit once
  private heal = 0; // 0 to 0.5 of a word: Brain Freeze healed by landed snowballs
  private shown = { v: 1 }; // health bar as shown (tweened)

  private shot?: Phaser.GameObjects.Image; // the snowball or ice cube in the air
  private shotTarget?: Player;
  private shotTween?: Phaser.Tweens.Tween;
  private throwTimer?: Phaser.Time.TimerEvent;
  private throwTurn = 0;

  private started = false;
  private finished = false;
  private leaving = false;
  private resumedAt = 0;

  constructor() {
    super('FinaleBossScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'grand_concert_hall';
    this.boss = bossOf(this.world)!;
    const fight = makeFinaleFight();
    this.words = fight.words;
    this.frozenAt = fight.frozenAt;
    this.wordIndex = 0;
    this.position = 0;
    this.cracked = false;
    this.heal = 0;
    this.shown = { v: 1 };
    this.blastTurn = 0;
    this.throwTurn = 0;
    this.band = [];
    this.started = false;
    this.finished = false;
    this.leaving = false;
    this.villainBusy = false;
    this.shot = undefined;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    const ids = ['chip', ...this.friendIds()];
    for (const id of ids) {
      for (const pose of ['idle', 'sing_open', 'cheer', 'oops']) this.load.image(`${id}_${pose}`, `characters/${id}/${id}_${pose}.png`);
    }
    for (const pose of ['idle', 'taunt', 'hurt', 'defeated']) {
      this.load.image(`brain_freeze_${pose}`, `characters/brain_freeze/brain_freeze_${pose}.png`);
    }
    this.load.image('fight_snowball', 'fight/fight_snowball.png');
    this.load.image('fight_splat', 'fight/fight_splat.png');
    for (const f of ['cube', 'shatter']) this.load.image(`ice_${f}`, `icecream/ice_${f}.png`);
    FingerGuide.preload(this);
  }

  create() {
    for (const [key, draw] of [
      ['sparkle', (g: Phaser.GameObjects.Graphics) => g.fillCircle(8, 8, 8)],
      ['confetti', (g: Phaser.GameObjects.Graphics) => g.fillRoundedRect(0, 0, 16, 9, 3)],
    ] as const) {
      if (this.textures.exists(key)) continue;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      draw(g);
      g.generateTexture(key, 18, 18);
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
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.32);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    this.addBand(root);
    this.addVillain(root);
    const kb = this.add.container(STAR.x - 1441.5 * 0.58, 955 - 820 * 0.58).setScale(0.58);
    root.add(kb);
    this.keyboard = new DJKeyboard(this, kb);
    this.keyboard.setVisible(getSave(this).settings.showKeyboard);
    this.addTarget(root);
    this.addIceOnStar();
    this.addPrompt(root);
    this.addTopPills(root);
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
    this.showIntro();
  }

  // ===================== Typing =====================

  private get word() {
    return this.words[this.wordIndex];
  }

  private onKey(e: KeyboardEvent) {
    if (e.key.length !== 1 || e.repeat) return;
    if (e.key === ' ') e.preventDefault();
    const typed = e.key.toUpperCase();
    this.keyboard.press(typed);
    if (!this.started || this.finished || this.leaving) return;
    if (typed === this.word[this.position]) this.correct();
    else {
      this.villainTaunts();
      this.offerHelp();
    }
  }

  private correct() {
    sfx('pop');
    this.helpTimer?.remove();
    this.guide.pressAndHide();
    if (this.shot) this.zapShot();
    this.burst(STAR.x, STAR.y, [0xffd633, 0xffffff, 0xff8fc8], 8);
    this.hop(this.band[0], 16);

    // a frozen letter needs two presses: the first one cracks the ice
    if (this.position === this.frozenAt[this.wordIndex] && !this.cracked) {
      this.cracked = true;
      this.crackIce();
      this.setPrompt('One more time!');
      this.tweens.add({ targets: this.target, angle: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.target.setAngle(0) });
      return;
    }
    if (this.cracked) {
      this.cracked = false;
      this.meltIce();
      this.setPrompt('');
    }
    this.position++;
    this.paintWord();
    this.tweens.add({ targets: this.target, angle: { from: -12, to: 0 }, scale: { from: 1.12, to: 1 }, duration: 240, ease: 'Back.easeOut' });

    if (this.position >= this.word.length) {
      this.wordDone();
      return;
    }
    this.tweens.add({
      targets: this.targetLetter,
      scale: 1.35,
      alpha: 0,
      duration: 140,
      onComplete: () => {
        if (!this.finished) this.showLetter();
      },
    });
  }

  private showLetter() {
    const letter = this.word[this.position];
    this.targetLetter.setText(letter).setScale(0.4).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.keyboard.setTarget(letter);
    const frozen = this.position === this.frozenAt[this.wordIndex];
    this.iceOnStar.setVisible(frozen).setAlpha(1);
    this.iceOnStar.setData('cracked', false);
    this.drawIceOnStar(false);
    if (frozen) this.setPrompt('Frozen! Type it twice!');
    this.helpTimer?.remove();
    this.helpTimer = this.time.delayedCall(3000, () => this.offerHelp());
  }

  private offerHelp() {
    if (!this.started || this.finished || this.leaving) return;
    if (!getSave(this).settings.fingerGuide) return;
    const letter = this.word?.[this.position];
    if (letter) this.guide.show(letter);
  }

  // ===================== The word under the star =====================

  private showWord() {
    this.wordBox?.destroy();
    const box = this.add.container(STAR.x, WORD_Y);
    this.root.add(box);
    this.wordBox = box;
    this.wordLetters = [];
    const style = { fontFamily: FONT, fontSize: '92px', fontStyle: '700', color: '#ffffff', stroke: '#12082d', strokeThickness: 10 };
    const gap = 8;
    const texts = [...this.word].map((c) => this.add.text(0, 0, c, style).setOrigin(0, 0.5));
    const total = texts.reduce((w, t) => w + t.width, 0) + gap * (texts.length - 1);
    let x = -total / 2;
    texts.forEach((t, i) => {
      if (i === this.frozenAt[this.wordIndex]) {
        // the frozen letter sits in a little ice block
        const ice = this.add.graphics();
        ice.fillStyle(ICE_BLUE, 0.55);
        ice.fillRoundedRect(x - 8, -58, t.width + 16, 116, 18);
        ice.lineStyle(4, 0xffffff, 0.9);
        ice.strokeRoundedRect(x - 8, -58, t.width + 16, 116, 18);
        ice.setName('ice');
        box.add(ice);
        t.setData('ice', ice);
      }
      t.setX(x);
      x += t.width + gap;
      box.add(t);
    });
    this.wordLetters = texts;
    box.setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.paintWord();
  }

  /** Typed letters turn yellow; the next letter gets a little bounce. */
  private paintWord() {
    this.wordLetters.forEach((t, i) => {
      t.setColor(i < this.position ? '#ffd633' : '#ffffff');
      const ice = t.getData('ice') as Phaser.GameObjects.Graphics | undefined;
      if (ice && i < this.position) ice.setVisible(false);
    });
    const next = this.wordLetters[this.position];
    if (next) this.tweens.add({ targets: next, y: { from: -14, to: 0 }, duration: 220, ease: 'Back.easeOut' });
  }

  // ===================== Frozen letters =====================

  private addIceOnStar() {
    this.iceOnStar = this.add.graphics();
    this.target.add(this.iceOnStar);
    this.iceOnStar.setVisible(false);
  }

  private drawIceOnStar(cracked: boolean) {
    const g = this.iceOnStar;
    g.clear();
    g.fillStyle(ICE_BLUE, 0.6);
    g.fillRoundedRect(-92, -96, 184, 200, 26);
    g.lineStyle(5, 0xffffff, 0.95);
    g.strokeRoundedRect(-92, -96, 184, 200, 26);
    g.lineStyle(6, 0xffffff, 0.8);
    g.lineBetween(-70, -70, -40, -20);
    if (cracked) {
      g.lineStyle(6, 0x12082d, 0.85);
      g.beginPath();
      g.moveTo(-60, -90);
      g.lineTo(-10, -30);
      g.lineTo(-30, 10);
      g.lineTo(30, 60);
      g.lineTo(10, 100);
      g.strokePath();
      g.lineBetween(-10, -30, 50, -60);
      g.lineBetween(-30, 10, -80, 40);
    }
  }

  private crackIce() {
    sfx('shatter');
    this.drawIceOnStar(true);
    this.shatter(STAR.x + 40, STAR.y - 40, 0.4);
  }

  private meltIce() {
    sfx('shatter');
    this.shatter(STAR.x, STAR.y, 0.9);
    this.tweens.add({ targets: this.iceOnStar, alpha: 0, duration: 160, onComplete: () => this.iceOnStar.setVisible(false).setAlpha(1) });
  }

  // ===================== Finished words: band blasts! =====================

  private wordDone() {
    this.keyboard.setTarget(null);
    const done = this.wordIndex + 1;
    this.heal = 0;
    this.setHealth(1 - done / this.words.length);
    this.counter.setText(`${done} of ${this.words.length} words`);
    this.blast();
    this.tweens.add({ targets: this.wordBox, scale: 1.2, alpha: 0, duration: 380, delay: 120 });
    if (done >= this.words.length) {
      this.time.delayedCall(650, () => this.won());
      return;
    }
    this.wordIndex = done;
    this.position = 0;
    this.time.delayedCall(560, () => {
      if (this.finished) return;
      this.showWord();
      this.showLetter();
    });
  }

  /** The next band friend sings a big music blast at Brain Freeze. */
  private blast() {
    sfx('blast');
    const friends = this.band.length > 1 ? this.band.slice(1) : this.band;
    const p = friends[this.blastTurn++ % friends.length];
    p.busy = true;
    p.img.setTexture(`${p.id}_sing_open`);
    this.hop(p, 24);
    this.time.delayedCall(500, () => {
      p.busy = false;
      if (!this.finished) p.img.setTexture(`${p.id}_idle`);
    });
    const from = { x: p.img.x + 40, y: p.feetY - p.h * 0.75 };
    const color = Phaser.Math.RND.pick(NOTE_COLORS);
    const note = this.add
      .text(from.x, from.y, Phaser.Math.RND.pick(['♫', '♪']), { fontFamily: 'Arial', fontSize: '110px', color, stroke: '#12082d', strokeThickness: 8 })
      .setOrigin(0.5);
    this.root.add(note);
    const arc = { t: 0 };
    this.tweens.add({
      targets: arc,
      t: 1,
      duration: 420,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        note.x = Phaser.Math.Linear(from.x, BF_CHEST.x, arc.t);
        note.y = Phaser.Math.Linear(from.y, BF_CHEST.y, arc.t) - Math.sin(arc.t * Math.PI) * 180;
        note.angle = arc.t * 40;
        if (Math.random() < 0.5) {
          const s = this.add.image(note.x, note.y, 'sparkle').setTint(Phaser.Display.Color.HexStringToColor(color).color).setScale(1.2);
          this.root.add(s);
          this.tweens.add({ targets: s, alpha: 0, scale: 0.2, duration: 360, onComplete: () => s.destroy() });
        }
      },
      onComplete: () => {
        note.destroy();
        this.burst(BF_CHEST.x, BF_CHEST.y, [0xffd633, 0xffffff, 0x7fd8ff, 0xff8fc8], 16);
        if (this.finished) return;
        this.villainPose('hurt', 500);
        this.tweens.add({ targets: this.villain, x: BF.x + 22, duration: 70, yoyo: true, repeat: 1 });
      },
    });
  }

  private hop(p: Player | undefined, dy: number) {
    if (!p) return;
    this.tweens.add({ targets: p.img, y: p.feetY - dy, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
  }

  /** Brain Freeze's health bar (0 to 1). */
  private setHealth(v: number) {
    this.tweens.killTweensOf(this.shown);
    this.tweens.add({ targets: this.shown, v: Math.max(0, Math.min(1, v)), duration: 450, ease: 'Sine.easeOut', onUpdate: () => this.drawBar() });
  }

  private drawBar() {
    const g = this.barFill;
    g.clear();
    if (this.shown.v <= 0.002) return;
    g.fillStyle(this.shown.v > 0.35 ? 0x7fd8ff : PINK, 1);
    g.fillRoundedRect(BAR.x, BAR.y, Math.max(BAR.h, BAR.w * this.shown.v), BAR.h, BAR.h / 2);
  }

  // ===================== Brain Freeze's snowballs and ice cubes =====================

  private villainPose(pose: string, ms: number) {
    if (this.finished) return;
    this.villainBusy = true;
    this.villain.setTexture(`brain_freeze_${pose}`);
    this.time.delayedCall(ms, () => {
      if (this.finished) return;
      this.villain.setTexture('brain_freeze_idle');
      this.villainBusy = false;
    });
  }

  private villainTaunts() {
    sfx('boop');
    if (this.villainBusy || this.time.now - this.lastTaunt < 1500) return;
    this.lastTaunt = this.time.now;
    this.villainPose('taunt', 700);
  }

  /** He throws a snowball or an ice cube at one of the band. */
  private throwShot() {
    if (!this.started || this.finished || this.leaving || this.shot) return;
    const target = Phaser.Math.RND.pick(this.band);
    const ice = this.throwTurn++ % 2 === 1;
    this.villainPose('taunt', 600);
    const s = this.add.image(BF_HAND.x, BF_HAND.y, ice ? 'ice_cube' : 'fight_snowball');
    s.setScale((ice ? 72 : 80) / s.width);
    this.root.add(s);
    this.shot = s;
    this.shotTarget = target;
    sfx('icy');
    this.setPrompt('Zap it!');
    const to = { x: target.img.x, y: target.feetY - target.h * 0.8 };
    const arc = { t: 0 };
    this.shotTween = this.tweens.add({
      targets: arc,
      t: 1,
      duration: THROW_FLIGHT,
      onUpdate: () => {
        s.x = Phaser.Math.Linear(BF_HAND.x, to.x, arc.t);
        s.y = Phaser.Math.Linear(BF_HAND.y, to.y, arc.t) - Math.sin(arc.t * Math.PI) * 300;
        s.angle = arc.t * 420;
      },
      onComplete: () => this.shotLands(),
    });
  }

  /** Typed in time: a sparkle from the star zaps it out of the air. */
  private zapShot() {
    sfx('bloop');
    const s = this.shot;
    if (!s) return;
    this.shot = undefined;
    this.shotTween?.stop();
    const bolt = this.add.image(STAR.x, STAR.y, 'sparkle').setTint(YELLOW).setScale(2.4);
    this.root.add(bolt);
    this.tweens.add({
      targets: bolt,
      x: s.x,
      y: s.y,
      duration: 150,
      onComplete: () => {
        bolt.destroy();
        this.shatter(s.x, s.y, 0.6);
        s.destroy();
        const zap = this.add
          .text(s.x, s.y - 50, 'ZAP!', { fontFamily: FONT, fontSize: '44px', fontStyle: '700', color: '#ffd633', stroke: '#12082d', strokeThickness: 8 })
          .setOrigin(0.5);
        this.root.add(zap);
        this.tweens.add({ targets: zap, y: zap.y - 50, alpha: 0, duration: 700, onComplete: () => zap.destroy() });
      },
    });
    if (!this.cracked && this.position !== this.frozenAt[this.wordIndex]) this.setPrompt('');
  }

  /** Not zapped: SPLAT! That friend says "oops" and Brain Freeze heals a tiny bit. */
  private shotLands() {
    sfx('slide');
    const s = this.shot;
    const p = this.shotTarget;
    if (!s) return;
    this.shot = undefined;
    if (!this.cracked && this.position !== this.frozenAt[this.wordIndex]) this.setPrompt('');
    const splat = this.add.image(s.x, s.y, 'fight_splat');
    splat.setScale(130 / splat.width);
    this.root.add(splat);
    this.tweens.add({ targets: splat, alpha: 0, scale: splat.scale * 1.3, duration: 700, delay: 200, onComplete: () => splat.destroy() });
    s.destroy();
    if (this.finished || !p) return;
    p.busy = true;
    p.img.setTexture(`${p.id}_oops`).setTint(0xbfe6ff);
    this.tweens.add({ targets: p.img, angle: { from: -4, to: 4 }, duration: 80, yoyo: true, repeat: 3, onComplete: () => p.img.setAngle(0) });
    this.time.delayedCall(800, () => {
      p.img.clearTint();
      p.busy = false;
      if (!this.finished) p.img.setTexture(`${p.id}_idle`);
    });
    // never more than half a word of healing, and the next blast takes it away
    this.heal = Math.min(0.5, this.heal + 0.25);
    this.setHealth(1 - (this.wordIndex - this.heal) / this.words.length);
    this.villainPose('taunt', 700);
  }

  private shatter(x: number, y: number, size: number) {
    const s = this.add.image(x, y, 'ice_shatter');
    s.setScale((160 * size) / s.width);
    this.root.add(s);
    this.tweens.add({ targets: s, scale: s.scale * 1.4, alpha: 0, duration: 500, onComplete: () => s.destroy() });
  }

  // ===================== Winning =====================

  private won() {
    stopMusic();
    jingle('trap_bells'); // YOU BEAT BRAIN FREEZE!
    this.finished = true;
    this.helpTimer?.remove();
    this.throwTimer?.remove();
    this.guide.hide();
    this.keyboard.setTarget(null);
    this.setPrompt('');
    if (this.shot) {
      this.shotTween?.stop();
      this.shatter(this.shot.x, this.shot.y, 0.6);
      this.shot.destroy();
      this.shot = undefined;
    }
    updateSave(this, (s) => beatBoss(s, this.world));

    this.villain.setTexture('brain_freeze_defeated');
    this.tweens.killTweensOf(this.villain);
    this.villain.setScale(this.villainScale).setX(BF.x);
    this.tweens.add({ targets: this.villain, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 4, onComplete: () => this.villain.setAngle(0) });

    // the whole band cheers and jumps
    this.band.forEach((p, i) => {
      p.busy = true;
      p.img.clearTint().setTexture(`${p.id}_cheer`);
      this.tweens.add({ targets: p.img, y: p.feetY - 34, duration: 200, delay: i * 70, yoyo: true, repeat: 5, ease: 'Sine.easeOut' });
    });

    const cheer = pickCheer(this.registry.get('lastCheer'));
    this.registry.set('lastCheer', cheer);
    this.iceOnStar.setVisible(false);
    this.targetLetter.setText(cheer).setFontSize(110).setStroke('#ffffff', 12);
    this.targetLetter.setFontSize(Math.min(110, Math.floor((110 * 380) / this.targetLetter.width)));
    this.targetLetter.setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.target, angle: 360, scale: 1.15, duration: 800, ease: 'Cubic.easeOut' });
    this.confetti();
    this.time.delayedCall(900, () => this.confetti());

    const big = this.add
      .text(STAR.x, WORD_Y, 'YOU WON THE GRAND FINALE!', { fontFamily: FONT, fontSize: '64px', fontStyle: '700', color: '#ffd633', stroke: '#12082d', strokeThickness: 12 })
      .setOrigin(0.5)
      .setScale(0.2);
    this.root.add(big);
    this.tweens.add({ targets: big, scale: 1, duration: 450, ease: 'Back.easeOut' });

    this.time.delayedCall(4600, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('BrainFreezeJoinScene');
      });
    });
  }

  // ===================== Intro =====================

  private showIntro() {
    this.target.setVisible(false);
    showHowToPlay(
      this,
      this.root,
      'GRAND FINALE!',
      [
        { picture: pics.star(this, 'J'), text: 'Type each word, one letter at a time!' },
        { picture: pics.frozenStar(this, 'Z'), text: 'A frozen letter? Type it two times!' },
        { picture: pics.image(this, 'fight_snowball', 100), text: 'Snowball coming? Type fast to zap it!' },
      ],
      () => this.showBanner(),
    );
  }

  private showBanner() {
    const w = 760;
    const h = 120;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 2, 'GRAND FINALE!', { fontFamily: FONT, fontSize: '74px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
    const banner = this.add.container(STAR.x, STAR.y + 60, [g, t]);
    this.root.add(banner);
    banner.setScale(0);
    this.villainPose('taunt', 1600);
    this.tweens.add({
      targets: banner,
      scale: 1,
      duration: 450,
      ease: 'Back.easeOut',
      hold: 1500,
      yoyo: true,
      onComplete: () => {
        banner.destroy();
        this.target.setVisible(true);
        this.started = true;
        this.setPrompt('');
        this.showWord();
        this.showLetter();
        this.throwTimer = this.time.addEvent({ delay: THROW_EVERY, loop: true, callback: () => this.throwShot() });
      },
    });
  }

  // ===================== Screen pieces =====================

  private addBand(root: Phaser.GameObjects.Container) {
    const friends = this.friendIds();
    const spots = [CHIP_SPOT, ...FRIEND_SPOTS.slice(0, friends.length)];
    const ids = ['chip', ...friends];
    // back row first, so the front row stands in front
    const order = ids.map((id, i) => ({ id, spot: spots[i], i })).sort((a, b) => a.spot.y - b.spot.y);
    const made: Player[] = [];
    for (const { id, spot, i } of order) {
      const img = this.add.image(spot.x, spot.y, `${id}_idle`).setOrigin(0.5, 1);
      const base = spot.h / img.height;
      img.setScale(base);
      root.add(img);
      made[i] = { id, img, feetY: spot.y, h: spot.h, busy: false };
      this.tweens.add({ targets: img, scaleY: base * 1.025, scaleX: base * 0.99, duration: 450, delay: i * 70, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.band = made;
  }

  /** The friends on stage (Brain Freeze is the villain here, even when replaying after he joined). */
  private friendIds() {
    return stageBand(getSave(this))
      .map((m) => m.id)
      .filter((id) => id !== 'brain_freeze')
      .slice(0, FRIEND_SPOTS.length);
  }

  private addVillain(root: Phaser.GameObjects.Container) {
    const v = this.add.image(BF.x, BF.y, 'brain_freeze_idle').setOrigin(0.5, 1);
    this.villainScale = BF.h / v.height;
    v.setScale(this.villainScale);
    root.add(v);
    this.villain = v;
    this.tweens.add({ targets: v, scaleY: this.villainScale * 1.03, scaleX: this.villainScale * 0.985, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private addTopPills(root: Phaser.GameObjects.Container) {
    const pill = (x: number, w: number) => {
      const g = this.add.graphics();
      g.fillStyle(PANEL, 0.95);
      g.fillRoundedRect(x, 28, w, 72, 36);
      g.lineStyle(3, 0xffffff, 1);
      g.strokeRoundedRect(x, 28, w, 72, 36);
      root.add(g);
    };
    // words done
    pill(30, 340);
    this.counter = this.add
      .text(200, 64, `0 of ${this.words.length} words`, { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    root.add(this.counter);
    // Brain Freeze's health
    pill(560, 800);
    root.add(this.add.text(590, 64, 'Brain Freeze', { fontFamily: FONT, fontSize: '28px', fontStyle: '700', color: '#ffffff' }).setOrigin(0, 0.5));
    const bar = this.add.graphics();
    bar.fillStyle(0x2c1a5c, 1);
    bar.fillRoundedRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2);
    root.add(bar);
    this.barFill = this.add.graphics();
    root.add(this.barFill);
    this.drawBar();

    pill(1740, 150);
    const btn = this.add.zone(1815, 64, 150, 72).setInteractive({ useHandCursor: true });
    root.add([btn, this.add.text(1815, 64, 'Pause', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5)]);
    btn.on('pointerdown', () => this.pause());
    this.input.keyboard?.on('keydown-ESC', () => this.pause());
  }

  private addTarget(root: Phaser.GameObjects.Container) {
    this.target = this.add.container(STAR.x, STAR.y);
    const glow = this.add.graphics();
    glow.fillStyle(YELLOW, 0.2);
    glow.fillPoints(this.starPoints(172, 100), true);
    const star = this.add.graphics();
    star.fillStyle(YELLOW, 1);
    star.fillPoints(this.starPoints(150, 86), true);
    this.targetLetter = this.add.text(0, 14, '', { fontFamily: FONT, fontSize: '150px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
    this.target.add([glow, star, this.targetLetter]);
    root.add(this.target);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 800, yoyo: true, repeat: -1 });
  }

  private addPrompt(root: Phaser.GameObjects.Container) {
    this.promptBox = this.add.graphics();
    this.promptText = this.add.text(STAR.x, PROMPT_Y, '', { fontFamily: FONT, fontSize: '27px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
    root.add([this.promptBox, this.promptText]);
  }

  private setPrompt(text: string) {
    this.promptText.setText(text);
    if (!text) {
      this.promptBox.clear();
      return;
    }
    const w = this.promptText.width + 60;
    const g = this.promptBox;
    g.clear();
    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(STAR.x - w / 2, PROMPT_Y - 30, w, 60, 30);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(STAR.x - w / 2, PROMPT_Y - 30, w, 60, 30);
  }

  private burst(x: number, y: number, colors: number[], n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(x, y, 'sparkle');
      p.setTint(colors[i % colors.length]).setScale(Phaser.Math.FloatBetween(0.8, 1.6));
      this.root.add(p);
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const d = Phaser.Math.Between(100, 200);
      this.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.2, duration: 550, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
    }
  }

  private confetti() {
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xffb257];
    for (let i = 0; i < 80; i++) {
      const c = this.add.image(Phaser.Math.Between(0, 1920), Phaser.Math.Between(-600, -20), 'confetti');
      c.setTint(colors[i % colors.length]).setAngle(Phaser.Math.Between(0, 180));
      this.root.add(c);
      this.tweens.add({ targets: c, y: 1120, x: c.x + Phaser.Math.Between(-120, 120), angle: c.angle + 480, duration: Phaser.Math.Between(1800, 3000), ease: 'Sine.easeIn' });
    }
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

  private pause() {
    if (this.leaving || this.finished) return;
    if (this.time.now - this.resumedAt < 300) return;
    this.scene.launch('PauseScene', { from: 'FinaleBossScene', world: this.world });
    this.scene.pause();
  }
}
