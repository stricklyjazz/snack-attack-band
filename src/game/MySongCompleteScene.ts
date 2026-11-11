import Phaser from 'phaser';
import { validCharacter } from './character';
import { characterHeight, makeCharacter, playNote, preloadCharacterArt } from './characterArt';
import { onWindowKey } from './keys';
import { getSave } from './save';
import { defaultSongSetup, type SongSetup } from './songWorld';

/*
 * Snack Attack Band - "SONG COMPLETE!" for a My Song World song.
 *
 * Same look as the normal Song complete screen (dark panel, pink banner,
 * three big stars, Chip dancing in the middle), but nothing is saved to the
 * course: these songs are just for fun. The player's own character dances
 * in the middle with the instrument.
 * - "You played a Rock song on Guitar!"
 * - Play again (or Enter): a new song with the same choices.
 * - Change song: back to the My Song World setup screen.
 * - Title (or Esc): back to the title screen.
 *
 * Start it with:  this.scene.start('MySongCompleteScene', { stars: 3, notes: 16 })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const GOLD_SHADOW = 0xd9a520;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY = 0x2a1660;
const NAVY_TEXT = '#3c145a';

const DANCE = [
  { pose: 'perform', flip: false, dx: 0 },
  { pose: 'dab', flip: false, dx: -34 },
  { pose: 'dab', flip: true, dx: 34 },
  { pose: 'cheer', flip: false, dx: 0 },
];
const BEAT_MS = 450;

type Data = { stars?: number; notes?: number };

export default class MySongCompleteScene extends Phaser.Scene {
  private stars = 3;
  private notes = 16;
  private setup: SongSetup = defaultSongSetup();
  private leaving = false;

  constructor() {
    super('MySongCompleteScene');
  }

  init(data: Data) {
    this.stars = Phaser.Math.Clamp(data?.stars ?? 3, 0, 3);
    this.notes = data?.notes ?? 16;
    this.setup = { ...defaultSongSetup(), ...(getSave(this).songSetup ?? {}) };
    this.leaving = false;
  }

  preload() {
    this.load.image(`stage_${this.setup.backdrop}`, `backgrounds/${this.setup.backdrop}.png`);
    preloadCharacterArt(this);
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
    const bg = this.add.image(W / 2, H / 2, `stage_${this.setup.backdrop}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.35);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addConfetti(root);

    // Dark panel
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(333, 42, 1255, 996, 62);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(333, 42, 1255, 996, 62);
    root.add(g);

    // Pink banner
    const w = 798;
    const h = 112;
    const banner = this.add.container(960, 128);
    const b = this.add.graphics();
    b.fillStyle(PINK, 1);
    b.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    b.lineStyle(6, 0xffffff, 1);
    b.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const bt = this.add
      .text(0, 2, 'SONG COMPLETE!', { fontFamily: FONT, fontSize: '74px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    banner.add([b, bt]);
    root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });

    this.addStars(root);

    // Message
    const a = /^[AEIOU]/i.test(this.setup.genre) ? 'an' : 'a';
    const msg = this.add
      .text(960, 470, `You played ${a} ${this.setup.genre} song on ${this.setup.instrument}!`, {
        fontFamily: FONT,
        fontSize: '40px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    if (msg.width > 1150) msg.setScale(1150 / msg.width);
    root.add(msg);

    const notes = this.add
      .text(960, 532, `Notes played: ${this.notes}`, { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffd633' })
      .setOrigin(0.5);
    root.add(notes);

    this.addChip(root);

    // Buttons
    const again = this.makeButton(root, 960, 940, 520, 108, 'Play again!', true, 46);
    const change = this.makeButton(root, 520, 940, 260, 78, 'Change song', false, 32);
    const title = this.makeButton(root, 1400, 940, 238, 78, 'Title', false, 36);
    again.on('pointerdown', () => this.goTo('LessonScene', { custom: true }));
    change.on('pointerdown', () => this.goTo('SongWorldScene', { from: 'TitleScene' }));
    title.on('pointerdown', () => this.goTo('TitleScene'));
    this.tweens.add({ targets: again, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    onWindowKey(this, (e) => {
      if (e.key === 'Enter' || e.key === ' ') this.goTo('LessonScene', { custom: true });
      else if (e.key === 'Escape') this.goTo('TitleScene');
    });
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  /** The player's character dances with the instrument: steps and tilts on the beat. */
  private addChip(root: Phaser.GameObjects.Container) {
    const FEET_Y = 878;
    const player = makeCharacter(this, validCharacter(getSave(this).character), this.setup.instrument, 200);
    const tall = characterHeight(player);
    player.setScale(300 / tall);
    player.setPosition(960, FEET_Y);
    root.add(player);
    let beat = 0;
    const next = () => {
      const move = DANCE[beat % DANCE.length];
      this.tweens.add({ targets: player, x: 960 + move.dx, angle: move.dx === 0 ? 0 : move.dx > 0 ? 5 : -5, duration: 140, ease: 'Quad.easeOut' });
      playNote(player); // keeps playing on the beat
      beat++;
      this.time.delayedCall(BEAT_MS, next);
    };
    next();
  }

  private addStars(root: Phaser.GameObjects.Container) {
    const spots = [
      { x: 620, y: 325, size: 78 },
      { x: 958, y: 290, size: 112 },
      { x: 1292, y: 325, size: 78 },
    ];
    spots.forEach((s, i) => {
      const earned = i < this.stars;
      const star = this.add.container(s.x, s.y);
      const g = this.add.graphics();
      g.fillStyle(earned ? GOLD_SHADOW : 0x2a1d5c, 1);
      g.fillPoints(this.starPoints(s.size, s.size * 0.45, 8, 10), true);
      g.fillStyle(0xffffff, earned ? 1 : 0.25);
      g.fillPoints(this.starPoints(s.size + 6, (s.size + 6) * 0.45), true);
      g.fillStyle(earned ? YELLOW : 0x3a2a78, 1);
      g.fillPoints(this.starPoints(s.size, s.size * 0.45), true);
      star.add(g);
      root.add(star);
      star.setScale(0).setAngle(-90);
      this.tweens.add({
        targets: star,
        scale: 1,
        angle: i === 1 ? 0 : i === 0 ? -8 : 8,
        delay: 500 + i * 350,
        duration: 500,
        ease: 'Back.easeOut',
      });
    });
  }

  /** Confetti falling behind the panel, in the colors of the lights. */
  private addConfetti(root: Phaser.GameObjects.Container) {
    if (!this.setup.confetti) return;
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xb68cff, 0xff8a3d];
    for (let i = 0; i < 60; i++) {
      const c = this.add.image(Phaser.Math.Between(0, DESIGN_W), Phaser.Math.Between(-DESIGN_H, DESIGN_H), 'confetti');
      c.setTint(colors[i % colors.length]).setAngle(Phaser.Math.Between(0, 180));
      root.add(c);
      const fall = () => {
        this.tweens.add({
          targets: c,
          y: DESIGN_H + 30,
          angle: c.angle + Phaser.Math.Between(180, 540),
          duration: Phaser.Math.Between(4000, 8000) * ((DESIGN_H + 30 - c.y) / (DESIGN_H + 60)),
          onComplete: () => {
            c.setPosition(Phaser.Math.Between(0, DESIGN_W), -30);
            fall();
          },
        });
      };
      fall();
    }
  }

  private makeButton(
    root: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    yellow: boolean,
    size: number,
  ) {
    const btn = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(yellow ? YELLOW : NAVY, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 1, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '700', color: yellow ? NAVY_TEXT : '#ffffff' })
      .setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    if (!yellow) {
      btn.on('pointerover', () => this.tweens.add({ targets: btn, scale: 1.06, duration: 100 }));
      btn.on('pointerout', () => this.tweens.add({ targets: btn, scale: 1, duration: 100 }));
    }
    root.add(btn);
    return btn;
  }

  private starPoints(outer: number, inner: number, dx = 0, dy = 0) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(dx + Math.cos(a) * r, dy + Math.sin(a) * r));
    }
    return pts;
  }

  private goTo(sceneKey: string, data?: object) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(sceneKey, data));
  }
}
