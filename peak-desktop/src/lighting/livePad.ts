import { useLighting, useLightRuntime } from '../store/useLighting';

/** Keys for the eight pads, left to right, on the home row. */
export const PAD_KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k'];
const taps: number[] = [];

function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

const R = () => useLightRuntime.getState();

/** Light a pad (or let go of it). Toggle mode turns a pad on and off with each hit. */
export function padDown(i: number): void {
  const p = R().pad;
  const now = performance.now();
  if (useLighting.getState().pad.mode === 'toggle' && p.active === i) {
    R().set({ pad: { ...p, active: null, last: i, releasedAt: now } });
    return;
  }
  R().set({ pad: { ...p, active: i, last: i, hitAt: now } });
}

export function padUp(i: number): void {
  const p = R().pad;
  if (useLighting.getState().pad.mode === 'hold' && p.active === i) R().set({ pad: { ...p, active: null, releasedAt: performance.now() } });
}

export function setStrobe(on: boolean): void {
  R().set({ pad: { ...R().pad, strobe: on } });
}

/** Tap tempo: the average of the last few taps, reset after a two-second pause. */
export function tapTempo(): number | null {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1]! > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 6) taps.shift();
  if (taps.length < 3) return R().pad.bpm;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]!);
  const bpm = Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
  R().set({ pad: { ...R().pad, bpm, bpmPulse: true } });
  return bpm;
}

/** Keyboard play while the Live pad is the source: A–K pads, hold Q to strobe, T to tap tempo. */
export function startLivePad(): () => void {
  const down = (e: KeyboardEvent) => {
    if (useLighting.getState().source !== 'pad' || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const k = e.key.toLowerCase();
    const i = PAD_KEYS.indexOf(k);
    if (i >= 0) padDown(i);
    else if (k === 'q') setStrobe(true);
    else if (k === 't') tapTempo();
    else return;
    e.preventDefault();
  };
  const up = (e: KeyboardEvent) => {
    if (useLighting.getState().source !== 'pad') return;
    const k = e.key.toLowerCase();
    const i = PAD_KEYS.indexOf(k);
    if (i >= 0) padUp(i);
    else if (k === 'q') setStrobe(false);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}
