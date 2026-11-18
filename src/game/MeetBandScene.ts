import Phaser from 'phaser';
import { BAND, drumsInsteadOfPoses, hasJoined, poseFile, poseKey, type BandMember } from './band';
import { onWindowKey } from './keys';
import { getSave } from './save';

/*
 * Snack Attack Band - MEET THE BAND.
 *
 * Seven cards (4 on top, 3 below). Members who joined show in color with a
 * yellow name pill and their music style. Members who haven't joined yet are
 * a dark shadow with "???".
 * Tap (or click) a member: their card glows yellow and they dance with pose
 * swaps on the beat. Tapping a "???" card gives it a little "not yet" shake.
 * Arrow keys pick a member too. "< Back" or Esc goes back.
 *
 * It opens on top of the screen that called it, which waits underneath:
 *   this.scene.launch('MeetBandScene', { from: 'TitleScene' });
 *   this.scene.pause();
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const CARD_FILL = 0x16083a;
const NAVY_TEXT = '#3c145a';
const SILHOUETTE = 0x2c1a5c;

const CARD_W = 346;
const CARD_H = 396;
// Middle of each card: 4 on top, 3 below
const CARD_SPOTS = [
  [391, 370],
  [771, 370],
  [1151, 370],
  [1531, 370],
  [391, 800],
  [771, 800],
  [1151, 800],
  [1531, 800],
];
const MEMBER_HEIGHT = 238;
const BEAT_MS = 450;

type Card = {
  member: BandMember;
  joined: boolean;
  box: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Graphics;
  image: Phaser.GameObjects.Image;
  baseScale: number;
};

type Data = { from?: string };

export default class MeetBandScene extends Phaser.Scene {
  private from = 'TitleScene';
  private cards: Card[] = [];
  private selected = -1;
  private danceTimer?: Phaser.Time.TimerEvent;
  private leaving = false;

  constructor() {
    super('MeetBandScene');
  }

  init(data: Data) {
    this.from = data?.from ?? 'TitleScene';
    this.cards = [];
    this.selected = -1;
    this.leaving = false;
  }

  preload() {
    this.load.image('stage_disco_club', 'backgrounds/disco_club.png');
    for (const m of BAND) {
      for (const pose of [...this.dancePoses(m), 'idle']) this.load.image(poseKey(m.id, pose), poseFile(m.id, pose));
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
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.25);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addBanner(root);
    this.addBackButton(root);
    const save = getSave(this);
    BAND.forEach((m, i) => this.addCard(root, m, hasJoined(save, m), i));
    root.add(
      this.add
        .text(960, 1048, 'Tap a band member to see them dance!', {
          fontFamily: FONT,
          fontSize: '30px',
          fontStyle: '700',
          color: '#ffffff',
          stroke: '#12082d',
          strokeThickness: 6,
        })
        .setOrigin(0.5),
    );

    onWindowKey(this, (e) => {
      if (e.key === 'Escape') this.back();
      else if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
    });
    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  // ---------- Pieces ----------

  private addBanner(root: Phaser.GameObjects.Container) {
    const w = 794;
    const h = 96;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(960 - w / 2, 86 - h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(960 - w / 2, 86 - h / 2, w, h, h / 2);
    const t = this.add
      .text(960, 89, 'MEET THE BAND', { fontFamily: FONT, fontSize: '64px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    root.add([g, t]);
  }

  private addBackButton(root: Phaser.GameObjects.Container) {
    const w = 176;
    const h = 60;
    const btn = this.add.container(130, 68);
    const g = this.add.graphics();
    g.fillStyle(0x12082d, 1);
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

  private addCard(root: Phaser.GameObjects.Container, member: BandMember, joined: boolean, i: number) {
    const [x, y] = CARD_SPOTS[i];
    const box = this.add.container(x, y);
    const frame = this.add.graphics();
    box.add(frame);

    const image = this.add.image(0, 97, poseKey(member.id, 'idle')).setOrigin(0.5, 1);
    const baseScale = MEMBER_HEIGHT / image.height;
    image.setScale(baseScale);
    box.add(image);

    if (joined) {
      const name = this.add
        .text(0, 136, member.name, { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: NAVY_TEXT })
        .setOrigin(0.5);
      const pw = name.width + 40;
      const pill = this.add.graphics();
      pill.fillStyle(YELLOW, 1);
      pill.fillRoundedRect(-pw / 2, 136 - 24, pw, 48, 24);
      pill.lineStyle(3, 0xffffff, 1);
      pill.strokeRoundedRect(-pw / 2, 136 - 24, pw, 48, 24);
      const style = this.add
        .text(0, 178, member.style, { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5);
      box.add([pill, name, style]);
    } else {
      image.setTintFill(SILHOUETTE).setAlpha(0.75);
      const q = this.add
        .text(0, 162, '???', { fontFamily: FONT, fontSize: '30px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5);
      const pill = this.add.graphics();
      pill.fillStyle(0x2a1660, 1);
      pill.fillRoundedRect(-42, 162 - 24, 84, 48, 24);
      pill.lineStyle(3, 0xffffff, 1);
      pill.strokeRoundedRect(-42, 162 - 24, 84, 48, 24);
      box.add([pill, q]);
    }

    root.add(box);
    const card: Card = { member, joined, box, frame, image, baseScale };
    this.cards.push(card);
    this.drawFrame(card, false);

    // Cards pop in one after another
    box.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 300, delay: 80 + i * 60, ease: 'Back.easeOut' });

    box.setSize(CARD_W, CARD_H);
    box.setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => this.choose(i));
  }

  private drawFrame(card: Card, selected: boolean) {
    const g = card.frame;
    g.clear();
    if (selected) {
      for (let r = 26; r > 0; r -= 6) {
        g.fillStyle(YELLOW, 0.06);
        g.fillRoundedRect(-CARD_W / 2 - r, -CARD_H / 2 - r, CARD_W + r * 2, CARD_H + r * 2, 36 + r);
      }
    }
    g.fillStyle(CARD_FILL, 0.96);
    g.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 36);
    g.lineStyle(selected ? 7 : 4, selected ? YELLOW : 0xffffff, 1);
    g.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 36);
  }

  // ---------- Dancing ----------

  /** Dance moves (band.ts poseFile swaps in the right picture: Shelly sings, Brain Freeze drums). */
  private dancePoses(_m: BandMember) {
    return ['cheer', 'dab', 'perform'];
  }

  private choose(i: number) {
    const card = this.cards[i];
    if (!card || this.leaving) return;
    if (!card.joined) {
      // Not in the band yet: a little "not yet" shake
      this.tweens.add({
        targets: card.box,
        angle: { from: -3, to: 3 },
        duration: 60,
        yoyo: true,
        repeat: 3,
        onComplete: () => card.box.setAngle(0),
      });
      return;
    }
    // Stop the one who was dancing
    if (this.selected >= 0) {
      const old = this.cards[this.selected];
      this.drawFrame(old, false);
      old.image.setTexture(poseKey(old.member.id, 'idle')).setFlipX(false);
    }
    this.danceTimer?.remove();
    this.selected = i;
    this.drawFrame(card, true);

    const poses = this.dancePoses(card.member);
    const routine = [
      { pose: poses[1], flip: false },
      { pose: poses[1], flip: true },
      { pose: poses[2], flip: false },
      { pose: poses[0], flip: false },
    ];
    let beat = 0;
    const next = () => {
      beat++;
      if (drumsInsteadOfPoses(card.member.id)) {
        // Brain Freeze drums on the beat: bang (squash) and a little hop
        this.tweens.add({ targets: card.image, scaleY: card.baseScale * 0.92, duration: 90, yoyo: true });
        this.tweens.add({ targets: card.image, y: 97 - 14, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
        return;
      }
      const move = routine[(beat - 1) % routine.length];
      card.image.setTexture(poseKey(card.member.id, move.pose)).setFlipX(move.flip);
    };
    next();
    this.danceTimer = this.time.addEvent({ delay: BEAT_MS, loop: true, callback: next });
  }

  /** Arrow keys: move to the next member who has joined. */
  private step(dir: number) {
    const joined = this.cards.map((c, i) => (c.joined ? i : -1)).filter((i) => i >= 0);
    if (joined.length === 0) return;
    const at = joined.indexOf(this.selected);
    const next = at < 0 ? joined[0] : joined[(at + dir + joined.length) % joined.length];
    this.choose(next);
  }

  private back() {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      // Usually the caller is waiting underneath; if not (test jump), start it
      if (this.scene.isPaused(this.from)) {
        this.scene.resume(this.from);
        this.scene.stop();
      } else {
        this.scene.start(this.from);
      }
    });
  }
}
