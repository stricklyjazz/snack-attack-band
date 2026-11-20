import Phaser from 'phaser';
import { bossBeat, duckMusic, jingle, playMusic, sfx, stopMusic } from './sound';
import { bossOf, makeBossFight, type Boss } from './boss';
import { pickCheer } from './cheers';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import { pics, showHowToPlay } from './howToPlay';
import { beatBoss, getSave, updateSave } from './save';

/*
 * Snack Attack Band - CHEESE JAZZ BOSS: THE CHEESE FONDUE.
 *
 * Gouda Gus is frozen in an ice block ("Brrr! Warm me up!"). Every right key,
 * Chip tosses a cheese into a fondue pot and the pot gets hotter (heat bar).
 * 16 cheeses make it bubble over.
 * Every few seconds Brain Freeze throws an ICE CUBE into the pot. Type the
 * next letter before it lands and it gets ZAPPED. If it lands, the pot cools
 * down a little (never all the way): no losing.
 * When it's hot enough, warm melted cheese bubbles over onto the ice: it melts
 * and Gouda Gus is free! Then "YOU BEAT BRAIN FREEZE!".
 *
 * Start it with:  this.scene.start('CheeseBossScene', { world: 'cheese_jazz' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';
const CHEESE = 0xffc61a;
const CHEESE_DARK = 0xf0a400;

const GOAL = 16; // cheeses to make the pot bubble over
const CHEESES = ['cheddar', 'swiss', 'gouda', 'mozzarella', 'brie', 'stick'];
const CHEESE_W = 72;

// The fondue pot picture (public/cheese/fondue_pot.png, 1054 x 865) and where it stands
const POT = { x: 560, bottom: 1032, w: 400, picW: 1054, picH: 865 };
const K = POT.w / POT.picW; // picture pixels -> screen
const POT_TOP = POT.bottom - POT.picH * K;
/** A point on the pot picture -> screen. */
function onPot(px: number, py: number) {
  return { x: POT.x + (px - POT.picW / 2) * K, y: POT_TOP + py * K };
}
const SURFACE = onPot(521, 190); // middle of the melted cheese
const SURFACE_W = (879 - 171) * K;
const SURFACE_H = (307 - 66) * K;

const GUS = { x: 890, feet: 985, h: 250 };
const ICE = { x: 790, y: 690, w: 200, h: 310 };
const CHIP = { x: 220, y: 1040, h: 430 };
const TOSS_FROM = { x: 310, y: 720 };
const BF = { x: 1660, y: 1040, h: 480 };
const BF_HAND = { x: 1540, y: 650 };
const STAR = { x: 1250, y: 300 };
const HEAT_BAR = { x: 330, y: 46, w: 340, h: 36 };
const CUBE_EVERY = 5000;
const CUBE_FLIGHT = 2000;

type Data = { world?: string };

export default class CheeseBossScene extends Phaser.Scene {
  private world = 'cheese_jazz';
  private boss!: Boss;
  private letters: string[] = [];
  private root!: Phaser.GameObjects.Container;
  private keyboard!: DJKeyboard;
  private guide!: FingerGuide;
  private helpTimer?: Phaser.Time.TimerEvent;

  private chip!: Phaser.GameObjects.Image;
  private villain!: Phaser.GameObjects.Image;
  private villainScale = 1;
  private villainBusy = false;
  private lastTaunt = 0;
  private gus!: Phaser.GameObjects.Image;
  private ice!: Phaser.GameObjects.Graphics;
  private gusBubble?: Phaser.GameObjects.Container;

  private pot!: Phaser.GameObjects.Image;
  private potGlow!: Phaser.GameObjects.Ellipse;
  private heatBar!: Phaser.GameObjects.Graphics;
  private cheeses = 0; // how many cheeses are in
  private heat = { v: 0 }; // 0 (cold) to 1 (bubbling over), tweened
  private cheeseTurn = 0;
  private bubbleTimer?: Phaser.Time.TimerEvent;

  private target!: Phaser.GameObjects.Container;
  private targetLetter!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private promptBox!: Phaser.GameObjects.Graphics;
  private counter!: Phaser.GameObjects.Text;

  private cube?: Phaser.GameObjects.Image;
  private cubeTween?: Phaser.Tweens.Tween;
  private cubeTimer?: Phaser.Time.TimerEvent;

  private position = 0;
  private started = false;
  private finished = false;
  private leaving = false;
  private resumedAt = 0;

  constructor() {
    super('CheeseBossScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'cheese_jazz';
    this.boss = bossOf(this.world)!;
    this.letters = makeBossFight(this.world).letters;
    this.cheeses = 0;
    this.heat = { v: 0 };
    this.cheeseTurn = 0;
    this.position = 0;
    this.started = false;
    this.finished = false;
    this.leaving = false;
    this.villainBusy = false;
    this.cube = undefined;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    for (const pose of ['idle', 'cheer', 'perform']) this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
    for (const pose of ['oops', 'cheer']) this.load.image(`gus_${pose}`, `characters/gus/gus_${pose}.png`);
    for (const pose of ['idle', 'taunt', 'hurt', 'defeated']) {
      this.load.image(`brain_freeze_${pose}`, `characters/brain_freeze/brain_freeze_${pose}.png`);
    }
    for (const c of CHEESES) this.load.image(`cheese_${c}`, `cheese/cheese_${c}.png`);
    this.load.image('cheese_splash', 'cheese/cheese_splash.png');
    this.load.image('fondue_pot', 'cheese/fondue_pot.png');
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

    this.addGus(root);
    this.addPot(root);
    this.addFighters(root);
    const kb = this.add.container(STAR.x - 1441.5 * 0.58, 955 - 820 * 0.58).setScale(0.58);
    root.add(kb);
    this.keyboard = new DJKeyboard(this, kb);
    this.keyboard.setVisible(getSave(this).settings.showKeyboard);
    this.addTarget(root);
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

  private onKey(e: KeyboardEvent) {
    if (e.key.length !== 1 || e.repeat) return;
    const typed = e.key.toUpperCase();
    this.keyboard.press(typed);
    if (!this.started || this.finished || this.leaving) return;
    if (typed === this.letters[this.position]) this.correct();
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
    if (this.position >= this.letters.length) {
      // cooled-down pot made the song long: keep going with fresh letters
      this.letters.push(...makeBossFight(this.world).letters);
    }
    if (this.cube) this.zapCube();
    this.tossCheese();
    this.burst(STAR.x, STAR.y, [0xffd633, 0xffffff, 0xff8fc8], 10);
    this.tweens.add({ targets: this.target, angle: { from: -12, to: 0 }, scale: { from: 1.15, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: this.targetLetter,
      scale: 1.35,
      alpha: 0,
      duration: 150,
      onComplete: () => {
        if (!this.finished) this.showLetter();
      },
    });
  }

  private showLetter() {
    const letter = this.letters[this.position];
    this.targetLetter.setText(letter).setScale(0.4).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.keyboard.setTarget(letter);
    this.helpTimer?.remove();
    this.helpTimer = this.time.delayedCall(3000, () => this.offerHelp());
  }

  private offerHelp() {
    if (!this.started || this.finished || this.leaving) return;
    if (!getSave(this).settings.fingerGuide) return;
    const letter = this.letters[this.position];
    if (letter) this.guide.show(letter);
  }

  // ===================== The fondue pot =====================

  private setHeat(cheeses: number, ms: number) {
    this.tweens.killTweensOf(this.heat);
    this.tweens.add({
      targets: this.heat,
      v: Math.min(cheeses, GOAL) / GOAL,
      duration: ms,
      ease: 'Sine.easeOut',
      onUpdate: () => this.drawHeat(),
    });
  }

  /** Heat bar in the top pill, and the warm glow under the pot. */
  private drawHeat() {
    const g = this.heatBar;
    g.clear();
    const w = Math.max(HEAT_BAR.h, HEAT_BAR.w * this.heat.v);
    if (this.heat.v > 0.01) {
      // yellow when warm, orange, then red-hot
      const col = this.heat.v < 0.4 ? 0xffd633 : this.heat.v < 0.75 ? 0xff8a1a : 0xff3b30;
      g.fillStyle(col, 1);
      g.fillRoundedRect(HEAT_BAR.x, HEAT_BAR.y, w, HEAT_BAR.h, HEAT_BAR.h / 2);
    }
    this.potGlow.setAlpha(0.15 + this.heat.v * 0.75);
  }

  private updateCounter() {
    this.counter.setText(this.cheeses >= GOAL ? 'HOT!' : `${this.cheeses} of ${GOAL} cheeses`);
  }

  /** Bubbles pop on the cheese; more and bigger when the pot is hotter. Steam too. */
  private bubbleUp() {
    if (!this.pot || this.leaving) return;
    const n = Math.round(this.heat.v * 3);
    for (let i = 0; i < n; i++) {
      const x = SURFACE.x + Phaser.Math.FloatBetween(-0.38, 0.38) * SURFACE_W;
      const y = SURFACE.y + Phaser.Math.FloatBetween(-0.2, 0.25) * SURFACE_H;
      const r = Phaser.Math.Between(6, 10 + Math.round(this.heat.v * 10));
      const b = this.add.circle(x, y, r, 0xffe680).setStrokeStyle(3, CHEESE_DARK);
      this.root.addAt(b, this.root.getIndex(this.pot) + 1);
      b.setScale(0.2);
      this.tweens.add({ targets: b, scale: 1, duration: 260, yoyo: true, hold: 120, onComplete: () => b.destroy() });
    }
    if (this.heat.v > 0.3 && Math.random() < this.heat.v) {
      const sx = SURFACE.x + Phaser.Math.Between(-80, 80);
      const steam = this.add.text(sx, SURFACE.y - 20, '~', { fontFamily: FONT, fontSize: '54px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5).setAlpha(0.7).setAngle(90);
      this.root.add(steam);
      this.tweens.add({ targets: steam, y: steam.y - 120, alpha: 0, duration: 1100, onComplete: () => steam.destroy() });
    }
  }

  /** Chip tosses a cheese: it flies in an arc, plops into the pot and the heat goes up. */
  private tossCheese() {
    if (this.cheeses >= GOAL) return;
    this.cheeses++;
    this.updateCounter();
    const kind = CHEESES[this.cheeseTurn++ % CHEESES.length];
    const img = this.add.image(TOSS_FROM.x, TOSS_FROM.y, `cheese_${kind}`);
    img.setScale(CHEESE_W / img.width);
    this.root.addAt(img, this.root.getIndex(this.pot) + 1);

    this.chip.setTexture('chip_perform');
    this.time.delayedCall(200, () => {
      if (!this.finished) this.chip.setTexture('chip_idle');
    });
    const done = this.cheeses;
    const to = { x: SURFACE.x + Phaser.Math.Between(-60, 60), y: SURFACE.y };
    const arc = { t: 0 };
    this.tweens.add({
      targets: arc,
      t: 1,
      duration: 360,
      onUpdate: () => {
        img.x = Phaser.Math.Linear(TOSS_FROM.x, to.x, arc.t);
        img.y = Phaser.Math.Linear(TOSS_FROM.y, to.y, arc.t) - Math.sin(arc.t * Math.PI) * 160;
        img.angle = arc.t * 220;
      },
      onComplete: () => {
        // plop! it melts into the fondue
        this.tweens.add({ targets: img, scaleY: img.scaleY * 0.2, scaleX: img.scaleX * 1.3, alpha: 0, duration: 260, onComplete: () => img.destroy() });
        this.splash(to.x, to.y, 90);
        this.setHeat(this.cheeses, 420);
        this.tweens.add({ targets: this.pot, scaleY: K * 0.96, duration: 70, yoyo: true, onComplete: () => this.pot.setScale(K) });
        if (done >= GOAL && !this.finished) this.time.delayedCall(420, () => this.won());
      },
    });
  }

  // ===================== Brain Freeze and his ice cubes =====================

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

  private throwCube() {
    if (!this.started || this.finished || this.leaving || this.cube || this.cheeses < 2) return;
    this.villainPose('taunt', 600);
    const c = this.add.image(BF_HAND.x, BF_HAND.y, 'ice_cube');
    c.setScale(70 / c.width);
    this.root.add(c);
    this.cube = c;
    sfx('icy');
    this.setPrompt('Zap it!');
    const to = { x: SURFACE.x + 30, y: SURFACE.y };
    const arc = { t: 0 };
    this.cubeTween = this.tweens.add({
      targets: arc,
      t: 1,
      duration: CUBE_FLIGHT,
      onUpdate: () => {
        c.x = Phaser.Math.Linear(BF_HAND.x, to.x, arc.t);
        c.y = Phaser.Math.Linear(BF_HAND.y, to.y, arc.t) - Math.sin(arc.t * Math.PI) * 300;
        c.angle = arc.t * 400;
      },
      onComplete: () => this.cubeLands(),
    });
  }

  /** Typed in time: a sparkle zaps the cube out of the air. */
  private zapCube() {
    sfx('bloop');
    const c = this.cube;
    if (!c) return;
    this.cube = undefined;
    this.cubeTween?.stop();
    const bolt = this.add.image(STAR.x, STAR.y, 'sparkle').setTint(YELLOW).setScale(2.4);
    this.root.add(bolt);
    this.tweens.add({
      targets: bolt,
      x: c.x,
      y: c.y,
      duration: 150,
      onComplete: () => {
        bolt.destroy();
        this.shatter(c.x, c.y, 0.6);
        c.destroy();
        const zap = this.add
          .text(c.x, c.y - 50, 'ZAP!', { fontFamily: FONT, fontSize: '44px', fontStyle: '700', color: '#ffd633', stroke: '#12082d', strokeThickness: 8 })
          .setOrigin(0.5);
        this.root.add(zap);
        this.tweens.add({ targets: zap, y: zap.y - 50, alpha: 0, duration: 700, onComplete: () => zap.destroy() });
      },
    });
    this.setPrompt('');
  }

  /** Not zapped: PLOP, hiss! The pot cools down a little (never all the way). */
  private cubeLands() {
    sfx('slide');
    const c = this.cube;
    if (!c) return;
    this.cube = undefined;
    this.setPrompt('');
    this.shatter(c.x, c.y, 0.8);
    c.destroy();
    if (this.finished) return;
    // a puff of cold steam
    for (let i = 0; i < 4; i++) {
      const p = this.add.image(SURFACE.x + Phaser.Math.Between(-60, 60), SURFACE.y, 'sparkle').setTint(0xbfeaff).setScale(3);
      this.root.add(p);
      this.tweens.add({ targets: p, y: p.y - Phaser.Math.Between(90, 160), alpha: 0, scale: 5, duration: 700, onComplete: () => p.destroy() });
    }
    if (this.cheeses <= 1) return;
    this.cheeses--;
    this.updateCounter();
    this.setHeat(this.cheeses, 450);
  }

  private splash(x: number, y: number, size: number) {
    const s = this.add.image(x, y, 'cheese_splash');
    s.setScale((size * 0.4) / s.width);
    this.root.add(s);
    this.tweens.add({ targets: s, scale: size / s.width, alpha: 0, duration: 600, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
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
    this.cubeTimer?.remove();
    this.guide.hide();
    this.keyboard.setTarget(null);
    if (this.cube) {
      this.cubeTween?.stop();
      this.shatter(this.cube.x, this.cube.y, 0.6);
      this.cube.destroy();
      this.cube = undefined;
    }
    updateSave(this, (s) => beatBoss(s, this.world));
    this.setPrompt('');
    this.chip.setTexture('chip_cheer');
    this.gusBubble?.destroy();
    this.bubbleTimer?.remove();

    // Brain Freeze is beaten
    this.villain.setTexture('brain_freeze_defeated');
    this.tweens.killTweensOf(this.villain);
    this.villain.setScale(this.villainScale);
    this.tweens.add({ targets: this.villain, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 4 });

    // The pot rattles on the stove, then the hot cheese bubbles over onto the ice
    this.tweens.killTweensOf(this.pot);
    this.pot.setScale(K);
    this.tweens.add({
      targets: this.pot,
      angle: { from: -2.5, to: 2.5 },
      duration: 60,
      yoyo: true,
      repeat: 5,
      onComplete: () => {
        this.pot.setAngle(0);
        this.pour();
      },
    });

    const cheer = pickCheer(this.registry.get('lastCheer'));
    this.registry.set('lastCheer', cheer);
    this.targetLetter.setText(cheer).setFontSize(120).setStroke('#ffffff', 12);
    this.targetLetter.setFontSize(Math.min(120, Math.floor((120 * 430) / this.targetLetter.width)));
    this.targetLetter.setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.target, angle: 360, scale: 1.15, duration: 800, ease: 'Cubic.easeOut' });
    this.confetti();

    this.time.delayedCall(4600, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start('BossDefeatedScene', { world: this.world });
      });
    });
  }

  /** A gooey cheese wave from the pot onto the ice block, which melts. */
  private pour() {
    const mouth = { x: SURFACE.x + SURFACE_W * 0.3, y: SURFACE.y - 10 };
    const land = { x: ICE.x + ICE.w / 2, y: ICE.y + 20 };
    const peak = Math.min(mouth.y, land.y) - 120; // how high the cheese bubbles up
    const stream = this.add.graphics();
    this.root.add(stream);
    const flow = { t: 0 };
    const draw = () => {
      stream.clear();
      stream.fillStyle(CHEESE, 1);
      const steps = 14;
      const pts: Phaser.Math.Vector2[] = [];
      // a gooey arc: up over the rim, over, and down onto the ice
      const along = (k: number) => {
        const u = (k / steps) * flow.t;
        const x = Phaser.Math.Linear(mouth.x, land.x, u);
        const y = (1 - u) * (1 - u) * mouth.y + 2 * (1 - u) * u * (peak - 100) + u * u * land.y;
        return { x, y };
      };
      for (let k = 0; k <= steps; k++) {
        const p = along(k);
        pts.push(new Phaser.Math.Vector2(p.x, p.y - 20 + k * 0.6));
      }
      for (let k = steps; k >= 0; k--) {
        const p = along(k);
        pts.push(new Phaser.Math.Vector2(p.x, p.y + 20 - k * 0.6));
      }
      stream.fillPoints(pts, true);
    };
    this.splash(mouth.x, mouth.y, 160);
    this.tweens.add({ targets: flow, t: 1, duration: 500, onUpdate: draw, onComplete: draw });

    // splashes on the ice, the ice melts away, Gus is free!
    for (let i = 0; i < 6; i++) {
      this.time.delayedCall(350 + i * 220, () =>
        this.splash(ICE.x + Phaser.Math.Between(20, ICE.w - 20), ICE.y + Phaser.Math.Between(10, ICE.h - 40), 150),
      );
    }
    this.tweens.add({ targets: this.ice, alpha: 0, duration: 900, delay: 900 });
    this.time.delayedCall(1400, () => {
      this.gus.clearTint();
      this.setPrompt('Gouda Gus is free!');
      this.gus.setTexture('gus_cheer');
      this.tweens.killTweensOf(this.gus);
      this.gus.setAngle(0);
      this.tweens.add({ targets: this.gus, y: GUS.feet - 40, duration: 180, yoyo: true, repeat: 3, ease: 'Sine.easeOut' });
    });
    this.time.delayedCall(1900, () => {
      this.tweens.add({ targets: stream, alpha: 0, duration: 400, onComplete: () => stream.destroy() });
    });
  }

  // ===================== Intro =====================

  private showIntro() {
    this.target.setVisible(false);
    showHowToPlay(
      this,
      this.root,
      'CHEESE FONDUE!',
      [
        { picture: pics.star(this, 'B'), text: 'Type the key in the star to toss in a cheese!' },
        { picture: pics.image(this, 'ice_cube', 95), text: 'Ice cube coming? Type fast to zap it!' },
        { picture: pics.image(this, 'cheese_swiss', 110), text: 'Heat up the pot to save Gouda Gus!' },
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
    const t = this.add.text(0, 2, 'CHEESE FONDUE!', { fontFamily: FONT, fontSize: '70px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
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
        this.cubeTimer = this.time.addEvent({ delay: CUBE_EVERY, loop: true, callback: () => this.throwCube() });
        this.bubbleTimer = this.time.addEvent({ delay: 450, loop: true, callback: () => this.bubbleUp() });
      },
    });
  }

  // ===================== Screen pieces =====================

  private addPot(root: Phaser.GameObjects.Container) {
    // warm glow under the pot (brighter when hotter)
    this.potGlow = this.add.ellipse(POT.x, POT.bottom - 30, POT.w * 1.25, 170, 0xff8a1a, 1).setAlpha(0.15);
    this.potGlow.setBlendMode(Phaser.BlendModes.ADD);
    root.add(this.potGlow);
    this.pot = this.add.image(POT.x, POT.bottom, 'fondue_pot').setOrigin(0.5, 1);
    this.pot.setScale(K);
    root.add(this.pot);
    this.tweens.add({ targets: this.potGlow, scaleX: 1.06, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private addGus(root: Phaser.GameObjects.Container) {
    this.gus = this.add.image(GUS.x, GUS.feet, 'gus_oops').setOrigin(0.5, 1);
    this.gus.setScale(GUS.h / this.gus.height);
    this.gus.setTint(0x9fd8ff); // frozen
    root.add(this.gus);
    this.tweens.add({ targets: this.gus, angle: { from: -2, to: 2 }, duration: 160, yoyo: true, repeat: -1 }); // shivering

    // the ice block in front of him
    const g = this.add.graphics();
    g.fillStyle(0xbfeaff, 0.38);
    g.fillRoundedRect(ICE.x, ICE.y, ICE.w, ICE.h, 26);
    g.lineStyle(5, 0xffffff, 0.9);
    g.strokeRoundedRect(ICE.x, ICE.y, ICE.w, ICE.h, 26);
    g.lineStyle(6, 0xffffff, 0.8);
    g.lineBetween(ICE.x + 30, ICE.y + 30, ICE.x + 70, ICE.y + 95);
    g.lineBetween(ICE.x + 40, ICE.y + 115, ICE.x + 56, ICE.y + 140);
    root.add(g);
    this.ice = g;

    // Gus's speech bubble: "Brrr! Warm me up!"
    const bx = ICE.x + 50;
    const by = ICE.y - 150;
    const bubble = this.add.graphics();
    bubble.fillStyle(0x2c105a, 1);
    bubble.fillRoundedRect(bx - 4, by - 4, 258, 66, 32);
    bubble.fillTriangle(bx + 40, by + 52, bx + 80, by + 52, bx + 50, by + 112);
    bubble.fillStyle(0xffffff, 1);
    bubble.fillRoundedRect(bx, by, 250, 58, 28);
    bubble.fillTriangle(bx + 44, by + 48, bx + 76, by + 48, bx + 52, by + 104);
    const words = this.add
      .text(bx + 125, by + 30, 'Brrr! Warm me up!', { fontFamily: FONT, fontSize: '25px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    const talk = this.add.container(0, 0, [bubble, words]);
    root.add(talk);
    this.gusBubble = talk;
    this.tweens.add({ targets: talk, y: -6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private addFighters(root: Phaser.GameObjects.Container) {
    const c = this.add.image(CHIP.x, CHIP.y, 'chip_idle').setOrigin(0.5, 1);
    c.setScale(CHIP.h / c.height);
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
    this.targetLetter = this.add.text(0, 18, '', { fontFamily: FONT, fontSize: '170px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
    this.target.add([glow, star, this.targetLetter]);
    root.add(this.target);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 800, yoyo: true, repeat: -1 });
  }

  private addPrompt(root: Phaser.GameObjects.Container) {
    this.promptBox = this.add.graphics();
    this.promptText = this.add.text(STAR.x, 482, '', { fontFamily: FONT, fontSize: '27px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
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
    g.fillRoundedRect(STAR.x - w / 2, 452, w, 60, 30);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeRoundedRect(STAR.x - w / 2, 452, w, 60, 30);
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
    pill(30, 670);
    root.add(this.add.text(60, 64, 'Cheese fondue', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0, 0.5));
    // the heat bar
    const bar = this.add.graphics();
    bar.fillStyle(0x2c1a5c, 1);
    bar.fillRoundedRect(HEAT_BAR.x, HEAT_BAR.y, HEAT_BAR.w, HEAT_BAR.h, HEAT_BAR.h / 2);
    root.add(bar);
    this.heatBar = this.add.graphics();
    root.add(this.heatBar);
    this.counter = this.add
      .text(HEAT_BAR.x + HEAT_BAR.w / 2, 64, '', { fontFamily: FONT, fontSize: '20px', fontStyle: '700', color: '#ffffff', stroke: '#12082d', strokeThickness: 5 })
      .setOrigin(0.5);
    root.add(this.counter);
    this.updateCounter();

    pill(1740, 150);
    const btn = this.add.zone(1815, 64, 150, 72).setInteractive({ useHandCursor: true });
    root.add([btn, this.add.text(1815, 64, 'Pause', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5)]);
    btn.on('pointerdown', () => this.pause());
    this.input.keyboard?.on('keydown-ESC', () => this.pause());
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
    this.scene.launch('PauseScene', { from: 'CheeseBossScene', world: this.world });
    this.scene.pause();
  }
}
