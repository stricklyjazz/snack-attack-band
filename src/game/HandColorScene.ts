import Phaser from 'phaser';
import { DEFAULT_HAND_COLOR, SWATCHES, preloadHands, recolorPixels } from './handColor';
import { getSave, updateSave } from './save';
import { FONT, MENU_PURPLE, makeMenuButton, makeMenuRoot } from './vinylMenu';

/*
 * Snack Attack Band - Hand Color picker.
 *
 * Opens on top of Settings (Settings sleeps underneath):
 *   this.scene.launch('HandColorScene', { from: 'SettingsScene' });
 *
 * Left: a color wheel (any color) and a Light/Dark slider.
 * Right: a live preview of both hands, 14 quick colors, Done and Reset.
 * Done saves the color (settings.handColor) and goes back to Settings.
 */

type Data = { from?: string };

const CREAM = 0xfff6d6;
const YELLOW = 0xffd633;
const WHEEL = { x: 470, y: 600, r: 290 };
const SLIDER = { x: 887, top: 335, bottom: 865, w: 50 };
const PREVIEW_SCALE = 0.378; // hand pictures shown about 330 px tall

// Where the finger pieces sit on each palm picture (same numbers as FingerGuide.ts)
const FINGER_SPOTS: Record<'L' | 'R', [string, number, number][]> = {
  L: [['hand_lp', 98, 210], ['hand_lr', 212, 88], ['hand_lm', 338, 28], ['hand_li', 452, 95]],
  R: [['hand_ri', 226, 94], ['hand_rm', 362, 26], ['hand_rr', 489, 88], ['hand_rp', 599, 210]],
};

export default class HandColorScene extends Phaser.Scene {
  private from = 'SettingsScene';
  private closing = false;
  private hue = 0; // 0-360
  private sat = 0; // 0-1
  private val = 1; // 0-1 (the Light/Dark slider)
  private draft = DEFAULT_HAND_COLOR; // the color being picked

  private handle!: Phaser.GameObjects.Arc;
  private knob!: Phaser.GameObjects.Arc;
  private sliderTex!: Phaser.Textures.CanvasTexture;
  private previews: { light: HTMLCanvasElement; tex: Phaser.Textures.CanvasTexture }[] = [];
  private swatchRings: { ring: Phaser.GameObjects.Arc; hex: string }[] = [];

  constructor() {
    super('HandColorScene');
  }

  init(data: Data) {
    this.from = data?.from ?? 'SettingsScene';
    this.closing = false;
    this.previews = [];
    this.swatchRings = [];
  }

  preload() {
    preloadHands(this);
  }

  create() {
    const root = makeMenuRoot(this, 0.72);
    this.addBanner(root);
    this.addPanel(root, 122, 192, 878, 816);
    this.addPanel(root, 1052, 192, 748, 816);

    root.add(
      this.add
        .text(470, 262, 'Pick any color!', { fontFamily: FONT, fontSize: '38px', fontStyle: '700', color: MENU_PURPLE })
        .setOrigin(0.5),
    );
    this.addWheel(root);
    this.addSlider(root);
    this.addPreviews(root);
    root.add(
      this.add
        .text(1425, 625, 'Your hands', { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: MENU_PURPLE })
        .setOrigin(0.5),
    );
    this.addSwatches(root);

    const done = makeMenuButton(this, root, {
      x: 1350, y: 910, w: 335, h: 92, fill: YELLOW, edge: 0xb89a2a,
      text: 'Done', textColor: '#3c145a', fontSize: 46,
    });
    const reset = makeMenuButton(this, root, {
      x: 1655, y: 910, w: 205, h: 70, fill: 0xc49cf5, edge: 0x8f6cc6,
      text: 'Reset', textColor: '#481b6f', fontSize: 32,
    });
    done.on('pointerdown', () => this.close(true));
    reset.on('pointerdown', () => this.setColor(DEFAULT_HAND_COLOR));
    this.input.keyboard?.on('keydown-ENTER', () => this.close(true));
    this.input.keyboard?.on('keydown-ESC', () => this.close(true));

    this.setColor(getSave(this).settings.handColor);
  }

  // ---------- Layout pieces ----------

  private addBanner(root: Phaser.GameObjects.Container) {
    const w = 636;
    const h = 110;
    const banner = this.add.container(960, 95);
    const g = this.add.graphics();
    g.fillStyle(0xff4f9a, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 2, 'HAND COLOR', { fontFamily: FONT, fontSize: '68px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    banner.add([g, t]);
    root.add(banner);
  }

  private addPanel(root: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number) {
    const g = this.add.graphics();
    g.fillStyle(YELLOW, 1);
    g.fillRoundedRect(x, y, w, h, 54);
    g.fillStyle(CREAM, 1);
    g.fillRoundedRect(x + 10, y + 10, w - 20, h - 20, 46);
    g.lineStyle(2, 0xf7dfa0, 1);
    g.strokeRoundedRect(x + 20, y + 20, w - 40, h - 40, 38);
    root.add(g);
  }

  // ---------- Color wheel: hue goes around, color gets paler toward the middle ----------

  private addWheel(root: Phaser.GameObjects.Container) {
    const size = WHEEL.r * 2;
    if (!this.textures.exists('color_wheel')) {
      const tex = this.textures.createCanvas('color_wheel', size, size)!;
      const ctx = tex.getContext();
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - WHEEL.r;
          const dy = y - WHEEL.r;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > WHEEL.r) continue;
          const hue = (Phaser.Math.RadToDeg(Math.atan2(dy, dx)) + 360) % 360;
          const c = Phaser.Display.Color.HSVToRGB(hue / 360, dist / WHEEL.r, 1) as Phaser.Types.Display.ColorObject;
          const i = (y * size + x) * 4;
          img.data[i] = c.r;
          img.data[i + 1] = c.g;
          img.data[i + 2] = c.b;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      tex.refresh();
    }

    const rim = this.add.graphics();
    rim.fillStyle(YELLOW, 1);
    rim.fillCircle(WHEEL.x, WHEEL.y, WHEEL.r + 12);
    rim.fillStyle(0x1a102e, 1);
    rim.fillCircle(WHEEL.x, WHEEL.y, WHEEL.r + 5);
    root.add(rim);
    root.add(this.add.image(WHEEL.x, WHEEL.y, 'color_wheel'));
    root.add(this.add.circle(WHEEL.x, WHEEL.y, 21, 0x1a102e)); // the record's middle

    this.handle = this.add.circle(WHEEL.x, WHEEL.y, 18, 0xffffff).setStrokeStyle(4, 0xffffff);
    const handleOutline = this.add.circle(0, 0, 22).setStrokeStyle(3, 0x1a102e);
    root.add([this.handle, handleOutline]);
    const follow = () => handleOutline.setPosition(this.handle.x, this.handle.y);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, follow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.POST_UPDATE, follow));

    // click or drag on the wheel
    const hit = this.add.circle(WHEEL.x, WHEEL.y, WHEEL.r + 10, 0x000000, 0.001).setInteractive({ useHandCursor: true });
    root.add(hit);
    let dragging = false;
    const pick = (p: Phaser.Input.Pointer) => {
      const lx = (p.x - root.x) / root.scaleX - WHEEL.x;
      const ly = (p.y - root.y) / root.scaleY - WHEEL.y;
      this.hue = (Phaser.Math.RadToDeg(Math.atan2(ly, lx)) + 360) % 360;
      this.sat = Phaser.Math.Clamp(Math.sqrt(lx * lx + ly * ly) / WHEEL.r, 0, 1);
      if (this.val < 0.15) this.val = 0.65; // picking a color from black: make it visible
      this.refresh();
    };
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
      dragging = true;
      pick(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (dragging) pick(p);
    });
    this.input.on('pointerup', () => {
      dragging = false;
    });
  }

  // ---------- Light / Dark slider ----------

  private addSlider(root: Phaser.GameObjects.Container) {
    const h = SLIDER.bottom - SLIDER.top;
    root.add(
      this.add.text(SLIDER.x, SLIDER.top - 35, 'Light', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: MENU_PURPLE }).setOrigin(0.5),
    );
    root.add(
      this.add.text(SLIDER.x, SLIDER.bottom + 37, 'Dark', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: MENU_PURPLE }).setOrigin(0.5),
    );
    const border = this.add.graphics();
    border.fillStyle(0xffffff, 1);
    border.fillRoundedRect(SLIDER.x - SLIDER.w / 2 - 5, SLIDER.top - 5, SLIDER.w + 10, h + 10, 30);
    root.add(border);

    const key = 'hand_slider';
    if (this.textures.exists(key)) this.textures.remove(key);
    this.sliderTex = this.textures.createCanvas(key, SLIDER.w, h)!;
    root.add(this.add.image(SLIDER.x, SLIDER.top, key).setOrigin(0.5, 0));

    this.knob = this.add.circle(SLIDER.x, SLIDER.top, 26, YELLOW).setStrokeStyle(5, 0xffffff);
    root.add(this.knob);

    const hit = this.add.zone(SLIDER.x, (SLIDER.top + SLIDER.bottom) / 2, 110, h + 40).setInteractive({ useHandCursor: true });
    root.add(hit);
    let dragging = false;
    const pick = (p: Phaser.Input.Pointer) => {
      const ly = (p.y - root.y) / root.scaleY;
      this.val = Phaser.Math.Clamp(1 - (ly - SLIDER.top) / h, 0, 1);
      this.refresh();
    };
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
      dragging = true;
      pick(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (dragging) pick(p);
    });
    this.input.on('pointerup', () => {
      dragging = false;
    });
  }

  private drawSlider() {
    const ctx = this.sliderTex.getContext();
    const h = SLIDER.bottom - SLIDER.top;
    const top = Phaser.Display.Color.HSVToRGB(this.hue / 360, this.sat, 1) as Phaser.Types.Display.ColorObject;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgb(${top.r},${top.g},${top.b})`);
    grad.addColorStop(1, 'rgb(8,5,4)');
    ctx.clearRect(0, 0, SLIDER.w, h);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(0, 0, SLIDER.w, h, SLIDER.w / 2);
    ctx.fill();
    this.sliderTex.refresh();
  }

  // ---------- Live preview of both hands ----------

  private addPreviews(root: Phaser.GameObjects.Container) {
    (['L', 'R'] as const).forEach((side, i) => {
      // Build each whole hand once (palm + fingers), small, in the original light color
      const base = this.textures.get(`hand_${side}_base`).getSourceImage() as HTMLImageElement;
      const light = document.createElement('canvas');
      light.width = Math.round(base.width * PREVIEW_SCALE);
      light.height = Math.round(base.height * PREVIEW_SCALE);
      const ctx = light.getContext('2d')!;
      ctx.scale(PREVIEW_SCALE, PREVIEW_SCALE);
      ctx.drawImage(base, 0, 0);
      for (const [key, x, y] of FINGER_SPOTS[side]) {
        ctx.drawImage(this.textures.get(key).getSourceImage() as HTMLImageElement, x, y + 2);
      }
      const texKey = `hand_preview_${side}`;
      if (this.textures.exists(texKey)) this.textures.remove(texKey);
      const tex = this.textures.createCanvas(texKey, light.width, light.height)!;
      this.previews.push({ light, tex });
      // the hand pictures have empty space on top; center the visible hand
      root.add(this.add.image(i === 0 ? 1255 : 1590, 420, texKey).setOrigin(side === 'L' ? 0.51 : 0.49, 0.505));
    });
  }

  private drawPreviews(hex: string) {
    for (const { light, tex } of this.previews) {
      const ctx = tex.getContext();
      ctx.clearRect(0, 0, light.width, light.height);
      ctx.drawImage(light, 0, 0);
      const img = ctx.getImageData(0, 0, light.width, light.height);
      recolorPixels(img.data, hex);
      ctx.putImageData(img, 0, 0);
      tex.refresh();
    }
  }

  // ---------- 14 quick colors ----------

  private addSwatches(root: Phaser.GameObjects.Container) {
    SWATCHES.forEach((hex, i) => {
      const x = 1130 + Math.round(93.1 * (i % 7));
      const y = i < 7 ? 700 : 788;
      const ring = this.add.circle(x, y, 37, 0x481b6f).setVisible(false);
      const dot = this.add.circle(x, y, 30, Phaser.Display.Color.HexStringToColor(hex).color).setStrokeStyle(5, 0xffffff);
      dot.setInteractive({ useHandCursor: true });
      dot.on('pointerdown', () => this.setColor(hex));
      dot.on('pointerover', () => this.tweens.add({ targets: dot, scale: 1.1, duration: 90 }));
      dot.on('pointerout', () => this.tweens.add({ targets: dot, scale: 1, duration: 90 }));
      root.add([ring, dot]);
      this.swatchRings.push({ ring, hex });
    });
  }

  // ---------- Color state ----------

  private currentHex(): string {
    const c = Phaser.Display.Color.HSVToRGB(this.hue / 360, this.sat, this.val) as Phaser.Types.Display.ColorObject;
    return Phaser.Display.Color.RGBToString(c.r, c.g, c.b, 255, '#').toLowerCase();
  }

  private setColor(hex: string) {
    const c = Phaser.Display.Color.HexStringToColor(hex);
    const hsv = Phaser.Display.Color.RGBToHSV(c.red, c.green, c.blue) as Phaser.Types.Display.HSVColorObject;
    this.hue = hsv.h * 360;
    this.sat = hsv.s;
    this.val = hsv.v;
    this.refresh(hex.toLowerCase());
  }

  /** Update everything after the color changed. */
  private refresh(exactHex?: string) {
    const hex = exactHex ?? this.currentHex();
    const a = Phaser.Math.DegToRad(this.hue);
    this.handle.setPosition(WHEEL.x + Math.cos(a) * this.sat * WHEEL.r, WHEEL.y + Math.sin(a) * this.sat * WHEEL.r);
    this.handle.setFillStyle(Phaser.Display.Color.HexStringToColor(hex).color);
    this.knob.setY(SLIDER.top + (1 - this.val) * (SLIDER.bottom - SLIDER.top));
    this.drawSlider();
    this.drawPreviews(hex);
    for (const s of this.swatchRings) s.ring.setVisible(s.hex === hex);
    this.draft = hex;
  }

  private close(save: boolean) {
    if (this.closing) return;
    this.closing = true;
    if (save) {
      const hex = this.draft;
      updateSave(this, (s) => ({ ...s, settings: { ...s.settings, handColor: hex } }));
    }
    if (this.scene.isSleeping(this.from)) this.scene.wake(this.from);
    else this.scene.resume(this.from);
    this.scene.stop();
  }
}

