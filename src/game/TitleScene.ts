import Phaser from 'phaser';
import { songWorldUnlocked } from './songWorld';
import { addTestJumpMenu } from './testJump';
import { getSave, loadSave, updateSave } from './save';
import { setMuted } from './sound';

/*
 * Snack Attack Band - Title screen
 *
 * Everything is laid out on a 1920 x 1080 "design canvas" (the same size as
 * the mockup), then scaled to fit whatever size the game window is.
 *
 * Art used (all inside the project's public folder):
 *   backgrounds/title_screen_bg.png
 *   ui/logo.png                      (the vinyl logo with the stage cut away)
 *   characters/<name>/<name>_idle.png
 *   characters/chip/chip_blink.png
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;

// Colors picked from the mockup
const NAVY = 0x2a1a6b;
const NAVY_TEXT = '#2a1a6b';
const PLAY_YELLOW = 0xffd633;
const PILL_FILL = 0x12072d;
const PILL_BORDER = 0xefeef1;
const SILHOUETTE = 0x2c105a;

const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

// The six band members still waiting to be met, shown as dark shapes.
// x = where their middle stands on the dance floor.
const WAITING_BAND = [
  { name: 'nana', x: 135 },
  { name: 'slice', x: 415 },
  { name: 'dottie', x: 690 },
  { name: 'rocky', x: 1225 },
  { name: 'gus', x: 1490 },
  { name: 'shelly', x: 1770 },
];

const FLOOR_Y = 1055; // where everyone's feet touch the floor
const CHARACTER_HEIGHT = 330; // how tall each band member is on screen

export default class TitleScene extends Phaser.Scene {
  private starting = false;

  constructor() {
    super('TitleScene');
  }

  preload() {
    this.load.image('title_bg', 'backgrounds/title_screen_bg.png');
    this.load.image('logo', 'ui/logo.png');
    this.load.image('chip_idle', 'characters/chip/chip_idle.png');
    this.load.image('chip_blink', 'characters/chip/chip_blink.png');
    for (const member of WAITING_BAND) {
      this.load.image(
        `${member.name}_idle`,
        `characters/${member.name}/${member.name}_idle.png`,
      );
    }
  }

  create() {
    this.starting = false;

    // Wait for the Poppins font (so the words don't flash in a plain font)
    // and load the saved game (only the first time). If either fails,
    // the game still starts: a backup font and a fresh save.
    const font = document.fonts.load('700 72px Poppins').catch(() => undefined);
    const save = this.registry.get('save')
      ? Promise.resolve()
      : loadSave().then((data) => {
          this.registry.set('save', data);
        });
    Promise.all([font, save]).finally(() => this.buildScreen());
  }

  private buildScreen() {
    const W = this.scale.width;
    const H = this.scale.height;

    // 1. Background: fill the whole window (may crop a little at the edges)
    const bg = this.add.image(W / 2, H / 2, 'title_bg');
    bg.setScale(Math.max(W / bg.width, H / bg.height));

    // 2. A "design canvas" container: everything below uses mockup pixels
    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    const root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    root.setScale(fit);

    this.addWaitingBand(root);
    this.addChip(root);
    this.addLogo(root);
    this.addPlayButton(root);
    this.addSoundButton(root);
    this.addSettingsButton(root);
    this.addBandButton(root);
    this.addSnackimalsButton(root);
    if (songWorldUnlocked(getSave(this))) this.addSongWorldButton(root);

    // Gentle fade in
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  // ---------- Band silhouettes ----------
  private addWaitingBand(root: Phaser.GameObjects.Container) {
    for (const member of WAITING_BAND) {
      const img = this.add.image(member.x, FLOOR_Y, `${member.name}_idle`);
      img.setOrigin(0.5, 1); // stand on their feet
      img.setScale(CHARACTER_HEIGHT / img.height);
      img.setTintFill(SILHOUETTE); // turns the picture into a solid dark shape
      img.setAlpha(0.88); // a tiny bit see-through, like the mockup
      root.add(img);
    }
  }

  // ---------- Young Chip (in color, in the middle) ----------
  private addChip(root: Phaser.GameObjects.Container) {
    const chip = this.add.image(960, FLOOR_Y, 'chip_idle');
    chip.setOrigin(0.5, 1);
    const baseScale = CHARACTER_HEIGHT / chip.height;
    chip.setScale(baseScale);
    root.add(chip);

    // Little bounce to the beat
    this.tweens.add({
      targets: chip,
      scaleY: baseScale * 1.03,
      scaleX: baseScale * 0.985,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Blink every few seconds
    const blink = () => {
      chip.setTexture('chip_blink');
      this.time.delayedCall(140, () => chip.setTexture('chip_idle'));
      this.time.delayedCall(Phaser.Math.Between(2200, 4200), blink);
    };
    this.time.delayedCall(1800, blink);
  }

  // ---------- Logo ----------
  private addLogo(root: Phaser.GameObjects.Container) {
    const logo = this.add.image(960, 305, 'logo');
    // The picture is 890 px square with the record in the middle;
    // this makes the record about 510 px wide, like the mockup.
    const baseScale = 586 / logo.width;
    logo.setScale(baseScale);
    root.add(logo);

    // Pop in, then float gently
    logo.setScale(0);
    this.tweens.add({
      targets: logo,
      scale: baseScale,
      duration: 650,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: logo,
          y: 295,
          angle: { from: -1.2, to: 1.2 },
          duration: 1600,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      },
    });
  }

  // ---------- Big yellow PLAY button ----------
  private addPlayButton(root: Phaser.GameObjects.Container) {
    const w = 520;
    const h = 118;
    const button = this.add.container(960, 660);

    // Soft glow behind the button
    const glow = this.add.graphics();
    glow.fillStyle(0xffffff, 0.22);
    glow.fillRoundedRect(-w / 2 - 30, -h / 2 - 26, w + 60, h + 52, (h + 52) / 2);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.5, to: 1 },
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Yellow pill with a white border
    const body = this.add.graphics();
    body.fillStyle(PLAY_YELLOW, 1);
    body.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    body.lineStyle(8, 0xffffff, 1);
    body.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);

    // Play triangle
    const arrow = this.add.graphics();
    arrow.fillStyle(NAVY, 1);
    arrow.fillTriangle(-132, -32, -132, 32, -80, 0);

    // The word PLAY
    const label = this.add
      .text(35, 2, 'PLAY', {
        fontFamily: FONT,
        fontSize: '76px',
        fontStyle: '700',
        color: NAVY_TEXT,
      })
      .setOrigin(0.5);

    button.add([glow, body, arrow, label]);
    root.add(button);

    // Make it clickable
    button.setSize(w, h);
    button.setInteractive({ useHandCursor: true });
    button.on('pointerover', () => this.tweens.add({ targets: button, scale: 1.05, duration: 120 }));
    button.on('pointerout', () => this.tweens.add({ targets: button, scale: 1, duration: 120 }));
    button.on('pointerdown', () => this.pressPlay(button));

    // It's a typing game, so Enter or Space also presses PLAY
    this.input.keyboard?.on('keydown-ENTER', () => this.pressPlay(button));
    this.input.keyboard?.on('keydown-SPACE', () => this.pressPlay(button));

    // TEST JUMP menu (only while running "npm run dev", never in the real game):
    // press T to open it, then a number to jump to any part of the game. B = boss.
    if (import.meta.env.DEV) addTestJumpMenu(this);
  }

  private pressPlay(button: Phaser.GameObjects.Container) {
    if (this.starting) return;
    this.starting = true;

    this.tweens.add({
      targets: button,
      scale: 0.92,
      duration: 90,
      yoyo: true,
      onComplete: () => {
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          // PLAY opens the World picker
          this.scene.start('WorldPickerScene');
        });
      },
    });
  }

  // ---------- Small pill buttons (top corners) ----------
  private makePill(x: number, y: number, text: string) {
    const w = 210;
    const h = 62;
    const pill = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(PILL_FILL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(4, PILL_BORDER, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const label = this.add
      .text(0, 1, text, {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    pill.add([g, label]);
    pill.setSize(w, h);
    pill.setInteractive({ useHandCursor: true });
    pill.on('pointerover', () => this.tweens.add({ targets: pill, scale: 1.06, duration: 100 }));
    pill.on('pointerout', () => this.tweens.add({ targets: pill, scale: 1, duration: 100 }));
    return { pill, label };
  }

  private addSoundButton(root: Phaser.GameObjects.Container) {
    // The choice is part of the saved game, so it's remembered next time too
    let soundOn = getSave(this).soundOn;
    this.sound.mute = !soundOn;
    setMuted(!soundOn); // all the game's music and sounds (sound.ts)

    const { pill, label } = this.makePill(145, 68, soundOn ? 'Sound on' : 'Sound off');
    pill.on('pointerdown', () => {
      soundOn = !soundOn;
      updateSave(this, (s) => ({ ...s, soundOn }));
      this.sound.mute = !soundOn;
      setMuted(!soundOn);
      label.setText(soundOn ? 'Sound on' : 'Sound off');
    });
    root.add(pill);
  }

  /** "My Songs" opens MY SONG WORLD (shown after Brain Freeze is beaten). */
  private addSongWorldButton(root: Phaser.GameObjects.Container) {
    const { pill } = this.makePill(1305, 68, 'My Songs');
    pill.on('pointerdown', () => {
      if (this.starting) return;
      this.scene.launch('SongWorldScene', { from: 'TitleScene' });
      this.scene.pause();
    });
    root.add(pill);
  }

  /** "Snackimals" opens MY SNACKIMALS on top of the title screen. */
  private addSnackimalsButton(root: Phaser.GameObjects.Container) {
    const { pill } = this.makePill(375, 68, 'Snackimals');
    pill.on('pointerdown', () => {
      if (this.starting) return;
      this.scene.launch('SnackimalsScene', { from: 'TitleScene' });
      this.scene.pause();
    });
    root.add(pill);
  }

  /** "Band" opens MEET THE BAND on top of the title screen. */
  private addBandButton(root: Phaser.GameObjects.Container) {
    const { pill } = this.makePill(1535, 68, 'Band');
    pill.on('pointerdown', () => {
      if (this.starting) return;
      this.scene.launch('MeetBandScene', { from: 'TitleScene' });
      this.scene.pause();
    });
    root.add(pill);
  }

  private addSettingsButton(root: Phaser.GameObjects.Container) {
    const { pill } = this.makePill(1765, 68, 'Settings');
    // Settings opens on top of the title screen, which waits underneath
    pill.on('pointerdown', () => {
      if (this.starting) return;
      this.scene.launch('SettingsScene', { from: 'TitleScene' });
      this.scene.pause();
    });
    root.add(pill);
  }
}
