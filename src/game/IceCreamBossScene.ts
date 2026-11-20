import Phaser from 'phaser';
import { bossBeat, duckMusic, jingle, playMusic, sfx, stopMusic } from './sound';
import { bossOf, makeBossFight, type Boss } from './boss';
import { pickCheer } from './cheers';
import DJKeyboard from './DJKeyboard';
import FingerGuide from './FingerGuide';
import { pics, showHowToPlay } from './howToPlay';
import { beatBoss, getSave, updateSave } from './save';

/*
 * Snack Attack Band - ICE-CREAM DISCO BOSS: THE ICE CREAM TOWER.
 *
 * Rocky is stuck on a high icy ledge ("Help me down!"). Every right key,
 * Chip tosses a scoop onto a giant waffle cone and the tower grows toward
 * Rocky. 16 scoops reach him.
 * Every few seconds Brain Freeze throws an ICE CUBE at the top of the tower.
 * Type the next letter before it lands and it gets ZAPPED. If it lands, the
 * top scoop falls off (only one, and never the last one): no losing.
 * When the tower reaches Rocky he slides down it, then
 * "YOU BEAT BRAIN FREEZE!" (BossDefeatedScene).
 *
 * Start it with:  this.scene.start('IceCreamBossScene', { world: 'ice_cream_disco' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';

const GOAL = 16; // scoops to reach Rocky
const FLAVORS = ['strawberry', 'mint', 'chocolate', 'vanilla', 'blueberry', 'orange'];
const TOWER_X = 640;
const CONE_POINT_Y = 1035;
const CONE_W = 135;
const SCOOP_W = 118;
const STEP = 34; // how much higher each scoop sits
const CHIP = { x: 260, y: 1040, h: 430 };
const TOSS_FROM = { x: 330, y: 700 };
const BF = { x: 1660, y: 1040, h: 480 };
const BF_HAND = { x: 1540, y: 650 };
const STAR = { x: 1250, y: 300 };
const CUBE_EVERY = 5000;
const CUBE_FLIGHT = 2000;

type Data = { world?: string };
type Scoop = { img: Phaser.GameObjects.Image; bottom: number };

export default class IceCreamBossScene extends Phaser.Scene {
  private world = 'ice_cream_disco';
  private boss!: Boss;
  private letters: string[] = [];
  private root!: Phaser.GameObjects.Container;
  private towerLayer!: Phaser.GameObjects.Container;
  private keyboard!: DJKeyboard;
  private guide!: FingerGuide;
  private helpTimer?: Phaser.Time.TimerEvent;

  private chip!: Phaser.GameObjects.Image;
  private villain!: Phaser.GameObjects.Image;
  private villainScale = 1;
  private villainBusy = false;
  private lastTaunt = 0;
  private rocky!: Phaser.GameObjects.Image;
  private rockyScale = 1;
  private rockyBubble?: Phaser.GameObjects.Container;
  private coneTop = 0;
  private ledgeY = 0;
  private scoops: Scoop[] = [];
  private flavorTurn = 0;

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
    super('IceCreamBossScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'ice_cream_disco';
    this.boss = bossOf(this.world)!;
    this.letters = makeBossFight(this.world).letters;
    this.scoops = [];
    this.flavorTurn = 0;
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
    for (const pose of ['oops', 'cheer']) this.load.image(`rocky_${pose}`, `characters/rocky/rocky_${pose}.png`);
    for (const pose of ['idle', 'taunt', 'hurt', 'defeated']) {
      this.load.image(`brain_freeze_${pose}`, `characters/brain_freeze/brain_freeze_${pose}.png`);
    }
    for (const f of FLAVORS) this.load.image(`scoop_${f}`, `icecream/scoop_${f}.png`);
    for (const f of ['cone', 'cherry', 'cube', 'shatter']) this.load.image(`ice_${f}`, `icecream/ice_${f}.png`);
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

    this.addTowerAndRocky(root);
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
      // knocked-off scoops made the song long: keep going with fresh letters
      this.letters.push(...makeBossFight(this.world).letters);
    }
    if (this.cube) this.zapCube();
    this.tossScoop();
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

  // ===================== The tower =====================

  /** Where the bottom of scoop number i (0 = first) sits. */
  private scoopBottom(i: number) {
    return this.coneTop + 22 - i * STEP;
  }

  /** Chip tosses a scoop: it flies in an arc and lands on top of the tower. */
  private tossScoop() {
    const i = this.scoops.length;
    if (i >= GOAL) return;
    const flavor = FLAVORS[this.flavorTurn++ % FLAVORS.length];
    const img = this.add.image(TOSS_FROM.x, TOSS_FROM.y, `scoop_${flavor}`).setOrigin(0.5, 1);
    img.setScale(SCOOP_W / img.width);
    // the first scoop goes behind the cone rim; the rest stack on top
    if (i === 0) this.towerLayer.addAt(img, 0);
    else this.towerLayer.add(img);
    const scoop: Scoop = { img, bottom: this.scoopBottom(i) };
    this.scoops.push(scoop);
    this.updateCounter();

    this.chip.setTexture('chip_perform');
    this.time.delayedCall(200, () => {
      if (!this.finished) this.chip.setTexture('chip_idle');
    });
    const toX = TOWER_X + Phaser.Math.Between(-5, 5);
    const arc = { t: 0 };
    this.tweens.add({
      targets: arc,
      t: 1,
      duration: 330,
      onUpdate: () => {
        img.x = Phaser.Math.Linear(TOSS_FROM.x, toX, arc.t);
        img.y = Phaser.Math.Linear(TOSS_FROM.y, scoop.bottom, arc.t) - Math.sin(arc.t * Math.PI) * 120;
      },
      onComplete: () => {
        // a little squish when it lands
        const s = img.scaleX;
        this.tweens.add({ targets: img, scaleY: s * 0.85, scaleX: s * 1.1, duration: 80, yoyo: true });
        if (this.scoops.length >= GOAL && !this.finished) this.won();
      },
    });
  }

  /** The top of the tower (for aiming ice cubes and the counter). */
  private towerTop() {
    const n = this.scoops.length;
    if (n === 0) return this.coneTop;
    return this.scoops[n - 1].bottom - SCOOP_W * 0.9;
  }

  private updateCounter() {
    this.counter.setText(`${Math.min(this.scoops.length, GOAL)} of ${GOAL} scoops`);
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
    if (!this.started || this.finished || this.leaving || this.cube || this.scoops.length < 2) return;
    this.villainPose('taunt', 600);
    const c = this.add.image(BF_HAND.x, BF_HAND.y, 'ice_cube');
    c.setScale(70 / c.width);
    this.root.add(c);
    this.cube = c;
    sfx('icy');
    this.setPrompt('Zap it!');
    const toY = this.towerTop() + 30;
    const arc = { t: 0 };
    this.cubeTween = this.tweens.add({
      targets: arc,
      t: 1,
      duration: CUBE_FLIGHT,
      onUpdate: () => {
        c.x = Phaser.Math.Linear(BF_HAND.x, TOWER_X + 20, arc.t);
        c.y = Phaser.Math.Linear(BF_HAND.y, toY, arc.t) - Math.sin(arc.t * Math.PI) * 220;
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

  /** Not zapped: the cube knocks the top scoop off (never the last one). */
  private cubeLands() {
    sfx('slide');
    const c = this.cube;
    if (!c) return;
    this.cube = undefined;
    this.setPrompt('');
    this.shatter(c.x, c.y, 0.8);
    c.destroy();
    if (this.finished) return;
    // the whole tower wobbles
    for (const s of this.scoops) {
      this.tweens.add({ targets: s.img, x: s.img.x + 10, duration: 70, yoyo: true, repeat: 2 });
    }
    if (this.scoops.length <= 1) return;
    const top = this.scoops.pop()!;
    this.updateCounter();
    this.tweens.killTweensOf(top.img);
    this.tweens.add({
      targets: top.img,
      x: top.img.x - 160,
      y: CONE_POINT_Y + 20,
      angle: -160,
      alpha: 0,
      duration: 700,
      ease: 'Quad.easeIn',
      onComplete: () => top.img.destroy(),
    });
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
    this.setPrompt('You reached Rocky!');
    this.chip.setTexture('chip_cheer');

    // A cherry on top!
    const cherry = this.add.image(TOWER_X, -60, 'ice_cherry').setOrigin(0.5, 1);
    cherry.setScale(60 / cherry.width);
    this.towerLayer.add(cherry);
    this.tweens.add({ targets: cherry, y: this.towerTop() + 30, duration: 450, ease: 'Bounce.easeOut' });

    // Brain Freeze is beaten
    this.villain.setTexture('brain_freeze_defeated');
    this.tweens.killTweensOf(this.villain);
    this.villain.setScale(this.villainScale);
    this.tweens.add({ targets: this.villain, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 4 });

    // Rocky slides down the tower, then cheers
    this.rockyBubble?.destroy();
    this.rocky.setTexture('rocky_cheer');
    this.tweens.killTweensOf(this.rocky);
    this.rocky.setAngle(0);
    this.tweens.add({
      targets: this.rocky,
      x: TOWER_X + 40,
      duration: 300,
      delay: 450,
      onComplete: () =>
        this.tweens.add({
          targets: this.rocky,
          x: TOWER_X + 130,
          y: CONE_POINT_Y,
          angle: 10,
          duration: 700,
          ease: 'Quad.easeIn',
          onComplete: () => {
            this.rocky.setAngle(0);
            this.tweens.add({ targets: this.rocky, y: CONE_POINT_Y - 30, duration: 160, yoyo: true, repeat: 2 });
          },
        }),
    });

    const cheer = pickCheer(this.registry.get('lastCheer'));
    this.registry.set('lastCheer', cheer);
    this.targetLetter.setText(cheer).setFontSize(120).setStroke('#ffffff', 12);
    this.targetLetter.setFontSize(Math.min(120, Math.floor((120 * 430) / this.targetLetter.width)));
    this.targetLetter.setScale(0.3).setAlpha(1);
    this.tweens.add({ targets: this.targetLetter, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.target, angle: 360, scale: 1.15, duration: 800, ease: 'Cubic.easeOut' });
    this.confetti();

    this.time.delayedCall(3600, () => {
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
      'ICE CREAM TOWER!',
      [
        { picture: pics.star(this, 'O'), text: 'Type the key in the star to stack a scoop!' },
        { picture: pics.image(this, 'ice_cube', 95), text: 'Ice cube coming? Type fast to zap it!' },
        { picture: pics.image(this, 'scoop_strawberry', 110), text: 'Stack 16 scoops to save Rocky!' },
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
    const t = this.add.text(0, 2, 'ICE CREAM TOWER!', { fontFamily: FONT, fontSize: '70px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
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

  private addTowerAndRocky(root: Phaser.GameObjects.Container) {
    // The cone (its rim sits in front of the first scoop)
    this.towerLayer = this.add.container(0, 0);
    root.add(this.towerLayer);
    const cone = this.add.image(TOWER_X, CONE_POINT_Y, 'ice_cone').setOrigin(0.5, 1);
    cone.setScale(CONE_W / cone.width);
    this.coneTop = CONE_POINT_Y - cone.displayHeight;
    root.add(cone);

    // Rocky's icy ledge, just above where the finished tower will reach
    const topScoopBottom = this.scoopBottom(GOAL - 1);
    this.ledgeY = topScoopBottom - SCOOP_W * 0.85;
    const ledge = this.add.graphics();
    ledge.fillStyle(0xbfe9ff, 1);
    ledge.fillRoundedRect(TOWER_X + 75, this.ledgeY, 230, 32, 16);
    ledge.lineStyle(4, 0xffffff, 1);
    ledge.strokeRoundedRect(TOWER_X + 75, this.ledgeY, 230, 32, 16);
    for (let i = 0; i < 6; i++) {
      ledge.fillStyle(0xdff6ff, 1);
      ledge.fillTriangle(TOWER_X + 95 + i * 36, this.ledgeY + 32, TOWER_X + 111 + i * 36, this.ledgeY + 32, TOWER_X + 103 + i * 36, this.ledgeY + 58);
    }
    root.add(ledge);

    this.rocky = this.add.image(TOWER_X + 190, this.ledgeY + 4, 'rocky_oops').setOrigin(0.5, 1);
    this.rockyScale = 170 / this.rocky.height;
    this.rocky.setScale(this.rockyScale);
    root.add(this.rocky);
    this.tweens.add({ targets: this.rocky, angle: { from: -3, to: 3 }, duration: 160, yoyo: true, repeat: -1 }); // shivering

    // Rocky's speech bubble: "Help me down!"
    const bx = TOWER_X + 285;
    const by = this.ledgeY - 150;
    const bubble = this.add.graphics();
    bubble.fillStyle(0x2c105a, 1);
    bubble.fillRoundedRect(bx - 4, by - 4, 228, 66, 32);
    bubble.fillTriangle(bx + 10, by + 40, bx + 40, by + 52, bx - 22, by + 78);
    bubble.fillStyle(0xffffff, 1);
    bubble.fillRoundedRect(bx, by, 220, 58, 28);
    bubble.fillTriangle(bx + 14, by + 38, bx + 40, by + 48, bx - 14, by + 70);
    const words = this.add
      .text(bx + 110, by + 30, 'Help me down!', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    const talk = this.add.container(0, 0, [bubble, words]);
    root.add(talk);
    this.rockyBubble = talk;
    this.tweens.add({ targets: talk, y: -6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // dashed line showing how high the tower must go
    const goal = this.add.graphics();
    goal.lineStyle(4, 0xffffff, 0.7);
    for (let y = this.ledgeY + 40; y < this.coneTop - 10; y += 30) goal.lineBetween(TOWER_X - 90, y, TOWER_X - 90, y + 15);
    root.add(goal);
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
    root.add(this.add.text(60, 64, 'Ice cream tower', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0, 0.5));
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
    this.scene.launch('PauseScene', { from: 'IceCreamBossScene', world: this.world });
    this.scene.pause();
  }
}
