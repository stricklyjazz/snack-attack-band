import Phaser from 'phaser';
import { onWindowKey } from './keys';
import { getSave } from './save';
import { SNACKIMALS, earnedLetters, nicknameOf, type Snackimal } from './snackimals';

/*
 * Snack Attack Band - MY SNACKIMALS (the collection).
 *
 * All 26 Snackimals, A to Z, in rows of 5 inside a scrolling panel.
 * - Earned: in color with a yellow letter circle. No nickname yet:
 *   "Tap to name me!". Named: a yellow pill with the nickname and a pencil,
 *   and the real name underneath.
 * - Not earned yet: a dark shadow and "???".
 * - "N of 26" counter, yellow scroll bar. Scroll with the mouse wheel,
 *   the arrow keys, or by clicking the scroll bar.
 * - Tap an earned card to name (or rename) it: the naming pop-up opens on top.
 * - "< Back" or Esc goes back.
 *
 * It opens on top of the screen that called it, which waits underneath:
 *   this.scene.launch('SnackimalsScene', { from: 'TitleScene' });
 *   this.scene.pause();
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const CARD_FILL = 0x1d0d45;
const NAVY_TEXT = '#3c145a';

// The scrolling panel
const VIEW = { x: 102, y: 168, w: 1688, h: 890 };
const CARD_W = 296;
const CARD_H = 336;
const COL_X = [288, 624, 960, 1296, 1632]; // middle of each column
const FIRST_TOP = 192; // top of the first row (before scrolling)
const ROW_STEP = 370;
const ROWS = Math.ceil(SNACKIMALS.length / 5);
const MAX_SCROLL = FIRST_TOP + (ROWS - 1) * ROW_STEP + CARD_H + 22 - (VIEW.y + VIEW.h);
const BAR = { x: 1850, top: 200, bottom: 1030 };

type Data = { from?: string };

export default class SnackimalsScene extends Phaser.Scene {
  private from = 'TitleScene';
  private root!: Phaser.GameObjects.Container;
  private fit = 1;
  private content!: Phaser.GameObjects.Container; // all the cards (this moves when scrolling)
  private cards: Phaser.GameObjects.Container[] = [];
  private scroll = 0;
  private thumb!: Phaser.GameObjects.Graphics;
  private counter!: Phaser.GameObjects.Text;
  private leaving = false;

  constructor() {
    super('SnackimalsScene');
  }

  init(data: Data) {
    this.from = data?.from ?? 'TitleScene';
    this.cards = [];
    this.scroll = 0;
    this.leaving = false;
  }

  preload() {
    this.load.image('stage_disco_club', 'backgrounds/disco_club.png');
    for (const s of SNACKIMALS) {
      this.load.image(`snack_${s.letter}`, `snackimals/${s.file}.png`);
      this.load.image(`snack_${s.letter}_shadow`, `snackimals/silhouettes/${s.file}_silhouette.png`);
    }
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
    const bg = this.add.image(W / 2, H / 2, 'stage_disco_club');
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.45);

    this.fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * this.fit) / 2, (H - DESIGN_H * this.fit) / 2);
    this.root.setScale(this.fit);
    const root = this.root;

    // The panel behind the cards
    const panel = this.add.graphics();
    panel.fillStyle(PANEL, 0.7);
    panel.fillRoundedRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 40);
    panel.lineStyle(3, 0x6c5aa6, 0.8);
    panel.strokeRoundedRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h, 40);
    root.add(panel);

    // The cards live in a container that slides up and down, cut off at the panel edges
    this.content = this.add.container(0, 0);
    root.add(this.content);
    const maskShape = this.make.graphics({ x: 0, y: 0 }, false);
    maskShape.fillStyle(0xffffff, 1);
    maskShape.fillRoundedRect(
      root.x + VIEW.x * this.fit,
      root.y + (VIEW.y + 4) * this.fit,
      VIEW.w * this.fit,
      (VIEW.h - 8) * this.fit,
      36 * this.fit,
    );
    this.content.setMask(maskShape.createGeometryMask());
    this.buildCards();

    this.addBanner(root);
    this.addBackButton(root);
    this.addCounter(root);
    this.addScrollBar(root);
    this.updateCounter();

    // Scrolling: mouse wheel, arrow keys, Page Up/Down
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.scrollTo(this.scroll + dy * 1.2, false));
    onWindowKey(this, (e) => {
      if (e.key === 'Escape') this.back();
      else if (e.key === 'ArrowDown') this.scrollTo(this.scroll + ROW_STEP / 2);
      else if (e.key === 'ArrowUp') this.scrollTo(this.scroll - ROW_STEP / 2);
      else if (e.key === 'PageDown') this.scrollTo(this.scroll + ROW_STEP * 2);
      else if (e.key === 'PageUp') this.scrollTo(this.scroll - ROW_STEP * 2);
      else return;
      e.preventDefault();
    });

    // Coming back from naming: show the new name
    const onResume = () => this.refreshCards();
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, onResume));

    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  // ---------- Cards ----------

  private buildCards() {
    const earned = new Set(earnedLetters(getSave(this)));
    SNACKIMALS.forEach((s, i) => {
      const card = this.makeCard(s, earned.has(s.letter), i);
      this.content.add(card);
      this.cards.push(card);
    });
  }

  private refreshCards() {
    for (const c of this.cards) c.destroy();
    this.cards = [];
    this.buildCards();
    this.updateCounter();
  }

  private makeCard(s: Snackimal, earned: boolean, i: number) {
    const x = COL_X[i % 5];
    const top = FIRST_TOP + Math.floor(i / 5) * ROW_STEP;
    const card = this.add.container(x, top + CARD_H / 2);
    const cy = -CARD_H / 2; // card top, inside the card

    const g = this.add.graphics();
    g.fillStyle(CARD_FILL, 0.97);
    g.fillRoundedRect(-CARD_W / 2, cy, CARD_W, CARD_H, 30);
    g.lineStyle(earned ? 5 : 3, earned ? 0xffffff : 0x5a4a90, 1);
    g.strokeRoundedRect(-CARD_W / 2, cy, CARD_W, CARD_H, 30);
    card.add(g);

    // Picture: color if earned, a dark shadow if not
    const img = this.add.image(0, cy + 128, earned ? `snack_${s.letter}` : `snack_${s.letter}_shadow`);
    img.setScale(Math.min(240 / img.width, 150 / img.height));
    if (!earned) img.setTintFill(0x2f1f62);
    card.add(img);

    // Letter circle (top-left)
    const lc = this.add.graphics();
    lc.fillStyle(earned ? YELLOW : 0x35256b, 1);
    lc.fillCircle(-108, cy + 41, 27);
    lc.lineStyle(3, earned ? 0xffffff : 0x8a7ac0, 1);
    lc.strokeCircle(-108, cy + 41, 27);
    const lt = this.add
      .text(-108, cy + 43, s.letter, {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: '700',
        color: earned ? NAVY_TEXT : '#cfc3f0',
      })
      .setOrigin(0.5);
    card.add([lc, lt]);

    if (!earned) {
      card.add(
        this.add
          .text(0, cy + 266, '???', { fontFamily: FONT, fontSize: '36px', fontStyle: '700', color: '#b9a8e6' })
          .setOrigin(0.5),
      );
      card.setSize(CARD_W, CARD_H);
      card.setInteractive({ useHandCursor: false });
      card.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (!this.insideView(p)) return;
        this.tweens.add({ targets: card, angle: { from: -3, to: 3 }, duration: 60, yoyo: true, repeat: 3, onComplete: () => card.setAngle(0) });
      });
      return card;
    }

    const nick = nicknameOf(getSave(this), s.letter);
    if (nick) {
      // Yellow pill: nickname + pencil
      const t = this.add
        .text(-16, cy + 252, nick, { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: NAVY_TEXT })
        .setOrigin(0.5);
      const pw = t.width + 80;
      const pill = this.add.graphics();
      pill.fillStyle(YELLOW, 1);
      pill.fillRoundedRect(-pw / 2, cy + 252 - 27, pw, 54, 27);
      t.setX(-18);
      const pencil = this.pencil(pw / 2 - 30, cy + 252);
      card.add([pill, t, pencil]);
    } else {
      const t = this.add
        .text(0, cy + 252, 'Tap to name me!', { fontFamily: FONT, fontSize: '24px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5);
      const pw = t.width + 40;
      const pill = this.add.graphics();
      pill.fillStyle(0x2a1660, 1);
      pill.fillRoundedRect(-pw / 2, cy + 252 - 26, pw, 52, 26);
      pill.lineStyle(3, 0xffffff, 1);
      pill.strokeRoundedRect(-pw / 2, cy + 252 - 26, pw, 52, 26);
      card.add([pill, t]);
    }
    const realName = this.add
      .text(0, cy + 307, s.name, { fontFamily: FONT, fontSize: '22px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    if (realName.width > CARD_W - 24) realName.setScale((CARD_W - 24) / realName.width); // long names shrink
    card.add(realName);

    card.setSize(CARD_W, CARD_H);
    card.setInteractive({ useHandCursor: true });
    card.on('pointerover', () => this.tweens.add({ targets: card, scale: 1.04, duration: 100 }));
    card.on('pointerout', () => this.tweens.add({ targets: card, scale: 1, duration: 100 }));
    card.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.insideView(p) || this.leaving) return;
      this.scene.launch('SnackimalPopupScene', { letters: [s.letter], from: 'SnackimalsScene', rename: true });
      this.scene.pause();
    });
    return card;
  }

  /** A little pencil drawn with shapes. */
  private pencil(x: number, y: number) {
    const g = this.add.graphics({ x, y });
    g.fillStyle(0x3c145a, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(-9, 13),
        new Phaser.Math.Vector2(-13, 13),
        new Phaser.Math.Vector2(-13, 9),
        new Phaser.Math.Vector2(7, -11),
        new Phaser.Math.Vector2(11, -7),
      ],
      true,
    );
    g.fillStyle(0x3c145a, 1);
    g.fillRect(8, -16, 6, 6);
    g.setAngle(0);
    return g;
  }

  /** Only cards inside the visible panel can be tapped. */
  private insideView(p: Phaser.Input.Pointer) {
    const y = (p.y - this.root.y) / this.fit;
    return y > VIEW.y && y < VIEW.y + VIEW.h;
  }

  // ---------- Scrolling ----------

  private scrollTo(target: number, smooth = true) {
    this.scroll = Phaser.Math.Clamp(target, 0, Math.max(0, MAX_SCROLL));
    this.tweens.killTweensOf(this.content);
    if (smooth) this.tweens.add({ targets: this.content, y: -this.scroll, duration: 220, ease: 'Quad.easeOut' });
    else this.content.setY(-this.scroll);
    this.drawThumb();
  }

  private addScrollBar(root: Phaser.GameObjects.Container) {
    const track = this.add.graphics();
    track.fillStyle(0xffffff, 0.9);
    track.fillRoundedRect(BAR.x - 6, BAR.top, 12, BAR.bottom - BAR.top, 6);
    root.add(track);
    this.thumb = this.add.graphics();
    root.add(this.thumb);
    this.drawThumb();

    // Click (or drag) on the bar to jump there
    const hit = this.add.zone(BAR.x, (BAR.top + BAR.bottom) / 2, 60, BAR.bottom - BAR.top).setInteractive({ useHandCursor: true });
    root.add(hit);
    const jump = (p: Phaser.Input.Pointer) => {
      const y = (p.y - this.root.y) / this.fit;
      const f = Phaser.Math.Clamp((y - BAR.top) / (BAR.bottom - BAR.top), 0, 1);
      this.scrollTo(f * MAX_SCROLL, false);
    };
    hit.on('pointerdown', jump);
    hit.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.isDown) jump(p);
    });
  }

  private drawThumb() {
    const len = BAR.bottom - BAR.top;
    const thumbLen = Math.max(80, (len * VIEW.h) / (VIEW.h + MAX_SCROLL));
    const y = BAR.top + (len - thumbLen) * (MAX_SCROLL > 0 ? this.scroll / MAX_SCROLL : 0);
    const g = this.thumb;
    g.clear();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(BAR.x - 8, y, 16, thumbLen, 8);
  }

  // ---------- Top pieces ----------

  private addBanner(root: Phaser.GameObjects.Container) {
    const w = 794;
    const h = 100;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(960 - w / 2, 83 - h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(960 - w / 2, 83 - h / 2, w, h, h / 2);
    const t = this.add
      .text(960, 86, 'MY SNACKIMALS', { fontFamily: FONT, fontSize: '64px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    root.add([g, t]);
  }

  private addCounter(root: Phaser.GameObjects.Container) {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(1642, 38, 236, 60, 30);
    g.lineStyle(4, 0xffffff, 1);
    g.strokeRoundedRect(1642, 38, 236, 60, 30);
    this.counter = this.add
      .text(1760, 69, '', { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: '#ffd633' })
      .setOrigin(0.5);
    root.add([g, this.counter]);
  }

  private updateCounter() {
    this.counter.setText(`${new Set(earnedLetters(getSave(this))).size} of ${SNACKIMALS.length}`);
  }

  private addBackButton(root: Phaser.GameObjects.Container) {
    const w = 176;
    const h = 60;
    const btn = this.add.container(130, 68);
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(4, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 1, '< Back', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => this.tweens.add({ targets: btn, scale: 1.06, duration: 100 }));
    btn.on('pointerout', () => this.tweens.add({ targets: btn, scale: 1, duration: 100 }));
    btn.on('pointerdown', () => this.back());
    root.add(btn);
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
