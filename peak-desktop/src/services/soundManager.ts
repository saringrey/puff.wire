import { useSettings, type SoundPack } from '../store/useSettings';
import { sessionEvents, type SessionEvent } from './events';
import { blobs } from './idb';

/**
 * Feedback sounds. The two built-in packs are synthesised with Web Audio, so
 * nothing is bundled. The custom pack plays files the user dropped in, stored
 * in IndexedDB under `sound:<EVENT>`.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const decoded = new Map<string, AudioBuffer>();

function audio(): { ctx: AudioContext; out: GainNode } {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  master!.gain.value = useSettings.getState().volume;
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

type Wave = OscillatorType;

function tone(freq: number, at: number, dur: number, type: Wave = 'sine', gain = 0.25, slideTo?: number): void {
  const { ctx, out } = audio();
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(at: number, dur: number, from: number, to: number, gain = 0.2): void {
  const { ctx, out } = audio();
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.8;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

/** 90s desktop: square-wave blips and bright chimes. */
const RETRO: Record<SessionEvent, () => void> = {
  HEATING_START: () => {
    tone(440, 0, 0.08, 'square', 0.12);
    tone(660, 0.09, 0.12, 'square', 0.12);
  },
  TEMP_REACHED: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.45, 'triangle', 0.22)),
  BOOST_APPLIED: () => tone(300, 0, 0.18, 'square', 0.1, 1200),
  DRAW_DETECTED: () => tone(1800, 0, 0.03, 'square', 0.05),
  TEN_SECOND_WARNING: () => [0, 0.18, 0.36].forEach((at) => tone(880, at, 0.07, 'square', 0.1)),
  SESSION_COMPLETE: () => [1047, 784, 659, 523].forEach((f, i) => tone(f, i * 0.11, 0.5, 'triangle', 0.2)),
  SWAB_READY: () => {
    tone(784, 0, 0.15, 'triangle', 0.2);
    tone(1047, 0.16, 0.3, 'triangle', 0.2);
  },
};

/** Tactical: sub drones, pneumatic hiss, clean HUD beeps. */
const CYBER: Record<SessionEvent, () => void> = {
  HEATING_START: () => {
    tone(55, 0, 2.6, 'sine', 0.35);
    tone(110, 0, 2.2, 'sawtooth', 0.03);
  },
  TEMP_REACHED: () => {
    noise(0, 0.7, 6000, 900, 0.25);
    tone(1320, 0.55, 0.12, 'sine', 0.18);
    tone(1760, 0.7, 0.18, 'sine', 0.18);
  },
  BOOST_APPLIED: () => {
    tone(1200, 0, 0.06, 'sine', 0.18);
    tone(1600, 0.08, 0.08, 'sine', 0.18);
  },
  DRAW_DETECTED: () => tone(90, 0, 0.18, 'sine', 0.3, 50),
  TEN_SECOND_WARNING: () => [0, 0.15, 0.3].forEach((at, i) => tone(1000, at, 0.06, 'sine', 0.16 - i * 0.04)),
  SESSION_COMPLETE: () => {
    tone(880, 0, 0.9, 'sine', 0.18, 220);
    noise(0.3, 0.6, 1500, 300, 0.12);
  },
  SWAB_READY: () => {
    tone(1320, 0, 0.08, 'sine', 0.18);
    tone(1320, 0.14, 0.08, 'sine', 0.18);
  },
};

async function playCustom(e: SessionEvent): Promise<void> {
  const { ctx, out } = audio();
  let buf = decoded.get(e);
  if (!buf) {
    const blob = await blobs.get(`sound:${e}`);
    if (!blob) return;
    buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    decoded.set(e, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(out);
  src.start();
}

export function playEvent(e: SessionEvent, pack: SoundPack = useSettings.getState().soundPack): void {
  if (pack === 'off') return;
  try {
    if (pack === 'retro') RETRO[e]();
    else if (pack === 'cyber') CYBER[e]();
    else void playCustom(e).catch(() => undefined);
  } catch {
    // Audio unavailable (no output device): stay silent.
  }
}

/** Short tick for toggles and dial changes. */
export function playUiTick(): void {
  const pack = useSettings.getState().soundPack;
  if (pack === 'retro') tone(2400, 0, 0.02, 'square', 0.04);
  else if (pack === 'cyber') tone(3200, 0, 0.015, 'sine', 0.05);
}

export async function setCustomSound(e: SessionEvent, file: File | null): Promise<void> {
  decoded.delete(e);
  const s = useSettings.getState();
  const next = { ...s.customSounds };
  if (file) {
    await blobs.set(`sound:${e}`, file);
    next[e] = file.name;
  } else {
    await blobs.del(`sound:${e}`);
    delete next[e];
  }
  s.set('customSounds', next);
}

/** Wire session events to the selected pack. Call once at startup. */
export function startSoundManager(): () => void {
  return sessionEvents.on((e) => playEvent(e));
}
