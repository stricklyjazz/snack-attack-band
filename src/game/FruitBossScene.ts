import Phaser from 'phaser';
import { bossBeat, duckMusic, jingle, playMusic, sfx, stopMusic } from './sound';
import { bossOf, makeBossFight, type Boss } from './boss';
import { pickCheer } from './cheers';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import { pics, showHowToPlay } from './howToPlay';
import { beatBoss, getSave, updateSave } from './save';

/*
 * Snack Attack Band - FRUIT REGGAE BOSS: THE FRUIT SMOOTHIE.
 *
 * Nana Jam is frozen in an ice block ("I'm so cold!"). Every right key,
 * Chip tosses a fruit into a giant blender and the smoothie rises toward
 * the FULL line. 16 fruits fill it.
 * Every few seconds Brain Freeze throws an ICE CUBE into the blender.
 * Type the next letter before it lands and it gets ZAPPED. If it lands,
 * the smoothie splashes and drops a little (never empties): no losing.
 * When it's full, the blender whirs and a smoothie fountain splashes onto the
 * ice: it melts and Nana Jam is free! Then "YOU BEAT BRAIN FREEZE!".
 *
 * Start it with:  this.scene.start('FruitBossScene', { world: 'fruit_reggae' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';
const SMOOTHIE = 0xff6f9a;
const SMOOTHIE_DARK = 0xe8457a;

const GOAL = 16; // fruits to fill the blender
const FRUITS = ['banana', 'strawberry', 'pineapple', 'mango', 'kiwi', 'watermelon'];
const FRUIT_W = 74;

// The blender picture (public/fruit/blender_jar.png, 836 x 1495) and where it stands
const BL = { x: 600, bottom: 1030, h: 560, picW: 836, picH: 1495 };
const K = BL.h / BL.picH; // picture pixels -> screen
const PIVOT = { x: BL.x + 150, y: BL.bottom }; // the blender container's origin (it wiggles around here)
// Inside of the glass jar, in picture pixels: rim at y 250, bottom at y 1030
const JAR = { rimY: 250, bottomY: 1030, fullY: 330, rimL: 35, rimR: 685, botL: 170, botR: 540, mouthX: 360 };

const NANA = { x: 875, feet: 985, h: 250 };
const ICE = { x: 775, y: 690, w: 200, h: 310 };
const CHIP = { x: 230, y: 1040, h: 430 };
const TOSS_FROM = { x: 320, y: 720 };
const BF = { x: 1660, y: 1040, h: 480 };
const BF_HAND = { x: 1540, y: 650 };
const STAR = { x: 1250, y: 300 };
const CUBE_EVERY = 5000;
const CUBE_FLIGHT = 2000;

type Data = { world?: string };

/** A point on the blender picture -> blender container coordinates (around the pivot). */
function local(px: number, py: number) {
  return { x: BL.x + (px - BL.picW / 2) * K - PIVOT.x, y: BL.bottom + (py - BL.picH) * K - PIVOT.y };
}
/** Left and right edge of the inside of the jar at picture height py. */
function jarEdges(py: number) {
  const t = (py - JAR.rimY) / (JAR.bottomY - JAR.rimY);
  return [JAR.rimL + (JAR.botL - JAR.rimL) * t, JAR.rimR + (JAR.botR - JAR.rimR) * t];
}

export default class FruitBossScene extends Phaser.Scene {
  private world = 'fruit_reggae';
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
  private nana!: Phaser.GameObjects.Image;
  private ice!: Phaser.GameObjects.Graphics;
  private nanaBubble?: Phaser.GameObjects.Container;

  private blender!: Phaser.GameObjects.Container;
  private smoothie!: Phaser.GameObjects.Graphics;
  private fruits = 0; // how many fruits are in
  private level = { v: 0 }; // smoothie height, 0 (empty) to 1 (FULL), tweened
  private fruitTurn = 0;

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
    super('FruitBossScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'fruit_reggae';
    this.boss = bossOf(this.world)!;
    this.letters = makeBossFight(this.world).letters;
    this.fruits = 0;
    this.level = { v: 0 };
    this.fruitTurn = 0;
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
    for (const pose of ['oops', 'cheer']) this.load.image(`nana_${pose}`, `characters/nana/nana_${pose}.png`);
    for (const pose of ['idle', 'taunt', 'hurt', 'defeated']) {
      this.load.image(`brain_freeze_${pose}`, `characters/brain_freeze/brain_freeze_${pose}.png`);
    }
    for (const f of FRUITS) this.load.image(`fruit_${f}`, `fruit/fruit_${f}.png`);
    this.load.image('fruit_splash', 'fruit/fruit_splash.png');
    this.load.image('blender_jar', 'fruit/blender_jar.png');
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

    this.addNana(root);
    this.addBlender(root);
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
      // splashed-out smoothie made the song long: keep going with fresh letters
      this.letters.push(...makeBossFight(this.world).letters);
    }
    if (this.cube) this.zapCube();
    this.tossFruit();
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

  // ===================== The blender =====================

  /** Draw the smoothie inside the jar at the current level. */
  private drawSmoothie() {
    const g = this.smoothie;
    g.clear();
    if (this.level.v <= 0.001) return;
    const topY = JAR.bottomY - this.level.v * (JAR.bottomY - JAR.fullY);
    const [tl, tr] = jarEdges(topY);
    const [bl, br] = jarEdges(JAR.bottomY);
    const p = [local(tl, topY), local(tr, topY), local(br, JAR.bottomY), local(bl, JAR.bottomY)];
    g.fillStyle(SMOOTHIE, 1);
    g.fillPoints(p.map((q) => new Phaser.Math.Vector2(q.x, q.y)), true);
    // a darker band at the top, like a foamy surface
    const a = local(tl, topY);
    const b = local(tr, topY);
    g.fillStyle(SMOOTHIE_DARK, 1);
    g.fillEllipse((a.x + b.x) / 2, a.y, b.x - a.x, 16);
  }

  private setLevel(fruits: number, ms: number) {
    this.tweens.killTweensOf(this.level);
    this.tweens.add({
      targets: this.level,
      v: Math.min(fruits, GOAL) / GOAL,
      duration: ms,
      ease: 'Sine.easeOut',
      onUpdate: () => this.drawSmoothie(),
    });
  }

  /** Where the top of the smoothie is right now (screen coordinates, blender standing up). */
  private smoothieTopY() {
    const topY = JAR.bottomY - this.level.v * (JAR.bottomY - JAR.fullY);
    return local(JAR.mouthX, topY).y + PIVOT.y;
  }

  /** Chip tosses a fruit: it flies in an arc, drops into the jar and the smoothie rises. */
  private tossFruit() {
    if (this.fruits >= GOAL) return;
    this.fruits++;
    this.updateCounter();
    const fruit = FRUITS[this.fruitTurn++ % FRUITS.length];
    // the fruit lives inside the blender (behind the glass) so it falls in through the top
    const from = { x: TOSS_FROM.x - PIVOT.x, y: TOSS_FROM.y - PIVOT.y };
    const mouth = local(JAR.mouthX + Phaser.Math.Between(-60, 60), JAR.rimY - 60);
    const img = this.add.image(from.x, from.y, `fruit_${fruit}`);
    img.setScale(FRUIT_W / img.width);
    this.blender.addAt(img, 1);

    this.chip.setTexture('chip_perform');
    this.time.delayedCall(200, () => {
      if (!this.finished) this.chip.setTexture('chip_idle');
    });
    const done = this.fruits;
    const arc = { t: 0 };
    this.tweens.add({
      targets: arc,
      t: 1,
      duration: 360,
      onUpdate: () => {
        img.x = Phaser.Math.Linear(from.x, mouth.x, arc.t);
        img.y = Phaser.Math.Linear(from.y, mouth.y, arc.t) - Math.sin(arc.t * Math.PI) * 140;
        img.angle = arc.t * 200;
      },
      onComplete: () => {
        // plop! it sinks into the smoothie and blends in
        this.tweens.add({
          targets: img,
          y: this.smoothieTopY() - PIVOT.y + 20,
          scale: img.scale * 0.6,
          alpha: 0,
          duration: 380,
          ease: 'Quad.easeIn',
          onComplete: () => img.destroy(),
        });
        this.setLevel(this.fruits, 420);
        // the blender whirs (a little shake)
        this.tweens.add({ targets: this.blender, x: PIVOT.x + 6, duration: 50, yoyo: true, repeat: 3 });
        if (done >= GOAL && !this.finished) this.time.delayedCall(420, () => this.won());
      },
    });
  }

  private updateCounter() {
    this.counter.setText(`${Math.min(this.fruits, GOAL)} of ${GOAL} fruits`);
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
    if (!this.started || this.finished || this.leaving || this.cube || this.fruits < 2) return;
    this.villainPose('taunt', 600);
    const c = this.add.image(BF_HAND.x, BF_HAND.y, 'ice_cube');
    c.setScale(70 / c.width);
    this.root.add(c);
    this.cube = c;
    sfx('icy');
    this.setPrompt('Zap it!');
    const mouth = local(JAR.mouthX, JAR.rimY);
    const to = { x: mouth.x + PIVOT.x, y: mouth.y + PIVOT.y + 10 };
    const arc = { t: 0 };
    this.cubeTween = this.tweens.add({
      targets: arc,
      t: 1,
      duration: CUBE_FLIGHT,
      onUpdate: () => {
        c.x = Phaser.Math.Linear(BF_HAND.x, to.x, arc.t);
        c.y = Phaser.Math.Linear(BF_HAND.y, to.y, arc.t) - Math.sin(arc.t * Math.PI) * 260;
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

  /** Not zapped: SPLASH! The smoothie drops a little (never empties). */
  private cubeLands() {
    sfx('slide');
    const c = this.cube;
    if (!c) return;
    this.cube = undefined;
    this.setPrompt('');
    this.shatter(c.x, c.y, 0.8);
    this.splash(c.x, c.y - 10, 190);
    c.destroy();
    if (this.finished) return;
    this.tweens.add({ targets: this.blender, angle: { from: -3, to: 3 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => this.blender.setAngle(0) });
    if (this.fruits <= 1) return;
    this.fruits--;
    this.updateCounter();
    this.setLevel(this.fruits, 450);
  }

  private splash(x: number, y: number, size: number) {
    const s = this.add.image(x, y, 'fruit_splash');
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
    this.nanaBubble?.destroy();

    // Brain Freeze is beaten
    this.villain.setTexture('brain_freeze_defeated');
    this.tweens.killTweensOf(this.villain);
    this.villain.setScale(this.villainScale);
    this.tweens.add({ targets: this.villain, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 4 });

    // The blender whirs super fast, then a smoothie fountain shoots out onto the ice
    this.tweens.killTweensOf(this.blender);
    this.blender.setPosition(PIVOT.x, PIVOT.y).setAngle(0);
    this.tweens.add({
      targets: this.blender,
      angle: { from: -2.5, to: 2.5 },
      duration: 60,
      yoyo: true,
      repeat: 5,
      onComplete: () => {
        this.blender.setAngle(0);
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

  /** A smoothie fountain from the top of the jar onto the ice block, which melts. */
  private pour() {
    const top = local(JAR.mouthX, JAR.rimY);
    const mouth = { x: PIVOT.x + top.x, y: PIVOT.y + top.y };
    const land = { x: ICE.x + ICE.w / 2, y: ICE.y + 20 };
    const peak = Math.min(mouth.y, land.y) - 200; // how high the fountain goes
    const stream = this.add.graphics();
    this.root.add(stream);
    const flow = { t: 0 };
    const draw = () => {
      stream.clear();
      stream.fillStyle(SMOOTHIE, 1);
      const steps = 14;
      const pts: Phaser.Math.Vector2[] = [];
      // a fountain arc: up out of the jar, over, and down onto the ice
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
    // the jar empties while it pours
    this.tweens.add({ targets: this.level, v: 0, duration: 1600, delay: 300, onUpdate: () => this.drawSmoothie() });

    // splashes on the ice, the ice melts away, Nana is free!
    for (let i = 0; i < 6; i++) {
      this.time.delayedCall(350 + i * 220, () =>
        this.splash(ICE.x + Phaser.Math.Between(20, ICE.w - 20), ICE.y + Phaser.Math.Between(10, ICE.h - 40), 150),
      );
    }
    this.tweens.add({ targets: this.ice, alpha: 0, duration: 900, delay: 900 });
    this.time.delayedCall(1400, () => {
      this.nana.clearTint();
      this.setPrompt('Nana Jam is free!');
      this.nana.setTexture('nana_cheer');
      this.tweens.killTweensOf(this.nana);
      this.nana.setAngle(0);
      this.tweens.add({ targets: this.nana, y: NANA.feet - 40, duration: 180, yoyo: true, repeat: 3, ease: 'Sine.easeOut' });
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
      'FRUIT SMOOTHIE!',
      [
        { picture: pics.star(this, 'M'), text: 'Type the key in the star to toss in a fruit!' },
        { picture: pics.image(this, 'ice_cube', 95), text: 'Ice cube coming? Type fast to zap it!' },
        { picture: pics.image(this, 'fruit_banana', 105), text: 'Fill the blender to save Nana Jam!' },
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
    const t = this.add.text(0, 2, 'FRUIT SMOOTHIE!', { fontFamily: FONT, fontSize: '70px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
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
      },
    });
  }

  // ===================== Screen pieces =====================

  private addBlender(root: Phaser.GameObjects.Container) {
    // smoothie + jar in one container, so they shake together
    this.blender = this.add.container(PIVOT.x, PIVOT.y);
    root.add(this.blender);
    this.smoothie = this.add.graphics();
    const jar = this.add.image(BL.x - PIVOT.x, BL.bottom - PIVOT.y, 'blender_jar').setOrigin(0.5, 1);
    jar.setScale(K);
    this.blender.add([this.smoothie, jar]);
    this.drawSmoothie();

    // dashed FULL line (stays on the screen, not on the blender)
    const full = this.add.graphics();
    const [l, r] = jarEdges(JAR.fullY);
    const a = local(l + 12, JAR.fullY);
    const b = local(r - 12, JAR.fullY);
    full.lineStyle(5, YELLOW, 1);
    for (let x = a.x; x < b.x - 10; x += 26) full.lineBetween(PIVOT.x + x, PIVOT.y + a.y, PIVOT.x + Math.min(x + 13, b.x), PIVOT.y + a.y);
    const label = this.add
      .text(PIVOT.x + local(JAR.rimR + 150, 0).x, PIVOT.y + a.y, 'FULL', { fontFamily: FONT, fontSize: '28px', fontStyle: '700', color: '#ffd633', stroke: '#12082d', strokeThickness: 6 })
      .setOrigin(0, 0.5);
    this.fullLine = this.add.container(0, 0, [full, label]);
    root.add(this.fullLine);
  }

  private fullLine?: Phaser.GameObjects.Container;

  private addNana(root: Phaser.GameObjects.Container) {
    this.nana = this.add.image(NANA.x, NANA.feet, 'nana_oops').setOrigin(0.5, 1);
    this.nana.setScale(NANA.h / this.nana.height);
    this.nana.setTint(0x9fd8ff); // frozen
    root.add(this.nana);
    this.tweens.add({ targets: this.nana, angle: { from: -2, to: 2 }, duration: 160, yoyo: true, repeat: -1 }); // shivering

    // the ice block in front of her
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

    // Nana's speech bubble: "I'm so cold!"
    const bx = ICE.x + 60;
    const by = ICE.y - 150;
    const bubble = this.add.graphics();
    bubble.fillStyle(0x2c105a, 1);
    bubble.fillRoundedRect(bx - 4, by - 4, 228, 66, 32);
    bubble.fillTriangle(bx + 40, by + 52, bx + 80, by + 52, bx + 50, by + 112);
    bubble.fillStyle(0xffffff, 1);
    bubble.fillRoundedRect(bx, by, 220, 58, 28);
    bubble.fillTriangle(bx + 44, by + 48, bx + 76, by + 48, bx + 52, by + 104);
    const words = this.add
      .text(bx + 110, by + 30, "I'm so cold!", { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    const talk = this.add.container(0, 0, [bubble, words]);
    root.add(talk);
    this.nanaBubble = talk;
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
    pill(30, 600);
    root.add(this.add.text(60, 64, 'Fruit smoothie', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0, 0.5));
    this.counter = this.add.text(600, 64, '', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#ffd633' }).setOrigin(1, 0.5);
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
    this.scene.launch('PauseScene', { from: 'FruitBossScene', world: this.world });
    this.scene.pause();
  }
}
