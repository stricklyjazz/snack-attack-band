import Phaser from 'phaser';
import { poseFile, poseKey } from './band';
import { bossOf, type Member } from './boss';
import { COURSE } from './newKeys';
import { WORLD_ORDER, getSave, nextPlace } from './save';

/*
 * Snack Attack Band - "NEW BAND MEMBER!" (after beating a world's boss).
 *
 * - Pink banner with gold stars, confetti falling the whole time.
 * - The new member (Dottie for Disco Club) in a spotlight, dancing with pose
 *   swaps on the beat (dab, mirrored dab, perform, cheer), no bouncing.
 * - Name card: "Dottie Dough" / "Backup singer · Pop".
 * - "Next song" (or Enter): the first song of the next world (Pizza Rock).
 * - "Meet the band": opens MEET THE BAND on top; Back returns here.
 * - Esc: back to the stages.
 *
 * Start it with:  this.scene.start('NewMemberScene', { world: 'disco_club' })
 */

const DESIGN_W = 1920;
const DESIGN_H = 1080;
const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';
const YELLOW = 0xffd633;
const PINK = 0xff4f9a;
const PANEL = 0x12082d;
const NAVY_TEXT = '#3c145a';

const FEET = { x: 960, y: 875 };
const MEMBER_HEIGHT = 610;
const DANCE = [
  { pose: 'dab', flip: false },
  { pose: 'dab', flip: true },
  { pose: 'perform', flip: false },
  { pose: 'cheer', flip: false },
  { pose: 'dab', flip: true },
  { pose: 'dab', flip: false },
  { pose: 'perform', flip: true },
  { pose: 'cheer', flip: false },
];
const BEAT_MS = 450;

type Data = { world?: string; arrival?: boolean };

/*
 * Friends who join when you ARRIVE in a world (not after its boss).
 * Shelly is waiting at the Grand Concert Hall: right after Gouda Gus joins,
 * "Next song" shows her NEW BAND MEMBER screen, then the hall's first song.
 */
const ARRIVALS: Record<string, Member> = {
  grand_concert_hall: { id: 'shelly', name: 'Shelly', role: 'Maracas', style: 'Latin' },
};


export default class NewMemberScene extends Phaser.Scene {
  private world = 'disco_club';
  private member!: Member;
  private root!: Phaser.GameObjects.Container;
  private leaving = false;
  private arrival = false;

  constructor() {
    super('NewMemberScene');
  }

  init(data: Data) {
    this.world = data?.world && bossOf(data.world) ? data.world : 'disco_club';
    this.arrival = !!data?.arrival && !!ARRIVALS[this.world];
    this.member = this.arrival ? ARRIVALS[this.world] : bossOf(this.world)!.newMember;
    this.leaving = false;
  }

  preload() {
    this.load.image(`stage_${this.world}`, `backgrounds/${this.world}.png`);
    const id = this.member.id;
    for (const pose of ['dab', 'perform', 'cheer', 'drums']) {
      if (pose === 'drums' && id !== 'brain_freeze') continue;
      this.load.image(poseKey(id, pose), poseFile(id, pose)); // band.ts picks Shelly's / Brain Freeze's pictures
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
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0420, 0.3);

    const fit = Math.min(W / DESIGN_W, H / DESIGN_H);
    this.root = this.add.container((W - DESIGN_W * fit) / 2, (H - DESIGN_H * fit) / 2);
    this.root.setScale(fit);
    const root = this.root;

    this.addSpotlight(root);
    this.addMember(root);
    this.addNameCard(root);
    this.addBanner(root);
    this.addButtons(root);
    this.startConfetti(root);

    this.input.keyboard?.on('keydown-ENTER', () => this.nextSong());
    this.input.keyboard?.on('keydown-SPACE', () => this.nextSong());
    this.input.keyboard?.on('keydown-ESC', () => this.goTo('WorldPickerScene'));
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ---------- Pieces ----------

  private addBanner(root: Phaser.GameObjects.Container) {
    const w = 794;
    const h = 106;
    const g = this.add.graphics();
    g.fillStyle(PINK, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(6, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 3, 'NEW BAND MEMBER!', { fontFamily: FONT, fontSize: '68px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    const banner = this.add.container(960, 115, [g, t]);
    root.add(banner);
    banner.setScale(0);
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut', delay: 150 });

    // Gold stars on both sides, twinkling
    const stars = [
      [500, 112, 34],
      [450, 168, 19],
      [1420, 112, 34],
      [1470, 168, 19],
    ];
    stars.forEach(([x, y, r], i) => {
      const s = this.add.graphics({ x, y });
      s.fillStyle(YELLOW, 1);
      s.fillPoints(this.starPoints(r, r * 0.45), true);
      root.add(s);
      s.setScale(0);
      this.tweens.add({ targets: s, scale: 1, duration: 300, delay: 400 + i * 80, ease: 'Back.easeOut' });
      this.tweens.add({ targets: s, angle: 18, duration: 700, delay: 800 + i * 150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
  }

  /** A white spotlight from the disco ball down onto the dance floor. */
  private addSpotlight(root: Phaser.GameObjects.Container) {
    const g = this.add.graphics();
    for (let i = 0; i < 10; i++) {
      const spread = 120 + i * 24;
      g.fillStyle(0xf2ecff, 0.03);
      g.fillTriangle(960 - 40, 170, 960 - spread - 120, 880, 960 + spread + 120, 880);
      g.fillTriangle(960 + 40, 170, 960 - spread - 120, 880, 960 + spread + 120, 880);
    }
    for (let r = 380; r > 120; r -= 20) {
      g.fillStyle(0xf2ecff, 0.05);
      g.fillEllipse(960, 880, r * 2, r * 0.3);
    }
    g.setBlendMode(Phaser.BlendModes.ADD);
    root.add(g);
  }

  /** The new member dances: one pose per beat. */
  private addMember(root: Phaser.GameObjects.Container) {
    const id = this.member.id;
    // Brain Freeze plays his ice drum kit the whole time (one picture, so his size never jumps)
    const drummer = id === 'brain_freeze';
    const m = this.add.image(FEET.x, FEET.y, poseKey(id, drummer ? 'drums' : 'dab')).setOrigin(0.5, 1);
    const scale = MEMBER_HEIGHT / m.height;
    m.setScale(0);
    root.add(m);
    // Pops onto the stage, then dances
    this.tweens.add({
      targets: m,
      scale,
      duration: 450,
      ease: 'Back.easeOut',
      delay: 300,
      onComplete: () => {
        let beat = 0;
        const next = () => {
          const move = DANCE[beat % DANCE.length];
          if (drummer) {
            // bang on the beat: a quick squash instead of a pose swap
            this.tweens.add({ targets: m, scaleY: scale * 0.95, duration: 90, yoyo: true });
            beat++;
            this.time.delayedCall(BEAT_MS, next);
            return;
          }
          m.setTexture(poseKey(id, move.pose)).setFlipX(move.flip);
          beat++;
          this.time.delayedCall(BEAT_MS, next);
        };
        this.time.delayedCall(BEAT_MS, next);
      },
    });
  }

  private addNameCard(root: Phaser.GameObjects.Container) {
    const w = 714;
    const h = 139;
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
    g.lineStyle(5, YELLOW, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 30);
    const name = this.add
      .text(0, -22, this.member.name, { fontFamily: FONT, fontSize: '54px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5);
    const role = this.add
      .text(0, 36, `${this.member.role}  ·  ${this.member.style}`, {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: '700',
        color: '#ffb3e0',
      })
      .setOrigin(0.5);
    const card = this.add.container(960, 967, [g, name, role]);
    root.add(card);
    card.setAlpha(0).setY(1007);
    this.tweens.add({ targets: card, alpha: 1, y: 967, duration: 400, delay: 700, ease: 'Back.easeOut' });
  }

  private addButtons(root: Phaser.GameObjects.Container) {
    const meet = this.makeButton(root, 270, 985, 'Meet the band', false);
    meet.on('pointerdown', () => {
      if (this.leaving) return;
      this.scene.launch('MeetBandScene', { from: 'NewMemberScene' });
      this.scene.pause();
    });
    // after Brain Freeze joins (the last world), the button goes to the big ending
    const last = !this.arrival && this.world === 'grand_concert_hall';
    const next = this.makeButton(root, 1650, 985, last ? 'The big finale!' : 'Next song', true);
    next.on('pointerdown', () => this.nextSong());
    this.tweens.add({ targets: next, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private makeButton(root: Phaser.GameObjects.Container, x: number, y: number, text: string, yellow: boolean) {
    const w = 416;
    const h = 88;
    const btn = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(yellow ? YELLOW : PANEL, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(5, 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const t = this.add
      .text(0, 1, text, { fontFamily: FONT, fontSize: '38px', fontStyle: '700', color: yellow ? NAVY_TEXT : '#ffffff' })
      .setOrigin(0.5);
    btn.add([g, t]);
    btn.setSize(w, h);
    btn.setInteractive({ useHandCursor: true });
    if (!yellow) {
      btn.on('pointerover', () => this.tweens.add({ targets: btn, scale: 1.06, duration: 100 }));
      btn.on('pointerout', () => this.tweens.add({ targets: btn, scale: 1, duration: 100 }));
    }
    root.add(btn);
    return btn;
  }

  /** Confetti keeps falling the whole time. */
  private startConfetti(root: Phaser.GameObjects.Container) {
    const colors = [0xffd633, 0xff8fc8, 0x78dc8c, 0x7fd8ff, 0xb68cff, 0xff5fa2];
    const drop = (startY: number) => {
      const c = this.add.image(Phaser.Math.Between(0, 1920), startY, 'confetti');
      c.setTint(Phaser.Utils.Array.GetRandom(colors)).setAngle(Phaser.Math.Between(0, 180));
      c.setScale(Phaser.Math.FloatBetween(0.9, 1.5));
      root.addAt(c, 1); // behind the member, banner and buttons
      this.tweens.add({
        targets: c,
        y: 1110,
        x: c.x + Phaser.Math.Between(-140, 140),
        angle: c.angle + Phaser.Math.Between(240, 720),
        duration: Phaser.Math.Between(3500, 6000) * ((1110 - startY) / 1130),
        ease: 'Linear',
        onComplete: () => c.destroy(),
      });
    };
    for (let i = 0; i < 70; i++) drop(Phaser.Math.Between(-40, 1050)); // already falling
    this.time.addEvent({ delay: 90, loop: true, callback: () => drop(-20) });
  }

  // ---------- Leaving ----------

  /** Next song: the first place in the next world (Pizza Rock after Disco Club). */
  private nextSong() {
    if (!this.arrival && this.world === 'grand_concert_hall') {
      this.goTo('EndingScene');
      return;
    }
    // after Gouda Gus: Shelly is waiting at the Grand Concert Hall
    const nextWorld = WORLD_ORDER[WORLD_ORDER.indexOf(this.world) + 1];
    if (!this.arrival && nextWorld && ARRIVALS[nextWorld]) {
      this.goTo('NewMemberScene', { world: nextWorld, arrival: true });
      return;
    }
    // an arrival stays in its own world; after a boss, go on to the next world
    const next = this.arrival ? this.world : nextWorld;
    if (!next) {
      this.goTo('WorldPickerScene');
      return;
    }
    this.registry.set('currentWorld', next);
    const { step, song } = nextPlace(getSave(this), next);
    if (COURSE[step]?.kind === 'lesson' && song === 0) this.goTo('NewKeysScene', { step });
    else this.goTo('LessonScene', { step, song });
  }

  private goTo(sceneKey: string, data?: object) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(sceneKey, data));
  }

  private starPoints(outer: number, inner: number) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return pts;
  }
}
