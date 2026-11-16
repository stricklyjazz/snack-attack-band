import Phaser from 'phaser';
import { INSTRUMENT_ART, validCharacter } from './character';
import { characterHeight, makeCharacter, playNote, preloadCharacterArt } from './characterArt';
import { onWindowKey } from './keys';
import { WORLD_ORDER, getSave, updateSave } from './save';
import { earnedLetters, snackimalOf } from './snackimals';
import {
  GENRES,
  genreUnlocked,
  INSTRUMENTS,
  instrumentUnlocked,
  PRIZE_INSTRUMENTS,
  LEVELS,
  LIGHTS,
  defaultSongSetup,
  surpriseStage,
  type Level,
  type SongSetup,
} from './songWorld';

/*
 * Snack Attack Band - MY SONG WORLD setup screen.
 *
 * Left: a live preview of the stage (backdrop, colored light beams, confetti,
 * the player's character playing the instrument, the earned Snackimals as the audience) and
 * "Your song:" pills.
 * Right: 5 tabs: Character (who plays: "Change my character" opens the
 * Character Maker), Genre (24 genres), Level (Easy, Medium, Hard),
 * Stage (backdrop, lights, confetti, "Surprise me!"), Instrument.
 * Every choice is saved right away (save.songSetup), so it's remembered.
 * "Let's play!" (or Enter) plays the song on that stage (LessonScene { custom: true }). "< Back" or Esc goes back.
 *
 * It opens on top of the screen that called it, which waits underneath:
 *   this.scene.launch('SongWorldScene', { from: 'TitleScene' });
 *   this.scene.pause();
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const OFF_FILL = 0x2a1660;
const OFF_EDGE = 0x8a7ac0;
const NAVY_TEXT = '#3c145a';

const PREVIEW = { x: 60, y: 160, w: 840, h: 620 };
const RIGHT = { x: 940, y: 160, w: 920, h: 770 };
const TABS = ['Character', 'Genre', 'Level', 'Stage', 'Instrument'];
const LEVEL_COLORS: Record<Level, number> = { easy: 0x78dc8c, medium: 0xffd633, hard: 0xff8a3d };

type Data = { from?: string };

export default class SongWorldScene extends Phaser.Scene {
  private from = 'TitleScene';
  private setup: SongSetup = defaultSongSetup();
  private tab = 0;
  private root!: Phaser.GameObjects.Container;
  private fit = 1;
  private stage?: Phaser.GameObjects.Container; // the preview (rebuilt when the stage changes)
  private tabBar?: Phaser.GameObjects.Container;
  private page?: Phaser.GameObjects.Container; // the current step's choices
  private summary?: Phaser.GameObjects.Container;
  private confettiTimer?: Phaser.Time.TimerEvent;
  private playTimer?: Phaser.Time.TimerEvent; // the preview character plays on a beat
  private leaving = false;

  constructor() {
    super('SongWorldScene');
  }

  init(data: Data) {
    this.from = data?.from ?? 'TitleScene';
    this.tab = 0;
    this.leaving = false;
  }

  preload() {
    for (const w of WORLD_ORDER) this.load.image(`stage_${w}`, `backgrounds/${w}.png`);
    preloadCharacterArt(this);
    for (const l of earnedLetters(getSave(this)).slice(0, 5)) {
      const s = snackimalOf(l)!;
      this.load.image(`snack_${s.letter}`, `snackimals/${s.file}.png`);
    }
  }

  create() {
    if (!this.textures.exists('confetti')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 16, 9, 3);
      g.generateTexture('confetti', 16, 9);
      g.destroy();
    }
    this.setup = { ...defaultSongSetup(), ...(getSave(this).songSetup ?? {}) };
    document.fonts
      .load('700 48px Poppins')
      .catch(() => undefined)
      .finally(() => this.buildScreen());
  }

  private buildScreen() {
    const W = this.scale.width;
    const H = this.scale.height;
    const bg = this.add.image(W / 2, H / 2, 'stage_disco_club');
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.6);

    this.fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * this.fit) / 2, (H - DESIGN_H * this.fit) / 2);
    this.root.setScale(this.fit);
    const root = this.root;

    this.pillButton(root, 960, 72, 794, 100, 'MY SONG WORLD', PINK, '#ffffff', 64, 6, false);
    const back = this.pillButton(root, 130, 68, 176, 60, '< Back', PANEL, '#ffffff', 30, 4, true);
    back.on('pointerdown', () => this.back());

    // Right panel
    const panel = this.add.graphics();
    panel.fillStyle(PANEL, 0.92);
    panel.fillRoundedRect(RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, 36);
    panel.lineStyle(4, 0xffffff, 1);
    panel.strokeRoundedRect(RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, 36);
    root.add(panel);

    root.add(
      this.add.text(480, 820, 'Your song:', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5),
    );

    const play = this.pillButton(root, 1620, 1005, 440, 96, "Let's play!", YELLOW, NAVY_TEXT, 50, 5, false);
    play.on('pointerdown', () => this.play(play));
    this.tweens.add({ targets: play, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.buildStage();
    this.buildTabs();
    this.buildPage();
    this.buildSummary();

    // Back from the Character Maker: show the new character
    const onResume = () => {
      this.buildStage();
      this.buildPage();
    };
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, onResume));

    onWindowKey(this, (e) => {
      if (e.key === 'Escape') this.back();
      else if (e.key === 'Enter') this.play(play);
      else if (e.key === 'ArrowRight') this.goTab(this.tab + 1);
      else if (e.key === 'ArrowLeft') this.goTab(this.tab - 1);
    });
    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  // ---------- Saving choices ----------

  private change(patch: Partial<SongSetup>) {
    const stageChanged =
      patch.backdrop !== undefined || patch.light !== undefined || patch.confetti !== undefined || patch.instrument !== undefined;
    this.setup = { ...this.setup, ...patch };
    const setup = this.setup;
    updateSave(this, (s) => ({ ...s, songSetup: setup }));
    if (stageChanged) this.buildStage();
    this.buildPage();
    this.buildSummary();
  }

  // ---------- The stage preview ----------

  private buildStage() {
    this.confettiTimer?.remove();
    this.playTimer?.remove();
    this.stage?.destroy();
    const { x, y, w, h } = PREVIEW;
    const c = this.add.container(x, y);
    this.root.addAt(c, 2);
    this.stage = c;

    // Clip everything to the rounded preview box
    const maskShape = this.make.graphics({ x: 0, y: 0 }, false);
    maskShape.fillStyle(0xffffff, 1);
    maskShape.fillRoundedRect(this.root.x + x * this.fit, this.root.y + y * this.fit, w * this.fit, h * this.fit, 28 * this.fit);
    c.setMask(maskShape.createGeometryMask());

    const bg = this.add.image(w / 2, h / 2, `stage_${this.setup.backdrop}`);
    bg.setScale(Math.max(w / bg.width, h / bg.height));
    c.add(bg);
    c.add(this.add.rectangle(w / 2, h / 2, w, h, 0x0a0420, 0.3));

    // Colored light beams, swaying
    const color = LIGHTS[this.setup.light] ?? LIGHTS[0];
    [0.15, 0.38, 0.62, 0.85].forEach((bx, i) => {
      const beam = this.add.graphics({ x: w * bx, y: -10 });
      beam.fillStyle(color, 0.28);
      beam.fillTriangle(-10, 0, 10, 0, (i - 1.5) * 90 + 80, h + 20);
      beam.fillTriangle(-10, 0, (i - 1.5) * 90 + 80, h + 20, (i - 1.5) * 90 - 80, h + 20);
      beam.setBlendMode(Phaser.BlendModes.ADD);
      c.add(beam);
      this.tweens.add({ targets: beam, angle: { from: -6, to: 6 }, duration: 1400 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });

    // Confetti falling inside the preview
    if (this.setup.confetti) {
      const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xb68cff, 0xff8a3d];
      const drop = (startY: number) => {
        if (!this.stage) return;
        const p = this.add.image(Phaser.Math.Between(0, w), startY, 'confetti');
        p.setTint(Phaser.Utils.Array.GetRandom(colors)).setAngle(Phaser.Math.Between(0, 180));
        c.addAt(p, 2 + 4);
        this.tweens.add({
          targets: p,
          y: h + 20,
          x: p.x + Phaser.Math.Between(-60, 60),
          angle: p.angle + Phaser.Math.Between(200, 600),
          duration: Phaser.Math.Between(2500, 4200) * ((h + 20 - startY) / (h + 40)),
          onComplete: () => p.destroy(),
        });
      };
      for (let i = 0; i < 30; i++) drop(Phaser.Math.Between(-20, h - 40));
      this.confettiTimer = this.time.addEvent({ delay: 140, loop: true, callback: () => drop(-20) });
    }

    // The player's character playing the instrument
    const player = makeCharacter(this, validCharacter(getSave(this).character), this.setup.instrument, 200);
    const ps = (h * 0.7) / characterHeight(player);
    player.setScale(ps);
    player.setPosition(w / 2, h * 0.88);
    c.add(player);
    this.tweens.add({ targets: player, y: h * 0.88 - 8, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.playTimer = this.time.addEvent({ delay: 450, loop: true, callback: () => playNote(player) });

    // Snackimal audience (the ones earned so far)
    const fans = earnedLetters(getSave(this)).slice(0, 5);
    fans.forEach((l, i) => {
      const img = this.add.image(w * ((i + 0.5) / Math.max(fans.length, 4)), h - 6, `snack_${l}`).setOrigin(0.5, 1);
      // Same overall size for all: tall narrow ones (kangaroo, sloth) get a bit
      // taller, long wide ones (fox, jaguar) a bit shorter
      const size = Math.sqrt(img.width * img.height);
      img.setScale(Math.min(145 / size, 150 / img.height, 200 / img.width));
      c.add(img);
      this.tweens.add({ targets: img, y: h - 18, duration: 300 + i * 40, yoyo: true, repeat: -1, delay: i * 90, ease: 'Sine.easeOut' });
    });

    // White frame on top
    const frame = this.add.graphics();
    frame.lineStyle(5, 0xffffff, 1);
    frame.strokeRoundedRect(0, 0, w, h, 28);
    c.add(frame);
  }

  // ---------- Tabs and pages ----------

  private buildTabs() {
    this.tabBar?.destroy();
    const bar = this.add.container(0, 0);
    TABS.forEach((t, i) => {
      const on = i === this.tab;
      const b = this.pillButton(bar, 1036 + i * 182, 215, 172, 62, t, on ? YELLOW : OFF_FILL, on ? NAVY_TEXT : '#ffffff', t.length > 8 ? 23 : 27, 3, true, on ? 0xffffff : OFF_EDGE);
      b.on('pointerdown', () => this.goTab(i));
    });
    this.root.add(bar);
    this.tabBar = bar;
  }

  private goTab(i: number) {
    const t = Phaser.Math.Clamp(i, 0, TABS.length - 1);
    if (t === this.tab) return;
    this.tab = t;
    this.buildTabs();
    this.buildPage();
  }

  private buildPage() {
    this.page?.destroy();
    const page = this.add.container(0, 0);
    this.root.add(page);
    this.page = page;
    if (this.tab === 0) this.pageCharacter(page);
    else if (this.tab === 1) this.pageStyle(page);
    else if (this.tab === 2) this.pageLevel(page);
    else if (this.tab === 3) this.pageStage(page);
    else this.pageInstrument(page);
  }

  private heading(page: Phaser.GameObjects.Container, text: string, x = 1400, y = 290, left = false) {
    page.add(
      this.add
        .text(x, y, text, { fontFamily: FONT, fontSize: left ? '32px' : '34px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(left ? 0 : 0.5, 0.5),
    );
  }

  private pageStyle(page: Phaser.GameObjects.Container) {
    this.heading(page, 'Pick your genre!');
    const beaten = getSave(this).bossesBeaten ?? [];
    GENRES.forEach((g, i) => {
      const on = g === this.setup.genre;
      const open = genreUnlocked(g, beaten);
      const x = 1080 + (i % 4) * 213;
      const y = 345 + Math.floor(i / 4) * 80;
      const b = this.pillButton(
        page,
        x,
        y,
        196,
        62,
        g,
        on ? YELLOW : open ? OFF_FILL : 0x1a0e3a,
        on ? NAVY_TEXT : '#ffffff',
        g.length < 9 ? 26 : 22,
        on ? 4 : 2,
        true,
        on ? 0xffffff : OFF_EDGE,
      );
      if (!open) {
        // a prize genre: a little padlock until its boss is beaten
        (b.list[1] as Phaser.GameObjects.Text).setAlpha(0.45);
        const lock = this.add.graphics({ x: 72, y: 0 });
        lock.fillStyle(YELLOW, 1);
        lock.fillRoundedRect(-11, -6, 22, 17, 4);
        lock.lineStyle(4, YELLOW, 1);
        lock.beginPath();
        lock.arc(0, -6, 7, Math.PI, 0, false);
        lock.strokePath();
        b.add(lock);
      }
      b.on('pointerdown', () => {
        if (open) {
          this.change({ genre: g });
          return;
        }
        this.tweens.add({ targets: b, angle: { from: -4, to: 4 }, duration: 60, yoyo: true, repeat: 3, onComplete: () => b.setAngle(0) });
        const hint = this.add
          .text(1400, 895, 'Win Dubstep by beating Brain Freeze in Ice-Cream Disco!', {
            fontFamily: FONT,
            fontSize: '24px',
            fontStyle: '700',
            color: '#ffd633',
          })
          .setOrigin(0.5);
        page.add(hint);
        this.tweens.add({ targets: hint, alpha: 0, delay: 1600, duration: 400, onComplete: () => hint.destroy() });
      });
    });
  }

  private pageLevel(page: Phaser.GameObjects.Container) {
    this.heading(page, 'How tricky should it be?', 1400, 300);
    LEVELS.forEach((lv, i) => {
      const y = 410 + i * 165;
      const on = lv.id === this.setup.level;
      const box = this.add.container(1400, y);
      const g = this.add.graphics();
      g.fillStyle(on ? LEVEL_COLORS[lv.id] : OFF_FILL, 1);
      g.fillRoundedRect(-390, -62, 780, 124, 36);
      g.lineStyle(on ? 5 : 2, 0xffffff, 1);
      g.strokeRoundedRect(-390, -62, 780, 124, 36);
      const name = this.add
        .text(-340, -18, lv.name, { fontFamily: FONT, fontSize: '46px', fontStyle: '700', color: on ? NAVY_TEXT : '#ffffff' })
        .setOrigin(0, 0.5);
      const about = this.add
        .text(-338, 30, lv.about, { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: on ? NAVY_TEXT : '#cfc3f0' })
        .setOrigin(0, 0.5);
      const stars = this.add.graphics();
      for (let s = 0; s <= i; s++) {
        stars.fillStyle(on ? 0x3c145a : YELLOW, 1);
        stars.fillPoints(this.starPoints(320 - s * 48, 0, 20, 9), true);
      }
      box.add([g, name, about, stars]);
      box.setSize(780, 124);
      box.setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => this.change({ level: lv.id }));
      page.add(box);
    });
  }

  private pageStage(page: Phaser.GameObjects.Container) {
    this.heading(page, 'Backdrop', 1010, 290, true);
    WORLD_ORDER.forEach((w, i) => {
      const x = 1010 + (i % 3) * 270;
      const y = 320 + Math.floor(i / 3) * 150;
      const on = w === this.setup.backdrop;
      const thumb = this.add.image(x + 125, y + 67, `stage_${w}`);
      thumb.setScale(Math.max(250 / thumb.width, 135 / thumb.height));
      thumb.setCrop(
        (thumb.width - 250 / thumb.scaleX) / 2,
        (thumb.height - 135 / thumb.scaleY) / 2,
        250 / thumb.scaleX,
        135 / thumb.scaleY,
      );
      const edge = this.add.graphics();
      edge.lineStyle(on ? 7 : 2, on ? YELLOW : 0xffffff, 1);
      edge.strokeRoundedRect(x, y, 250, 135, 18);
      thumb.setInteractive({ useHandCursor: true });
      thumb.on('pointerdown', () => this.change({ backdrop: w }));
      page.add([thumb, edge]);
    });

    this.heading(page, 'Lights', 1010, 650, true);
    LIGHTS.forEach((col, i) => {
      const on = i === this.setup.light;
      const dot = this.add.graphics({ x: 1220 + i * 95, y: 650 });
      dot.fillStyle(col, 1);
      dot.fillCircle(0, 0, 34);
      dot.lineStyle(on ? 7 : 3, on ? YELLOW : 0xffffff, 1);
      dot.strokeCircle(0, 0, 34);
      dot.setInteractive(new Phaser.Geom.Circle(0, 0, 38), Phaser.Geom.Circle.Contains);
      dot.input!.cursor = 'pointer';
      dot.on('pointerdown', () => this.change({ light: i }));
      page.add(dot);
    });

    this.heading(page, 'Confetti', 1010, 745, true);
    const onBtn = this.pillButton(page, 1290, 745, 150, 60, 'On', this.setup.confetti ? YELLOW : OFF_FILL, this.setup.confetti ? NAVY_TEXT : '#ffffff', 30, 3, true);
    onBtn.on('pointerdown', () => this.change({ confetti: true }));
    const offBtn = this.pillButton(page, 1460, 745, 150, 60, 'Off', !this.setup.confetti ? YELLOW : OFF_FILL, !this.setup.confetti ? NAVY_TEXT : '#ffffff', 30, 3, true);
    offBtn.on('pointerdown', () => this.change({ confetti: false }));

    const surprise = this.pillButton(page, 1400, 850, 420, 84, 'Surprise me!', PINK, '#ffffff', 40, 5, true);
    surprise.on('pointerdown', () => {
      this.tweens.add({ targets: surprise, angle: { from: -6, to: 6 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => surprise.setAngle(0) });
      this.change(surpriseStage(this.setup));
    });
  }

  /** Character tab: who plays the song, and a button to change them. */
  private pageCharacter(page: Phaser.GameObjects.Container) {
    const ch = validCharacter(getSave(this).character);
    this.heading(page, ch.name ? `${ch.name} is the star!` : 'You are the star!');
    const card = this.add.graphics();
    card.fillStyle(0xfff4c8, 1);
    card.fillRoundedRect(1250, 330, 300, 420, 30);
    card.lineStyle(7, YELLOW, 1);
    card.strokeRoundedRect(1250, 330, 300, 420, 30);
    page.add(card);
    const fig = makeCharacter(this, ch, null, 200);
    fig.setScale(370 / characterHeight(fig));
    fig.setPosition(1400, 735);
    page.add(fig);
    const edit = this.pillButton(page, 1400, 835, 440, 84, 'Change my character', PINK, '#ffffff', 34, 5, true);
    edit.on('pointerdown', () => {
      if (this.leaving) return;
      this.scene.launch('CharacterMakerScene', { from: 'SongWorldScene' });
      this.scene.pause();
    });
  }

  private pageInstrument(page: Phaser.GameObjects.Container) {
    this.heading(page, 'What do you play?');
    const beaten = getSave(this).bossesBeaten ?? [];
    INSTRUMENTS.forEach((n, i) => {
      const cx = 1085 + (i % 4) * 210;
      const cy = 440 + Math.floor(i / 4) * 250;
      const on = n === this.setup.instrument;
      const open = instrumentUnlocked(n, beaten);
      const box = this.add.container(cx, cy);
      const g = this.add.graphics();
      g.fillStyle(on ? 0xfff4c8 : OFF_FILL, 1);
      g.fillRoundedRect(-97, -100, 194, 200, 30);
      g.lineStyle(on ? 7 : 2, on ? YELLOW : 0xffffff, 1);
      g.strokeRoundedRect(-97, -100, 194, 200, 30);
      const pic = this.add.image(0, -18, `ch_${INSTRUMENT_ART[n].id}`);
      pic.setScale(Math.min(160 / pic.width, 125 / pic.height));
      const label = this.add
        .text(0, 72, n, { fontFamily: FONT, fontSize: n.length > 8 ? '24px' : '28px', fontStyle: '700', color: on ? NAVY_TEXT : '#ffffff' })
        .setOrigin(0.5);
      box.add([g, pic, label]);
      if (!open) {
        // a prize instrument: dark with a padlock until its boss is beaten
        const cover = this.add.graphics();
        cover.fillStyle(0x0a0420, 0.72);
        cover.fillRoundedRect(-97, -100, 194, 200, 30);
        cover.fillStyle(YELLOW, 1);
        cover.fillRoundedRect(-22, -40, 44, 34, 8);
        cover.lineStyle(7, YELLOW, 1);
        cover.beginPath();
        cover.arc(0, -40, 14, Math.PI, 0, false);
        cover.strokePath();
        const hint = this.add
          .text(0, 40, PRIZE_INSTRUMENTS[n] === 'grand_concert_hall' ? 'Win the\nGrand Finale!' : 'Win it in\nCheese Jazz!', { fontFamily: FONT, fontSize: '20px', fontStyle: '700', color: '#ffffff', align: 'center' })
          .setOrigin(0.5);
        box.add([cover, hint]);
      }
      box.setSize(194, 200);
      box.setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => {
        if (open) this.change({ instrument: n });
        else this.cameras.main.shake(120, 0.003);
      });
      page.add(box);
    });
  }

  // ---------- "Your song:" pills ----------

  private buildSummary() {
    this.summary?.destroy();
    const s = this.add.container(0, 0);
    const level = LEVELS.find((l) => l.id === this.setup.level)!;
    const items: [string, number][] = [
      [this.setup.genre, YELLOW],
      [level.name, LEVEL_COLORS[level.id]],
      [this.setup.instrument, 0x7fd8ff],
    ];
    items.forEach(([t, col], i) => this.pillButton(s, 250 + i * 230, 880, 210, 64, t, col, NAVY_TEXT, t.length > 9 ? 26 : 32, 3, false));
    this.root.add(s);
    this.summary = s;
  }

  // ---------- Helpers ----------

  private pillButton(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    fill: number,
    textColor: string,
    size: number,
    border: number,
    hover: boolean,
    borderColor = 0xffffff,
  ) {
    const b = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(fill, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(border, borderColor, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add.text(0, 1, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '700', color: textColor }).setOrigin(0.5);
    b.add([g, t]);
    b.setSize(w, h);
    b.setInteractive({ useHandCursor: true });
    if (hover) {
      b.on('pointerover', () => this.tweens.add({ targets: b, scale: 1.05, duration: 100 }));
      b.on('pointerout', () => this.tweens.add({ targets: b, scale: 1, duration: 100 }));
    }
    parent.add(b);
    return b;
  }

  private starPoints(cx: number, cy: number, outer: number, inner: number) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    return pts;
  }

  // ---------- Leaving ----------

  /** "Let's play!": the song plays on the stage you built. */
  private play(button: Phaser.GameObjects.Container) {
    if (this.leaving) return;
    this.leaving = true;
    this.tweens.add({ targets: button, scale: 0.92, duration: 90, yoyo: true });
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.scene.isPaused(this.from)) this.scene.stop(this.from); // the title waiting underneath
      this.scene.start('LessonScene', { custom: true });
    });
  }

  private back() {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.scene.isPaused(this.from)) {
        this.scene.resume(this.from);
        this.scene.stop();
      } else {
        this.scene.start(this.from);
      }
    });
  }
}
