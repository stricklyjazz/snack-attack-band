import Phaser from 'phaser';
import { COURSE } from './newKeys';
import { bossOf } from './boss';
import { poseFile, poseKey } from './band';

/** On the records Brain Freeze stands happy without his drum kit (it's too wide). */
const recordPose = (id: string) => (id === 'brain_freeze' ? 'happy' : 'idle');
import { bossWaiting, getSave, isBossBeaten, nextPlace, unlockedWorlds, worldStars } from './save';

/*
 * Snack Attack Band - World picker ("CHOOSE YOUR STAGE")
 *
 * Six vinyl records in a row, one per world. Unlocked worlds show their
 * colorful record with the band member standing on top. Locked worlds show
 * the grey padlock record with a dark band-member shadow on top.
 *
 * Like the title screen, everything is laid out on a 1920 x 1080 design
 * canvas (the mockup size) and scaled to fit the window.
 *
 * Art used (inside the project's public folder):
 *   backgrounds/world_picker_bg.png
 *   ui/records/record_<world>.png and ui/records/record_locked.png
 *   characters/<name>/<name>_idle.png
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;

// Colors picked from the mockup
const NAVY = 0x12072d;
const NAVY_TEXT = '#2a1a6b';
const PINK = 0xff4f9a;
const YELLOW = 0xffd633;
const STAR_GOLD = 0xffc928;
const SILHOUETTE = 0x2c105a;

const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

// The six worlds, in order. `member` is who stands on that world's record.
const WORLDS = [
  { id: 'disco_club', name: 'Disco Club', member: 'chip' },
  { id: 'pizza_rock', name: 'Pizza Rock', member: 'slice' },
  { id: 'ice_cream_disco', name: 'Ice-Cream Disco', member: 'rocky' },
  { id: 'fruit_reggae', name: 'Fruit Reggae', member: 'nana' },
  { id: 'cheese_jazz', name: 'Cheese Jazz', member: 'gus' },
  { id: 'grand_concert_hall', name: 'Grand Concert Hall', member: 'shelly' },
];


// Layout (mockup pixels)
const RECORD_Y = 600; // middle of the records
const RECORD_SIZE = 268; // record width on screen
const FIRST_X = 200; // middle of the first record
const GAP_X = 304; // distance between records
const LABEL_Y = 773;
const STARS_Y = 830;
const MEMBER_HEIGHT = 230;
const MEMBER_FEET_Y = 487; // feet rest on the top edge of the record

type RecordSlot = {
  index: number;
  unlocked: boolean;
  record: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Container;
  labelBg: Phaser.GameObjects.Graphics;
  labelText: Phaser.GameObjects.Text;
  labelW: number;
};

export default class WorldPickerScene extends Phaser.Scene {
  private slots: RecordSlot[] = [];
  private selected = 0;
  private leaving = false;

  constructor() {
    super('WorldPickerScene');
  }

  preload() {
    this.load.image('picker_bg', 'backgrounds/world_picker_bg.png');
    this.load.image('record_locked', 'ui/records/record_locked.png');
    for (const w of WORLDS) {
      this.load.image(`record_${w.id}`, `ui/records/record_${w.id}.png`);
      this.load.image(`${w.member}_idle`, `characters/${w.member}/${w.member}_idle.png`);
      // The member who joins after this world's boss (Dottie for Disco Club)
      const joiner = bossOf(w.id)?.newMember.id;
      if (joiner) this.load.image(poseKey(joiner, recordPose(joiner)), poseFile(joiner, recordPose(joiner))); // Brain Freeze: happy, no drum kit
    }
  }

  create() {
    this.slots = [];
    this.selected = 0;
    this.leaving = false;

    document.fonts
      .load('700 48px Poppins')
      .catch(() => undefined)
      .finally(() => this.buildScreen());
  }

  private buildScreen() {
    const W = this.scale.width;
    const H = this.scale.height;

    // Background fills the window
    const bg = this.add.image(W / 2, H / 2, 'picker_bg');
    bg.setScale(Math.max(W / bg.width, H / bg.height));

    // Design canvas (mockup pixels)
    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addBanner(root);
    this.addBackButton(root);
    WORLDS.forEach((world, i) => this.addRecord(root, world, i));
    this.addHint(root);
    this.addPlayButton(root);
    this.addKeyboard();

    // Start on the newest unlocked world
    const lastUnlocked = this.slots.reduce((last, slot) => (slot.unlocked ? slot.index : last), 0);
    this.select(lastUnlocked, false);
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ---------- "CHOOSE YOUR STAGE" banner ----------
  private addBanner(root: Phaser.GameObjects.Container) {
    const w = 795;
    const h = 95;
    const banner = this.add.container(960, 87);
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const text = this.add
      .text(0, 2, 'CHOOSE YOUR STAGE', {
        fontFamily: FONT,
        fontSize: '58px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    banner.add([g, text]);
    root.add(banner);

    // Drop in from the top
    banner.y = -80;
    this.tweens.add({ targets: banner, y: 87, duration: 500, ease: 'Back.easeOut' });
  }

  // ---------- Back button ----------
  private addBackButton(root: Phaser.GameObjects.Container) {
    const w = 178;
    const h = 62;
    const back = this.add.container(130, 68);
    const g = this.add.graphics();
    g.fillStyle(NAVY, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(4, 0xefeef1, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const text = this.add
      .text(0, 1, '‹ Back', {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    back.add([g, text]);
    back.setSize(w, h);
    back.setInteractive({ useHandCursor: true });
    back.on('pointerover', () => this.tweens.add({ targets: back, scale: 1.06, duration: 100 }));
    back.on('pointerout', () => this.tweens.add({ targets: back, scale: 1, duration: 100 }));
    back.on('pointerdown', () => this.goTo('TitleScene'));
    root.add(back);
  }

  // ---------- One record (plus its band member, label and stars) ----------
  private addRecord(root: Phaser.GameObjects.Container, world: (typeof WORLDS)[number], i: number) {
    const x = FIRST_X + i * GAP_X;
    const save = getSave(this);
    const unlocked = unlockedWorlds(save).includes(world.id);

    // Soft golden glow, only shown behind the selected record
    const glow = this.add.graphics({ x, y: RECORD_Y });
    for (let r = RECORD_SIZE / 2 + 40; r > RECORD_SIZE / 2 - 10; r -= 6) {
      glow.fillStyle(0xffb347, 0.07);
      glow.fillCircle(0, 0, r);
    }
    glow.setVisible(false);
    root.add(glow);

    // The record
    const record = this.add.image(x, RECORD_Y, unlocked ? `record_${world.id}` : 'record_locked');
    record.setScale(RECORD_SIZE / record.width);
    root.add(record);

    // Band member standing on top (in color if unlocked, a shadow if locked)
    const member = this.add.image(x, MEMBER_FEET_Y, `${world.member}_idle`);
    member.setOrigin(0.5, 1);
    const memberScale = MEMBER_HEIGHT / member.height;
    member.setScale(memberScale);
    if (!unlocked) {
      member.setTintFill(SILHOUETTE);
      member.setAlpha(0.82);
    } else {
      // little dance bounce
      this.tweens.add({
        targets: member,
        scaleY: memberScale * 1.04,
        scaleX: memberScale * 0.98,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    // Put the member behind the record so their feet tuck in nicely
    root.addAt(member, root.getIndex(record));

    // Boss beaten? The new band member stands next to them (Dottie next to Chip)
    const joiner = bossOf(world.id)?.newMember.id;
    if (unlocked && joiner && joiner !== world.member && isBossBeaten(save, world.id)) {
      member.setX(x - 52);
      const friend = this.add.image(x + 58, MEMBER_FEET_Y + 2, poseKey(joiner, recordPose(joiner))).setOrigin(0.5, 1);
      const friendScale = (MEMBER_HEIGHT * 0.94) / friend.height;
      friend.setScale(friendScale);
      root.addAt(friend, root.getIndex(record));
      this.tweens.add({
        targets: friend,
        scaleY: friendScale * 1.04,
        scaleX: friendScale * 0.98,
        duration: 420,
        delay: 210,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Name label
    const labelText = this.add
      .text(0, 1, world.name, {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    const labelW = labelText.width + 44;
    const labelBg = this.add.graphics();
    const label = this.add.container(x, LABEL_Y, [labelBg, labelText]);
    root.add(label);

    // Stars (only under unlocked worlds)
    if (unlocked) {
      const stars = this.add.graphics({ x, y: STARS_Y });
      for (let s = 0; s < 3; s++) {
        const earned = s < worldStars(save, world.id);
        stars.fillStyle(earned ? STAR_GOLD : 0xffffff, 1);
        this.fillStar(stars, (s - 1) * 46, 0, 17, 7.5);
      }
      root.add(stars);
    }

    // Clicking
    record.setInteractive({ useHandCursor: true, pixelPerfect: false });
    record.on('pointerdown', () => this.select(i, true));
    record.on('pointerover', () => {
      if (i !== this.selected) this.tweens.add({ targets: record, y: RECORD_Y - 8, duration: 120 });
    });
    record.on('pointerout', () => this.tweens.add({ targets: record, y: RECORD_Y, duration: 120 }));

    this.slots.push({ index: i, unlocked, record, glow, label, labelBg, labelText, labelW });
  }

  private fillStar(g: Phaser.GameObjects.Graphics, cx: number, cy: number, outer: number, inner: number) {
    const points: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      points.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    g.fillPoints(points, true);
  }

  // ---------- Choosing a record ----------
  private select(i: number, animate: boolean) {
    const slot = this.slots[i];
    if (!slot) return;

    // Locked: shake "no" and wiggle
    if (!slot.unlocked) {
      if (animate) {
        this.tweens.add({
          targets: slot.record,
          angle: { from: -8, to: 8 },
          duration: 60,
          yoyo: true,
          repeat: 3,
          onComplete: () => slot.record.setAngle(0),
        });
      }
      return;
    }

    this.selected = i;

    // Update every label and glow
    for (const s of this.slots) {
      const on = s.index === i;
      this.drawLabel(s, on);
      s.glow.setVisible(on);
    }

    // The approved click animation: a quick spin with a bounce
    if (animate) {
      this.tweens.add({
        targets: slot.record,
        angle: slot.record.angle + 360,
        duration: 600,
        ease: 'Cubic.easeOut',
      });
      const base = RECORD_SIZE / slot.record.width;
      this.tweens.add({
        targets: slot.record,
        scale: base * 1.08,
        duration: 150,
        yoyo: true,
        ease: 'Sine.easeOut',
      });
    }
  }

  private drawLabel(s: RecordSlot, selected: boolean) {
    const w = s.labelW;
    const h = 44;
    const g = s.labelBg;
    g.clear();
    g.fillStyle(selected ? YELLOW : NAVY, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(3, selected ? 0xffffff : 0xefeef1, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    s.labelText.setColor(selected ? NAVY_TEXT : '#ffffff');
  }

  // ---------- Hint line ----------
  private addHint(root: Phaser.GameObjects.Container) {
    const hint = this.add
      .text(960, 892, 'Finish every level in a stage to unlock the next one!', {
        fontFamily: FONT,
        fontSize: '27px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    root.add(hint);
  }

  // ---------- PLAY ----------
  private addPlayButton(root: Phaser.GameObjects.Container) {
    const w = 395;
    const h = 95;
    const button = this.add.container(960, 985);
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(7, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const text = this.add
      .text(0, 2, 'PLAY', {
        fontFamily: FONT,
        fontSize: '54px',
        fontStyle: '700',
        color: NAVY_TEXT,
      })
      .setOrigin(0.5);
    button.add([g, text]);
    button.setSize(w, h);
    button.setInteractive({ useHandCursor: true });
    button.on('pointerover', () => this.tweens.add({ targets: button, scale: 1.05, duration: 120 }));
    button.on('pointerout', () => this.tweens.add({ targets: button, scale: 1, duration: 120 }));
    button.on('pointerdown', () => this.playSelected(button));
    root.add(button);
    this.playButton = button;
  }

  private playButton?: Phaser.GameObjects.Container;

  private playSelected(button?: Phaser.GameObjects.Container) {
    if (this.leaving) return;
    const world = WORLDS[this.selected];
    // Tell the next scene which world was picked
    this.registry.set('currentWorld', world.id);

    if (button) {
      this.tweens.add({ targets: button, scale: 0.92, duration: 90, yoyo: true });
    }
    // Continue where you left off in this world (the save remembers).
    // A lesson's first song starts with the "NEW KEYS!" intro; everything
    // else goes straight to the song.
    // Every song done but the boss still waiting? Then it's boss time.
    if (bossWaiting(getSave(this), world.id)) {
      this.goTo(bossOf(world.id)!.scene, { world: world.id });
      return;
    }
    const { step: index, song } = nextPlace(getSave(this), world.id);
    const step = COURSE[index];
    if (!step) this.goTo('StageScene', { world: world.id });
    else if (step.kind === 'lesson' && song === 0) this.goTo('NewKeysScene', { step: index });
    else this.goTo('LessonScene', { step: index, song });
  }

  // ---------- Keyboard: arrows to choose, Enter to play, Esc to go back ----------
  private addKeyboard() {
    const kb = this.input.keyboard;
    if (!kb) return;
    const move = (dir: number) => {
      let next = this.selected + dir;
      while (next >= 0 && next < this.slots.length && !this.slots[next].unlocked) next += dir;
      if (next >= 0 && next < this.slots.length) this.select(next, true);
      else this.select(this.selected + dir, true); // shakes a locked record if there is one
    };
    kb.on('keydown-LEFT', () => move(-1));
    kb.on('keydown-RIGHT', () => move(1));
    kb.on('keydown-ENTER', () => this.playSelected(this.playButton));
    kb.on('keydown-SPACE', () => this.playSelected(this.playButton));
    kb.on('keydown-ESC', () => this.goTo('TitleScene'));
  }

  private goTo(sceneKey: string, data?: object) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(sceneKey, data);
    });
  }
}
