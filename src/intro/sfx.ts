/**
 * Synthesised interface sounds for the startup sequence. Everything is generated with WebAudio,
 * so there are no audio files to ship. All calls are no-ops while muted or before `unlock()`
 * (browsers only allow audio after a user gesture).
 */

import { soundPrefs } from './host';

/** grey.wire's own volume setting scales everything. */
const LEVEL = 0.9 * soundPrefs().volume;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let ambient: { stop(): void } | null = null;
/** The main UI's own output: follows grey.wire's sound settings live, not the intro's sound pill. */
let ui: GainNode | null = null;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!enabled || !ctx || !master) return null;
  return { ctx, out: master };
}

let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(freq: number, at: number, peak: number, decay: number, type: OscillatorType = 'sine'): void {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const o = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  env(g, t, peak, 0.012, decay);
  o.connect(g).connect(a.out);
  o.start(t);
  o.stop(t + decay + 0.05);
}

function burst(at: number, peak: number, decay: number, from: number, to: number, q = 1.2, a = audio()): void {
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const src = a.ctx.createBufferSource();
  src.buffer = noise(a.ctx);
  const f = a.ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + decay);
  const g = a.ctx.createGain();
  env(g, t, peak, 0.01, decay);
  src.connect(f).connect(g).connect(a.out);
  src.start(t);
  src.stop(t + decay + 0.05);
}

export const sfx = {
  /** Must be called from a click/keydown handler. */
  unlock(): void {
    try {
      ctx ??= new AudioContext();
      if (!master) {
        master = ctx.createGain();
        master.gain.value = enabled ? LEVEL : 0;
        master.connect(ctx.destination);
      }
      void ctx.resume();
    } catch {
      // No audio device.
    }
  },
  get enabled(): boolean {
    return enabled;
  },
  setEnabled(on: boolean): void {
    enabled = on;
    if (master && ctx) master.gain.setTargetAtTime(on ? LEVEL : 0, ctx.currentTime, 0.05);
    if (!on) this.stopAmbient();
  },
  tick(): void {
    burst(0, 0.05, 0.05, 5200, 3800, 6);
  },
  /** The same tick for hovers in the main UI. Silent when grey.wire's sounds are off. */
  uiTick(): void {
    const prefs = soundPrefs();
    if (!prefs.on || !ctx || ctx.state !== 'running') return;
    if (!ui) {
      ui = ctx.createGain();
      ui.connect(ctx.destination);
    }
    ui.gain.value = 0.6 * prefs.volume;
    burst(0, 0.05, 0.05, 5200, 3800, 6, { ctx, out: ui });
  },
  whoosh(): void {
    burst(0, 0.09, 0.55, 380, 2400, 0.8);
  },
  accept(): void {
    tone(783.99, 0, 0.12, 0.5);
    tone(1174.66, 0.09, 0.1, 0.8);
    tone(1567.98, 0.18, 0.05, 0.9);
  },
  decline(): void {
    tone(196, 0, 0.16, 0.35, 'triangle');
    tone(146.83, 0.07, 0.1, 0.4, 'sine');
  },
  /** Glass breaking: a bright noise burst plus scattered high pings. */
  shatter(): void {
    burst(0, 0.32, 0.9, 6000, 900, 0.6);
    burst(0, 0.18, 0.25, 180, 60, 0.7);
    for (let i = 0; i < 9; i++) tone(2200 + Math.random() * 3200, 0.02 + Math.random() * 0.5, 0.025, 0.4 + Math.random() * 0.6);
  },
  /** A rising tone while the user holds. Call `set(progress)` every frame and `stop()` on release. */
  hold(): { set(p: number): void; stop(): void } {
    const a = audio();
    if (!a) return { set() {}, stop() {} };
    const t = a.ctx.currentTime;
    const o1 = a.ctx.createOscillator();
    const o2 = a.ctx.createOscillator();
    const f = a.ctx.createBiquadFilter();
    const g = a.ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.value = 55;
    o2.frequency.value = 55.6;
    f.type = 'lowpass';
    f.frequency.value = 220;
    f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.15);
    o1.connect(f);
    o2.connect(f);
    f.connect(g).connect(a.out);
    o1.start();
    o2.start();
    return {
      set(p) {
        const now = a.ctx.currentTime;
        o1.frequency.setTargetAtTime(55 + p * 110, now, 0.05);
        o2.frequency.setTargetAtTime(55.6 + p * 112, now, 0.05);
        f.frequency.setTargetAtTime(220 + p * 2600, now, 0.05);
      },
      stop() {
        const now = a.ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.06);
        o1.stop(now + 0.4);
        o2.stop(now + 0.4);
      },
    };
  },
  /** A very quiet low pad under the setup. */
  startAmbient(): void {
    const a = audio();
    if (!a || ambient) return;
    const t = a.ctx.currentTime;
    const g = a.ctx.createGain();
    const f = a.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035, t + 2.5);
    const oscs = [110, 164.81, 220.5].map((fr) => {
      const o = a.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = fr;
      o.connect(f);
      o.start();
      return o;
    });
    const lfo = a.ctx.createOscillator();
    const lfoGain = a.ctx.createGain();
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(f.frequency);
    lfo.start();
    f.connect(g).connect(a.out);
    ambient = {
      stop() {
        const now = a.ctx.currentTime;
        g.gain.setTargetAtTime(0.0001, now, 0.4);
        [...oscs, lfo].forEach((o) => o.stop(now + 2));
      },
    };
  },
  stopAmbient(): void {
    ambient?.stop();
    ambient = null;
  },
};
