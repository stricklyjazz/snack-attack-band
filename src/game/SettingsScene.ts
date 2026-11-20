import Phaser from 'phaser';
import { setVolumes, sfx } from './sound';
import { getSave, startOver, updateSave, type Settings } from './save';
import { FONT, MENU_PURPLE, drawVinylMenu, makeMenuButton, makeMenuRoot } from './vinylMenu';

/*
 * Snack Attack Band - Settings, on a big vinyl record.
 *
 * Opens ON TOP of another screen (the Pause menu or the title screen):
 *   this.scene.launch('SettingsScene', { from: 'PauseScene' });
 * Done (or Esc) closes it and wakes up / resumes that screen.
 *
 * Everything here is saved right away (it's part of the saved game):
 *   Music, Sounds   - volume sliders (sound.ts setVolumes, right away)
 *   Finger Guide    - on/off (takes effect once the finger guide is built)
 *   Show Keyboard   - on/off: hides the DJ keyboard in the levels
 *   Big Letters     - on/off: bigger letters in the star and bigger words
 *   Hand Color      - opens the Hand Color picker
 * Plus a small "Hold to start over" button in the corner: hold it for
 * 3 seconds to forget all progress (settings are kept).
 */

type Data = { from?: string };
type ToggleKey = 'fingerGuide' | 'showKeyboard' | 'bigLetters';

const PINK = 0xff5aaa;
const TRACK = 0xebd7aa;
const YELLOW = 0xffd633;
const ON_GREEN = 0x78dc8c;
const OFF_GREY = 0xc8bed2;
const HOLD_MS = 3000;

export default class SettingsScene extends Phaser.Scene {
  private from = 'TitleScene';
  private closing = false;

  constructor() {
    super('SettingsScene');
  }

  init(data: Data) {
    this.from = data?.from ?? 'TitleScene';
    this.closing = false;
  }

  create() {
    const root = makeMenuRoot(this);
    drawVinylMenu(this, root, 'SETTINGS', 600);
    const settings = getSave(this).settings;

    this.addSlider(root, 290, 'Music', 'music', settings.music, this.iconNote);
    this.addSlider(root, 370, 'Sounds', 'sounds', settings.sounds, this.iconSpeaker);

    const line = this.add.graphics();
    line.lineStyle(3, 0xe5cc94, 1);
    line.lineBetween(725, 422, 1195, 422);
    root.add(line);

    this.addToggle(root, 478, 'Finger Guide', 'fingerGuide', settings.fingerGuide);
    this.addToggle(root, 556, 'Show Keyboard', 'showKeyboard', settings.showKeyboard);
    this.addToggle(root, 634, 'Big Letters', 'bigLetters', settings.bigLetters);
    this.addHandColor(root, 714, settings.handColor);

    const done = makeMenuButton(this, root, {
      x: 960, y: 812, w: 252, h: 74, fill: YELLOW, edge: 0xb89a2a,
      text: 'Done', textColor: '#3c145a', fontSize: 40,
    });
    done.on('pointerdown', () => this.close());
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.input.keyboard?.on('keydown-ENTER', () => this.close());

    this.addStartOver(root);
  }

  private lastPop = 0;

  private change(patch: Partial<Settings>) {
    updateSave(this, (s) => ({ ...s, settings: { ...s.settings, ...patch } }));
    // the Music and Sounds sliders change the volume right away
    const st = getSave(this).settings;
    setVolumes(st.music, st.sounds);
    // let him hear how loud sounds are (at most a few pops while dragging)
    if (patch.sounds !== undefined && this.time.now - this.lastPop > 180) {
      this.lastPop = this.time.now;
      sfx('pop');
    }
  }

  // ---------- Sliders ----------
  private addSlider(
    root: Phaser.GameObjects.Container,
    y: number,
    label: string,
    key: 'music' | 'sounds',
    value: number,
    icon: (g: Phaser.GameObjects.Graphics) => void,
  ) {
    const ic = this.add.graphics({ x: 718, y });
    icon.call(this, ic);
    root.add(ic);
    root.add(
      this.add.text(762, y, label, { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: MENU_PURPLE }).setOrigin(0, 0.5),
    );

    const x0 = 965;
    const w = 225;
    const bar = this.add.graphics();
    const knob = this.add.circle(0, y, 20, YELLOW).setStrokeStyle(4, 0xffffff);
    root.add([bar, knob]);

    const draw = (v: number) => {
      bar.clear();
      bar.fillStyle(TRACK, 1);
      bar.fillRoundedRect(x0, y - 11, w, 22, 11);
      bar.fillStyle(PINK, 1);
      bar.fillRoundedRect(x0, y - 11, Math.max(22, w * v), 22, 11);
      knob.setX(x0 + w * v);
    };
    draw(value);

    // Click or drag anywhere on the slider
    const hit = this.add.zone(x0 + w / 2, y, w + 50, 60).setInteractive({ useHandCursor: true });
    root.add(hit);
    let dragging = false;
    const setFromPointer = (p: Phaser.Input.Pointer) => {
      // pointer x is in screen pixels; turn it into design pixels
      const local = (p.x - root.x) / root.scaleX;
      const v = Phaser.Math.Clamp((local - x0) / w, 0, 1);
      draw(v);
      return v;
    };
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
      dragging = true;
      setFromPointer(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!dragging) return;
      // hear the change while dragging (saved when he lets go)
      const v = setFromPointer(p);
      const st = getSave(this).settings;
      setVolumes(key === 'music' ? v : st.music, key === 'sounds' ? v : st.sounds);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!dragging) return;
      dragging = false;
      this.change({ [key]: Math.round(setFromPointer(p) * 100) / 100 } as Partial<Settings>);
    });
  }

  private iconNote(g: Phaser.GameObjects.Graphics) {
    g.fillStyle(0x6e4984, 1);
    g.fillEllipse(-6, 12, 22, 17);
    g.fillRect(2, -20, 5, 32);
    g.fillTriangle(7, -20, 22, -10, 7, -8);
  }

  private iconSpeaker(g: Phaser.GameObjects.Graphics) {
    g.fillStyle(0x6e4984, 1);
    g.fillRect(-18, -8, 10, 16);
    g.fillTriangle(-10, -8, 6, -20, 6, 20);
    g.fillTriangle(-10, 8, 6, -20, 6, 20);
    g.lineStyle(4, 0x6e4984, 1);
    g.beginPath();
    g.arc(10, 0, 10, -1, 1, false);
    g.strokePath();
  }

  // ---------- On/off switches ----------
  private addToggle(root: Phaser.GameObjects.Container, y: number, label: string, key: ToggleKey, value: boolean) {
    root.add(
      this.add.text(728, y, label, { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: MENU_PURPLE }).setOrigin(0, 0.5),
    );
    const word = this.add.text(1073, y, '', { fontFamily: FONT, fontSize: '22px', fontStyle: '700' }).setOrigin(1, 0.5);
    const sw = this.add.graphics();
    const knob = this.add.circle(0, y, 18, 0xffffff).setStrokeStyle(3, 0x6e4984);
    root.add([word, sw, knob]);

    let on = value;
    const draw = (animate: boolean) => {
      sw.clear();
      sw.fillStyle(on ? ON_GREEN : OFF_GREY, 1);
      sw.fillRoundedRect(1090, y - 22, 100, 44, 22);
      sw.lineStyle(3, 0xffffff, 1);
      sw.strokeRoundedRect(1090, y - 22, 100, 44, 22);
      word.setText(on ? 'ON' : 'OFF').setColor(on ? '#3cb46e' : '#9a8fb0');
      const x = on ? 1168 : 1112;
      if (animate) this.tweens.add({ targets: knob, x, duration: 140, ease: 'Quad.easeOut' });
      else knob.setX(x);
    };
    draw(false);

    const hit = this.add.zone(1100, y, 260, 56).setInteractive({ useHandCursor: true });
    root.add(hit);
    hit.on('pointerdown', () => {
      on = !on;
      draw(true);
      this.change({ [key]: on } as Partial<Settings>);
    });
  }

  // ---------- Hand color: opens the Hand Color picker ----------
  private addHandColor(root: Phaser.GameObjects.Container, y: number, color: string) {
    root.add(
      this.add.text(728, y, 'Hand Color', { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: MENU_PURPLE }).setOrigin(0, 0.5),
    );
    const swatch = this.add.circle(1128, y, 24, Phaser.Display.Color.HexStringToColor(color).color);
    swatch.setStrokeStyle(4, 0xff50a5);
    const arrow = this.add
      .text(1186, y - 2, '›', { fontFamily: FONT, fontSize: '52px', fontStyle: '700', color: MENU_PURPLE })
      .setOrigin(0.5);
    root.add([swatch, arrow]);
    const hit = this.add.zone(1000, y, 440, 64).setInteractive({ useHandCursor: true });
    root.add(hit);
    hit.on('pointerdown', () => {
      this.scene.launch('HandColorScene', { from: 'SettingsScene' });
      this.scene.sleep();
    });
    // When the picker closes, show the new color here
    const onWake = () => {
      swatch.setFillStyle(Phaser.Display.Color.HexStringToColor(getSave(this).settings.handColor).color);
    };
    this.events.on(Phaser.Scenes.Events.WAKE, onWake);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.WAKE, onWake));
  }

  // ---------- Hold to start over (bottom right corner) ----------
  private addStartOver(root: Phaser.GameObjects.Container) {
    const x = 1700;
    const y = 1010;
    const w = 300;
    const h = 56;
    const box = this.add.container(x, y);
    const bg = this.add.graphics();
    bg.fillStyle(0x12082d, 0.9);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(3, 0xff8fa8, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const fill = this.add.graphics();
    const label = this.add
      .text(0, 1, 'Hold to start over', { fontFamily: FONT, fontSize: '24px', fontStyle: '700', color: '#ffb3c4' })
      .setOrigin(0.5);
    box.add([bg, fill, label]);
    box.setSize(w, h);
    box.setInteractive({ useHandCursor: true });
    root.add(box);

    let holdTween: Phaser.Tweens.Tween | undefined;
    const progress = { v: 0 };
    const drawFill = () => {
      fill.clear();
      if (progress.v <= 0) return;
      fill.fillStyle(0xff4f7a, 0.55);
      fill.fillRoundedRect(-w / 2, -h / 2, Math.max(h, w * progress.v), h, h / 2);
    };
    const cancel = () => {
      holdTween?.stop();
      holdTween = undefined;
      progress.v = 0;
      drawFill();
      label.setText('Hold to start over');
    };
    box.on('pointerdown', () => {
      label.setText('Keep holding...');
      holdTween = this.tweens.add({
        targets: progress,
        v: 1,
        duration: HOLD_MS,
        onUpdate: drawFill,
        onComplete: () => this.doStartOver(),
      });
    });
    box.on('pointerup', cancel);
    box.on('pointerout', cancel);
  }

  private doStartOver() {
    updateSave(this, (s) => startOver(s));
    // Close every screen and go back to the title screen
    for (const s of this.scene.manager.getScenes(false)) {
      if (s !== this) this.scene.stop(s.scene.key);
    }
    this.scene.start('TitleScene');
  }

  private close() {
    if (this.closing) return;
    this.closing = true;
    if (this.scene.isSleeping(this.from)) this.scene.wake(this.from);
    else this.scene.resume(this.from);
    this.scene.stop();
  }
}
