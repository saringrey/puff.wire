import type { Rgb, Zone, ZoneColors } from '../services/types';

export const BLACK: Rgb = [0, 0, 0];

export function hex(h: string): Rgb {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function scale(c: Rgb, k: number): Rgb {
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** h in degrees, s and l 0–1. */
export function hsl(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

export function luma([r, g, b]: Rgb): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Pick a colour along a palette, wrapping, with smooth blending. */
export function palette(colors: Rgb[], u: number): Rgb {
  const n = colors.length;
  if (n === 1) return colors[0]!;
  const x = (((u % 1) + 1) % 1) * n;
  const i = Math.floor(x);
  return mix(colors[i % n]!, colors[(i + 1) % n]!, x - i);
}

/** Smooth 1-D value noise in [0, 1]. */
export function noise1(x: number, seed = 0): number {
  const h = (n: number) => {
    const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

export function zones(fn: (z: Zone, i: number) => Rgb): ZoneColors {
  return { base: fn('base', 0), mid: fn('mid', 1), glass: fn('glass', 2), logo: fn('logo', 3) };
}
