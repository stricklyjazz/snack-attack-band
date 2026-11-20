import type Phaser from 'phaser';

/*
 * Snack Attack Band - ALL THE SOUNDS (picked by the user and his son on the
 * Sound Test page, 3 rounds, November 2026).
 *
 * Everything is made by code with the browser's Web Audio API: no sound files,
 * nothing to license. Two volume knobs from Settings: Music and Sounds (0 to 1).
 *
 *   playMusic('disco_club')      a world beat (loops until changed)
 *   playMusic(bossBeat(world))   that world's boss fight beat
 *   stopMusic()
 *   sfx('pop')                   a short sound (see SFX below)
 *   jingle('trap_bells')         a short tune (boss beaten, new band member)
 *   duckMusic(true)              music quieter (during lessons, while typing)
 *   setVolumes(music, sounds)    from Settings
 *   attachSounds(game)           once, in GameCanvas: button clicks, screen
 *                                sounds, menu music, volumes for every scene
 *
 * Browsers only allow sound after the first click or key press; until then
 * everything waits quietly and starts on the first tap.
 */

// ===================== engine =====================

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let crunch: WaveShaperNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let musicVol = 0.8;
let sfxVol = 0.6;
let ducked = false;
const DUCK = 0.45; // "quietly" during lessons

function ac(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus.connect(comp);
    sfxBus.connect(comp);
    applyVolumes();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    crunch = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh((i / 128 - 1) * 4);
    crunch.curve = curve;
    crunch.connect(musicBus);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
  return ctx;
}

let muted = false; // the title's "Sound off" button

function applyVolumes() {
  const on = muted ? 0 : 1;
  if (musicBus) musicBus.gain.value = on * musicVol * (ducked ? DUCK : 1);
  if (sfxBus) sfxBus.gain.value = on * sfxVol;
}

/** The title's Sound on / Sound off button: silences ALL music and sounds. */
export function setMuted(off: boolean) {
  muted = off;
  applyVolumes();
}

/** Settings sliders (0 to 1). */
export function setVolumes(music: number, sounds: number) {
  musicVol = Math.max(0, Math.min(1, music));
  sfxVol = Math.max(0, Math.min(1, sounds));
  applyVolumes();
}

/** Music quieter while typing in a lesson. */
export function duckMusic(on: boolean) {
  ducked = on;
  applyVolumes();
}

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type ToneOpts = { f?: number; type?: OscillatorType; t?: number; d?: number; v?: number; a?: number; to?: number; lp?: number; det?: number; out?: AudioNode | null };
let target: 'music' | 'sfx' = 'sfx'; // which bus the drawing functions use

function tone({ f = 440, type = 'sine', t = 0, d = 0.2, v = 0.2, a = 0.005, to = 0, lp = 0, det = 0, out = null }: ToneOpts) {
  const c = ac();
  if (!c) return;
  const now = c.currentTime + Math.max(0, t);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.detune.value = det;
  o.frequency.setValueAtTime(f, now);
  if (to) o.frequency.exponentialRampToValueAtTime(to, now + d);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(v, now + a);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  let n: AudioNode = o;
  if (lp) {
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = lp;
    o.connect(fl);
    n = fl;
  }
  n.connect(g);
  g.connect(out ?? (target === 'music' ? musicBus! : sfxBus!));
  o.start(now);
  o.stop(now + d + 0.05);
}

type NoiseOpts = { t?: number; d?: number; v?: number; type?: BiquadFilterType; f?: number; to?: number; q?: number };
function noise({ t = 0, d = 0.1, v = 0.2, type = 'highpass', f = 1000, to = 0, q = 0.8 }: NoiseOpts) {
  const c = ac();
  if (!c || !noiseBuf) return;
  const now = c.currentTime + Math.max(0, t);
  const s = c.createBufferSource();
  const fl = c.createBiquadFilter();
  const g = c.createGain();
  s.buffer = noiseBuf;
  fl.type = type;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(f, now);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, now + d);
  g.gain.setValueAtTime(v, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  s.connect(fl);
  fl.connect(g);
  g.connect(target === 'music' ? musicBus! : sfxBus!);
  s.start(now);
  s.stop(now + d + 0.05);
}

const chord = (notes: number[], o: ToneOpts) => notes.forEach((m) => tone({ ...o, f: hz(m) }));
const saw = (notes: number[], o: ToneOpts) => notes.forEach((m) => [-14, 0, 14].forEach((det) => tone({ type: 'sawtooth', lp: 3200, ...o, f: hz(m), det, v: o.v ?? 0.03 })));

// drums and instruments
const kick = (t: number, v = 0.9) => tone({ f: 150, to: 42, d: 0.32, v, t });
const snare = (t: number, v = 0.35) => {
  noise({ t, d: 0.16, v, f: 1400 });
  tone({ f: 190, type: 'triangle', d: 0.1, v: v * 0.6, t });
};
const hat = (t: number, v = 0.12, open = false) => noise({ t, d: open ? 0.22 : 0.045, v, f: 7500 });
const clap = (t: number, v = 0.3) => [0, 0.012, 0.024].forEach((x) => noise({ t: t + x, d: 0.12, v, type: 'bandpass', f: 1600, q: 1.2 }));
const rim = (t: number, v = 0.25) => tone({ f: 1700, type: 'square', d: 0.03, v, t, lp: 3000 });
const ride = (t: number, v = 0.09) => {
  noise({ t, d: 0.4, v, type: 'bandpass', f: 6500, q: 2 });
  tone({ f: 3150, type: 'triangle', d: 0.35, v: v * 0.25, t });
};
const tom = (t: number, m: number, v = 0.5) => tone({ f: hz(m), to: hz(m - 7), d: 0.3, v, t });
const crash = (t: number, v = 0.2) => noise({ t, d: 1.2, v, f: 5000 });
const k808 = (t: number, m = 36, d = 0.6, v = 0.6) => tone({ f: hz(m + 12), to: hz(m), d, v, t });
const shaker = (t: number, v = 0.05) => noise({ t, d: 0.05, v, type: 'bandpass', f: 9000, q: 1 });
const brush = (t: number, v = 0.08) => noise({ t, d: 0.3, v, type: 'bandpass', f: 3500, to: 2000, q: 0.7 });
const scratch = (t: number) => {
  noise({ t, d: 0.09, v: 0.3, type: 'bandpass', f: 800, to: 3000, q: 4 });
  noise({ t: t + 0.1, d: 0.09, v: 0.3, type: 'bandpass', f: 3000, to: 700, q: 4 });
};
const riser = (t: number, d = 1, v = 0.15) => noise({ t, d, v, type: 'bandpass', f: 400, to: 6000, q: 1.5 });
const horn = (m: number, t: number, d: number, v = 0.08) => {
  tone({ f: hz(m), type: 'sawtooth', d, v, a: 0.03, lp: 1500, t });
  tone({ f: hz(m), type: 'sawtooth', d, v: v * 0.6, a: 0.03, lp: 1500, t, det: 8 });
};
const piano = (notes: number[], t: number, d = 0.5, v = 0.07) =>
  notes.forEach((m) => {
    tone({ f: hz(m), type: 'triangle', d, v, t });
    tone({ f: hz(m + 12), type: 'sine', d: d * 0.6, v: v * 0.3, t });
  });
const vibes = (m: number, t: number, v = 0.12) => {
  tone({ f: hz(m), d: 1.0, v, t });
  tone({ f: hz(m + 24), d: 0.3, v: v * 0.2, t });
};
const gtr = (root: number, t: number, d = 0.3, v = 0.07, mute = false) =>
  [0, 7, 12].forEach((x) => tone({ f: hz(root + x), type: 'sawtooth', d: mute ? 0.08 : d, v, lp: mute ? 900 : 2600, t, out: crunch }));
function wobble(m: number, t: number, d: number, rate: number, v = 0.16) {
  const c = ac();
  if (!c) return;
  const now = c.currentTime + Math.max(0, t);
  const o = c.createOscillator();
  const fl = c.createBiquadFilter();
  const g = c.createGain();
  const lfo = c.createOscillator();
  const lg = c.createGain();
  o.type = 'sawtooth';
  o.frequency.value = hz(m);
  fl.type = 'lowpass';
  fl.frequency.value = 500;
  fl.Q.value = 8;
  lfo.frequency.value = rate;
  lg.gain.value = 420;
  lfo.connect(lg);
  lg.connect(fl.frequency);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(v, now + 0.01);
  g.gain.setValueAtTime(v, now + d - 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(fl);
  fl.connect(g);
  g.connect(musicBus!);
  o.start(now);
  lfo.start(now);
  o.stop(now + d + 0.05);
  lfo.stop(now + d + 0.05);
}

// ===================== the beats (16 steps per bar) =====================

type Beat = { bpm: number; swing?: number; steps?: number /* steps per bar: 16 (4 beats) or 12 (3 beats) */; step: (i: number, bar: number, t: number, step: number) => void };

const BEATS: Record<string, Beat> = {
  // ---- worlds ----
  disco_club: { bpm: 116, step(i, bar, t) { // boogie disco (round 2, B)
    const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
    const ch = chords[bar % 4];
    const r = ch[0] - 24;
    if (i % 4 === 0) kick(t);
    if (i === 4 || i === 12) { snare(t, 0.2); clap(t, 0.2); }
    shaker(t, i % 2 ? 0.03 : 0.05);
    if (i % 4 === 2) hat(t, 0.09, true);
    const bass: Record<number, number> = { 0: 0, 3: 12, 6: 0, 8: 7, 10: 12, 11: 10, 14: 7 };
    if (i in bass) tone({ f: hz(r + bass[i]), type: 'sawtooth', d: 0.18, v: 0.2, lp: 900, t });
    if (i === 2 || i === 10) piano(ch, t, 0.3, 0.05);
    if (i === 0) saw(ch.map((m) => m + 12), { d: 3.6, v: 0.006, a: 1, t });
  } },
  pizza_rock: { bpm: 126, step(i, bar, t) { // classic rock riff (round 3, A)
    const riff: Record<number, number> = { 0: 40, 3: 40, 6: 45, 8: 40, 11: 43, 14: 45 };
    const turn = bar % 4 === 3;
    if (i === 0 || i === 8 || i === 10) kick(t);
    if (i === 4 || i === 12) snare(t, 0.5);
    if (i % 2 === 0) hat(t, 0.07, i % 4 === 2);
    if (i in riff) gtr(turn && i >= 8 ? riff[i] + 2 : riff[i], t, 0.28, 0.065);
    else if (i % 2 === 1) gtr(40, t, 0.08, 0.04, true);
    if (i % 4 === 0) tone({ f: hz(28), type: 'triangle', d: 0.3, v: 0.3, t });
    if (i === 0 && bar % 4 === 0) crash(t, 0.14);
  } },
  ice_cream_disco: { bpm: 84, swing: 0.25, step(i, bar, t) { // R&B groove (kept)
    const ch = [[63, 67, 70, 74], [60, 63, 67, 70], [56, 60, 63, 67], [58, 62, 65, 69]][bar % 4];
    if (i === 0 || i === 3 || i === 10) kick(t, 0.8);
    if (i === 4 || i === 12) { snare(t, 0.22); clap(t, 0.18); }
    hat(t, i % 2 ? 0.035 : 0.06);
    if (i === 0 || i === 7 || i === 10) tone({ f: hz(ch[0] - 24), d: 0.4, v: 0.3, t });
    if (i === 0 || i === 10) { chord(ch, { type: 'sine', d: 1.2, v: 0.05, a: 0.02, t }); chord(ch, { type: 'triangle', d: 0.6, v: 0.025, t }); }
  } },
  fruit_reggae: { bpm: 74, step(i, bar, t) { // reggae one-drop (kept)
    const root = [57, 62, 57, 64][bar % 4];
    if (i === 8) { kick(t); rim(t); }
    if (i % 2 === 0) hat(t, 0.04);
    if (i % 4 === 2) chord([root, root + 3, root + 7].map((m) => m + 12), { type: 'square', d: 0.09, v: 0.035, lp: 2400, t });
    const bass: Record<number, number> = { 0: 0, 3: 0, 6: 7, 10: 5, 12: 3 };
    if (i in bass) tone({ f: hz(root - 24 + bass[i]), d: 0.3, v: 0.32, t });
  } },
  cheese_jazz: { bpm: 112, swing: 0.33, step(i, bar, t) { // cool lounge (round 2, B)
    const prog = [{ r: 48, c: [64, 67, 71, 74] }, { r: 45, c: [60, 64, 67, 71] }, { r: 50, c: [65, 69, 72, 76] }, { r: 43, c: [65, 69, 71, 76] }];
    const p = prog[bar % 4];
    if (i === 4 || i === 12) brush(t, 0.1);
    if ([0, 6, 8, 14].includes(i)) ride(t, 0.05);
    if (i === 0 || i === 8) tone({ f: hz(p.r - 12 + (i ? 7 : 0)), type: 'triangle', d: 0.6, v: 0.34, t });
    if (i === 0) piano(p.c, t, 1.2, 0.04);
    if (i % 4 === 2 || i === 0) vibes(p.c[(i / 2 + bar) % 4] + 12, t, 0.07);
  } },
  grand_concert_hall: { bpm: 140, step(i, bar, t, step) { // epic trap (round 3, B)
    const prog = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]];
    const ch = prog[bar % 4];
    if (i === 0 || i === 10) k808(t, ch[0] - 24, 0.7, 0.6);
    if (i === 8) { snare(t, 0.45); clap(t, 0.3); }
    hat(t, 0.06);
    if (i === 14 || (bar % 2 && i === 6)) for (let r = 1; r < 4; r++) hat(t + (r * step) / 4, 0.05);
    if (i === 0) {
      chord(ch.map((m) => m + 12), { type: 'sine', d: 2.4, v: 0.05, a: 0.4, t });
      ch.forEach((m) => horn(m, t, 0.5, 0.035));
      if (bar % 4 === 0) crash(t, 0.13);
    }
    if (i === 6) ch.forEach((m) => horn(m, t, 0.25, 0.03));
  } },
  // ---- boss fights (a different one for every boss) ----
  boss_disco_club: { bpm: 140, step(i, bar, t) { // the original boss beat
    const root = [40, 40, 41, 38][bar % 4];
    if (i === 0 || i === 8 || i === 10) kick(t);
    if (i === 4 || i === 12) snare(t, 0.35);
    hat(t, i % 4 === 2 ? 0.07 : 0.035);
    tone({ f: hz(root - 12 + (i % 4 === 3 ? 12 : 0)), type: 'sawtooth', d: 0.1, v: 0.14, lp: 900, t });
    if (i === 0) chord([root + 24, root + 27, root + 31], { type: 'square', d: 0.35, v: 0.04, lp: 1800, t });
    if (i === 14) tom(t, 45, 0.35);
  } },
  boss_pizza_rock: { bpm: 92, swing: 0.3, step(i, bar, t) { // hip-hop boom bap
    const root = [45, 45, 43, 41][bar % 4];
    if (i === 0 || i === 7 || i === 10) kick(t, 0.9);
    if (i === 4 || i === 12) snare(t, 0.45);
    if (i % 2 === 0) hat(t, 0.07);
    if (i === 0 || i === 10) tone({ f: hz(root - 12), d: 0.5, v: 0.4, t });
    if (i === 0 || i === 3 || i === 8) piano([root + 12, root + 15, root + 19], t, 0.25, 0.05);
    if (bar % 2 === 1 && i === 14) scratch(t);
  } },
  boss_ice_cream_disco: { bpm: 140, step(i, bar, t, step) { // EDM dubstep wobble
    const root = [40, 40, 43, 38][bar % 4];
    if (i === 0 || i === 10) kick(t, 1);
    if (i === 8) { snare(t, 0.5); clap(t, 0.3); }
    if (i % 2 === 0) hat(t, 0.05);
    if (i === 0) wobble(root - 12, t, step * 6, 3);
    if (i === 8) wobble(root - 12 + (bar % 2 ? 3 : 0), t, step * 6, 6);
  } },
  boss_fruit_reggae: { bpm: 140, step(i, bar, t, step) { // hip-hop trap
    const root = [38, 38, 41, 36][bar % 4];
    if (i === 0 || i === 11) k808(t, root, 0.7, 0.55);
    if (i === 8) { snare(t, 0.4); clap(t, 0.25); }
    hat(t, 0.06);
    if (i === 6 || i === 14) { hat(t + step / 3, 0.05); hat(t + (2 * step) / 3, 0.05); }
    if (i % 4 === 0) tone({ f: hz([74, 77, 76, 72][i / 4] + (bar % 2 ? 0 : -2)), type: 'sine', d: 0.4, v: 0.08, t });
  } },
  boss_cheese_jazz: { bpm: 128, step(i, bar, t) { // EDM electro house
    const root = [45, 45, 41, 43][bar % 4];
    if (i % 4 === 0) kick(t);
    if (i === 4 || i === 12) clap(t, 0.3);
    if (i % 4 === 2) { hat(t, 0.1, true); tone({ f: hz(root - 12), type: 'square', d: 0.14, v: 0.12, lp: 1200, t }); }
    if (i === 0 || i === 3 || i === 6) saw([root + 12, root + 15, root + 19], { d: 0.14, v: 0.012, t });
    if (bar % 4 === 3 && i === 0) riser(t, (60 / 128) * 4, 0.12);
  } },
  boss_grand_concert_hall: { bpm: 128, step(i, bar, t) { // EDM big drop
    const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const ch = prog[bar % 4];
    if (i % 4 === 0) kick(t, 1);
    if (i === 4 || i === 12) { clap(t, 0.35); snare(t, 0.2); }
    if (i % 4 === 2) { hat(t, 0.1, true); saw(ch.map((m) => m + 12), { d: 0.18, v: 0.014, t }); }
    if (i % 2 === 0) tone({ f: hz(ch[0] - 24), type: 'sawtooth', d: 0.1, v: 0.14, lp: 600, t });
    if (i === 0 && bar % 4 === 0) crash(t, 0.15);
    if (i % 2 === 0) saw([ch[(i / 2) % 3] + 24], { d: 0.1, v: 0.008, t });
  } },
};

// ===================== the song maker =====================
//
// Every lesson gets ITS OWN song. Each world has a style (the beat picked on
// the Sound Test page sets the feel), and a "seed" number picks the key, the
// chords, the drum groove, the speed and a melody - so no two lessons sound
// the same. Screens (title, world map, song complete...) get their own songs
// the same way. The 8-bar melody goes: tune, tune again, tune up high, ending.

type Ctx = { root: number; next: number; ch: number[]; bar: number; r: () => number };
type Style = {
  bpm: [number, number];
  swing?: number;
  scales: number[][];
  roots: [number, number]; // the key: lowest and highest root note
  progs: number[][]; // 4 chords, as steps of the scale
  sevenths?: boolean;
  drums: ((i: number, bar: number, t: number, step: number) => void)[];
  bass: (i: number, c: Ctx, t: number, step: number) => void;
  comp: (i: number, c: Ctx, t: number, step: number) => void;
  lead: (m: number, t: number, d: number) => void;
  density: number; // how busy the melody is (0 to 1)
  leadUp?: number; // melody octave above the chords
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];

function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, list: T[]): T => list[Math.floor(r() * list.length)];
const deg = (scale: number[], root: number, d: number) => root + scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
const fill = (bar: number, i: number, t: number) => {
  if (bar % 8 === 7 && i >= 12) snare(t, 0.12 + (i - 12) * 0.05);
};

const STYLES: Record<string, Style> = {
  // ---- worlds (same feel as the picked world beats) ----
  disco: {
    bpm: [112, 122], scales: [MAJOR, DORIAN], roots: [50, 57], sevenths: true,
    progs: [[0, 5, 3, 4], [3, 2, 1, 0], [0, 3, 4, 3], [5, 3, 0, 4], [1, 4, 0, 5]],
    drums: [
      (i, bar, t) => { if (i % 4 === 0) kick(t); if (i === 4 || i === 12) { snare(t, 0.2); clap(t, 0.2); } shaker(t, i % 2 ? 0.03 : 0.05); if (i % 4 === 2) hat(t, 0.09, true); fill(bar, i, t); },
      (i, bar, t) => { if (i % 4 === 0) kick(t); if (i === 4 || i === 12) clap(t, 0.28); hat(t, i % 4 === 2 ? 0.1 : 0.04, i % 4 === 2); if (i === 0 && bar % 4 === 0) crash(t, 0.1); fill(bar, i, t); },
    ],
    bass: (i, c, t) => { if (i % 2 === 0) tone({ f: hz(c.root - 12 + (i % 4 === 2 ? 12 : 0)), type: 'sawtooth', d: 0.14, v: 0.18, lp: 900, t }); },
    comp: (i, c, t) => { if (i === 2 || i === 10) piano(c.ch, t, 0.3, 0.045); if (i === 0) saw(c.ch.map((m) => m + 12), { d: 3.4, v: 0.005, a: 1, t }); },
    lead: (m, t, d) => { tone({ f: hz(m), type: 'square', d, v: 0.035, lp: 2600, t }); tone({ f: hz(m + 12), type: 'triangle', d, v: 0.025, t }); },
    density: 0.5,
  },
  rock: {
    bpm: [120, 134], scales: [MIXO, MINOR, MAJOR], roots: [52, 57],
    progs: [[0, 6, 3, 0], [0, 3, 4, 3], [0, 4, 5, 3], [5, 3, 0, 4], [0, 0, 3, 4]],
    drums: [
      (i, bar, t) => { if (i === 0 || i === 8 || i === 10) kick(t); if (i === 4 || i === 12) snare(t, 0.5); if (i % 2 === 0) hat(t, 0.07, i % 4 === 2); if (i === 0 && bar % 4 === 0) crash(t, 0.14); if (bar % 8 === 7 && i >= 12) tom(t, 50 - (i - 12) * 3, 0.4); },
      (i, bar, t) => { if (i === 0 || i === 6 || i === 8) kick(t); if (i === 4 || i === 12) snare(t, 0.5); if (i % 2 === 0) ride(t, 0.06); if (i === 0 && bar % 2 === 0) crash(t, 0.12); fill(bar, i, t); },
    ],
    bass: (i, c, t) => { if (i % 2 === 0) tone({ f: hz(c.root - 24), type: 'triangle', d: 0.2, v: 0.28, t }); },
    comp: (i, c, t) => { if (i === 0 || i === 6 || i === 8 || i === 14) gtr(c.root - 12, t, 0.26, 0.06); else if (i % 2 === 1) gtr(c.root - 12, t, 0.08, 0.035, true); },
    lead: (m, t, d) => { tone({ f: hz(m), type: 'sawtooth', d, v: 0.04, lp: 2000, t }); tone({ f: hz(m), type: 'sawtooth', d, v: 0.03, lp: 2000, t, det: 12 }); },
    density: 0.45,
  },
  rnb: {
    bpm: [80, 90], swing: 0.25, scales: [MINOR, DORIAN, MAJOR], roots: [53, 60], sevenths: true,
    progs: [[0, 5, 3, 4], [3, 4, 2, 5], [0, 3, 5, 4], [5, 3, 4, 0]],
    drums: [
      (i, bar, t) => { if (i === 0 || i === 3 || i === 10) kick(t, 0.8); if (i === 4 || i === 12) { snare(t, 0.22); clap(t, 0.18); } hat(t, i % 2 ? 0.035 : 0.06); },
      (i, bar, t) => { if (i === 0 || i === 6 || i === 10) kick(t, 0.8); if (i === 4 || i === 12) snare(t, 0.25); if (i === 14) rim(t, 0.15); if (i % 2 === 0) hat(t, 0.05); },
    ],
    bass: (i, c, t) => { if (i === 0 || i === 7 || i === 10) tone({ f: hz(c.root - 24), d: 0.4, v: 0.3, t }); },
    comp: (i, c, t) => { if (i === 0 || i === 10) { chord(c.ch, { type: 'sine', d: 1.2, v: 0.045, a: 0.02, t }); chord(c.ch, { type: 'triangle', d: 0.6, v: 0.02, t }); } },
    lead: (m, t, d) => { tone({ f: hz(m), type: 'triangle', d: d * 1.3, v: 0.08, a: 0.01, t }); tone({ f: hz(m + 12), d: d * 0.6, v: 0.02, t }); },
    density: 0.32,
  },
  reggae: {
    bpm: [70, 80], scales: [MAJOR, MINOR, MIXO], roots: [52, 59],
    progs: [[0, 3, 0, 4], [0, 4, 3, 3], [5, 3, 0, 4], [0, 6, 3, 0], [1, 4, 1, 4]],
    drums: [
      (i, bar, t) => { if (i === 8) { kick(t); rim(t); } if (i % 2 === 0) hat(t, 0.04); if (bar % 8 === 7 && i === 14) tom(t, 47, 0.3); },
      (i, bar, t) => { if (i % 4 === 0) kick(t, 0.75); if (i === 8) rim(t); if (i % 2 === 1) hat(t, 0.035); },
    ],
    bass: (i, c, t) => { const b: Record<number, number> = { 0: 0, 3: 0, 6: 7, 10: 5, 12: 3 }; if (i in b) tone({ f: hz(c.root - 24 + b[i]), d: 0.3, v: 0.32, t }); },
    comp: (i, c, t) => { if (i % 4 === 2) chord(c.ch.slice(0, 3).map((m) => m + 12), { type: 'square', d: 0.09, v: 0.03, lp: 2400, t }); },
    lead: (m, t, d) => tone({ f: hz(m), type: 'square', d, v: 0.035, a: 0.02, lp: 1600, t }),
    density: 0.35,
  },
  jazz: {
    bpm: [104, 120], swing: 0.33, scales: [MAJOR, DORIAN], roots: [48, 55], sevenths: true,
    progs: [[1, 4, 0, 5], [0, 5, 1, 4], [2, 5, 1, 4], [3, 2, 1, 4]],
    drums: [
      (i, bar, t) => { if (i === 4 || i === 12) brush(t, 0.1); if ([0, 6, 8, 14].includes(i)) ride(t, 0.05); },
      (i, bar, t) => { if (i % 4 === 0) brush(t, 0.07); if ([0, 4, 6, 8, 12, 14].includes(i)) ride(t, 0.045); if (bar % 8 === 7 && i === 12) snare(t, 0.12); },
    ],
    bass: (i, c, t) => { // walking bass, one note per beat, leading to the next chord
      if (i % 4) return;
      const walk = [0, 4, 7, c.next - c.root + (c.next > c.root ? -1 : 1)][i / 4];
      tone({ f: hz(c.root - 24 + walk), type: 'triangle', d: 0.4, v: 0.32, t });
    },
    comp: (i, c, t) => { if (i === 0) piano(c.ch, t, 1.0, 0.035); if (i === 6) piano(c.ch, t, 0.25, 0.03); },
    lead: (m, t) => vibes(m, t, 0.07),
    density: 0.4,
  },
  trap: {
    bpm: [136, 144], scales: [MINOR, MINOR, MAJOR], roots: [52, 58],
    progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 5, 6, 4], [5, 3, 0, 4]],
    drums: [
      (i, bar, t, step) => { if (i === 8) { snare(t, 0.45); clap(t, 0.3); } hat(t, 0.06); if (i === 14 || (bar % 2 && i === 6)) for (let r = 1; r < 4; r++) hat(t + (r * step) / 4, 0.05); },
      (i, bar, t, step) => { if (i === 8) { snare(t, 0.45); clap(t, 0.3); } if (i % 2 === 0) hat(t, 0.06); if (i === 11 || i === 15) { hat(t, 0.05); hat(t + step / 2, 0.05); } if (i === 0 && bar % 4 === 0) crash(t, 0.12); },
    ],
    bass: (i, c, t) => { if (i === 0 || i === 10 || i === 13) k808(t, c.root - 24, 0.6, 0.55); },
    comp: (i, c, t) => { if (i === 0) { chord(c.ch.map((m) => m + 12), { type: 'sine', d: 2.2, v: 0.04, a: 0.4, t }); c.ch.forEach((m) => horn(m, t, 0.5, 0.03)); } },
    lead: (m, t, d) => { tone({ f: hz(m), d: Math.max(d, 0.3), v: 0.07, t }); tone({ f: hz(m + 24), d: 0.2, v: 0.015, t }); },
    density: 0.38,
  },
  // ---- screens ----
  funk: { // the theme song (title) and band screens
    bpm: [104, 112], scales: [DORIAN, MIXO], roots: [50, 55], sevenths: true,
    progs: [[0, 0, 3, 4], [0, 3, 0, 4], [0, 6, 3, 4]],
    drums: [
      (i, bar, t) => { if (i === 0 || i === 3 || i === 10) kick(t); if (i === 4 || i === 12) snare(t, 0.4); if (i === 7 || i === 15) snare(t, 0.08); hat(t, i % 2 ? 0.04 : 0.08, i === 14); if (i === 0 && bar % 4 === 0) crash(t, 0.12); fill(bar, i, t); },
    ],
    bass: (i, c, t) => { const b: Record<number, number> = { 0: 0, 3: 12, 6: 0, 7: 7, 10: 10, 11: 12, 14: 7 }; if (i in b) tone({ f: hz(c.root - 24 + b[i]), type: 'sawtooth', d: 0.12, v: 0.2, lp: 1100, t }); },
    comp: (i, c, t) => { if (i % 4 === 2 || i === 9) chord(c.ch.map((m) => m + 12), { type: 'square', d: 0.07, v: 0.018, lp: 2200, t }); },
    lead: (m, t, d) => horn(m, t, d, 0.06),
    density: 0.5,
  },
  chip: { // the world map: bouncy and happy
    bpm: [118, 124], scales: [MAJOR], roots: [55, 60],
    progs: [[0, 4, 5, 3], [0, 3, 4, 0], [0, 5, 3, 4]],
    drums: [
      (i, bar, t) => { if (i === 0 || i === 8 || i === 11) kick(t, 0.7); if (i === 4 || i === 12) snare(t, 0.22); if (i % 2 === 0) hat(t, 0.05); fill(bar, i, t); },
    ],
    bass: (i, c, t) => { if (i % 2 === 0) tone({ f: hz(c.root - 24 + (i % 4 === 2 ? 7 : 0)), type: 'square', d: 0.1, v: 0.1, lp: 800, t }); },
    comp: (i, c, t) => { if (i % 2 === 1) tone({ f: hz(c.ch[(i >> 1) % 3] + 12), type: 'square', d: 0.07, v: 0.018, lp: 3000, t }); },
    lead: (m, t, d) => tone({ f: hz(m), type: 'square', d, v: 0.04, lp: 3200, t }),
    density: 0.55,
  },
  house: { // song complete, character maker
    bpm: [122, 126], scales: [MAJOR, DORIAN], roots: [53, 58], sevenths: true,
    progs: [[0, 5, 3, 4], [3, 4, 0, 0], [0, 3, 5, 4]],
    drums: [
      (i, bar, t) => { if (i % 4 === 0) kick(t); if (i === 4 || i === 12) clap(t, 0.3); if (i % 4 === 2) hat(t, 0.1, true); if (bar % 8 === 7 && i === 0) riser(t, 2, 0.08); },
    ],
    bass: (i, c, t) => { if (i % 4 === 2) tone({ f: hz(c.root - 24), type: 'sawtooth', d: 0.16, v: 0.16, lp: 800, t }); },
    comp: (i, c, t) => { if (i === 0 || i === 3 || i === 6) piano(c.ch, t, 0.22, 0.04); },
    lead: (m, t, d) => { tone({ f: hz(m), type: 'triangle', d: Math.min(d, 0.3), v: 0.07, t }); tone({ f: hz(m + 12), d: 0.15, v: 0.02, t }); },
    density: 0.45,
  },
  chill: { // calm screens: Snackimals, Brain Freeze says sorry
    bpm: [78, 86], swing: 0.3, scales: [MAJOR, DORIAN], roots: [53, 60], sevenths: true,
    progs: [[0, 5, 3, 4], [3, 2, 1, 4], [0, 3, 1, 4]],
    drums: [
      (i, bar, t) => { if (i === 0 || i === 7 || i === 10) kick(t, 0.6); if (i === 4 || i === 12) rim(t, 0.18); if (i % 2 === 0) hat(t, 0.035); },
    ],
    bass: (i, c, t) => { if (i === 0 || i === 10) tone({ f: hz(c.root - 24), d: 0.6, v: 0.28, t }); },
    comp: (i, c, t) => { if (i === 0) piano(c.ch, t, 1.6, 0.035); },
    lead: (m, t) => vibes(m, t, 0.06),
    density: 0.28,
  },
  hiphop: { // My Song World studio
    bpm: [88, 94], swing: 0.3, scales: [MINOR, DORIAN], roots: [50, 56], sevenths: true,
    progs: [[0, 0, 5, 4], [0, 3, 0, 4], [0, 5, 3, 4]],
    drums: [
      (i, bar, t) => { if (i === 0 || i === 7 || i === 10) kick(t, 0.9); if (i === 4 || i === 12) snare(t, 0.45); if (i % 2 === 0) hat(t, 0.07); if (bar % 4 === 3 && i === 14) scratch(t); },
    ],
    bass: (i, c, t) => { if (i === 0 || i === 10) tone({ f: hz(c.root - 24), d: 0.5, v: 0.38, t }); },
    comp: (i, c, t) => { if (i === 0 || i === 3 || i === 8) piano(c.ch, t, 0.25, 0.045); },
    lead: (m, t, d) => horn(m, t, Math.min(d, 0.4), 0.05),
    density: 0.3,
  },
  anthem: { // prizes and the ending
    bpm: [126, 130], scales: [MAJOR], roots: [53, 58],
    progs: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 3, 4, 4]],
    drums: [
      (i, bar, t) => { if (i % 4 === 0) kick(t, 1); if (i === 4 || i === 12) { clap(t, 0.3); snare(t, 0.2); } if (i % 4 === 2) hat(t, 0.09, true); if (i === 0 && bar % 4 === 0) crash(t, 0.15); fill(bar, i, t); },
    ],
    bass: (i, c, t) => { if (i % 2 === 0) tone({ f: hz(c.root - 24), type: 'sawtooth', d: 0.1, v: 0.14, lp: 600, t }); },
    comp: (i, c, t) => { if (i === 0) saw(c.ch.map((m) => m + 12), { d: 1.8, v: 0.012, a: 0.05, t }); },
    lead: (m, t, d) => horn(m, t, d, 0.065),
    density: 0.45,
  },
};

/** Which style each world's lessons use. */
const WORLD_STYLE: Record<string, string> = {
  disco_club: 'disco', pizza_rock: 'rock', ice_cream_disco: 'rnb',
  fruit_reggae: 'reggae', cheese_jazz: 'jazz', grand_concert_hall: 'trap',
};

/** Build a whole song from a style and a seed number. */
export function makeSong(styleName: string, seed: number): Beat {
  const s = STYLES[styleName] ?? STYLES.disco;
  const r = rng(seed);
  const scale = pick(r, s.scales);
  const root = s.roots[0] + Math.floor(r() * (s.roots[1] - s.roots[0] + 1));
  const prog = pick(r, s.progs);
  const drums = pick(r, s.drums);
  const bpm = s.bpm[0] + Math.floor(r() * (s.bpm[1] - s.bpm[0] + 1));
  const chordAt = (d: number) => [0, 2, 4, ...(s.sevenths ? [6] : [])].map((x) => deg(scale, root, d + x));
  const chords = prog.map(chordAt);

  // the tune: a 2-bar rhythm and shape, played over different chords
  const rhythm: number[] = [];
  for (let k = 0; k < 32; k++) {
    const w = k % 8 === 0 ? 1.8 : k % 4 === 0 ? 1.3 : k % 2 === 0 ? 0.9 : 0.35;
    if (k === 0 || r() < s.density * w) rhythm.push(k);
  }
  const moves = rhythm.map(() => pick(r, [-2, -1, -1, 0, 1, 1, 2, 3]));
  const ending = moves.map((m, k) => (k >= moves.length / 2 ? -Math.abs(m) : m));
  const up = (s.leadUp ?? 1) * 7;
  const notes = new Map<number, { m: number; d: number }>(); // step in the 8 bars -> note
  for (let pair = 0; pair < 4; pair++) {
    const shape = pair === 3 ? ending : moves;
    let d = prog[(pair * 2) % 4] + up + pick(r, [0, 2, 4]);
    rhythm.forEach((k, n) => {
      d = Math.max(prog[0] + up - 3, Math.min(prog[0] + up + 9, d + shape[n]));
      const len = (rhythm[n + 1] ?? 32) - k;
      notes.set(pair * 32 + k, { m: deg(scale, root, d) + (pair === 2 ? 12 : 0), d: Math.min(len, 4) });
    });
  }

  return {
    bpm,
    swing: s.swing,
    step(i, bar, t, step) {
      const c: Ctx = { root: chords[bar % 4][0], next: chords[(bar + 1) % 4][0], ch: chords[bar % 4], bar, r };
      drums(i, bar, t, step);
      s.bass(i, c, t, step);
      s.comp(i, c, t, step);
      const note = notes.get((bar % 8) * 16 + i);
      if (note && bar % 16 < 8 + 4) s.lead(note.m, t, note.d * step * 0.95); // last 4 bars of 16: no tune, a little break
    },
  };
}

/** A different song for every lesson (step + song number). Returns its name for playMusic. */
export function lessonSong(world: string, stepIndex: number, song: number): string {
  const name = `lesson_${stepIndex}_${song}`;
  if (!BEATS[name]) BEATS[name] = makeSong(WORLD_STYLE[world] ?? 'disco', 1000 + stepIndex * 37 + song * 11);
  return name;
}

/** Every screen's own song. */
const SCREEN_SONGS: Record<string, [string, number]> = {
  title: ['funk', 7], // the Snack Attack Band theme song
  world_map: ['chip', 3],
  song_complete: ['house', 5],
  my_song_complete: ['house', 12],
  new_member: ['funk', 21],
  meet_band: ['disco', 40],
  snackimals: ['chill', 8],
  character_maker: ['house', 30],
  brain_freeze_sorry: ['chill', 31],
  ending: ['anthem', 9],
  prize_disco_club: ['anthem', 50],
  prize_pizza_rock: ['anthem', 51],
  prize_ice_cream_disco: ['anthem', 52],
  prize_fruit_reggae: ['anthem', 53],
  prize_cheese_jazz: ['anthem', 54],
  prize_grand_concert_hall: ['anthem', 55],
};
for (const [name, [style, seed]] of Object.entries(SCREEN_SONGS)) BEATS[name] = makeSong(style, seed);

/** The boss fight beat for a world. */
export const bossBeat = (world: string) => `boss_${world}`;

// ===================== My Song World: a song for every genre =====================

const pluck = (m: number, t: number, v = 0.05, d = 0.18) => { tone({ f: hz(m), type: 'triangle', d, v, t }); tone({ f: hz(m + 12), d: d * 0.4, v: v * 0.4, t }); };
const organ = (notes: number[], t: number, d: number, v = 0.03) =>
  notes.forEach((m) => { tone({ f: hz(m), d, v, a: 0.03, t }); tone({ f: hz(m + 12), d, v: v * 0.6, a: 0.03, t }); tone({ f: hz(m + 19), d, v: v * 0.3, a: 0.03, t }); });
const strings = (notes: number[], t: number, d: number, v = 0.012) =>
  notes.forEach((m) => [-8, 8].forEach((det) => tone({ type: 'sawtooth', f: hz(m), det, d, v, a: Math.min(0.4, d / 3), lp: 1600, t })));
const tamb = (t: number, v = 0.06) => noise({ t, d: 0.12, v, type: 'bandpass', f: 8000, q: 1.5 });
const conga = (t: number, high: boolean, v = 0.3) => tone({ f: high ? 330 : 220, to: high ? 300 : 190, d: 0.18, v, t });
const cowbell = (t: number, v = 0.06) => { tone({ f: 800, type: 'square', d: 0.12, v, lp: 2500, t }); tone({ f: 540, type: 'square', d: 0.12, v: v * 0.7, lp: 2500, t }); };
const BLUESY = [0, 2, 3, 5, 7, 9, 10];
const MINOR_H = [0, 2, 3, 5, 7, 8, 11];

Object.assign(STYLES, {
  pop: {
    bpm: [100, 116], scales: [MAJOR], roots: [53, 60], progs: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 8 || i === 10) kick(t); if (i === 4 || i === 12) { clap(t, 0.3); snare(t, 0.15); } shaker(t, i % 2 ? 0.03 : 0.05); fill(bar, i, t); }],
    bass: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 3 || i === 8 || i === 10) tone({ f: hz(c.root - 24), type: 'triangle', d: 0.25, v: 0.3, t }); },
    comp: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 6 || i === 10) piano(c.ch, t, 0.35, 0.045); },
    lead: (m: number, t: number, d: number) => { tone({ f: hz(m), type: 'square', d, v: 0.035, lp: 3000, t }); tone({ f: hz(m + 12), type: 'triangle', d, v: 0.025, t }); },
    density: 0.55,
  },
  country: {
    bpm: [100, 112], scales: [MAJOR], roots: [52, 57], progs: [[0, 3, 4, 0], [0, 0, 3, 4], [0, 4, 3, 0]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 8) kick(t, 0.7); if (i % 2 === 0) brush(t, i === 4 || i === 12 ? 0.12 : 0.05); if (i === 4 || i === 12) snare(t, 0.15); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 4 === 0) tone({ f: hz(c.root - 24 + (i % 8 === 4 ? 7 : 0)), type: 'triangle', d: 0.3, v: 0.32, t }); },
    comp: (i: number, c: Ctx, t: number) => { pluck(c.ch[[0, 1, 2, 1][i % 4]] + 12, t, 0.025, 0.12); }, // banjo roll
    lead: (m: number, t: number, d: number) => tone({ f: hz(m), type: 'sawtooth', d, v: 0.035, a: 0.04, lp: 2200, t }), // fiddle
    density: 0.45,
  },
  blues: {
    bpm: [76, 86], swing: 0.33, scales: [BLUESY], roots: [50, 55], sevenths: true, progs: [[0, 3, 0, 4], [0, 0, 3, 0], [3, 3, 0, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 8) kick(t, 0.7); if (i === 4 || i === 12) snare(t, 0.3); if (i % 2 === 0) ride(t, 0.04); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 4 === 0) tone({ f: hz(c.root - 24 + [0, 4, 7, 9][i / 4]), type: 'triangle', d: 0.35, v: 0.3, t }); }, // boogie walk
    comp: (i: number, c: Ctx, t: number) => { if (i === 2 || i === 6 || i === 10 || i === 14) piano(c.ch, t, 0.2, 0.035); },
    lead: (m: number, t: number, d: number) => tone({ f: hz(m), type: 'square', d, v: 0.04, a: 0.03, lp: 1300, t }), // harmonica
    density: 0.35,
  },
  classical: {
    bpm: [88, 100], scales: [MAJOR, MINOR_H], roots: [53, 58], progs: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 4, 5, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 && bar % 4 === 0) tom(t, 38, 0.35); }], // soft timpani
    bass: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 8) tone({ f: hz(c.root - 24), d: 0.8, v: 0.25, a: 0.05, t }); }, // cello
    comp: (i: number, c: Ctx, t: number, step: number) => { if (i === 0) strings(c.ch, t, step * 16); if (i % 4 === 2) pluck(c.ch[(i / 2 + c.bar) % 3] + 12, t, 0.03, 0.4); }, // strings + harp
    lead: (m: number, t: number, d: number) => { tone({ f: hz(m), type: 'sawtooth', d: d * 1.1, v: 0.03, a: 0.06, lp: 2400, t }); tone({ f: hz(m), d: d * 1.1, v: 0.03, a: 0.06, t }); }, // violin
    density: 0.4,
  },
  electronic: { // synthwave
    bpm: [100, 108], scales: [MINOR, DORIAN], roots: [50, 56], progs: [[0, 5, 3, 4], [0, 3, 5, 4], [5, 3, 0, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 8) kick(t); if (i === 4 || i === 12) { snare(t, 0.35); clap(t, 0.25); } if (i % 2 === 0) hat(t, 0.06); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 2 === 0) tone({ f: hz(c.root - 24 + (i % 4 === 2 ? 12 : 0)), type: 'sawtooth', d: 0.12, v: 0.15, lp: 700, t }); },
    comp: (i: number, c: Ctx, t: number) => { tone({ f: hz(c.ch[i % 3] + 12), type: 'square', d: 0.08, v: 0.015, lp: 2000, t }); if (i === 0) saw(c.ch, { d: 2, v: 0.006, a: 0.3, t }); },
    lead: (m: number, t: number, d: number) => saw([m], { d, v: 0.012, lp: 2500, t }),
    density: 0.4,
  },
  edm: {
    bpm: [126, 130], scales: [MINOR, MAJOR], roots: [53, 58], progs: [[0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 5, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i % 4 === 0) kick(t, 1); if (i === 4 || i === 12) clap(t, 0.3); if (i % 4 === 2) hat(t, 0.1, true); if (bar % 8 === 7 && i === 0) riser(t, 2, 0.1); if (i === 0 && bar % 8 === 0) crash(t, 0.14); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 4 >= 2) tone({ f: hz(c.root - 24), type: 'sawtooth', d: 0.1, v: 0.15, lp: 900, t }); }, // pumping
    comp: (i: number, c: Ctx, t: number) => { if (i % 4 === 2) saw(c.ch.map((m) => m + 12), { d: 0.14, v: 0.012, t }); },
    lead: (m: number, t: number, d: number) => saw([m], { d, v: 0.014, lp: 4000, t }),
    density: 0.5,
  },
  techno: {
    bpm: [128, 134], scales: [MINOR], roots: [48, 53], progs: [[0, 0, 0, 5], [0, 0, 6, 0], [0, 3, 0, 0]],
    drums: [(i: number, bar: number, t: number) => { if (i % 4 === 0) kick(t, 1); if (i % 4 === 2) hat(t, 0.11, true); else hat(t, 0.03); if (i === 4 || i === 12) clap(t, 0.15); if (i === 14 && bar % 2) rim(t, 0.15); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 4 !== 0) tone({ f: hz(c.root - 24), type: 'sawtooth', d: 0.08, v: 0.12, lp: 380, t }); }, // rumble
    comp: () => undefined,
    lead: (m: number, t: number, d: number) => tone({ f: hz(m - 12), type: 'sawtooth', d: Math.min(d, 0.15), v: 0.05, lp: 1100, t }), // acid
    density: 0.5,
  },
  dubstep: {
    bpm: [140, 140], scales: [MINOR], roots: [50, 55], progs: [[0, 0, 5, 4], [0, 3, 0, 6]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 10) kick(t, 1); if (i === 8) { snare(t, 0.5); clap(t, 0.3); } if (i % 2 === 0) hat(t, 0.05); }],
    bass: (i: number, c: Ctx, t: number, step: number) => { if (i === 0) wobble(c.root - 24, t, step * 6, 3); if (i === 8) wobble(c.root - 24, t, step * 6, c.bar % 2 ? 8 : 4); },
    comp: () => undefined,
    lead: (m: number, t: number, d: number) => tone({ f: hz(m), type: 'square', d, v: 0.035, lp: 2500, t }),
    density: 0.25,
  },
  kpop: {
    bpm: [120, 128], scales: [MAJOR, MINOR], roots: [53, 60], progs: [[0, 4, 5, 3], [3, 4, 2, 5], [0, 5, 3, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i % 4 === 0) kick(t); if (i === 4 || i === 12) { clap(t, 0.32); snare(t, 0.15); } hat(t, i % 2 ? 0.03 : 0.06); if (bar % 8 === 7 && i === 0) riser(t, 2, 0.08); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 2 === 0) tone({ f: hz(c.root - 24 + (i % 4 === 2 ? 12 : 0)), type: 'sawtooth', d: 0.12, v: 0.15, lp: 900, t }); },
    comp: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 6 || i === 10) saw(c.ch.map((m) => m + 12), { d: 0.2, v: 0.01, t }); },
    lead: (m: number, t: number, d: number) => { tone({ f: hz(m), type: 'square', d, v: 0.035, lp: 3500, t }); tone({ f: hz(m + 12), d, v: 0.03, t }); },
    density: 0.6,
  },
  punk: {
    bpm: [168, 176], scales: [MAJOR, MIXO], roots: [52, 57], progs: [[0, 4, 5, 3], [0, 3, 4, 3], [0, 5, 3, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 8) kick(t); if (i === 4 || i === 12) snare(t, 0.5); if (i % 2 === 0) hat(t, 0.08, true); if (i === 0 && bar % 4 === 0) crash(t, 0.15); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 2 === 0) tone({ f: hz(c.root - 24), type: 'triangle', d: 0.15, v: 0.28, t }); },
    comp: (i: number, c: Ctx, t: number) => { if (i % 2 === 0) gtr(c.root - 12, t, 0.15, 0.055); },
    lead: (m: number, t: number, d: number) => tone({ f: hz(m), type: 'sawtooth', d, v: 0.04, lp: 2000, t }),
    density: 0.4,
  },
  metal: {
    bpm: [130, 140], scales: [MINOR, MINOR_H], roots: [48, 52], progs: [[0, 0, 5, 6], [0, 6, 5, 4], [0, 0, 3, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i % 2 === 0) kick(t, 0.9); if (i === 4 || i === 12) snare(t, 0.55); if (i % 4 === 0) crash(t, 0.06); if (bar % 8 === 7 && i >= 12) tom(t, 47 - (i - 12) * 3, 0.45); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 2 === 0) tone({ f: hz(c.root - 24), type: 'triangle', d: 0.12, v: 0.3, t }); },
    comp: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 6 || i === 12) gtr(c.root - 12, t, 0.3, 0.07); else gtr(c.root - 12, t, 0.07, 0.05, true); }, // chugs
    lead: (m: number, t: number, d: number) => { tone({ f: hz(m), type: 'sawtooth', d, v: 0.035, lp: 2600, t }); tone({ f: hz(m), type: 'sawtooth', d, v: 0.025, lp: 2600, t, det: 14 }); },
    density: 0.45,
  },
  indie: {
    bpm: [112, 120], scales: [MAJOR, MIXO], roots: [52, 57], progs: [[0, 3, 5, 4], [3, 0, 4, 5], [0, 4, 3, 3]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 7 || i === 8) kick(t, 0.8); if (i === 4 || i === 12) snare(t, 0.35); if (i % 2 === 0) hat(t, 0.06); if (i === 6 || i === 14) tamb(t, 0.05); }],
    bass: (i: number, c: Ctx, t: number) => { if (i % 2 === 0) tone({ f: hz(c.root - 24), type: 'triangle', d: 0.2, v: 0.26, t }); },
    comp: (i: number, c: Ctx, t: number, step: number) => { if ([0, 3, 6, 8, 11, 14].includes(i)) c.ch.forEach((m, k) => pluck(m, t + (k * step) / 8, 0.022, 0.25)); }, // jangly strum
    lead: (m: number, t: number) => { tone({ f: hz(m + 12), d: 0.4, v: 0.06, t }); tone({ f: hz(m + 24), d: 0.15, v: 0.015, t }); }, // glockenspiel
    density: 0.4,
  },
  latin: { // salsa
    bpm: [96, 104], scales: [MINOR, MAJOR], roots: [52, 57], progs: [[0, 3, 4, 4], [0, 4, 0, 4], [0, 5, 3, 4]],
    drums: [(i: number, bar: number, t: number) => {
      const clave = bar % 2 === 0 ? [0, 6, 12] : [4, 8];
      if (clave.includes(i)) rim(t, 0.2);
      if (i === 6 || i === 7 || i === 14 || i === 15) conga(t, i % 2 === 0);
      if (i % 4 === 0) cowbell(t, 0.04);
      if (i === 0 || i === 8) kick(t, 0.5);
      shaker(t, 0.03);
    }],
    bass: (i: number, c: Ctx, t: number) => { if (i === 6) tone({ f: hz(c.root - 24), d: 0.3, v: 0.3, t }); if (i === 12) tone({ f: hz(c.next - 24), d: 0.3, v: 0.3, t }); }, // tumbao
    comp: (i: number, c: Ctx, t: number) => { if (i % 2 === 1) piano([c.ch[(i >> 1) % 3] + 12], t, 0.15, 0.05); }, // montuno
    lead: (m: number, t: number, d: number) => horn(m, t, d, 0.055),
    density: 0.45,
  },
  reggaeton: {
    bpm: [90, 96], scales: [MINOR], roots: [52, 57], progs: [[0, 5, 6, 4], [0, 3, 5, 4], [0, 6, 5, 6]],
    drums: [(i: number, bar: number, t: number) => { if (i % 4 === 0) kick(t, 0.9); if ([3, 6, 11, 14].includes(i)) { snare(t, 0.3); rim(t, 0.12); } if (i % 2 === 0) hat(t, 0.05); }], // dembow
    bass: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 8) k808(t, c.root - 24, 0.5, 0.5); },
    comp: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 6 || i === 10) chord(c.ch.map((m) => m + 12), { type: 'triangle', d: 0.25, v: 0.035, t }); },
    lead: (m: number, t: number, d: number) => tone({ f: hz(m), type: 'square', d, v: 0.035, lp: 2200, t }),
    density: 0.45,
  },
  gospel: {
    bpm: [70, 78], swing: 0.33, scales: [MAJOR], roots: [51, 56], sevenths: true, progs: [[0, 3, 0, 4], [3, 2, 1, 4], [0, 5, 1, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 10) kick(t, 0.8); if (i === 4 || i === 12) { snare(t, 0.3); clap(t, 0.25); } if (i % 2 === 0) hat(t, 0.04); }],
    bass: (i: number, c: Ctx, t: number) => { if (i === 0 || i === 10) tone({ f: hz(c.root - 24), d: 0.6, v: 0.3, t }); },
    comp: (i: number, c: Ctx, t: number, step: number) => { if (i === 0) organ(c.ch, t, step * 15, 0.022); if (i === 6 || i === 14) piano(c.ch.map((m) => m + 12), t, 0.3, 0.03); },
    lead: (m: number, t: number, d: number) => piano([m], t, Math.max(d, 0.3), 0.08),
    density: 0.35,
  },
  soul: { // Motown
    bpm: [104, 112], scales: [MAJOR], roots: [52, 57], sevenths: true, progs: [[0, 5, 1, 4], [0, 3, 4, 3], [0, 5, 3, 4]],
    drums: [(i: number, bar: number, t: number) => { if (i === 0 || i === 8 || i === 10) kick(t, 0.8); if (i % 4 === 0) snare(t, i === 4 || i === 12 ? 0.35 : 0.1); if (i === 4 || i === 12) tamb(t); if (i % 2 === 0) hat(t, 0.04); }],
    bass: (i: number, c: Ctx, t: number) => { const b: Record<number, number> = { 0: 0, 3: 7, 4: 12, 8: 0, 10: 4, 12: 7, 14: 9 }; if (i in b) tone({ f: hz(c.root - 24 + b[i]), type: 'triangle', d: 0.2, v: 0.3, t }); },
    comp: (i: number, c: Ctx, t: number) => { if (i === 4 || i === 12) organ(c.ch, t, 0.25, 0.02); },
    lead: (m: number, t: number, d: number) => horn(m, t, d, 0.055),
    density: 0.45,
  },
} as Record<string, Style>);

// Gospel = "Amazing Grace" (the old hymn tune "New Britain", from the 1800s: free to use).
// 3 beats per bar (12 steps), key of G: church organ, piano oom-pah-pah, soft beat.
const G4 = 67, D4 = 62, E4 = 64, A4 = 69, B4 = 71, D5 = 74;
const GRACE: [number, number][][] = [ // [note, beats] per bar; bar 0 = the last bar + the pickup "A-"
  [[G4, 2], [D4, 1]],
  [[G4, 2], [B4, 0.5], [G4, 0.5]], // maz-ing
  [[B4, 2], [A4, 1]], // grace, how
  [[G4, 2], [E4, 1]], // sweet the
  [[D4, 2], [D4, 1]], // sound, that
  [[G4, 2], [B4, 0.5], [G4, 0.5]], // saved a
  [[B4, 2], [A4, 1]], // wretch like
  [[D5, 3]], // me
  [[D5, 2], [B4, 1]], // I
  [[D5, 1.5], [B4, 0.5], [D5, 1]], // once was
  [[B4, 2], [A4, 1]], // lost, but
  [[G4, 2], [E4, 1]], // now am
  [[D4, 1.5], [E4, 0.5], [D4, 1]], // found, was
  [[G4, 2], [B4, 0.5], [G4, 0.5]], // blind but
  [[B4, 2], [A4, 1]], // now I
  [[G4, 3]], // see
];
// chords: G G7 C G | G Em D D7 | G G7 C G | Em D G G  (bar 0 = the last G)
const GRACE_CHORDS = [[55, 59, 62], [55, 59, 62], [55, 59, 62, 65], [48, 52, 55], [55, 59, 62], [55, 59, 62], [52, 55, 59], [50, 54, 57], [50, 54, 57, 60],
  [55, 59, 62], [55, 59, 62, 65], [48, 52, 55], [55, 59, 62], [52, 55, 59], [50, 54, 57], [55, 59, 62]];
const graceNotes = GRACE.map((bar) => {
  const at = new Map<number, [number, number]>();
  let pos = 0;
  for (const [m, beats] of bar) { at.set(pos, [m, beats]); pos += beats * 4; }
  return at;
});
BEATS.genre_gospel = {
  bpm: 76,
  steps: 12,
  step(i, bar, t, step) {
    const b = bar % 16;
    const ch = GRACE_CHORDS[b];
    if (i === 0) {
      organ(ch, t, step * 12, 0.02);
      tone({ f: hz(ch[0] - 12), d: step * 4, v: 0.28, t }); // bass
      kick(t, 0.55);
    }
    if (i === 4 || i === 8) { piano(ch, t, 0.35, 0.03); hat(t, 0.03); }
    if (i === 8) clap(t, 0.12);
    const note = graceNotes[b].get(i);
    if (note) {
      const d = note[1] * 4 * step;
      piano([note[0] + 12], t, Math.max(d, 0.4), 0.09); // the tune on piano...
      organ([note[0] + 12], t, d * 0.95, 0.012); // ...with soft organ under it
    }
  },
};

// ===================== My Song World: famous free tunes =====================
//
// Every genre plays a well-known tune that is free to use (folk songs,
// nursery songs, spirituals, and classical music from before 1929), on top
// of that genre's beat and instruments. Melody: "note:beats" (G4, C#5, Bb3,
// r = rest; no number = 1 beat), bars split by "|". Chords: one or two per bar.

type Tune = { name: string; bpm: number; meter?: 3 | 4; shift?: number; melody: string; chords: string };

const TUNES: Record<string, Tune> = {
  pop: { name: 'Twinkle Twinkle Little Star', bpm: 104, melody:
    'C5 C5 G5 G5 | A5 A5 G5:2 | F5 F5 E5 E5 | D5 D5 C5:2 | G5 G5 F5 F5 | E5 E5 D5:2 | G5 G5 F5 F5 | E5 E5 D5:2 | C5 C5 G5 G5 | A5 A5 G5:2 | F5 F5 E5 E5 | D5 D5 C5:2',
    chords: 'C | F C | F C | G C | C F | C G | C F | C G | C | F C | F C | G C' },
  rock: { name: 'Yankee Doodle', bpm: 132, melody:
    'C5 C5 D5 E5 | C5 E5 D5 G4 | C5 C5 D5 E5 | C5:2 B4:2 | C5 C5 D5 E5 | F5 E5 D5 C5 | B4 G4 A4 B4 | C5:2 C5:2 | A4:1.5 B4:.5 A4 G4 | A4 B4 C5:2 | G4:1.5 A4:.5 G4 F4 | E4:2 G4:2 | A4:1.5 B4:.5 A4 G4 | A4 B4 C5 A4 | G4 C5 B4 D5 | C5:2 C5:2',
    chords: 'C | C G | C | C G | C | F C | G | C | F | F C | C | C | F | F | G | C' },
  'hip-hop': { name: 'Für Elise', bpm: 88, melody:
    'E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 | A4:1.5 C4:.5 E4:.5 A4:.5 B4:1 | E4:.5 G#4:.5 B4:.5 C5:1.5 r:1 | E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 | A4:1.5 C4:.5 E4:.5 A4:.5 B4:1 | E4:.5 C5:.5 B4:.5 A4:1.5 r:1',
    chords: 'E | Am | E Am | E | Am | E Am' },
  rap: { name: 'Eine kleine Nachtmusik', bpm: 140, melody:
    'G4:1 r:.5 D4:.5 G4:1 r:.5 D4:.5 | G4:.5 D4:.5 G4:.5 B4:.5 D5:2 | C5:1 r:.5 A4:.5 C5:1 r:.5 A4:.5 | C5:.5 A4:.5 F#4:.5 A4:.5 D4:2',
    chords: 'G | G | D | D' },
  'r&b': { name: 'Greensleeves', bpm: 84, meter: 3, melody:
    'C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:2 A4:1 | A4:1.5 G#4:.5 A4:1 | B4:2 G#4:1 | E4:2 A4:1 | C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:1.5 B4:.5 A4:1 | G#4:1.5 F#4:.5 G#4:1 | A4:3 | A4:2 A4:1',
    chords: 'Am | C | G | Em | Am | Am | E | E | Am | C | G | Em | Am | E | Am | Am' },
  country: { name: 'Oh! Susanna', bpm: 116, shift: 12, melody:
    'E4:.5 G4:.5 G4:.5 A4:.5 G4:.5 E4:.5 C4:.5 D4:.5 | E4:.5 E4:.5 D4:.5 C4:.5 D4:1 C4:.5 D4:.5 | E4:.5 G4:.5 G4:.5 A4:.5 G4:.5 E4:.5 C4:.5 D4:.5 | E4:.5 E4:.5 D4:.5 D4:.5 C4:2 | F4:1 F4:1 A4:1.5 A4:.5 | G4:1 G4:.5 E4:.5 C4:1 D4:1 | E4:2 r:1 C4:.5 D4:.5 | E4:.5 G4:.5 G4:.5 A4:.5 G4:.5 E4:.5 C4:.5 D4:.5 | E4:.5 E4:.5 D4:.5 D4:.5 C4:1 C4:.5 D4:.5',
    chords: 'C | C G | C | G C | F | C G | C | C | G C' },
  jazz: { name: 'Take Me Out to the Ball Game', bpm: 150, meter: 3, melody:
    'C5:2 C6:1 | A5:1 G5:1 E5:1 | G5:3 | D5:3 | C5:2 C6:1 | A5:1 G5:1 E5:1 | G5:3 | G5:2 r:1 | A5:1 G#5:1 A5:1 | E5:1 F5:1 G5:1 | A5:2 F5:1 | D5:3 | A5:2 A5:1 | A5:1 B5:1 C6:1 | D6:1 B5:1 A5:1 | G5:1 E5:1 D5:1',
    chords: 'C | C | G | G | C | C | G | G | A7 | Dm | A7 | Dm | D7 | D7 | G | G7' },
  blues: { name: 'When the Saints Go Marching In', bpm: 92, shift: 12, melody:
    'r C4 E4 F4 | G4:4 | r C4 E4 F4 | G4:4 | r C4 E4 F4 | G4:2 E4:2 | C4:2 E4:2 | D4:4 | r E4 E4 D4 | C4:3 C4 | E4:2 G4 G4 | F4:4 | r E4 F4 G4 | E4:2 C4:2 | D4:4 | C4:4',
    chords: 'C | C | C | C | C | C | C | G7 | C | C7 | F | F | C | C | G7 | C' },
  reggae: { name: 'Row, Row, Row Your Boat', bpm: 76, melody:
    'C5 C5 C5:.75 D5:.25 E5 | E5:.75 D5:.25 E5:.75 F5:.25 G5:2 | C6:.5 C6:.25 C6:.25 G5:.5 G5:.25 G5:.25 E5:.5 E5:.25 E5:.25 C5:.5 C5:.25 C5:.25 | G5:.75 F5:.25 E5:.75 D5:.25 C5:2',
    chords: 'C | C | C | G C' },
  classical: { name: 'Ode to Joy', bpm: 100, shift: 12, melody:
    'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2 | D4 D4 E4 C4 | D4 E4:.5 F4:.5 E4 C4 | D4 E4:.5 F4:.5 E4 D4 | C4 D4 G3:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2',
    chords: 'C | G | C | G | C | G | C | G C | G | C | G C | C G | C | G | C | G C' },
  electronic: { name: 'Canon in D', bpm: 100, melody:
    'F#5:2 E5:2 | D5:2 C#5:2 | B4:2 A4:2 | B4:2 C#5:2 | D5:2 C#5:2 | B4:2 A4:2 | G4:2 F#4:2 | G4:2 E4:2 | D4:.5 F#4:.5 A4:.5 G4:.5 F#4:.5 D4:.5 F#4:.5 E4:.5 | D4:.5 B3:.5 D4:.5 A4:.5 G4:.5 B4:.5 A4:.5 G4:.5 | F#4:.5 D4:.5 E4:.5 C#4:.5 D4:.5 F#4:.5 A4:.5 D5:.5 | B4:.5 G4:.5 A4:.5 F#4:.5 G4:.5 E4:.5 A4:1',
    chords: 'D A | Bm F#m | G D | G A | D A | Bm F#m | G D | G A | D A | Bm F#m | G D | G A' },
  edm: { name: 'Can-Can', bpm: 128, melody:
    'C5:1 D5:.5 F5:.5 E5:.5 D5:.5 G5:1 | G5:1 G5:.5 A5:.5 E5:.5 F5:.5 D5:1 | D5:1 D5:.5 F5:.5 E5:.5 D5:.5 C5:.5 C6:.5 | B5:.5 A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 C5:1 | C5:1 D5:.5 F5:.5 E5:.5 D5:.5 G5:1 | G5:1 G5:.5 A5:.5 E5:.5 F5:.5 D5:1 | D5:1 D5:.5 F5:.5 E5:.5 D5:.5 C5:.5 C6:.5 | G5:.5 E5:.5 D5:.5 E5:.5 C5:2',
    chords: 'C | G | G C | G C | C | G | G C | G C' },
  dance: { name: 'Turkish March', bpm: 124, melody:
    'B4:.25 A4:.25 G#4:.25 A4:.25 C5:1 D5:.25 C5:.25 B4:.25 C5:.25 E5:1 | F5:.25 E5:.25 D#5:.25 E5:.25 B5:.25 A5:.25 G#5:.25 A5:.25 B5:.25 A5:.25 G#5:.25 A5:.25 C6:1 | A5:.5 C6:.5 B5:.5 A5:.5 G5:.5 A5:.5 B5:.5 A5:.5 | G5:.5 A5:.5 B5:.5 A5:.5 G5:.5 F#5:.5 E5:1',
    chords: 'Am | Am | Am G | G E' },
  disco: { name: "Beethoven's 5th", bpm: 116, melody:
    'r:.5 G4:.5 G4:.5 G4:.5 Eb4:2 | r:.5 F4:.5 F4:.5 F4:.5 D4:2 | r:.5 G4:.5 G4:.5 G4:.5 Eb4:.5 Ab4:.5 Ab4:.5 Ab4:.5 | G4:.5 Eb5:.5 Eb5:.5 Eb5:.5 C5:2 | r:.5 G4:.5 G4:.5 G4:.5 D4:.5 Ab4:.5 Ab4:.5 Ab4:.5 | G4:.5 F5:.5 F5:.5 F5:.5 D5:2 | G5:.5 G5:.5 F5:.5 Eb5:.5 D5:.5 C5:.5 B4:.5 G4:.5 | C5:2 r:2',
    chords: 'Cm | G | Cm Ab | Cm | G Ab | G | G | Cm' },
  funk: { name: 'The Entertainer', bpm: 96, melody:
    'D4:.25 D#4:.25 E4:.5 C5:.5 E4:.25 C5:.5 E4:.25 C5:1.5 | C5:.25 D5:.25 D#5:.25 E5:.25 C5:.25 D5:.25 E5:.5 B4:.25 D5:.5 C5:1.25 | D4:.25 D#4:.25 E4:.5 C5:.5 E4:.25 C5:.5 E4:.25 C5:1.5 | A4:.25 G4:.25 F#4:.25 A4:.25 C5:.25 E5:.5 D5:.25 C5:.25 A4:.25 D5:1.5 | D4:.25 D#4:.25 E4:.5 C5:.5 E4:.25 C5:.5 E4:.25 C5:1.5 | C5:.25 D5:.25 D#5:.25 E5:.25 C5:.25 D5:.25 E5:.5 B4:.25 D5:.5 C5:1.25 | C5:.25 D5:.25 E5:.25 C5:.25 D5:.25 E5:.5 C5:.25 D5:.25 C5:.25 E5:.25 C5:.25 D5:.5 E5:.25 C5:.25 | C5:2 r:2',
    chords: 'C | C G | C | D7 G | C | C G | C G | C' },
  soul: { name: 'Michael, Row the Boat Ashore', bpm: 108, shift: 12, melody:
    'C4 E4 G4:1.5 E4:.5 | G4 A4 G4:2 | E4 G4 A4:2 | G4:4 | E4 G4 G4:1.5 E4:.5 | F4 E4 D4:2 | C4 D4 E4:1.5 D4:.5 | C4:4',
    chords: 'C | C | F | C | Em | Dm | C G | C' },
  punk: { name: 'Old MacDonald Had a Farm', bpm: 172, shift: 12, melody:
    'G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:3 D4 | G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:4',
    chords: 'G | C G | D | G | G | C G | D | G' },
  metal: { name: 'William Tell Overture', bpm: 132, melody:
    'G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 C5:.5 D5:.5 E5:.5 | G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 E5:.5 C5:.5 G4:.5 | G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 C5:.5 D5:.5 E5:.5 | G4:.25 G4:.25 G4:.5 G4:.25 G4:.25 G4:.5 E5:.5 D5:.5 C5:1',
    chords: 'C | C G | C | G C' },
  indie: { name: 'Scarborough Fair', bpm: 100, meter: 3, melody:
    'D4:2 D4:1 | A4:2 A4:1 | E4:1.5 F4:.5 E4:1 | D4:3 | r:1 A4:1 C5:1 | D5:2 C5:1 | A4:1 B4:1 G4:1 | A4:3 | D5:2 D5:1 | D5:2 A4:1 | A4:1 G4:1 F4:1 | E4:1 C4:2 | D4:2 A4:1 | G4:1 F4:1 E4:1 | D4:1 C4:1 E4:1 | D4:3',
    chords: 'Dm | Dm | C | Dm | Dm | F | G | Am | Dm | Dm | F | C | Dm | C | Am | Dm' },
  latin: { name: 'La Cucaracha', bpm: 100, melody:
    'G4:.5 G4:.5 G4:.5 C5:1.5 E5:1 | G4:.5 G4:.5 G4:.5 C5:1.5 E5:1 | C5:.5 C5:.5 B4:.5 B4:.5 A4:.5 A4:.5 G4:1 | G4:.5 G4:.5 G4:.5 B4:1.5 D5:1 | G4:.5 G4:.5 G4:.5 B4:1.5 D5:1 | F5:.5 F5:.5 E5:.5 E5:.5 D5:.5 D5:.5 C5:1',
    chords: 'C | C | G7 | G7 | G7 | G7 C' },
  'k-pop': { name: 'Arirang', bpm: 96, meter: 3, shift: 12, melody:
    'D4:1.5 E4:.5 D4:.5 E4:.5 | G4:1.5 A4:.5 G4:.5 A4:.5 | B4:.5 A4:.5 G4:.5 E4:.5 D4:.5 E4:.5 | G4:1.5 A4:.5 G4:.5 E4:.5 | D4:1.5 E4:.5 D4:.5 B3:.5 | D4:1.5 E4:.5 G4:.5 A4:.5 | B4:.5 A4:.5 G4:.5 E4:.5 D4:.5 E4:.5 | G4:3',
    chords: 'G | C | Em | G | G | G | Em D | G' },
  techno: { name: 'Toccata and Fugue in D minor', bpm: 120, melody:
    'A5:.25 G5:.25 A5:2.5 r:1 | G5:.25 F5:.25 E5:.25 D5:.25 C#5:1 D5:2 | A4:.25 G4:.25 A4:2.5 r:1 | E4:.5 F4:.5 C#4:.5 D4:2.5 | C#4:.25 E4:.25 G4:.25 Bb4:.25 C#5:.25 E5:.25 G5:.25 Bb5:.25 A5:2 | D5:4',
    chords: 'Dm | A Dm | Dm | A Dm | A | Dm' },
  reggaeton: { name: 'Frère Jacques', bpm: 94, melody:
    'C5 D5 E5 C5 | C5 D5 E5 C5 | E5 F5 G5:2 | E5 F5 G5:2 | G5:.5 A5:.5 G5:.5 F5:.5 E5 C5 | G5:.5 A5:.5 G5:.5 F5:.5 E5 C5 | C5 G4 C5:2 | C5 G4 C5:2',
    chords: 'C | Am | F | G | C | Am | F G | C' },
  dubstep: { name: 'In the Hall of the Mountain King', bpm: 140, melody:
    'A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:1 | D#5:.5 B4:.5 D#5:1 D5:.5 Bb4:.5 D5:1 | A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:.5 A5:.5 | G5:.5 E5:.5 C5:.5 E5:.5 G5:2 | E5:.5 F#5:.5 G#5:.5 A5:.5 B5:.5 G#5:.5 B5:1 | A#5:.5 F#5:.5 A#5:1 A5:.5 F5:.5 A5:1 | E5:.5 F#5:.5 G#5:.5 A5:.5 B5:.5 G#5:.5 B5:.5 E6:.5 | D6:.5 B5:.5 G#5:.5 B5:.5 D6:2',
    chords: 'Am | B7 Bb | Am | C | E | F#7 F | E | E7' },
};

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteMidi(n: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(n);
  if (!m) return -1;
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const QUALITY: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6] };
function chordNotes(name: string): number[] {
  const m = /^([A-G])(#|b)?(maj7|m7|m|7|dim)?$/.exec(name) ?? ['', 'C', '', ''];
  const pc = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const root = 50 + ((pc - 2 + 12) % 12); // D3..C#4
  return QUALITY[m[3] ?? ''].map((x) => root + x);
}

/** Read a tune: notes by step (16th notes) and chords by bar. Exported for the tests. */
export function readTune(t: Tune) {
  const meter = t.meter ?? 4;
  const per = meter * 4;
  const bars = t.melody.split('|').map((b) => b.trim().split(/\s+/).filter(Boolean));
  const notes = new Map<number, { m: number; d: number }>();
  const barBeats: number[] = [];
  bars.forEach((bar, b) => {
    let beat = 0;
    for (const tok of bar) {
      const [n, len] = tok.split(':');
      const beats = len ? Number(len) : 1;
      if (n !== 'r') notes.set(b * per + Math.round(beat * 4), { m: noteMidi(n) + (t.shift ?? 0), d: beats * 4 });
      beat += beats;
    }
    barBeats.push(beat);
  });
  const chords = t.chords.split('|').map((b) => b.trim().split(/\s+/).map(chordNotes));
  return { meter, per, bars: bars.length, notes, chords, barBeats };
}

/** A waltz beat for tunes in 3 (1-2-3). */
const waltz = (i: number, bar: number, t: number) => {
  if (i === 0) kick(t, 0.7);
  if (i === 4 || i === 8) { hat(t, 0.06); snare(t, 0.12); }
};

/** A genre's style playing a famous tune. */
function makeTuneSong(styleName: string, t: Tune): Beat {
  const s = STYLES[styleName] ?? STYLES.pop;
  const tune = readTune(t);
  const r = rng(7);
  return {
    bpm: t.bpm,
    swing: s.swing,
    steps: tune.per,
    step(i, bar, time, step) {
      const b = bar % tune.bars;
      const inBar = tune.chords[b];
      const ch = inBar[Math.min(inBar.length - 1, Math.floor((i / tune.per) * inBar.length))];
      const nextBar = tune.chords[(b + 1) % tune.bars];
      const c: Ctx = { root: ch[0], next: nextBar[0][0], ch, bar, r };
      if (tune.meter === 3) waltz(i, bar, time);
      else s.drums[0](i, bar, time, step);
      s.bass(i, c, time, step);
      s.comp(i, c, time, step);
      const note = tune.notes.get(b * tune.per + i);
      if (note) s.lead(note.m, time, note.d * step * 0.95);
    },
  };
}

/** Each My Song World genre's style. */
const GENRE_STYLE: Record<string, string> = {
  pop: 'pop', rock: 'rock', 'hip-hop': 'hiphop', rap: 'trap', 'r&b': 'rnb', country: 'country', jazz: 'jazz',
  blues: 'blues', reggae: 'reggae', classical: 'classical', electronic: 'electronic', edm: 'edm', dance: 'house',
  disco: 'disco', funk: 'funk', soul: 'soul', gospel: 'gospel', punk: 'punk', metal: 'metal', indie: 'indie',
  latin: 'latin', 'k-pop': 'kpop', techno: 'techno', reggaeton: 'reggaeton', dubstep: 'dubstep',
};

/** My Song World: every genre plays its famous tune (Gospel: Amazing Grace, above). Returns its name for playMusic. */
export function genreBeat(genre: string): string {
  const g = genre.toLowerCase();
  const name = `genre_${g}`;
  if (!BEATS[name]) {
    if (TUNES[g]) BEATS[name] = makeTuneSong(GENRE_STYLE[g] ?? 'pop', TUNES[g]);
    else {
      let seed = 200;
      for (const ch of g) seed = (seed * 31 + ch.charCodeAt(0)) % 100000;
      BEATS[name] = makeSong(GENRE_STYLE[g] ?? 'pop', seed);
    }
  }
  return name;
}

/** The famous tune each genre plays (for the Music Test page). */
export const tuneName = (genre: string) => (genre.toLowerCase() === 'gospel' ? 'Amazing Grace' : TUNES[genre.toLowerCase()]?.name ?? '');
/** All the tunes (for the tests). */
export const ALL_TUNES = TUNES;

// ===================== music player =====================

let current = '';
let timer: number | undefined;

/**
 * Start a song (world id, bossBeat(world), genreBeat(genre), lessonSong(...) or
 * a screen song). Does nothing if it's already playing. `wait` = seconds of
 * quiet first (so a jingle can finish).
 */
export function playMusic(name: string, wait = 0) {
  const beat = BEATS[name];
  if (!beat || name === current) return;
  stopMusic();
  current = name;
  const c = ac();
  if (!c) return;
  const step = 60 / beat.bpm / 4;
  let n = 0;
  let next = c.currentTime + 0.08 + wait;
  timer = window.setInterval(() => {
    const cc = ac();
    if (!cc || cc.state !== 'running') {
      next = (cc?.currentTime ?? 0) + 0.08 + wait; // waiting for the first tap: don't pile up notes
      return;
    }
    while (next < cc.currentTime + 0.12) {
      const per = beat.steps ?? 16;
      const i = n % per;
      const bar = Math.floor(n / per);
      const sw = beat.swing && i % 4 === 2 ? beat.swing * step : 0;
      target = 'music';
      try {
        beat.step(i, bar, next - cc.currentTime + sw, step);
      } finally {
        target = 'sfx';
      }
      next += step;
      n++;
    }
  }, 25);
}

export function stopMusic() {
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
  current = '';
}

/** The beat that's playing ('' for none). */
export const musicNow = () => current;

// ===================== short sounds =====================

const SFX: Record<string, () => void> = {
  pop: () => tone({ f: 420, to: 950, d: 0.08, v: 0.35 }), // right key
  boop: () => tone({ f: 300, to: 220, d: 0.16, v: 0.18 }), // wrong key
  whoosh: () => noise({ d: 0.22, v: 0.25, type: 'bandpass', f: 400, to: 2400, q: 1.5 }), // space bar
  chime: () => [72, 76, 79, 84, 88].forEach((m, k) => tone({ f: hz(m), type: 'triangle', d: 0.6, v: 0.16, t: k * 0.07 })), // song complete
  twinkle: () => [2093, 2637, 3136].forEach((f, k) => tone({ f, type: 'triangle', d: 0.25, v: 0.12, t: k * 0.05 })), // star earned
  harp: () => [60, 64, 67, 71, 72, 76, 79, 83, 84].forEach((m, k) => tone({ f: hz(m), type: 'triangle', d: 0.5, v: 0.09, t: k * 0.04 })), // new Snackimal
  icy: () => { // snowball / ice cube flying
    noise({ d: 0.5, v: 0.12, type: 'bandpass', f: 3000, to: 6000, q: 3 });
    tone({ f: 1200, to: 2400, type: 'triangle', d: 0.5, v: 0.05 });
  },
  bloop: () => tone({ f: 200, to: 1400, d: 0.12, v: 0.3 }), // ZAP!
  shatter: () => { // ice cracks / shatters
    noise({ d: 0.4, v: 0.25, f: 4000 });
    [3520, 2794, 4186].forEach((f, k) => tone({ f, type: 'triangle', d: 0.25, v: 0.06, t: k * 0.04 }));
  },
  slide: () => tone({ f: 700, to: 150, type: 'triangle', d: 0.5, v: 0.15 }), // splat: it landed
  blast: () => chord([72, 76, 79], { type: 'sawtooth', d: 0.3, v: 0.05, lp: 3000 }), // hit Brain Freeze
  bubble: () => tone({ f: 600, to: 1100, d: 0.06, v: 0.25 }), // button click
  rise: () => tone({ f: hz(60), to: hz(72), type: 'triangle', d: 0.2, v: 0.2 }), // open a screen
};

/** Play a short sound: pop, boop, whoosh, chime, twinkle, harp, icy, bloop, shatter, slide, blast, bubble, rise. */
export function sfx(name: keyof typeof SFX | string) {
  const f = SFX[name];
  if (!f) return;
  try {
    f();
  } catch {
    // never let a sound break the game
  }
}

const beatT = (bpm: number) => 60 / bpm / 4;
const JINGLES: Record<string, () => void> = {
  edm_fanfare() { // NEW BAND MEMBER!
    const s = beatT(128);
    for (let k = 0; k < 16; k++) {
      if (k % 4 === 0) kick(k * s, 0.9);
      if (k % 4 === 2) hat(k * s, 0.1, true);
      saw([[60, 64, 67, 72][k % 4] + 12], { d: 0.1, v: 0.012, t: k * s });
    }
    clap(4 * s);
    clap(12 * s);
    kick(16 * s, 1);
    crash(16 * s, 0.16);
    saw([60, 64, 67, 72, 76], { d: 1.2, v: 0.016, t: 16 * s });
  },
  trap_bells() { // YOU BEAT BRAIN FREEZE!
    const s = beatT(140);
    k808(0, 36, 0.5, 0.55);
    k808(10 * s, 41, 0.4, 0.5);
    snare(8 * s, 0.4);
    for (let k = 0; k < 16; k++) hat(k * s, 0.06);
    for (let r = 1; r < 4; r++) hat(14 * s + (r * s) / 4, 0.05);
    [72, 76, 79, 84, 79, 84, 88, 91].forEach((m, k) => tone({ f: hz(m), d: 0.35, v: 0.09, t: k * 2 * s }));
    k808(16 * s, 36, 0.9, 0.6);
    crash(16 * s, 0.13);
    chord([72, 76, 79, 84], { type: 'triangle', d: 1, v: 0.06, t: 16 * s });
  },
};

/** Play a short tune: 'edm_fanfare' (new band member) or 'trap_bells' (boss beaten). */
export function jingle(name: string) {
  try {
    JINGLES[name]?.();
  } catch {
    // never let a sound break the game
  }
}

// ===================== hooking it into every screen =====================

/** Screens that open on top of another one: they play the "rise" sound. */
const OVERLAYS = ['PauseScene', 'SettingsScene', 'HandColorScene', 'MeetBandScene', 'SnackimalsScene', 'SongWorldScene', 'CharacterMakerScene'];
/** Every screen's own song. (Lessons and boss fights pick their own; Pause, Settings and pop-ups keep what's playing.) */
const SCREEN_MUSIC: Record<string, string> = {
  TitleScene: 'title',
  WorldPickerScene: 'world_map',
  SongCompleteScene: 'song_complete',
  MySongCompleteScene: 'my_song_complete',
  BrainFreezeJoinScene: 'brain_freeze_sorry',
  EndingScene: 'ending',
};
/** Screens on top of another one with their own song: the old song comes back when they close. */
type SaveLike = { soundOn?: boolean; settings?: { music?: number; sounds?: number }; songSetup?: { genre?: string } };
const OVERLAY_MUSIC: Record<string, (save: SaveLike | undefined) => string> = {
  MeetBandScene: () => 'meet_band',
  SnackimalsScene: () => 'snackimals',
  SongWorldScene: (save) => genreBeat(save?.songSetup?.genre ?? 'Pop'), // the genre he picked (changes as he taps genres)
  CharacterMakerScene: () => 'character_maker',
};

/**
 * Call once after the game is made (GameCanvas). For every screen:
 * volumes from the save, a bubble sound on every button press, the rise sound
 * when an overlay opens, and that screen's own song.
 */
export function attachSounds(game: Phaser.Game) {
  const unlock = () => ac();
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
  // The screens are only made when the game says 'ready' (a bit AFTER it boots).
  // Hooking earlier found no screens, so no screen ever changed the music.
  if (game.scene.scenes.length) hookScenes(game);
  else game.events.once('ready', () => hookScenes(game));
}

function hookScenes(game: Phaser.Game) {
  for (const scene of game.scene.scenes) {
    const onCreate = () => {
      const save = scene.registry.get('save') as SaveLike | undefined;
      if (save?.settings) setVolumes(save.settings.music ?? musicVol, save.settings.sounds ?? sfxVol);
      if (save) setMuted(save.soundOn === false);
      const key = scene.sys.settings.key;
      const data = scene as unknown as { world?: string; lesson?: { world?: string } };
      scene.input.on('gameobjectdown', () => sfx('bubble'));
      if (OVERLAYS.includes(key)) sfx('rise');
      if (key === 'SnackimalPopupScene') sfx('harp');

      if (SCREEN_MUSIC[key]) {
        duckMusic(false);
        playMusic(SCREEN_MUSIC[key]);
      }
      if (OVERLAY_MUSIC[key]) {
        const before = current;
        const wasDucked = ducked;
        duckMusic(false);
        playMusic(OVERLAY_MUSIC[key](save));
        scene.sys.events.once('shutdown', () => {
          // only when going back to the screen underneath (a new screen picks its own song)
          const underneath = game.scene.scenes.some((s: Phaser.Scene) => s !== scene && (s.sys.isActive() || s.sys.isPaused()));
          if (!underneath) return;
          duckMusic(wasDucked);
          if (before) playMusic(before);
          else stopMusic();
        });
      }
      if (key === 'NewKeysScene') { // the world's theme (the beat picked for that world)
        duckMusic(false);
        if (data.lesson?.world) playMusic(data.lesson.world);
      }
      if (key === 'BossDefeatedScene') {
        duckMusic(false);
        playMusic(`prize_${data.world ?? 'disco_club'}`, 1);
      }
      if (key === 'NewMemberScene') {
        duckMusic(false);
        jingle('edm_fanfare');
        playMusic('new_member', 2.4);
      }
    };
    scene.sys.events.on('create', onCreate);
    if (scene.sys.isActive() && scene.sys.settings.status === 5) onCreate(); // already running (5 = RUNNING)
  }
}
