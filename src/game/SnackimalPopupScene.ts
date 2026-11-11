import Phaser from 'phaser';
import { NAME_MAX, cleanName, nicknameOf, setNickname, snackimalOf, type Snackimal } from './snackimals';
import { getSave, updateSave } from './save';

/*
 * Snack Attack Band - "NEW SNACKIMAL!" pop-up.
 *
 * Opens on top of Song complete when a lesson is finished, one Snackimal at a
 * time (Lesson 1 gives F, then J).
 * - Pink banner, a spiky yellow badge with the Snackimal wiggling inside,
 *   twinkling sparkles, the pink letter badge, and the name pill.
 * - "Name me!" (or Enter): the name pill turns into a typing box. Type with
 *   the real keyboard (letters and spaces, up to 10), Backspace fixes,
 *   Enter or "Done" saves, Esc or "Cancel" goes back.
 * - "Later" (or Esc): skip naming (it can be named later in My Snackimals).
 * After the last one, the screen underneath carries on.
 * Rename mode ({ rename: true }, from My Snackimals): the banner says
 * "NAME YOUR SNACKIMAL!", the typing box is open right away, and Done or
 * Cancel goes straight back.
 *
 * Start it with:
 *   this.scene.launch('SnackimalPopupScene', { letters: ['F', 'J'], from: 'SongCompleteScene', world: 'disco_club' });
 *   this.scene.pause();
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY = 0x2c105a;
const NAVY_TEXT = '#3c145a';

const BADGE = { x: 960, y: 492 };

type Data = { letters?: string[]; from?: string; world?: string; rename?: boolean };

export default class SnackimalPopupScene extends Phaser.Scene {
  private letters: string[] = [];
  private index = 0;
  private from = 'SongCompleteScene';
  private world = 'disco_club';
  private root!: Phaser.GameObjects.Container;
  private card?: Phaser.GameObjects.Container; // everything that changes per Snackimal
  private naming = false;
  private typed = '';
  private nameText!: Phaser.GameObjects.Text;
  private namePill!: Phaser.GameObjects.Graphics;
  private mainBtn!: { box: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text };
  private sideBtn!: { box: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text };
  private cursorOn = true;
  private busy = false;
  private rename = false;

  constructor() {
    super('SnackimalPopupScene');
  }

  init(data: Data) {
    this.letters = (data?.letters ?? ['F']).filter((l) => snackimalOf(l));
    if (this.letters.length === 0) this.letters = ['F'];
    this.from = data?.from ?? 'SongCompleteScene';
    this.world = data?.world ?? 'disco_club';
    this.index = 0;
    this.naming = false;
    this.typed = '';
    this.busy = false;
    this.rename = data?.rename === true;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    for (const l of this.letters) {
      const s = snackimalOf(l)!;
      this.load.image(`snack_${s.letter}`, `snackimals/${s.file}.png`);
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
    const bg = this.add.image(W / 2, H / 2, `stage_${this.world}`);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.45);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);

    this.addBanner();
    this.addSparkles();
    this.addButtons();

    // Listen to the keyboard straight from the browser window (most reliable
    // for typing a name), and stop listening when this pop-up closes.
    const onWindowKey = (e: KeyboardEvent) => {
      if (!this.scene.isActive()) return;
      if (this.naming && (e.key === ' ' || e.key === 'Backspace')) e.preventDefault();
      this.onKey(e);
    };
    window.addEventListener('keydown', onWindowKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', onWindowKey));
    this.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => {
        this.cursorOn = !this.cursorOn;
        if (this.naming) this.showName();
      },
    });
    this.cameras.main.fadeIn(250, 0, 0, 0);
    this.showSnackimal();
  }

  // ---------- Fixed pieces ----------

  private addBanner() {
    const w = 876;
    const h = 100;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 3, this.rename ? 'NAME YOUR SNACKIMAL!' : 'NEW SNACKIMAL!', { fontFamily: FONT, fontSize: this.rename ? '56px' : '64px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    const banner = this.add.container(960, 72, [g, t]);
    this.root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 400, ease: 'Back.easeOut' });
  }

  private addSparkles() {
    const spots = [
      [570, 310, 16],
      [488, 500, 12],
      [510, 622, 14],
      [705, 750, 20],
      [922, 182, 12],
      [1158, 214, 15],
      [1432, 438, 16],
      [1378, 555, 9],
      [1357, 628, 16],
      [1322, 752, 11],
      [1060, 792, 22],
    ];
    spots.forEach(([x, y, s], i) => {
      const g = this.add.graphics({ x, y });
      g.fillStyle(i % 3 === 0 ? 0xfff1a8 : 0xffffff, 1);
      g.fillPoints(
        [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
          const r = k % 2 === 0 ? s : s * 0.25;
          const a = -Math.PI / 2 + (k * Math.PI) / 4;
          return new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r);
        }),
        true,
      );
      this.root.add(g);
      this.tweens.add({ targets: g, alpha: 0.2, scale: 0.5, duration: 700, delay: i * 130, yoyo: true, repeat: -1 });
    });
  }

  private addButtons() {
    this.mainBtn = this.makeButton(890, 983, 396, 92, 'Name me!', true, 52);
    this.mainBtn.box.on('pointerdown', () => this.pressMain());
    this.sideBtn = this.makeButton(1230, 985, 196, 68, 'Later', false, 32);
    this.sideBtn.box.on('pointerdown', () => this.pressSide());
    this.tweens.add({ targets: this.mainBtn.box, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private makeButton(x: number, y: number, w: number, h: number, text: string, yellow: boolean, size: number) {
    const box = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(yellow ? YELLOW : PANEL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(yellow ? 5 : 4, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const label = this.add
      .text(0, 1, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '700', color: yellow ? NAVY_TEXT : '#ffffff' })
      .setOrigin(0.5);
    box.add([g, label]);
    box.setSize(w, h);
    box.setInteractive({ useHandCursor: true });
    if (!yellow) {
      box.on('pointerover', () => this.tweens.add({ targets: box, scale: 1.06, duration: 100 }));
      box.on('pointerout', () => this.tweens.add({ targets: box, scale: 1, duration: 100 }));
    }
    this.root.add(box);
    return { box, label };
  }

  // ---------- One Snackimal ----------

  private get current(): Snackimal {
    return snackimalOf(this.letters[this.index])!;
  }

  private showSnackimal() {
    this.card?.destroy();
    const s = this.current;
    const card = this.add.container(0, 0);
    this.root.addAt(card, 1); // above the banner's background layer, below buttons

    // Spiky badge (slowly turning)
    const spikes = this.add.graphics({ x: BADGE.x, y: BADGE.y });
    spikes.fillStyle(NAVY, 1);
    spikes.fillPoints(this.spikyPoints(352, 300, 24), true);
    spikes.fillStyle(YELLOW, 1);
    spikes.fillPoints(this.spikyPoints(344, 293, 24), true);
    spikes.fillStyle(0xf5b83a, 1);
    spikes.fillPoints(this.spikyPoints(318, 272, 24), true);
    spikes.fillStyle(0xfff4c8, 1);
    spikes.fillPoints(this.spikyPoints(305, 262, 24), true);
    card.add(spikes);
    this.tweens.add({ targets: spikes, angle: 360, duration: 40000, repeat: -1 });

    // The Snackimal, wiggling
    const img = this.add.image(BADGE.x, BADGE.y + 10, `snack_${s.letter}`);
    const scale = Math.min(450 / img.width, 300 / img.height);
    img.setScale(0);
    card.add(img);
    this.tweens.add({
      targets: img,
      scale,
      duration: 450,
      ease: 'Back.easeOut',
      delay: 150,
      onComplete: () => this.tweens.add({ targets: img, angle: { from: -4, to: 4 }, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }),
    });

    // Pink letter badge
    const lb = this.add.container(660, 250);
    const lg = this.add.graphics();
    lg.fillStyle(PINK, 1);
    lg.fillCircle(0, 0, 46);
    lg.lineStyle(5, 0xffffff, 1);
    lg.strokeCircle(0, 0, 46);
    const lt = this.add
      .text(0, 3, s.letter, { fontFamily: FONT, fontSize: '54px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    lb.add([lg, lt]);
    card.add(lb);
    lb.setScale(0);
    this.tweens.add({ targets: lb, scale: 1, duration: 300, delay: 450, ease: 'Back.easeOut' });

    // Name pill (shows the real name, or the nickname if it has one)
    this.namePill = this.add.graphics();
    this.nameText = this.add
      .text(960, 869, '', { fontFamily: FONT, fontSize: '46px', fontStyle: '700', color: NAVY_TEXT })
      .setOrigin(0.5);
    card.add([this.namePill, this.nameText]);
    this.card = card;

    // Rename mode opens the typing box right away
    this.naming = this.rename;
    this.typed = nicknameOf(getSave(this), s.letter) ?? '';
    this.setButtons();
    this.showName();

    card.setAlpha(0);
    this.tweens.add({ targets: card, alpha: 1, duration: 250 });
  }

  /** Draw the name pill: the name, or the typing box with a blinking cursor. */
  private showName() {
    const s = this.current;
    const nick = nicknameOf(getSave(this), s.letter);
    let text: string;
    let color = NAVY_TEXT;
    if (this.naming && this.typed) {
      text = this.typed + (this.cursorOn ? '|' : ' ');
    } else if (this.naming) {
      text = 'Type a name!'; // gray placeholder until the first letter
      color = '#9b8bc4';
    } else {
      text = nick ?? s.name;
    }
    this.nameText.setText(text).setColor(color);

    const w = Math.max(this.naming ? 420 : 300, this.nameText.width + 70);
    const h = 74;
    const g = this.namePill;
    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(960 - w / 2, 869 - h / 2, w, h, h / 2);
    g.lineStyle(this.naming ? 6 : 5, this.naming ? PINK : YELLOW, 1);
    g.strokeRoundedRect(960 - w / 2, 869 - h / 2, w, h, h / 2);
  }

  private setButtons() {
    if (this.naming) {
      this.mainBtn.label.setText('Done');
      this.sideBtn.label.setText('Cancel');
    } else {
      const named = !!nicknameOf(getSave(this), this.current.letter);
      this.mainBtn.label.setText(named ? 'Rename' : 'Name me!');
      this.sideBtn.label.setText(this.index < this.letters.length - 1 ? 'Next' : named ? 'Done' : 'Later');
    }
  }

  // ---------- Buttons and keys ----------

  private pressMain() {
    if (this.busy) return;
    if (!this.naming) {
      this.naming = true;
      this.typed = nicknameOf(getSave(this), this.current.letter) ?? '';
      this.setButtons();
      this.showName();
      return;
    }
    // Done: save the name (an empty name just goes back)
    const name = this.typed.trim();
    this.naming = false;
    if (name) {
      updateSave(this, (s) => setNickname(s, this.current.letter, name));
      this.cheerName();
    }
    this.setButtons();
    this.showName();
    if (this.rename) {
      this.busy = true; // no more clicks while it closes
      this.time.delayedCall(name ? 600 : 0, () => this.next());
    }
  }

  private pressSide() {
    if (this.busy) return;
    if (this.naming) {
      // Cancel typing (in rename mode, that closes the pop-up)
      if (this.rename) return this.next();
      this.naming = false;
      this.setButtons();
      this.showName();
      return;
    }
    this.next();
  }

  private onKey(e: KeyboardEvent) {
    if (this.busy || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!this.naming) {
      if (e.key === 'Enter') this.pressMain();
      else if (e.key === 'Escape') this.pressSide();
      return;
    }
    if (e.key === 'Enter') return this.pressMain();
    if (e.key === 'Escape') return this.pressSide();
    if (e.key === 'Backspace') {
      this.typed = this.typed.slice(0, -1);
    } else if (/^[a-zA-Z ]$/.test(e.key)) {
      if (this.typed.length >= NAME_MAX) {
        this.tweens.add({ targets: this.nameText, x: 968, duration: 40, yoyo: true, repeat: 2 }); // full
        return;
      }
      this.typed = cleanName(this.typed + e.key);
    } else {
      return;
    }
    this.cursorOn = true;
    this.showName();
  }

  /** A happy little bounce of the name pill after naming. */
  private cheerName() {
    this.tweens.add({ targets: [this.nameText], scale: 1.25, duration: 140, yoyo: true, ease: 'Back.easeOut' });
  }

  /** Next Snackimal, or back to the screen underneath. */
  private next() {
    if (this.index < this.letters.length - 1) {
      this.index++;
      this.showSnackimal();
      return;
    }
    this.busy = true;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.scene.isPaused(this.from)) {
        this.scene.resume(this.from);
        this.scene.stop();
      } else {
        this.scene.start(this.from);
      }
    });
  }

  private spikyPoints(outer: number, inner: number, spikes: number) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < spikes * 2; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / spikes;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return pts;
  }
}
