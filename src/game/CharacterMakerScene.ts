import Phaser from 'phaser';
import {
  BODIES,
  CHARACTER_NAME_MAX,
  FLAVORS,
  HATS,
  HEADS,
  SWATCHES,
  partUnlocked,
  randomCharacter,
  validCharacter,
  type Character,
  type PartColors,
} from './character';
import { characterHeight, makeCharacter, preloadCharacterArt } from './characterArt';
import { onWindowKey } from './keys';
import { getSave, updateSave } from './save';
import { cleanName } from './snackimals';

/*
 * Snack Attack Band - MAKE YOUR CHARACTER.
 *
 * Left: the character on a stage under a spotlight, its name under it.
 * Right: tabs Head / Outfit / Colors / Hat / Name.
 *  - Colors: a row of color dots for each part (Shirt, Pants, Shoes, Hat) and
 *    a Flavor row for the donut and ice cream heads. White and black parts
 *    of the art keep their color.
 *  - Name: type it on the real keyboard (letters and spaces, up to 10).
 * "Surprise me!" makes a random character (the name stays). "Done!" saves.
 * Every change is saved right away (save.character).
 *
 * It opens on top of the screen that called it, which waits underneath:
 *   this.scene.launch('CharacterMakerScene', { from: 'SongWorldScene' });
 *   this.scene.pause();
 */

/** World names for the locked prize cards. */
const PRIZE_WORLD_NAMES: Record<string, string> = { pizza_rock: 'Pizza Rock', fruit_reggae: 'Fruit Reggae' };
const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const OFF_FILL = 0x2a1660;
const OFF_EDGE = 0x8a7ac0;
const CREAM = 0xfff4c8;
const NAVY_TEXT = '#3c145a';

const PREVIEW = { x: 60, y: 150, w: 840, h: 700 };
const TABS = ['Head', 'Outfit', 'Colors', 'Hat', 'Name'];

type Data = { from?: string };

export default class CharacterMakerScene extends Phaser.Scene {
  private from = 'SongWorldScene';
  private ch!: Character;
  private tab = 0;
  private root!: Phaser.GameObjects.Container;
  private fit = 1;
  private figure?: Phaser.GameObjects.Container;
  private tabBar?: Phaser.GameObjects.Container;
  private page?: Phaser.GameObjects.Container;
  private nameText!: Phaser.GameObjects.Text;
  private namePill!: Phaser.GameObjects.Graphics;
  private cursorOn = true;
  private leaving = false;

  constructor() {
    super('CharacterMakerScene');
  }

  init(data: Data) {
    this.from = data?.from ?? 'SongWorldScene';
    this.tab = 0;
    this.leaving = false;
  }

  preload() {
    this.load.image('stage_disco_club', 'backgrounds/disco_club.png');
    preloadCharacterArt(this);
  }

  create() {
    this.ch = validCharacter(getSave(this).character);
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

    this.pill(root, 960, 72, 860, 100, 'MAKE YOUR CHARACTER', PINK, '#ffffff', 60, 6, false);
    const back = this.pill(root, 130, 68, 176, 60, '< Back', PANEL, '#ffffff', 30, 4, true);
    back.on('pointerdown', () => this.done());

    // Stage box with a spotlight
    const { x, y, w, h } = PREVIEW;
    const stage = this.add.image(x + w / 2, y + h / 2, 'stage_disco_club');
    stage.setScale(Math.max(w / stage.width, h / stage.height));
    const maskShape = this.make.graphics({ x: 0, y: 0 }, false);
    maskShape.fillStyle(0xffffff, 1);
    maskShape.fillRoundedRect(root.x + x * this.fit, root.y + y * this.fit, w * this.fit, h * this.fit, 28 * this.fit);
    stage.setMask(maskShape.createGeometryMask());
    const glow = this.add.graphics();
    glow.fillStyle(0x0a0420, 0.4);
    glow.fillRoundedRect(x, y, w, h, 28);
    for (let r = 330; r > 60; r -= 18) {
      glow.fillStyle(0xfff0c8, 0.035);
      glow.fillEllipse(x + w / 2, y + h / 2 + 10, r * 2, r * 2.2);
    }
    const frame = this.add.graphics();
    frame.lineStyle(5, 0xffffff, 1);
    frame.strokeRoundedRect(x, y, w, h, 28);
    root.add([stage, glow, frame]);

    // Name pill under the stage
    this.namePill = this.add.graphics();
    this.nameText = this.add
      .text(480, 915, '', { fontFamily: FONT, fontSize: '40px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    const hint = this.add
      .text(480, 975, "Your character's name", { fontFamily: FONT, fontSize: '24px', fontStyle: '700', color: '#b9a8e6' })
      .setOrigin(0.5);
    root.add([this.namePill, this.nameText, hint]);
    const nameHit = this.add.zone(480, 915, 440, 80).setInteractive({ useHandCursor: true });
    nameHit.on('pointerdown', () => this.goTab(4));
    root.add(nameHit);

    // Right panel
    const panel = this.add.graphics();
    panel.fillStyle(PANEL, 0.92);
    panel.fillRoundedRect(940, 150, 920, 770, 36);
    panel.lineStyle(4, 0xffffff, 1);
    panel.strokeRoundedRect(940, 150, 920, 770, 36);
    root.add(panel);

    const surprise = this.pill(root, 1180, 1005, 380, 90, 'Surprise me!', PINK, '#ffffff', 40, 5, true);
    surprise.on('pointerdown', () => {
      this.tweens.add({ targets: surprise, angle: { from: -6, to: 6 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => surprise.setAngle(0) });
      this.change(randomCharacter(this.ch.name, Math.random, this.beaten()));
    });
    const done = this.pill(root, 1640, 1005, 400, 96, 'Done!', YELLOW, NAVY_TEXT, 50, 5, false);
    done.on('pointerdown', () => this.done());
    this.tweens.add({ targets: done, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.buildFigure();
    this.buildTabs();
    this.buildPage();
    this.showName();

    // Typing the name (Name tab), arrows switch tabs, Esc/Enter finish
    onWindowKey(this, (e) => this.onKey(e));
    this.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => {
        this.cursorOn = !this.cursorOn;
        if (this.tab === 4) this.showName();
      },
    });
    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  // ---------- Changes ----------

  private change(next: Character) {
    this.ch = validCharacter(next);
    const ch = this.ch;
    updateSave(this, (s) => ({ ...s, character: ch }));
    this.buildFigure();
    this.buildPage();
    this.showName();
  }

  private setColor(part: keyof PartColors, index: number) {
    this.change({ ...this.ch, colors: { ...this.ch.colors, [part]: index } });
  }

  // ---------- The character on stage ----------

  private buildFigure() {
    this.figure?.destroy();
    const fig = makeCharacter(this, this.ch, null, 330);
    const tall = characterHeight(fig);
    if (tall > 620) fig.setScale(620 / tall);
    fig.setPosition(PREVIEW.x + PREVIEW.w / 2, PREVIEW.y + PREVIEW.h - 30);
    this.root.addAt(fig, 6);
    this.figure = fig;
    const s = fig.scale;
    this.tweens.add({ targets: fig, scaleY: s * 1.02, scaleX: s * 0.99, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------- Tabs ----------

  private buildTabs() {
    this.tabBar?.destroy();
    const bar = this.add.container(0, 0);
    TABS.forEach((t, i) => {
      const on = i === this.tab;
      const b = this.pill(bar, 1036 + i * 182, 205, 170, 60, t, on ? YELLOW : OFF_FILL, on ? NAVY_TEXT : '#ffffff', 28, 3, true, on ? 0xffffff : OFF_EDGE);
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
    this.showName();
  }

  private buildPage() {
    this.page?.destroy();
    const page = this.add.container(0, 0);
    this.root.add(page);
    this.page = page;
    if (this.tab === 0) this.pageHeads(page);
    else if (this.tab === 1) this.pageBodies(page);
    else if (this.tab === 2) this.pageColors(page);
    else if (this.tab === 3) this.pageHats(page);
    else this.pageName(page);
  }

  private heading(page: Phaser.GameObjects.Container, text: string, y = 282) {
    page.add(this.add.text(1400, y, text, { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5));
  }

  /** A card with a picture in it (cream + yellow edge when chosen). */
  private card(page: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, on: boolean, fill: (box: Phaser.GameObjects.Container) => void, pick: () => void) {
    const box = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(on ? CREAM : OFF_FILL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
    g.lineStyle(on ? 7 : 2, on ? YELLOW : 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 30);
    box.add(g);
    fill(box);
    box.setSize(w, h);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerover', () => this.tweens.add({ targets: box, scale: 1.04, duration: 100 }));
    box.on('pointerout', () => this.tweens.add({ targets: box, scale: 1, duration: 100 }));
    box.on('pointerdown', pick);
    page.add(box);
  }

  private picture(box: Phaser.GameObjects.Container, key: string, maxW: number, maxH: number) {
    const img = this.add.image(0, 0, key);
    img.setScale(Math.min(maxW / img.width, maxH / img.height));
    box.add(img);
  }

  private pageHeads(page: Phaser.GameObjects.Container) {
    this.heading(page, 'Pick a snack head!');
    HEADS.forEach((hd, i) => {
      this.card(page, 1100 + (i % 3) * 300, 440 + Math.floor(i / 3) * 270, 260, 230, hd.id === this.ch.head, (box) => this.picture(box, `ch_${hd.id}`, 200, 190), () =>
        this.change({ ...this.ch, head: hd.id, colors: { ...this.ch.colors, flavor: undefined } }),
      );
    });
  }

  private pageBodies(page: Phaser.GameObjects.Container) {
    this.heading(page, 'Pick an outfit!');
    BODIES.forEach((b, i) => {
      const open = partUnlocked(b, this.beaten());
      this.card(
        page,
        1044 + i * 178,
        530,
        168,
        420,
        b.id === this.ch.body,
        (box) => {
          this.picture(box, `ch_${b.id}`, 140, 370);
          if (!open) this.lockOverlay(box, 168, 420, b.unlock);
        },
        () => (open ? this.change({ ...this.ch, body: b.id }) : this.shakeLocked()),
      );
    });
  }

  private pageHats(page: Phaser.GameObjects.Container) {
    this.heading(page, 'Pick a hat!');
    const list: (string | null)[] = [null, ...HATS.map((h) => h.id)];
    list.forEach((id, i) => {
      const part = HATS.find((h) => h.id === id);
      const open = !part || partUnlocked(part, this.beaten());
      this.card(
        page,
        1044 + (i % 5) * 178,
        420 + Math.floor(i / 5) * 245,
        168,
        215,
        id === this.ch.hat,
        (box) => {
          if (id) this.picture(box, `ch_${id}`, 140, 160);
          else box.add(this.add.text(0, 0, 'No hat', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' }).setOrigin(0.5));
          if (!open) this.lockOverlay(box, 168, 215, part?.unlock);
        },
        () => (open ? this.change({ ...this.ch, hat: id }) : this.shakeLocked()),
      );
    });
  }

  /** Worlds whose boss is beaten (prize parts unlock there). */
  private beaten() {
    return getSave(this).bossesBeaten ?? [];
  }

  /** A dark cover with a lock: "Win it in Pizza Rock!" (or the prize's own world) */
  private lockOverlay(box: Phaser.GameObjects.Container, w: number, h: number, world?: string) {
    const place = PRIZE_WORLD_NAMES[world ?? ''] ?? 'a boss fight';
    const g = this.add.graphics();
    g.fillStyle(0x0a0420, 0.72);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
    // padlock
    g.fillStyle(0xffd633, 1);
    g.fillRoundedRect(-24, -22, 48, 38, 8);
    g.lineStyle(8, 0xffd633, 1);
    g.beginPath();
    g.arc(0, -22, 16, Math.PI, 0, false);
    g.strokePath();
    const t = this.add
      .text(0, h / 2 - 42, `Win it in\n${place}!`, { fontFamily: FONT, fontSize: '22px', fontStyle: '700', color: '#ffffff', align: 'center' })
      .setOrigin(0.5);
    box.add([g, t]);
  }

  private shakeLocked() {
    this.cameras.main.shake(120, 0.003);
  }

  /** One row of color dots for each part that can change color. */
  private pageColors(page: Phaser.GameObjects.Container) {
    const rows: { label: string; part: keyof PartColors; swatches: typeof SWATCHES }[] = [
      { label: 'Shirt', part: 'shirt', swatches: SWATCHES },
      { label: 'Pants', part: 'pants', swatches: SWATCHES },
      { label: 'Shoes', part: 'shoes', swatches: SWATCHES },
    ];
    if (this.ch.hat) rows.push({ label: 'Hat', part: 'hat', swatches: SWATCHES });
    const flavors = FLAVORS[this.ch.head];
    if (flavors) rows.push({ label: 'Flavor', part: 'flavor', swatches: flavors });

    const top = 290;
    const step = Math.min(118, 560 / rows.length);
    rows.forEach((row, r) => {
      const y = top + r * step + 20;
      const chosen = this.ch.colors[row.part];
      const label = row.part === 'flavor' && chosen !== undefined ? `Flavor: ${row.swatches[chosen].name}` : row.label;
      page.add(
        this.add
          .text(985, y - 38, label, { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#ffffff' })
          .setOrigin(0, 0.5),
      );
      row.swatches.forEach((sw, i) => {
        const on = chosen === i;
        const dot = this.add.graphics({ x: 1012 + i * 84, y: y + 8 });
        dot.fillStyle(sw.show, 1);
        dot.fillCircle(0, 0, 30);
        dot.lineStyle(on ? 7 : 3, on ? YELLOW : 0xffffff, 1);
        dot.strokeCircle(0, 0, 30);
        dot.setInteractive(new Phaser.Geom.Circle(0, 0, 34), Phaser.Geom.Circle.Contains);
        dot.input!.cursor = 'pointer';
        dot.on('pointerdown', () => this.setColor(row.part, i));
        page.add(dot);
      });
    });
    page.add(
      this.add
        .text(1400, 890, 'White and black parts keep their color.', { fontFamily: FONT, fontSize: '22px', fontStyle: '700', color: '#b9a8e6' })
        .setOrigin(0.5),
    );
  }

  private pageName(page: Phaser.GameObjects.Container) {
    this.heading(page, 'What is your name?', 330);
    page.add(
      this.add
        .text(1400, 420, 'Type it on the keyboard!', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffd633' })
        .setOrigin(0.5),
    );
    page.add(
      this.add
        .text(1400, 480, `Letters and spaces, up to ${CHARACTER_NAME_MAX}. Backspace fixes mistakes.`, {
          fontFamily: FONT,
          fontSize: '24px',
          fontStyle: '700',
          color: '#b9a8e6',
        })
        .setOrigin(0.5),
    );
    const clear = this.pill(page, 1400, 640, 300, 72, 'Clear name', OFF_FILL, '#ffffff', 30, 3, true, OFF_EDGE);
    clear.on('pointerdown', () => this.change({ ...this.ch, name: '' }));
  }

  // ---------- Name ----------

  private showName() {
    const typing = this.tab === 4;
    let text = this.ch.name;
    let color = NAVY_TEXT;
    if (typing) text = this.ch.name + (this.cursorOn ? '|' : ' ');
    if (!this.ch.name && !typing) {
      text = 'Tap to name me!';
      color = '#9b8bc4';
    }
    this.nameText.setText(text).setColor(color);
    const w = Math.max(360, this.nameText.width + 70);
    const g = this.namePill;
    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(480 - w / 2, 915 - 37, w, 74, 37);
    g.lineStyle(typing ? 6 : 5, typing ? PINK : YELLOW, 1);
    g.strokeRoundedRect(480 - w / 2, 915 - 37, w, 74, 37);
  }

  private onKey(e: KeyboardEvent) {
    if (this.leaving || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape' || e.key === 'Enter') return this.done();
    if (this.tab !== 4) {
      if (e.key === 'ArrowRight') this.goTab(this.tab + 1);
      else if (e.key === 'ArrowLeft') this.goTab(this.tab - 1);
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      this.change({ ...this.ch, name: this.ch.name.slice(0, -1) });
    } else if (/^[a-zA-Z ]$/.test(e.key)) {
      e.preventDefault();
      if (this.ch.name.length >= CHARACTER_NAME_MAX) {
        this.tweens.add({ targets: this.nameText, x: 488, duration: 40, yoyo: true, repeat: 2 });
        return;
      }
      // keep a space at the end while typing (validCharacter would trim it)
      const typed = cleanName(this.ch.name + e.key);
      this.ch = { ...this.ch, name: typed };
      const ch = { ...this.ch, name: typed.trim() };
      updateSave(this, (s) => ({ ...s, character: ch }));
      this.cursorOn = true;
      this.showName();
    }
  }

  // ---------- Helpers ----------

  private pill(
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

  private done() {
    if (this.leaving) return;
    this.leaving = true;
    const ch = { ...this.ch, name: this.ch.name.trim() };
    updateSave(this, (s) => ({ ...s, character: ch }));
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
