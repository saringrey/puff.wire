import type { Rgb } from '../services/types';
import { hsl, toHex } from './color';

/** RGB 0–255 to hue (deg), saturation and value 0–1. */
function hsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx / 255];
}

const BUCKETS = 24;

/**
 * The most striking colours in an image, ready for LEDs: pixels are binned by hue, each bin
 * weighted by how much of the image it covers and how vivid it is, and the winners are pushed to
 * full brightness (an LED shows "dark red" as dim red, which reads as off). Greys only win when
 * the image has no colour at all.
 */
export function paletteFromPixels(data: ArrayLike<number>, n = 3): string[] {
  const w = new Float64Array(BUCKETS);
  const sx = new Float64Array(BUCKETS);
  const sy = new Float64Array(BUCKETS);
  const ss = new Float64Array(BUCKETS);
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3]! < 128) continue;
    const [h, s, v] = hsv(data[i]!, data[i + 1]!, data[i + 2]!);
    if (s < 0.18 || v < 0.15) continue;
    const k = Math.floor((h / 360) * BUCKETS) % BUCKETS;
    const wt = s * s * v;
    w[k] = w[k]! + wt;
    // Average hue on the circle so reds near 0°/360° stay together.
    sx[k] = sx[k]! + Math.cos((h * Math.PI) / 180) * wt;
    sy[k] = sy[k]! + Math.sin((h * Math.PI) / 180) * wt;
    ss[k] = ss[k]! + s * wt;
  }
  const order = [...w.keys()].filter((k) => w[k]! > 0).sort((a, b) => w[b]! - w[a]!);
  const picked: number[] = [];
  for (const k of order) {
    // Keep picks at least two bins apart so the palette has contrast.
    if (picked.every((p) => Math.min(Math.abs(p - k), BUCKETS - Math.abs(p - k)) >= 2)) picked.push(k);
    if (picked.length === n) break;
  }
  const out = picked.map((k) => {
    let h = (Math.atan2(sy[k]!, sx[k]!) * 180) / Math.PI;
    if (h < 0) h += 360;
    const s = Math.min(1, Math.max(0.65, ss[k]! / w[k]!));
    return toHex(hsl(h, s, 0.5) as Rgb);
  });
  while (out.length < n) out.push(out.length === 0 ? '#ffffff' : out[out.length - 1]!);
  return out;
}

/** Load an image (URL or data URL) and take its palette. */
export async function paletteFromImage(src: string, n = 3): Promise<string[]> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 48, 48);
  return paletteFromPixels(ctx.getImageData(0, 0, 48, 48).data, n);
}
