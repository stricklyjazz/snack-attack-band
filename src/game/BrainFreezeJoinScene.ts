import Phaser from 'phaser';
import { onWindowKey } from './keys';

/*
 * Snack Attack Band - BRAIN FREEZE SAYS SORRY (after the Grand Finale).
 *
 * Three little steps, each with a "Next" button (or Enter / Space):
 *   1. Brain Freeze sits dizzy: "Brrr... I only froze your music because I was lonely."
 *   2. Chip: "Want to jam with us, Brain Freeze? We need a drummer!"
 *      Brain Freeze cheers up: "Really?! YES!"
 *   3. The prize: his ICE DRUMS, a new instrument for My Song World.
 * Then NEW BAND MEMBER: Brain Freeze (NewMemberScene, world grand_concert_hall).
 *
 * Start it with:  this.scene.start('BrainFreezeJoinScene')
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const NAVY_TEXT = '#3c145a';
const ICE = 0x7fd8ff;

const BF = { x: 1250, y: 960, h: 560 };
const CHIP = { x: 560, y: 960, h: 520 };

export default class BrainFreezeJoinScene extends Phaser.Scene {
  private root!: Phaser.GameObjects.Container;
  private bf!: Phaser.GameObjects.Image;
  private bfScale = 1;
  private chip!: Phaser.GameObjects.Image;
  private bubble?: Phaser.GameObjects.Container;
  private button!: Phaser.GameObjects.Container;
  private buttonText!: Phaser.GameObjects.Text;
  private stepNo = 0;
  private busy = false;
  private leaving = false;

  constructor() {
    super('BrainFreezeJoinScene');
  }

  init() {
    this.stepNo = 0;
    this.busy = false;
    this.leaving = false;
    this.bubble = undefined;
  }

  preload() {
    this.load.image('stage_grand_concert_hall', 'backgrounds/grand_concert_hall.png');
    for (const pose of ['defeated', 'happy']) this.load.image(`brain_freeze_${pose}`, `characters/brain_freeze/brain_freeze_${pose}.png`);
    for (const pose of ['idle', 'perform', 'cheer']) this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
    this.load.image('ch_inst_icedrums', 'character/inst_icedrums.png');
  }

  create() {
    document.fonts
      .load('700 48px Poppins')
      .catch(() => undefined)
      .finally(() => this.buildScreen());
  }

  private buildScreen() {
    const W = this.scale.width;
    const H = this.scale.height;
    const bg = this.add.image(W / 2, H / 2, 'stage_grand_concert_hall');
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.45);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    // a soft blue spotlight on Brain Freeze
    const glow = this.add.ellipse(BF.x, BF.y - 220, 620, 640, ICE, 0.16);
    root.add(glow);
    this.tweens.add({ targets: glow, alpha: { from: 0.1, to: 0.22 }, duration: 900, yoyo: true, repeat: -1 });

    this.bf = this.add.image(BF.x, BF.y, 'brain_freeze_defeated').setOrigin(0.5, 1);
    this.bfScale = BF.h / this.bf.height;
    this.bf.setScale(this.bfScale);
    root.add(this.bf);
    this.tweens.add({ targets: this.bf, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.chip = this.add.image(CHIP.x, CHIP.y, 'chip_idle').setOrigin(0.5, 1);
    this.chip.setScale(CHIP.h / this.chip.height);
    this.chip.setAlpha(0);
    root.add(this.chip);

    this.button = this.makeButton(1650, 1000, 'Next');
    this.button.on('pointerdown', () => this.next());
    onWindowKey(this, (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.next();
      }
    });

    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.time.delayedCall(500, () => this.say(BF.x - 40, 300, 'Brrr... I only froze your music\nbecause I was lonely.', 'down'));
  }

  // ---------- Steps ----------

  private next() {
    if (this.busy || this.leaving) return;
    this.stepNo++;
    if (this.stepNo === 1) this.invite();
    else if (this.stepNo === 2) this.showPrize();
    else this.toNewMember();
  }

  /** Step 2: Chip asks him to join, and he says YES. */
  private invite() {
    this.busy = true;
    this.bubble?.destroy();
    this.tweens.add({ targets: this.chip, alpha: 1, x: { from: CHIP.x - 120, to: CHIP.x }, duration: 400, ease: 'Cubic.easeOut' });
    this.time.delayedCall(350, () => {
      this.chip.setTexture('chip_perform');
      this.say(CHIP.x + 40, 300, 'Want to jam with us, Brain Freeze?\nWe need a drummer!', 'down');
    });
    this.time.delayedCall(2300, () => {
      this.bubble?.destroy();
      this.chip.setTexture('chip_idle');
      this.tweens.killTweensOf(this.bf);
      this.bf.setAngle(0).setTexture('brain_freeze_happy');
      this.bfScale = BF.h / this.bf.height;
      this.bf.setScale(this.bfScale);
      this.tweens.add({ targets: this.bf, y: BF.y - 50, duration: 200, yoyo: true, repeat: 2, ease: 'Sine.easeOut' });
      this.say(BF.x, 300, 'Really?! YES!', 'down');
      this.chip.setTexture('chip_cheer');
      this.sparkles(BF.x, BF.y - 300);
      this.busy = false;
    });
  }

  /** Step 3: his ice drums become a My Song World instrument. */
  private showPrize() {
    this.busy = true;
    this.bubble?.destroy();
    const root = this.root;
    const layer = this.add.container(0, 0);
    root.add(layer);
    root.bringToTop(this.button);
    layer.add(this.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.85));
    layer.add(
      this.add
        .text(960, 150, 'BRAIN FREEZE GAVE YOU A NEW INSTRUMENT', { fontFamily: FONT, fontSize: '42px', fontStyle: '700', color: '#ffd633' })
        .setOrigin(0.5),
    );
    const w = 760;
    const h = 130;
    const g = this.add.graphics();
    g.fillStyle(ICE, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 4, 'ICE DRUMS!', { fontFamily: FONT, fontSize: '92px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
    const banner = this.add.container(960, 260, [g, t]);
    layer.add(banner);
    banner.setScale(0.3);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });

    const glow = this.add.circle(960, 590, 240, ICE, 0.2);
    const drums = this.add.image(960, 590, 'ch_inst_icedrums');
    const k = 420 / drums.width;
    drums.setScale(k * 0.3);
    layer.add([glow, drums]);
    this.tweens.add({ targets: drums, scale: k, duration: 500, delay: 200, ease: 'Back.easeOut' });
    // drum hits: a little squash on the beat
    this.time.delayedCall(800, () => {
      this.tweens.add({ targets: drums, scaleY: k * 0.94, duration: 110, yoyo: true, repeat: -1, repeatDelay: 340 });
    });
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 600, yoyo: true, repeat: -1 });
    layer.add(
      this.add
        .text(960, 850, 'Pick them in My Songs > Instrument!', { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
    this.buttonText.setText('Awesome!');
    this.time.delayedCall(500, () => (this.busy = false));
  }

  private toNewMember() {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('NewMemberScene', { world: 'grand_concert_hall' });
    });
  }

  // ---------- Pieces ----------

  /** A speech bubble centered at (x, y) with a tail pointing down. */
  private say(x: number, y: number, text: string, _tail: 'down') {
    this.bubble?.destroy();
    const words = this.add
      .text(0, 0, text, { fontFamily: FONT, fontSize: '36px', fontStyle: '700', color: NAVY_TEXT, align: 'center' })
      .setOrigin(0.5);
    const w = words.width + 70;
    const h = words.height + 46;
    const g = this.add.graphics();
    g.fillStyle(0x2c105a, 1);
    g.fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 40);
    g.fillTriangle(-30, h / 2, 30, h / 2, 0, h / 2 + 50);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 36);
    g.fillTriangle(-24, h / 2 - 4, 24, h / 2 - 4, 0, h / 2 + 42);
    const b = this.add.container(x, y, [g, words]);
    this.root.add(b);
    this.root.bringToTop(this.button);
    b.setScale(0.3);
    this.tweens.add({ targets: b, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.bubble = b;
  }

  private sparkles(x: number, y: number) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const s = this.add.star(x, y, 5, 6, 14, Phaser.Math.RND.pick([YELLOW, ICE, 0xffffff, PINK]));
      this.root.add(s);
      this.tweens.add({ targets: s, x: x + Math.cos(a) * 220, y: y + Math.sin(a) * 220, alpha: 0, angle: 180, duration: 800, onComplete: () => s.destroy() });
    }
  }

  private makeButton(x: number, y: number, text: string) {
    const w = 360;
    const h = 88;
    const btn = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.buttonText = this.add.text(0, 1, text, { fontFamily: FONT, fontSize: '40px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
    btn.add([g, this.buttonText]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    this.root.add(btn);
    this.tweens.add({ targets: btn, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return btn;
  }
}

