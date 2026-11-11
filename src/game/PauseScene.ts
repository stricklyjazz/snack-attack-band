import Phaser from 'phaser';
import {
  FONT,
  MENU_PURPLE,
  drawVinylMenu,
  iconGear,
  iconHouse,
  iconPlay,
  iconRestart,
  makeMenuButton,
  makeMenuRoot,
} from './vinylMenu';

/*
 * Snack Attack Band - Pause menu, on a big vinyl record.
 *
 * It opens ON TOP of the level, which stays frozen underneath:
 *   this.scene.pause();
 *   this.scene.launch('PauseScene', { step, song });                  // from a level
 *   this.scene.launch('PauseScene', { from: 'BossScene', world });    // from a boss concert
 *
 * Keep Playing (or Esc) -> back to the level, right where it stopped
 * Start Song Over       -> the same song from the beginning
 * Settings              -> the Settings record (then back here)
 * Back to Worlds        -> the stage picker (progress is saved)
 * No Quit button, on purpose.
 */

type Data = { step?: number; song?: number; from?: string; world?: string; custom?: boolean };

export default class PauseScene extends Phaser.Scene {
  private stepIndex = 0;
  private songNumber = 0;
  private from = 'LessonScene'; // the scene that is paused underneath
  private world = 'disco_club';
  private custom = false; // a My Song World song
  private leaving = false;

  constructor() {
    super('PauseScene');
  }

  init(data: Data) {
    this.stepIndex = data?.step ?? 0;
    this.songNumber = data?.song ?? 0;
    this.from = data?.from ?? 'LessonScene';
    this.world = data?.world ?? 'disco_club';
    this.custom = data?.custom === true;
    this.leaving = false;
  }

  preload() {
    this.load.image('chip_idle', 'characters/chip/chip_idle.png');
  }

  create() {
    const root = makeMenuRoot(this);
    drawVinylMenu(this, root, 'PAUSED', 556);

    root.add(
      this.add
        .text(960, 298, 'Take a snack break!', { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: MENU_PURPLE })
        .setOrigin(0.5),
    );

    const W = 500;
    const keep = makeMenuButton(this, root, {
      x: 960, y: 390, w: W, h: 88, fill: 0xffd633, edge: 0xb89a2a,
      text: 'Keep Playing', textColor: '#3c145a', fontSize: 46, icon: iconPlay, iconColor: 0x3c145a,
    });
    const over = makeMenuButton(this, root, {
      x: 960, y: 506, w: W, h: 80, fill: 0xff78be, edge: 0xc2629a,
      text: 'Start Song Over', textColor: '#ffffff', fontSize: 36, icon: iconRestart, iconColor: 0xffffff,
    });
    const settings = makeMenuButton(this, root, {
      x: 960, y: 620, w: W, h: 80, fill: 0x6ec8ff, edge: 0x4a8fb8,
      text: 'Settings', textColor: '#3c145a', fontSize: 36, icon: iconGear, iconColor: 0x3c145a,
    });
    const worlds = makeMenuButton(this, root, {
      x: 960, y: 734, w: W, h: 80, fill: 0xbc94fd, edge: 0x8f6cc6,
      text: this.custom ? 'Change Song' : 'Back to Worlds', textColor: '#3c145a', fontSize: 36, icon: iconHouse, iconColor: 0x3c145a,
    });

    keep.on('pointerdown', () => this.keepPlaying());
    over.on('pointerdown', () => this.startSongOver());
    settings.on('pointerdown', () => this.openSettings());
    worlds.on('pointerdown', () => this.backToWorlds());
    this.input.keyboard?.on('keydown-ESC', () => this.keepPlaying());
    this.input.keyboard?.on('keydown-ENTER', () => this.keepPlaying());

    // Chip waits in the corner
    const chip = this.add.image(295, 935, 'chip_idle').setOrigin(0.5, 1);
    chip.setScale(330 / chip.height);
    root.add(chip);
  }

  private keepPlaying() {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.resume(this.from);
    this.scene.stop();
  }

  private startSongOver() {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.stop(this.from);
    if (this.from === 'BossScene' || this.from === 'PizzaBossScene') this.scene.start(this.from, { world: this.world });
    else if (this.custom) this.scene.start('LessonScene', { custom: true });
    else this.scene.start('LessonScene', { step: this.stepIndex, song: this.songNumber });
  }

  private openSettings() {
    // Settings opens on top; when it's Done, this menu wakes up again
    this.scene.launch('SettingsScene', { from: 'PauseScene' });
    this.scene.sleep();
  }

  private backToWorlds() {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.stop(this.from);
    // A My Song World song goes back to its setup screen instead
    if (this.custom) this.scene.start('SongWorldScene', { from: 'TitleScene' });
    else this.scene.start('WorldPickerScene');
  }
}
