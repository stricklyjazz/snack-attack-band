import Phaser from 'phaser';
import { bossBeat, duckMusic, jingle, playMusic, sfx, stopMusic } from './sound';
import { bossOf, makeBossFight, type Boss, type BossFight } from './boss';
import { pickCheer } from './cheers';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import { pics, showHowToPlay } from './howToPlay';
import { beatBoss, getSave, updateSave } from './save';

/*
 * Snack Attack Band - PIZZA ROCK BOSS FIGHT (fighting-game style).
 *
 * Chip (left) vs. Brain Freeze (right), a health bar each and a VS badge.
 * Slice King is frozen in an ice block at the back; he tossed Chip his
 * PIZZA GUITAR.
 * - Every right key: Chip strums and a PEPPERONI flies at Brain Freeze
 *   (he flinches, his bar drops). 28 letters to win.
 * - Every few seconds Brain Freeze throws a SNOWBALL at Chip. Type the next
 *   letter before it lands and a second pepperoni ZAPS it in the air. If it
 *   lands it splats on Chip and his bar drops, but it never runs out:
 *   no losing.
 * - Wrong keys: Brain Freeze teases, no penalty. Finger Guide works here too.
 * Win: the ice breaks, Slice King is free and cheers, then
 * "YOU BEAT BRAIN FREEZE!" (BossDefeatedScene).
 *
 * Start it with:  this.scene.start('PizzaBossScene', { world: 'pizza_rock' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';

const CHIP = { x: 360, y: 1040, h: 560 };
const BF = { x: 1560, y: 1040, h: 500 };
const SLICE = { x: 960, y: 762, h: 230 };
const ICE = { x: 835, y: 520, w: 250, h: 258 };
const STAR = { x: 960, y: 300 }; // big star: the letter to type is the main thing
const SHOOT = { x: 430, y: 800 }; // where pepperonis leave the pizza guitar
const BF_HIT = { x: 1490, y: 700 };
const BF_HAND = { x: 1400, y: 660 };
const CHIP_HEAD = { x: 330, y: 610 };
const SNOWBALL_EVERY = 3800; // ms between snowballs
const SNOWBALL_FLIGHT = 1800; // ms in the air (time to type the next letter)
const CHIP_MIN = 0.3; // Chip's bar never goes lower than this

type Data = { world?: string };

export default class PizzaBossScene extends Phaser.Scene {
  private world = 'pizza_rock';
  private boss!: Boss;
  private fight!: BossFight;
  private root!: Phaser.GameObjects.Container;
  private keyboard!: DJKeyboard;
  private guide!: FingerGuide;
  private helpTimer?: Phaser.Time.TimerEvent;

  private chip!: Phaser.GameObjects.Image;
  private chipScale = 1;
  private villain!: Phaser.GameObjects.Image;
  private villainScale = 1;
  private villainBusy = false;
  private lastTaunt = 0;
  private slice!: Phaser.GameObjects.Image;
  private ice!: Phaser.GameObjects.Graphics;

  private target!: Phaser.GameObjects.Container;
  private targetLetter!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private promptBox!: Phaser.GameObjects.Graphics;
  private chipBar!: Phaser.GameObjects.Graphics;
  private bfBar!: Phaser.GameObjects.Graphics;
  private chipHealth = 1;
  private bfShown = 1;

  private snowball?: Phaser.GameObjects.Image;
  private snowTween?: Phaser.Tweens.Tween;
  private snowTimer?: Phaser.Time.TimerEvent;

  private position = 0;
  private started = false;
  private finished = false;
  private leaving = false;
  private resumedAt = 0;

  constructor() {
    super('PizzaBossScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'pizza_rock';
    this.boss = bossOf(this.world)!;
    this.fight = makeBossFight(this.world);
    this.position = 0;
    this.chipHealth = 1;
    this.bfShown = 1;
    this.started = false;
    this.finished = false;
    this.leaving = false;
    this.villainBusy = false;
    this.snowball = undefined;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    this.load.image('chip_pizza_guitar', 'characters/chip/chip_pizza_guitar.png');
    this.load.image('chip_pizza_guitar_hit', 'characters/chip/chip_pizza_guitar_hit.png');
    for (const pose of ['idle', 'cheer']) this.load.image(`slice_${pose}`, `characters/slice/slice_${pose}.png`);
    for (const pose of ['idle', 'taunt', 'hurt', 'defeated']) {
      this.load.image(`brain_freeze_${pose}`, `characters/brain_freeze/brain_freeze_${pose}.png`);
    }
    for (const f of ['pepperoni', 'snowball', 'splat']) this.load.image(`fight_${f}`, `fight/fight_${f}.png`);
    FingerGuide.preload(this);
  }

  create() {
    for (const [key, draw] of [
      ['sparkle', (g: Phaser.GameObjects.Graphics) => g.fillCircle(8, 8, 8)],
      ['confetti', (g: Phaser.GameObjects.Graphics) => g.fillRoundedRect(0, 0, 16, 9, 3)],
      ['shard', (g: Phaser.GameObjects.Graphics) => g.fillTriangle(0, 18, 9, 0, 16, 14)],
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
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.32); // a bit darker so the star stands out

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    this.addFrozenSlice(root);
    this.addFighters(root);

    // The DJ keyboard, smaller, at the bottom middle
    const kb = this.add.container(960 - 1441.5 * 0.58, 955 - 820 * 0.58).setScale(0.58);
    root.add(kb);
    this.keyboard = new DJKeyboard(this, kb);
    this.keyboard.setVisible(getSave(this).settings.showKeyboard);

    this.addTarget(root);
    this.addPrompt(root);
    this.addBars(root);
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
    this.showIntro();
  }

  // ===================== Typing =====================

  private onKey(e: KeyboardEvent) {
    if (e.key.length !== 1 || e.repeat) return;
    const typed = e.key.toUpperCase();
    this.keyboard.press(typed);
    if (!this.started || this.finished || this.leaving) return;
    if (typed === this.fight.letters[this.position]) this.correct();
    else {
      this.villainTaunts();
      this.offerHelp();
    }
  }

  private correct() {
    sfx('pop');
    this.helpTimer?.remove();
    this.guide.pressAndHide();
    this.position++;
    this.strum();
    if (this.snowball) this.zapSnowball();
    this.firePepperoni(BF_HIT.x, BF_HIT.y, () => this.bfHit());
    this.burst(STAR.x, STAR.y, [0xffd633, 0xffffff, 0xff8a3d], 10);
    this.tweens.add({ targets: this.target, angle: { from: -12, to: 0 }, scale: { from: 1.15, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: this.targetLetter,
      scale: 1.35,
      alpha: 0,
      duration: 150,
      onComplete: () => {
        if (this.position >= this.fight.letters.length) this.won();
        else this.showLetter();
      },
    });
  }

  private showLetter() {
    const letter = this.fight.letters[this.position];
    this.targetLetter.setText(letter).setScale(0.4).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.keyboard.setTarget(letter);
    this.helpTimer?.remove();
    this.helpTimer = this.time.delayedCall(3000, () => this.offerHelp());
  }

  private offerHelp() {
    if (!this.started || this.finished || this.leaving) return;
    if (!getSave(this).settings.fingerGuide) return;
    const letter = this.fight.letters[this.position];
    if (letter) this.guide.show(letter);
  }

  // ===================== Chip and the pizza guitar =====================

  private strum() {
    if (this.finished) return;
    this.chip.setTexture('chip_pizza_guitar');
    this.tweens.killTweensOf(this.chip);
    this.chip.setScale(this.chipScale).setAngle(0).setY(CHIP.y);
    this.tweens.add({ targets: this.chip, y: CHIP.y - 18, angle: -3, duration: 90, yoyo: true, ease: 'Sine.easeOut' });
  }

  /** A spinning pepperoni flies from the guitar to (x, y). */
  private firePepperoni(x: number, y: number, hit: () => void, ms = 320) {
    const p = this.add.image(SHOOT.x, SHOOT.y, 'fight_pepperoni');
    p.setScale(70 / p.width);
    this.root.add(p);
    this.tweens.add({
      targets: p,
      x,
      y,
      duration: ms,
      ease: 'Quad.easeIn',
      onComplete: () => {
        p.destroy();
        hit();
      },
    });
  }

  private bfHit() {
    sfx('blast');
    const left = 1 - this.position / this.fight.letters.length;
    this.setBfHealth(left);
    this.burst(BF_HIT.x, BF_HIT.y, [0xd8302a, 0xffd633, 0xffffff], 12);
    if (this.finished) return;
    this.villainPose('hurt', 380);
    this.villain.setTintFill(0xffffff);
    this.time.delayedCall(70, () => this.villain.clearTint());
    this.tweens.add({ targets: this.villain, x: BF.x + 20, duration: 50, yoyo: true, repeat: 2 });
  }

  // ===================== Brain Freeze and his snowballs =====================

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

  private throwSnowball() {
    if (!this.started || this.finished || this.leaving || this.snowball) return;
    this.villainPose('taunt', 600);
    const s = this.add.image(BF_HAND.x, BF_HAND.y, 'fight_snowball');
    s.setScale(80 / s.width);
    this.root.add(s);
    this.snowball = s;
    sfx('icy');
    this.setPrompt('Zap it!');
    // A high arc from Brain Freeze's hand to Chip's head
    const arc = { t: 0 };
    this.snowTween = this.tweens.add({
      targets: arc,
      t: 1,
      duration: SNOWBALL_FLIGHT,
      ease: 'Linear',
      onUpdate: () => {
        const t = arc.t;
        s.x = Phaser.Math.Linear(BF_HAND.x, CHIP_HEAD.x, t);
        s.y = Phaser.Math.Linear(BF_HAND.y, CHIP_HEAD.y, t) - Math.sin(t * Math.PI) * 260;
        s.angle = -t * 540;
      },
      onComplete: () => this.snowballLands(),
    });
  }

  /** Typed in time: a second pepperoni knocks the snowball out of the air. */
  private zapSnowball() {
    sfx('bloop');
    const s = this.snowball;
    if (!s) return;
    this.snowball = undefined;
    this.snowTween?.stop();
    this.firePepperoni(
      s.x,
      s.y,
      () => {
        this.snowBurst(s.x, s.y, 0.6);
        s.destroy();
        const zap = this.add
          .text(s.x, s.y - 50, 'ZAP!', { fontFamily: FONT, fontSize: '44px', fontStyle: '700', color: '#ffd633', stroke: '#12082d', strokeThickness: 8 })
          .setOrigin(0.5);
        this.root.add(zap);
        this.tweens.add({ targets: zap, y: zap.y - 50, alpha: 0, duration: 700, onComplete: () => zap.destroy() });
      },
      160,
    );
    this.setPrompt('');
  }

  /** Not zapped: splat on Chip. His bar drops, but never runs out. */
  private snowballLands() {
    sfx('slide');
    const s = this.snowball;
    if (!s) return;
    this.snowball = undefined;
    s.destroy();
    this.setPrompt('');
    if (this.finished) return;
    this.snowBurst(CHIP_HEAD.x, CHIP_HEAD.y, 1);
    this.chipHealth = Math.max(CHIP_MIN, this.chipHealth - 0.1);
    this.drawBar(this.chipBar, 30, 820, this.chipHealth, 0x78dc8c, false);
    this.chip.setTexture('chip_pizza_guitar_hit');
    this.tweens.add({ targets: this.chip, x: CHIP.x - 16, duration: 60, yoyo: true, repeat: 2 });
    this.time.delayedCall(650, () => {
      if (!this.finished) this.chip.setTexture('chip_pizza_guitar');
    });
  }

  private snowBurst(x: number, y: number, size: number) {
    const splat = this.add.image(x, y, 'fight_splat');
    splat.setScale((150 * size) / splat.width);
    this.root.add(splat);
    this.tweens.add({ targets: splat, scale: splat.scale * 1.3, alpha: 0, duration: 500, delay: 150, onComplete: () => splat.destroy() });
    this.burst(x, y, [0xffffff, 0xdff3ff], 10);
  }

  // ===================== Winning =====================

  private won() {
    stopMusic();
    jingle('trap_bells'); // YOU BEAT BRAIN FREEZE!
    this.finished = true;
    this.helpTimer?.remove();
    this.snowTimer?.remove();
    this.guide.hide();
    this.keyboard.setTarget(null);
    this.setBfHealth(0);
    if (this.snowball) {
      this.snowTween?.stop();
      this.snowBurst(this.snowball.x, this.snowball.y, 0.6);
      this.snowball.destroy();
      this.snowball = undefined;
    }
    updateSave(this, (s) => beatBoss(s, this.world));

    this.villain.setTexture('brain_freeze_defeated');
    this.tweens.killTweensOf(this.villain);
    this.villain.setScale(this.villainScale).setX(BF.x);
    this.tweens.add({ targets: this.villain, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 4 });

    // The ice cracks and Slice King is free!
    this.setPrompt('You saved Slice King!');
    for (let i = 0; i < 22; i++) {
      const p = this.add.image(ICE.x + Phaser.Math.Between(20, ICE.w - 20), ICE.y + Phaser.Math.Between(20, ICE.h - 20), 'shard');
      p.setTint(i % 2 ? 0xffffff : 0xbfe9ff).setScale(Phaser.Math.FloatBetween(1.2, 2.4)).setAngle(Phaser.Math.Between(0, 360));
      this.root.add(p);
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.tweens.add({
        targets: p,
        x: p.x + Math.cos(a) * 260,
        y: p.y + Math.sin(a) * 200 + 120,
        angle: p.angle + 300,
        alpha: 0,
        duration: Phaser.Math.Between(600, 900),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
    this.tweens.add({ targets: this.ice, alpha: 0, duration: 250 });
    this.slice.clearTint().setAlpha(1).setTexture('slice_cheer');
    this.tweens.add({ targets: this.slice, y: SLICE.y - 30, duration: 220, yoyo: true, repeat: 3, ease: 'Sine.easeOut' });

    const cheer = pickCheer(this.registry.get('lastCheer'));
    this.registry.set('lastCheer', cheer);
    this.targetLetter.setText(cheer).setFontSize(120).setStroke('#ffffff', 12);
    this.targetLetter.setFontSize(Math.min(120, Math.floor((120 * 430) / this.targetLetter.width)));
    this.targetLetter.setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.target, angle: 360, scale: 1.15, duration: 800, ease: 'Cubic.easeOut' });
    this.confetti();

    this.time.delayedCall(3200, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('BossDefeatedScene', { world: this.world });
      });
    });
  }

  // ===================== Intro =====================

  private showIntro() {
    this.target.setVisible(false);
    showHowToPlay(
      this,
      this.root,
      'BOSS FIGHT!',
      [
        { picture: pics.star(this, 'T'), text: 'Type the key in the star to fire a pepperoni!' },
        { picture: pics.image(this, 'fight_snowball', 100), text: 'Snowball coming? Type fast to zap it!' },
        { picture: pics.heart(this), text: "You can't lose. Save Slice King!" },
      ],
      () => this.showBanner(),
    );
  }

  private showBanner() {
    const w = 700;
    const h = 120;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 2, 'BOSS FIGHT!', { fontFamily: FONT, fontSize: '78px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
    const banner = this.add.container(STAR.x, STAR.y, [g, t]);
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
        this.showLetter();
        this.snowTimer = this.time.addEvent({ delay: SNOWBALL_EVERY, loop: true, callback: () => this.throwSnowball() });
      },
    });
  }

  // ===================== Screen pieces =====================

  private addFrozenSlice(root: Phaser.GameObjects.Container) {
    const s = this.add.image(SLICE.x, SLICE.y, 'slice_idle').setOrigin(0.5, 1);
    s.setScale(SLICE.h / s.height).setTint(0x9fd8ff).setAlpha(0.9);
    root.add(s);
    this.slice = s;
    const ice = this.add.graphics();
    ice.fillStyle(0xbfe9ff, 0.42);
    ice.fillRoundedRect(ICE.x, ICE.y, ICE.w, ICE.h, 30);
    ice.lineStyle(6, 0xffffff, 0.9);
    ice.strokeRoundedRect(ICE.x, ICE.y, ICE.w, ICE.h, 30);
    ice.lineStyle(8, 0xffffff, 0.85);
    ice.beginPath();
    ice.moveTo(ICE.x + 22, ICE.y + 50);
    ice.lineTo(ICE.x + 50, ICE.y + 26);
    ice.lineTo(ICE.x + 140, ICE.y + 26);
    ice.strokePath();
    root.add(ice);
    this.ice = ice;
    const sign = this.add.graphics();
    sign.fillStyle(PANEL, 0.95);
    sign.fillRoundedRect(SLICE.x - 140, 784, 280, 42, 21);
    sign.lineStyle(3, 0xffffff, 1);
    sign.strokeRoundedRect(SLICE.x - 140, 784, 280, 42, 21);
    root.add(sign);
    root.add(this.add.text(SLICE.x, 806, 'Save Slice King!', { fontFamily: FONT, fontSize: '24px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5));
  }

  private addFighters(root: Phaser.GameObjects.Container) {
    const c = this.add.image(CHIP.x, CHIP.y, 'chip_pizza_guitar').setOrigin(0.5, 1);
    this.chipScale = CHIP.h / c.height;
    c.setScale(this.chipScale);
    root.add(c);
    this.chip = c;

    const v = this.add.image(BF.x, BF.y, 'brain_freeze_idle').setOrigin(0.5, 1);
    this.villainScale = BF.h / v.height;
    v.setScale(this.villainScale);
    root.add(v);
    this.villain = v;
    this.tweens.add({ targets: v, scaleY: this.villainScale * 1.03, scaleX: this.villainScale * 0.985, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private addTarget(root: Phaser.GameObjects.Container) {
    this.target = this.add.container(STAR.x, STAR.y);
    const glow = this.add.graphics();
    glow.fillStyle(YELLOW, 0.2);
    glow.fillPoints(this.starPoints(198, 116), true);
    const star = this.add.graphics();
    star.fillStyle(YELLOW, 1);
    star.fillPoints(this.starPoints(172, 98), true);
    this.targetLetter = this.add
      .text(0, 18, '', { fontFamily: FONT, fontSize: '170px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    this.target.add([glow, star, this.targetLetter]);
    root.add(this.target);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 800, yoyo: true, repeat: -1 });
  }

  private addPrompt(root: Phaser.GameObjects.Container) {
    this.promptBox = this.add.graphics();
    this.promptText = this.add.text(960, 482, '', { fontFamily: FONT, fontSize: '27px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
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
    g.fillRoundedRect(960 - w / 2, 452, w, 60, 30);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(960 - w / 2, 452, w, 60, 30);
  }

  /** Two fighting-game health bars and a VS badge. */
  private addBars(root: Phaser.GameObjects.Container) {
    const frame = (x0: number, x1: number) => {
      const g = this.add.graphics();
      g.fillStyle(PANEL, 0.95);
      g.fillRoundedRect(x0, 28, x1 - x0, 72, 36);
      g.lineStyle(3, 0xffffff, 1);
      g.strokeRoundedRect(x0, 28, x1 - x0, 72, 36);
      root.add(g);
    };
    frame(30, 820);
    frame(1100, 1890);
    const label = (x: number, text: string, right: boolean) =>
      root.add(this.add.text(x, 64, text, { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: '#ffffff' }).setOrigin(right ? 1 : 0, 0.5));
    label(60, 'Chip', false);
    label(1860, this.boss.name, true);
    this.chipBar = this.add.graphics();
    this.bfBar = this.add.graphics();
    root.add([this.chipBar, this.bfBar]);
    this.drawBar(this.chipBar, 30, 820, 1, 0x78dc8c, false);
    this.drawBar(this.bfBar, 1100, 1890, 1, 0x7fcdff, true);

    const vs = this.add.container(960, 64);
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillCircle(0, 0, 62);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeCircle(0, 0, 62);
    vs.add([g, this.add.text(0, 2, 'VS', { fontFamily: FONT, fontSize: '54px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5)]);
    root.add(vs);
    this.tweens.add({ targets: vs, scale: 1.08, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Draw one health bar (f from 0 to 1). Chip's fills from the left, Brain Freeze's from the right. */
  private drawBar(g: Phaser.GameObjects.Graphics, x0: number, x1: number, f: number, color: number, right: boolean) {
    const bx0 = right ? x0 + 30 : x0 + 150;
    const bx1 = right ? x1 - 270 : x1 - 30;
    g.clear();
    g.fillStyle(0x1f1047, 1);
    g.fillRoundedRect(bx0, 50, bx1 - bx0, 28, 14);
    g.lineStyle(3, 0x6f5aa6, 1);
    g.strokeRoundedRect(bx0, 50, bx1 - bx0, 28, 14);
    const w = (bx1 - bx0) * Phaser.Math.Clamp(f, 0, 1);
    if (w < 2) return;
    g.fillStyle(color, 1);
    g.fillRoundedRect(right ? bx1 - Math.max(w, 28) : bx0, 50, Math.max(w, 28), 28, 14);
  }

  private setBfHealth(f: number) {
    const from = { v: this.bfShown };
    this.bfShown = f;
    this.tweens.add({ targets: from, v: f, duration: 260, onUpdate: () => this.drawBar(this.bfBar, 1100, 1890, from.v, 0x7fcdff, true) });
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

  private addPauseButton(root: Phaser.GameObjects.Container) {
    const btn = this.add.container(1810, 145);
    const g = this.add.graphics();
    g.fillStyle(PANEL, 0.95);
    g.fillRoundedRect(-65, -30, 130, 60, 30);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(-65, -30, 130, 60, 30);
    btn.add([g, this.add.text(0, 1, 'Pause', { fontFamily: FONT, fontSize: '28px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5)]);
    btn.setSize(130, 60);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.pause());
    this.input.keyboard?.on('keydown-ESC', () => this.pause());
    root.add(btn);
  }

  private pause() {
    if (this.leaving || this.finished) return;
    if (this.time.now - this.resumedAt < 300) return;
    this.scene.launch('PauseScene', { from: 'PizzaBossScene', world: this.world });
    this.scene.pause();
  }
}
