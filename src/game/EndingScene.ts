import Phaser from 'phaser';
import { BAND, poseFile, poseKey } from './band';
import { onWindowKey } from './keys';
import { getSave } from './save';
import { earnedLetters } from './snackimals';

/*
 * Snack Attack Band - THE ENDING (after Brain Freeze joins the band).
 *
 * Page 1, THE BIG FINALE!: the whole band (all 8) on the Grand Concert Hall
 *   stage, dancing on the beat, confetti, "The whole band is on stage!",
 *   "Continue" (or Enter / Space).
 * Page 2, YOU DID IT!: a big spinning gold record, Chip dabbing and Brain
 *   Freeze cheering, "You're a typing legend now!", pills with the real
 *   numbers from the save (songs, stars, Snackimals, bosses),
 *   "See the band" and "Keep playing".
 *
 * Start it with:  this.scene.start('EndingScene')
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';
const GOLD = 0xf5b82e;
const BEAT_MS = 450;

// Page 1: Brain Freeze and his drums at the back, everyone else in a line in front
const DRUMMER = { x: 960, y: 640, h: 400 };
const FRONT_XS = [210, 460, 710, 960, 1210, 1460, 1710];
const FRONT = { y: 1000, h: 330 };
const FRONT_ORDER = ['dottie', 'slice', 'rocky', 'chip', 'nana', 'gus', 'shelly']; // Chip in the middle

export default class EndingScene extends Phaser.Scene {
  private root!: Phaser.GameObjects.Container;
  private page = 1;
  private pageLayer?: Phaser.GameObjects.Container;
  private beat?: Phaser.Time.TimerEvent;
  private leaving = false;

  constructor() {
    super('EndingScene');
  }

  init() {
    this.page = 1;
    this.leaving = false;
  }

  preload() {
    this.load.image('stage_grand_concert_hall', 'backgrounds/grand_concert_hall.png');
    for (const m of BAND) {
      for (const pose of ['idle', 'cheer', 'dab', 'perform']) this.load.image(poseKey(m.id, pose), poseFile(m.id, pose));
    }
    for (const pose of ['drums', 'happy']) this.load.image(poseKey('brain_freeze', pose), poseFile('brain_freeze', pose));
  }

  create() {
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
    const bg = this.add.image(W / 2, H / 2, 'stage_grand_concert_hall');
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.3);
    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);

    this.startConfetti();
    onWindowKey(this, (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (this.page === 1) this.showPage2();
      else this.keepPlaying();
    });
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.showPage1();
  }

  // ---------- Page 1: THE BIG FINALE! ----------

  private showPage1() {
    const layer = this.add.container(0, 0);
    this.root.add(layer);
    this.pageLayer = layer;

    // spotlights sweeping over the stage
    for (let i = 0; i < 4; i++) {
      const beam = this.add.triangle(360 + i * 400, -40, 0, 0, -170, 1100, 170, 1100, [0xffd633, 0xff8fc8, 0x7fd8ff, 0x9be27a][i], 0.13);
      beam.setOrigin(0.5, 0).setBlendMode(Phaser.BlendModes.ADD);
      layer.add(beam);
      this.tweens.add({ targets: beam, angle: { from: -16, to: 16 }, duration: 1800 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // Brain Freeze drums at the back
    const drummer = this.add.image(DRUMMER.x, DRUMMER.y, poseKey('brain_freeze', 'drums')).setOrigin(0.5, 1);
    const ds = DRUMMER.h / drummer.height;
    drummer.setScale(ds);
    layer.add(drummer);

    // everyone else in front
    const dancers: { img: Phaser.GameObjects.Image; id: string }[] = [];
    FRONT_ORDER.forEach((id, i) => {
      const img = this.add.image(FRONT_XS[i], FRONT.y, poseKey(id, 'cheer')).setOrigin(0.5, 1);
      img.setScale(FRONT.h / img.height);
      layer.add(img);
      dancers.push({ img, id });
      img.setAlpha(0).setY(FRONT.y + 40);
      this.tweens.add({ targets: img, alpha: 1, y: FRONT.y, duration: 350, delay: 200 + i * 110, ease: 'Back.easeOut' });
    });

    // dance on the beat: everyone swaps poses, the drummer bangs
    const moves = ['cheer', 'dab', 'perform', 'dab'];
    let n = 0;
    this.beat = this.time.addEvent({
      delay: BEAT_MS,
      loop: true,
      callback: () => {
        n++;
        dancers.forEach((d, i) => {
          const pose = moves[(n + i) % moves.length];
          d.img.setTexture(poseKey(d.id, pose)).setFlipX(pose === 'dab' && (n + i) % 2 === 0);
          d.img.setScale(FRONT.h / d.img.height);
        });
        this.tweens.add({ targets: drummer, scaleY: ds * 0.95, duration: 90, yoyo: true });
      },
    });

    layer.add(this.banner(960, 110, 'THE BIG FINALE!', PINK, 860));
    layer.add(
      this.add
        .text(960, 215, 'The whole band is on stage!', { fontFamily: FONT, fontSize: '42px', fontStyle: '700', color: '#ffffff', stroke: '#12082d', strokeThickness: 8 })
        .setOrigin(0.5),
    );
    const cont = this.button(1690, 120, 'Continue', true, 300);
    cont.on('pointerdown', () => this.showPage2());
    layer.add(cont);
  }

  // ---------- Page 2: YOU DID IT! ----------

  private showPage2() {
    if (this.page === 2 || this.leaving) return;
    this.page = 2;
    this.beat?.remove();
    const old = this.pageLayer;
    if (old) this.tweens.add({ targets: old, alpha: 0, duration: 300, onComplete: () => old.destroy() });

    const layer = this.add.container(0, 0);
    this.root.add(layer);
    this.pageLayer = layer;
    layer.add(this.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.55));

    // the big gold record
    const record = this.add.container(960, 430);
    const r = this.add.graphics();
    r.fillStyle(0x7a4f00, 1);
    r.fillCircle(0, 0, 236);
    r.fillStyle(GOLD, 1);
    r.fillCircle(0, 0, 228);
    for (let rad = 210; rad > 90; rad -= 18) {
      r.lineStyle(3, 0xc98a12, 0.8);
      r.strokeCircle(0, 0, rad);
    }
    r.fillStyle(PINK, 1);
    r.fillCircle(0, 0, 78);
    r.fillStyle(0xfff3c4, 1);
    r.fillCircle(0, 0, 12);
    record.add(r);
    // a star on the label, so you can see the record turning
    const labelStar = this.add.graphics();
    labelStar.fillStyle(GOLD, 1);
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 === 0 ? 30 : 13;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * rr, -42 + Math.sin(a) * rr));
    }
    labelStar.fillPoints(pts, true);
    record.add(labelStar);
    // the shine stays still while the record turns (like a real shiny record):
    // two soft curved glints, top left and bottom right
    const shine = this.add.graphics();
    for (const [from, to] of [[200, 245], [20, 65]]) {
      for (const [rad, w, a] of [[190, 14, 0.18], [160, 10, 0.14], [130, 6, 0.1]]) {
        shine.lineStyle(w, 0xffffff, a);
        shine.beginPath();
        shine.arc(0, 0, rad, Phaser.Math.DegToRad(from), Phaser.Math.DegToRad(to));
        shine.strokePath();
      }
    }
    record.add(shine);
    layer.add(record);
    record.setScale(0.2);
    this.tweens.add({ targets: record, scale: 1, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: [r, labelStar], angle: 360, duration: 6000, repeat: -1 });

    // Chip dabs on the left, Brain Freeze cheers on the right
    const chip = this.add.image(300, 760, poseKey('chip', 'dab')).setOrigin(0.5, 1);
    chip.setScale(440 / chip.height);
    const bf = this.add.image(1620, 760, poseKey('brain_freeze', 'happy')).setOrigin(0.5, 1);
    bf.setScale(440 / bf.height);
    layer.add([chip, bf]);
    let flip = false;
    this.beat = this.time.addEvent({
      delay: BEAT_MS,
      loop: true,
      callback: () => {
        flip = !flip;
        chip.setFlipX(flip);
        this.tweens.add({ targets: bf, y: 740, duration: 110, yoyo: true });
      },
    });

    layer.add(this.banner(960, 100, 'YOU DID IT!', YELLOW, 700, NAVY_TEXT));
    layer.add(
      this.add
        .text(960, 715, "You're a typing legend now!", { fontFamily: FONT, fontSize: '52px', fontStyle: '700', color: '#ffffff', stroke: '#12082d', strokeThickness: 10 })
        .setOrigin(0.5),
    );

    // real numbers from the save
    const save = getSave(this);
    const songs = Object.values(save.songsDone).reduce((sum, n) => sum + Math.min(n, 3), 0);
    const stars = Object.values(save.stars).reduce((sum, n) => sum + n, 0);
    const pills = [
      `${songs} songs`,
      `${stars} stars`,
      `${earnedLetters(save).length} of 26 Snackimals`,
      `${(save.bossesBeaten ?? []).length} bosses beaten`,
    ];
    const widths = pills.map((p) => p.length * 17 + 56);
    const total = widths.reduce((a, b) => a + b, 0) + 24 * (pills.length - 1);
    let x = 960 - total / 2;
    pills.forEach((p, i) => {
      const w = widths[i];
      const g = this.add.graphics();
      g.fillStyle(PANEL, 0.95);
      g.fillRoundedRect(x, 790, w, 64, 32);
      g.lineStyle(3, YELLOW, 1);
      g.strokeRoundedRect(x, 790, w, 64, 32);
      const t = this.add.text(x + w / 2, 822, p, { fontFamily: FONT, fontSize: '27px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
      layer.add([g, t]);
      x += w + 24;
    });

    const band = this.button(700, 970, 'See the band', false, 400);
    band.on('pointerdown', () => this.seeBand());
    const keep = this.button(1220, 970, 'Keep playing', true, 400);
    keep.on('pointerdown', () => this.keepPlaying());
    this.tweens.add({ targets: keep, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    layer.add([band, keep]);
    layer.setAlpha(0);
    this.tweens.add({ targets: layer, alpha: 1, duration: 400 });
  }

  // ---------- Leaving ----------

  private seeBand() {
    if (this.leaving) return;
    this.scene.launch('MeetBandScene', { from: 'EndingScene' });
    this.scene.pause();
  }

  private keepPlaying() {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('WorldPickerScene'));
  }

  // ---------- Pieces ----------

  private banner(x: number, y: number, text: string, color: number, w: number, textColor = '#ffffff') {
    const h = 120;
    const g = this.add.graphics();
    g.fillStyle(color, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 3, text, { fontFamily: FONT, fontSize: '76px', fontStyle: '700', color: textColor }).setOrigin(0.5);
    const b = this.add.container(x, y, [g, t]);
    b.setScale(0.2);
    this.tweens.add({ targets: b, scale: 1, duration: 450, ease: 'Back.easeOut' });
    return b;
  }

  private button(x: number, y: number, text: string, yellow: boolean, w: number) {
    const h = 88;
    const btn = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(yellow ? YELLOW : PANEL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 1, text, { fontFamily: FONT, fontSize: '38px', fontStyle: '700', color: yellow ? NAVY_TEXT : '#ffffff' }).setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    return btn;
  }

  /** Confetti falls the whole time. */
  private startConfetti() {
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xb68cff, 0xff5fa2];
    this.time.addEvent({
      delay: 90,
      loop: true,
      callback: () => {
        const c = this.add.image(Phaser.Math.Between(0, 1920), -20, 'confetti').setTint(Phaser.Math.RND.pick(colors));
        c.setAngle(Phaser.Math.Between(0, 360)).setScale(Phaser.Math.FloatBetween(0.8, 1.6));
        this.root.add(c);
        this.tweens.add({
          targets: c,
          y: 1120,
          x: c.x + Phaser.Math.Between(-120, 120),
          angle: c.angle + Phaser.Math.Between(180, 540),
          duration: Phaser.Math.Between(2600, 4200),
          onComplete: () => c.destroy(),
        });
      },
    });
  }
}
