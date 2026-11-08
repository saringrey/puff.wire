import { onTick } from '../../lib/ticker';
import { useEffect, useRef } from 'react';
import { usePuffcoStore } from '../../store/usePuffcoStore';

/** A per-frame snapshot of the session for canvas visualisers. */
export interface LiveFrame {
  tempF: number | null;
  targetF: number | null;
  phase: 'IDLE' | 'PREHEAT' | 'ACTIVE' | 'FADE' | null;
  remainingS: number | null; // interpolated between telemetry updates
  totalS: number | null;
  progress: number; // 0–1 through the timed part
  draw: number; // 0–100
}

let stamp = { remaining: null as number | null, at: 0 };
usePuffcoStore.subscribe((s, prev) => {
  const r = s.telemetry?.timeRemainingS ?? null;
  if (r !== (prev.telemetry?.timeRemainingS ?? null)) stamp = { remaining: r, at: performance.now() };
});

export function liveFrame(): LiveFrame {
  const s = usePuffcoStore.getState();
  const t = s.telemetry;
  let remaining = stamp.remaining;
  if (remaining !== null && t?.phase === 'ACTIVE') remaining = Math.max(0, remaining - (performance.now() - stamp.at) / 1000);
  const total = t?.totalTimeS ?? null;
  return {
    tempF: t?.tempF ?? null,
    targetF: t?.targetF ?? null,
    phase: t?.phase ?? null,
    remainingS: remaining,
    totalS: total,
    progress: total && remaining !== null ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0,
    draw: s.drawIndex,
  };
}

/** Run `draw` every animation frame on a DPR-aware canvas. */
export function useCanvasLoop(draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, f: LiveFrame) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fn = useRef(draw);
  fn.current = draw;
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const loop = (ms: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      fn.current(ctx, w, h, ms / 1000, liveFrame());
    };
    return onTick(loop);
  }, []);
  return ref;
}

let accentCache = { value: '#d8b46a', at: -1e9 };

/** The live accent colour. Cached for 250 ms: getComputedStyle every frame forces a style recalc. */
export function accentColor(): string {
  const now = performance.now();
  if (now - accentCache.at > 250) {
    accentCache = { value: getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim() || '#d8b46a', at: now };
  }
  return accentCache.value;
}
