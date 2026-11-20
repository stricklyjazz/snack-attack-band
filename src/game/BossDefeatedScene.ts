import Phaser from 'phaser';
import { bossOf, type Boss } from './boss';
import { onWindowKey } from './keys';

/*
 * Snack Attack Band - "YOU BEAT BRAIN FREEZE!" (right after a boss concert).
 *
 * - Pink banner at the top.
 * - Chip on the left celebrating (pose swaps on the beat, no bouncing).
 * - Brain Freeze in a spotlight, sitting dizzy, wobbling: "I'll be back!"
 * - A "?" prize star on the right, glowing and twinkling: "He dropped a prize!"
 * - "Collect prize" (or Enter): the star spins and flies to the middle, then
 *   (Disco Club) "YOU UNLOCKED MY SONG WORLD!" with a spinning golden record,
 *   "Awesome!" (or Enter) goes on to the "NEW BAND MEMBER!" screen.
 * - Esc: back to the stages.
 *
 * Start it with:  this.scene.start('BossDefeatedScene', { world: 'disco_club' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const NAVY_TEXT = '#3c145a';

const PRIZE = { x: 1650, y: 640 };
const PRIZE_NAMES: Record<string, string[]> = {
  pizza_rock: ['Pizza chef hat', 'Rock star bandana', 'Rock star jacket'],
  fruit_reggae: ['Rasta beanie', 'Straw sun hat', 'Tropical shirt'],
};
// Character Maker items won from Brain Freeze, per world
const OUTFIT_PRIZES: Record<string, string[]> = {
  pizza_rock: ['hat_chef', 'hat_bandana', 'body_rockjacket'],
  fruit_reggae: ['hat_rasta', 'hat_straw', 'body_tropical'],
};
const DANCE = [
  { pose: 'cheer', flip: false },
  { pose: 'dab', flip: false },
  { pose: 'cheer', flip: false },
  { pose: 'dab', flip: true },
];
const BEAT_MS = 450;

type Data = { world?: string };

export default class BossDefeatedScene extends Phaser.Scene {
  private world = 'disco_club';
  private boss!: Boss;
  private root!: Phaser.GameObjects.Container;
  private prize!: Phaser.GameObjects.Container;
  private prizeLabel!: Phaser.GameObjects.Text;
  private twinkles: Phaser.GameObjects.Graphics[] = [];
  private leaving = false;

  constructor() {
    super('BossDefeatedScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'disco_club';
    this.boss = bossOf(this.world)!;
    this.twinkles = [];
    this.leaving = false;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    for (const pose of ['cheer', 'dab']) this.load.image(`chip_${pose}`, `characters/chip/chip_${pose}.png`);
    for (const id of OUTFIT_PRIZES[this.world] ?? []) this.load.image(`ch_${id}`, `character/${id}.png`);
    if (this.world === 'cheese_jazz') this.load.image('ch_inst_trumpet', 'character/inst_trumpet.png');
    const id = this.boss.id;
    this.load.image(`${id}_defeated`, `characters/${id}/${id}_defeated.png`);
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
    const bg = this.add.image(W / 2, H / 2, `stage_${this.world}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    // The party is over: the stage is a little darker
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.48);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    this.addSpotlight(root);
    this.addVillain(root);
    this.addBubble(root);
    this.addChip(root);
    this.addPrize(root);
    this.addBanner(root);
    this.addButton(root);

    this.input.keyboard?.on('keydown-ESC', () => this.goTo('WorldPickerScene'));
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ---------- Pieces ----------

  private addBanner(root: Phaser.GameObjects.Container) {
    const t = this.add
      .text(0, 2, `YOU BEAT ${this.boss.name.toUpperCase()}!`, {
        fontFamily: FONT,
        fontSize: '56px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    const w = Math.max(794, t.width + 120);
    const h = 112;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const banner = this.add.container(960, 108, [g, t]);
    root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut', delay: 150 });
  }

  /** A wide, soft blue spotlight glow behind Brain Freeze. */
  private addSpotlight(root: Phaser.GameObjects.Container) {
    const g = this.add.graphics();
    for (let r = 440; r > 60; r -= 20) {
      g.fillStyle(0x8fb6ff, 0.045);
      g.fillEllipse(1080, 540, r * 1.7, r * 2.1);
    }
    g.setBlendMode(Phaser.BlendModes.ADD);
    root.add(g);
  }

  private addVillain(root: Phaser.GameObjects.Container) {
    const v = this.add.image(1100, 895, `${this.boss.id}_defeated`).setOrigin(0.5, 1);
    v.setScale(545 / v.height);
    root.add(v);
    // Dizzy wobble
    this.tweens.add({ targets: v, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private addBubble(root: Phaser.GameObjects.Container) {
    const b = this.add.container(1450, 268);
    const w = 390;
    const h = 96;
    const g = this.add.graphics();
    g.fillStyle(0x2c105a, 1); // dark edge
    g.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 46);
    g.fillTriangle(-150, 40, -90, 40, -224, 132);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 42);
    g.fillTriangle(-146, 36, -96, 36, -218, 124);
    const t = this.add
      .text(0, 2, "I'll be back!", { fontFamily: FONT, fontSize: '42px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    b.add([g, t]);
    root.add(b);
    b.setScale(0);
    this.tweens.add({ targets: b, scale: 1, duration: 350, ease: 'Back.easeOut', delay: 900 });
  }

  /** Chip celebrates: one pose per beat (no bouncing). */
  private addChip(root: Phaser.GameObjects.Container) {
    const chip = this.add.image(440, 1020, 'chip_cheer').setOrigin(0.5, 1);
    chip.setScale(510 / chip.height);
    root.add(chip);
    let beat = 0;
    const next = () => {
      const move = DANCE[beat % DANCE.length];
      chip.setTexture(`chip_${move.pose}`).setFlipX(move.flip);
      beat++;
      this.time.delayedCall(BEAT_MS, next);
    };
    next();
  }

  private addPrize(root: Phaser.GameObjects.Container) {
    this.prize = this.add.container(PRIZE.x, PRIZE.y);
    const glow = this.add.graphics();
    for (let r = 130; r > 70; r -= 10) {
      glow.fillStyle(YELLOW, 0.07);
      glow.fillCircle(0, 0, r);
    }
    const star = this.add.graphics();
    star.fillStyle(0xfff1a8, 1); // pale edge
    star.fillPoints(this.starPoints(82, 40), true);
    star.fillStyle(YELLOW, 1);
    star.fillPoints(this.starPoints(74, 35), true);
    const q = this.add
      .text(0, 8, '?', { fontFamily: FONT, fontSize: '72px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    this.prize.add([glow, star, q]);
    root.add(this.prize);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 700, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: this.prize, y: PRIZE.y - 14, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Twinkles around it
    const spots = [
      [-100, -82, 14],
      [105, -62, 12],
      [-90, 85, 11],
      [90, 92, 14],
    ];
    spots.forEach(([dx, dy, s], i) => {
      const g = this.add.graphics({ x: PRIZE.x + dx, y: PRIZE.y + dy });
      g.fillStyle(0xffffff, 1);
      g.fillPoints(
        [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
          const r = k % 2 === 0 ? s : s * 0.25;
          const a = -Math.PI / 2 + (k * Math.PI) / 4;
          return new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r);
        }),
        true,
      );
      root.add(g);
      this.twinkles.push(g);
      this.tweens.add({ targets: g, alpha: 0.2, scale: 0.6, duration: 600, delay: i * 250, yoyo: true, repeat: -1 });
    });

    this.prizeLabel = this.add
      .text(PRIZE.x, 775, 'He dropped a prize!', {
        fontFamily: FONT,
        fontSize: '32px',
        fontStyle: '700',
        color: '#ffffff',
        stroke: '#12082d',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    root.add(this.prizeLabel);
  }

  private addButton(root: Phaser.GameObjects.Container) {
    const w = 440;
    const h = 100;
    const btn = this.add.container(960, 978);
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 1, 'Collect prize', { fontFamily: FONT, fontSize: '46px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.collect());
    root.add(btn);
    this.tweens.add({ targets: btn, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.input.keyboard?.on('keydown-ENTER', () => this.collect());
    this.input.keyboard?.on('keydown-SPACE', () => this.collect());
  }

  // ---------- Collect the prize ----------

  private collect() {
    if (this.leaving) return;
    this.leaving = true;
    this.tweens.killTweensOf(this.prize);
    this.prizeLabel.setVisible(false);
    for (const g of this.twinkles) g.setVisible(false);
    this.root.bringToTop(this.prize);
    // The star spins, flies to the middle and grows, then a white flash
    this.tweens.add({
      targets: this.prize,
      x: 960,
      y: 520,
      angle: 720,
      scale: 2.6,
      duration: 900,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        this.cameras.main.flash(250, 255, 255, 255);
        this.prize.setVisible(false);
        // Brain Freeze's prize in Disco Club: My Song World!
        if (this.world === 'disco_club') this.showSongWorldPrize();
        else if (OUTFIT_PRIZES[this.world]) this.showOutfitPrize();
        else if (this.world === 'ice_cream_disco') this.showGenrePrize();
        else if (this.world === 'cheese_jazz') this.showInstrumentPrize();
        else this.toNewMember();
      },
    });
  }

  private toNewMember() {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('NewMemberScene', { world: this.world });
    });
  }

  /** Outfit prize (Pizza Rock, Fruit Reggae): "NEW OUTFITS!" with three Character Maker items. */
  private showOutfitPrize() {
    const root = this.root;
    root.add(this.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.82));
    const top = this.add.text(960, 150, 'YOU UNLOCKED', { fontFamily: FONT, fontSize: '48px', fontStyle: '700', color: '#ffd633' }).setOrigin(0.5);
    const w = 960;
    const h = 110;
    const bg = this.add.graphics();
    bg.fillStyle(PINK, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(6, 0xffffff, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const bt = this.add.text(0, 3, 'NEW OUTFITS!', { fontFamily: FONT, fontSize: '70px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
    const banner = this.add.container(960, 235, [bg, bt]);
    root.add([top, banner]);
    banner.setScale(0.3);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });

    const names = PRIZE_NAMES[this.world] ?? [];
    OUTFIT_PRIZES[this.world].forEach((id, i) => {
      const x = 560 + i * 400;
      const card = this.add.container(x, 560);
      const g = this.add.graphics();
      g.fillStyle(0xfff4c8, 1);
      g.fillRoundedRect(-160, -200, 320, 400, 34);
      g.lineStyle(7, YELLOW, 1);
      g.strokeRoundedRect(-160, -200, 320, 400, 34);
      const img = this.add.image(0, -20, `ch_${id}`);
      img.setScale(Math.min(250 / img.width, 300 / img.height));
      const label = this.add.text(0, 165, names[i], { fontFamily: FONT, fontSize: '28px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
      card.add([g, img, label]);
      root.add(card);
      card.setScale(0);
      this.tweens.add({ targets: card, scale: 1, duration: 420, delay: 350 + i * 220, ease: 'Back.easeOut' });
      this.tweens.add({ targets: img, angle: { from: -4, to: 4 }, duration: 600, yoyo: true, repeat: -1, delay: i * 150, ease: 'Sine.easeInOut' });
    });
    const where = this.add
      .text(960, 840, 'Try them on in the Character Maker (My Songs > Character)!', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    root.add(where);
    this.awesomeButton();
  }

  /** Ice-Cream Disco prize: a new My Song World genre, DUBSTEP, with bouncing sound bars. */
  private showGenrePrize() {
    const root = this.root;
    root.add(this.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.85));
    const top = this.add.text(960, 150, 'YOU UNLOCKED A NEW GENRE', { fontFamily: FONT, fontSize: '46px', fontStyle: '700', color: '#ffd633' }).setOrigin(0.5);
    const w = 760;
    const h = 130;
    const g = this.add.graphics();
    g.fillStyle(0x8a2cff, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0x7fd8ff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 4, 'DUBSTEP!', { fontFamily: FONT, fontSize: '92px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
    const banner = this.add.container(960, 260, [g, t]);
    root.add([top, banner]);
    banner.setScale(0.3);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });
    // a big wobbly "wub wub" bass wave of bars
    const colors = [0x7fd8ff, 0x8a2cff, 0xff4f9a, 0x78dc8c, 0xffd633];
    for (let i = 0; i < 28; i++) {
      const bar = this.add.rectangle(960 + (i - 13.5) * 40, 600, 28, 40, colors[i % colors.length]).setOrigin(0.5, 0.5);
      root.add(bar);
      this.tweens.add({
        targets: bar,
        scaleY: { from: 1, to: Phaser.Math.Between(3, 9) },
        duration: 230 + (i % 5) * 40,
        yoyo: true,
        repeat: -1,
        delay: i * 30,
        ease: 'Sine.easeInOut',
      });
    }
    const wub = this.add.text(960, 600, 'WUB WUB', { fontFamily: FONT, fontSize: '64px', fontStyle: '700', color: '#ffffff', stroke: '#12082d', strokeThickness: 10 }).setOrigin(0.5);
    root.add(wub);
    this.tweens.add({ targets: wub, scale: 1.15, duration: 230, yoyo: true, repeat: -1 });
    root.add(
      this.add
        .text(960, 840, 'Pick it in My Songs > Genre!', { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
    this.awesomeButton();
  }

  /** Cheese Jazz prize: a new My Song World instrument, the TRUMPET, with music notes floating out. */
  private showInstrumentPrize() {
    const root = this.root;
    root.add(this.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.85));
    const top = this.add
      .text(960, 150, 'YOU UNLOCKED A NEW INSTRUMENT', { fontFamily: FONT, fontSize: '46px', fontStyle: '700', color: '#ffd633' })
      .setOrigin(0.5);
    const w = 760;
    const h = 130;
    const g = this.add.graphics();
    g.fillStyle(0xff8a1a, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 4, 'TRUMPET!', { fontFamily: FONT, fontSize: '92px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5);
    const banner = this.add.container(960, 260, [g, t]);
    root.add([top, banner]);
    banner.setScale(0.3);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });

    // the trumpet, tooting
    const glow = this.add.circle(960, 590, 260, YELLOW, 0.18);
    const horn = this.add.image(940, 590, 'ch_inst_trumpet');
    const k = 620 / horn.width;
    horn.setScale(k * 0.3);
    root.add([glow, horn]);
    this.tweens.add({ targets: horn, scale: k, duration: 500, delay: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: horn, angle: { from: -4, to: -10 }, duration: 260, yoyo: true, repeat: -1, delay: 700, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: glow, alpha: { from: 0.6, to: 1 }, duration: 600, yoyo: true, repeat: -1 });
    // music notes float out of the bell
    const bellX = 940 + 0.47 * 620;
    const toot = () => {
      if (!this.scene.isActive()) return;
      const n = this.add
        .text(bellX, 570, Phaser.Math.RND.pick(['♪', '♫']), { fontFamily: 'Arial', fontSize: '64px', color: Phaser.Math.RND.pick(['#ffd633', '#ff8fc8', '#7fd8ff']), stroke: '#12082d', strokeThickness: 6 })
        .setOrigin(0.5);
      root.add(n);
      this.tweens.add({ targets: n, x: bellX + Phaser.Math.Between(80, 200), y: 570 - Phaser.Math.Between(120, 260), alpha: 0, angle: 20, duration: 1200, onComplete: () => n.destroy() });
    };
    this.time.addEvent({ delay: 380, loop: true, startAt: 0, callback: toot });
    root.add(
      this.add
        .text(960, 840, 'Pick it in My Songs > Instrument!', { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5),
    );
    this.awesomeButton();
  }

  /** "Awesome!" button that goes on to the new band member. */
  private awesomeButton() {
    const root = this.root;
    const bw = 380;
    const bh = 96;
    const btn = this.add.container(960, 985);
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    btn.add([g, this.add.text(0, 1, 'Awesome!', { fontFamily: FONT, fontSize: '48px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5)]);
    btn.setSize(bw, bh);
    root.add(btn);
    btn.setAlpha(0);
    let ready = false;
    this.tweens.add({
      targets: btn,
      alpha: 1,
      duration: 300,
      delay: 1200,
      onComplete: () => {
        ready = true;
        btn.setInteractive({ useHandCursor: true });
        this.tweens.add({ targets: btn, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
    const go = () => {
      if (!ready) return;
      ready = false;
      this.toNewMember();
    };
    btn.on('pointerdown', go);
    onWindowKey(this, (e) => {
      if (e.key === 'Enter' || e.key === ' ') go();
    });
  }

  /** "YOU UNLOCKED MY SONG WORLD!" with a spinning golden record. */
  private showSongWorldPrize() {
    const root = this.root;
    const dim = this.add.rectangle(960, 540, 1920, 1080, 0x0a0420, 0.82);
    root.add(dim);

    // Golden record, spinning
    const rec = this.add.container(960, 500);
    const g = this.add.graphics();
    for (let r = 230; r > 175; r -= 8) {
      g.fillStyle(YELLOW, 0.05);
      g.fillCircle(0, 0, r);
    }
    g.fillStyle(0x1b1030, 1);
    g.fillCircle(0, 0, 170);
    g.lineStyle(3, 0x3a2a5a, 1);
    for (const r of [150, 130, 110]) g.strokeCircle(0, 0, r);
    g.fillStyle(YELLOW, 1);
    g.fillCircle(0, 0, 78);
    g.fillStyle(0xf5b83a, 1);
    g.fillCircle(0, 0, 60);
    g.fillStyle(0x1b1030, 1);
    g.fillCircle(0, 0, 10);
    rec.add(g);
    // Little music notes on the label
    const notes = this.add.text(0, -2, '♪ ♫', { fontFamily: FONT, fontSize: '40px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
    rec.add(notes);
    // the shine stays still while the record turns (like a real shiny record)
    const shine = this.add.graphics();
    for (const [from, to] of [[-2.6, -1.9], [0.55, 1.25]]) {
      shine.lineStyle(6, 0xffffff, 0.35);
      shine.beginPath();
      shine.arc(0, 0, 155, from, to);
      shine.strokePath();
    }
    rec.add(shine);
    root.add(rec);
    rec.setScale(0);
    this.tweens.add({ targets: rec, scale: 1, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: [g, notes], angle: 360, duration: 4000, repeat: -1 });

    const top = this.add
      .text(960, 150, 'YOU UNLOCKED', { fontFamily: FONT, fontSize: '48px', fontStyle: '700', color: '#ffd633' })
      .setOrigin(0.5);
    const w = 900;
    const h = 110;
    const bannerG = this.add.graphics();
    bannerG.fillStyle(PINK, 1);
    bannerG.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bannerG.lineStyle(6, 0xffffff, 1);
    bannerG.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const bannerT = this.add
      .text(0, 3, 'MY SONG WORLD!', { fontFamily: FONT, fontSize: '70px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    const banner = this.add.container(960, 235, [bannerG, bannerT]);
    const about = this.add
      .text(960, 790, "Make your own songs!\nPick a music style, build your stage and choose Chip's instrument.", {
        fontFamily: FONT,
        fontSize: '34px',
        fontStyle: '700',
        color: '#ffffff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5);
    const where = this.add
      .text(960, 880, 'Find it on the title screen: My Songs', {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: '700',
        color: '#b9a8e6',
      })
      .setOrigin(0.5);
    root.add([top, banner, about, where]);
    for (const [o, d] of [[top, 300], [banner, 400], [about, 700], [where, 900]] as const) {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, duration: 350, delay: d });
    }
    banner.setScale(0.3);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, delay: 400, ease: 'Back.easeOut' });

    // "Awesome!" goes on to the new band member
    const bw = 380;
    const bh = 96;
    const btn = this.add.container(960, 985);
    const bg = this.add.graphics();
    bg.fillStyle(YELLOW, 1);
    bg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    bg.lineStyle(5, 0xffffff, 1);
    bg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    const bt = this.add.text(0, 1, 'Awesome!', { fontFamily: FONT, fontSize: '48px', fontStyle: '700', color: NAVY_TEXT }).setOrigin(0.5);
    btn.add([bg, bt]);
    btn.setSize(bw, bh);
    root.add(btn);
    btn.setAlpha(0);
    let ready = false;
    this.tweens.add({
      targets: btn,
      alpha: 1,
      duration: 300,
      delay: 1200,
      onComplete: () => {
        ready = true;
        btn.setInteractive({ useHandCursor: true });
        this.tweens.add({ targets: btn, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
    const go = () => {
      if (!ready) return;
      ready = false;
      this.toNewMember();
    };
    btn.on('pointerdown', go);
    onWindowKey(this, (e) => {
      if (e.key === 'Enter' || e.key === ' ') go();
    });
  }

  private goTo(sceneKey: string, data?: object) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(sceneKey, data));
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
}
