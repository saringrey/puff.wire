import { useEffect, useRef } from 'react';
import onyxUrl from '../../assets/devices/peak-onyx.png';
import pearlUrl from '../../assets/devices/peak-pearl.png';
import plasmaUrl from '../../assets/devices/peak-plasma.png';
import silhouetteUrl from '../../assets/devices/peak-silhouette.png';
import { COLORWAY, type Colorway } from '../../lib/colorways';
import { onTick } from '../../lib/ticker';
import type { Rgb, ZoneColors } from '../../services/types';
import { useLightRuntime } from '../../store/useLighting';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { resolveColorway, useSettings } from '../../store/useSettings';

const rgba = ([r, g, b]: Rgb, a: number) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
/** Perceived strength, lifted so dim scenes still read on screen. */
const glowOf = (c: Rgb) => Math.sqrt(Math.max(c[0], c[1], c[2]) / 255);

/**
 * Where each light sits on the product photo, as fractions of the cut-out image.
 * glass: the foot of the glass where the under-glass LED shines up; button: the logo button.
 */
interface Photo {
  url: string;
  aspect: number; // width / height
  foot: [number, number]; // base ring, left and right x at the bottom
  glass: [number, number]; // x, y
  glassTop: number; // y where the glass ends at the top
  glassLeft: number; // x where the glass starts, so the joiner and carb cap stay untinted
  button: [number, number];
  buttonR: number; // fraction of the image height
  rim: Array<[number, number]>; // the body's curved top under the glass, left to right, from glassLeft
}

export type DevicePhoto = 'pearl' | 'onyx' | 'plasma';

/** sarin's product shots, cut for the dark UI (the glass is see-through, not studio white). */
const PHOTOS: Record<DevicePhoto, Photo> = {
  pearl: { url: pearlUrl, aspect: 397 / 1068, foot: [0.118, 0.935], glass: [0.708, 0.58], glassTop: 0.0, glassLeft: 0.413, button: [0.259, 0.788], buttonR: 0.014, rim: [[0.413, 0.555], [0.657, 0.578], [0.783, 0.595], [0.909, 0.63], [0.947, 0.648]] },
  onyx: { url: onyxUrl, aspect: 426 / 1079, foot: [0.157, 0.854], glass: [0.653, 0.563], glassTop: 0.0, glassLeft: 0.432, button: [0.265, 0.794], buttonR: 0.015, rim: [[0.432, 0.554], [0.606, 0.563], [0.723, 0.581], [0.84, 0.601], [0.887, 0.632]] },
  plasma: { url: plasmaUrl, aspect: 407 / 1101, foot: [0.147, 0.877], glass: [0.668, 0.585], glassTop: 0.0, glassLeft: 0.43, button: [0.275, 0.798], buttonR: 0.015, rim: [[0.43, 0.569], [0.545, 0.575], [0.668, 0.587], [0.767, 0.606], [0.84, 0.629], [0.877, 0.648]] },
};

/** The photo's URL, for places that show the device without the light overlay (the splash). */
export const photoUrl = (p: DevicePhoto): string => PHOTOS[p].url;

/** Plasma has its own shot; other light colourways use the Pearl photo, dark ones the Onyx. */
const LIGHT_BODIES: Colorway[] = ['pearl', 'opal', 'desert', 'flourish', 'daybreak'];
export const photoFor = (c: Colorway): DevicePhoto => (c === 'plasma' ? 'plasma' : LIGHT_BODIES.includes(c) ? 'pearl' : 'onyx');

/** "Who's that Peak": the Onyx outline with solid glass, shown until a device connects. */
export const SILHOUETTE_URL = silhouetteUrl;

const images: Partial<Record<string, HTMLImageElement>> = {};
function image(url: string): HTMLImageElement {
  let img = images[url];
  if (!img) {
    img = new Image();
    img.src = url;
    images[url] = img;
  }
  return img;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The photo's shape at near-full opacity (its glass is see-through), cached per drawn size. */
const solids = new Map<string, HTMLCanvasElement>();
function solidOf(img: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const W = Math.max(1, Math.round(w));
  const H = Math.max(1, Math.round(h));
  const key = `${img.src}|${W}x${H}`;
  let c = solids.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    // Stacking the photo builds the glass up towards opaque, so light can fill its shape.
    for (let i = 0; i < 10; i++) g.drawImage(img, 0, 0, W, H);
    if (solids.size > 8) solids.clear();
    solids.set(key, c);
  }
  return c;
}

/** The glass: right of the cap and above the body's slanted rim. */
function glassPath(c: CanvasRenderingContext2D, p: Photo, b: Box): void {
  const at = ([fx, fy]: [number, number]): [number, number] => [b.x + fx * b.w, b.y + fy * b.h];
  const last = p.rim[p.rim.length - 1]!;
  c.beginPath();
  c.moveTo(b.x + p.glassLeft * b.w, b.y);
  c.lineTo(b.x + b.w, b.y);
  c.lineTo(...at([1, last[1]]));
  for (const pt of [...p.rim].reverse()) c.lineTo(...at(pt));
  c.closePath();
}

/** Fit the photo in the canvas, standing on a floor a little above the bottom. */
function fit(p: Photo, w: number, h: number): Box {
  const bh = Math.min(h * 0.9, (w * 0.9) / p.aspect);
  const bw = bh * p.aspect;
  return { x: (w - bw) / 2, y: h * 0.95 - bh, w: bw, h: bh };
}

function drawLights(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, p: Photo, img: HTMLImageElement, b: Box, z: ZoneColors, dpr: number): void {
  const px = (fx: number) => b.x + fx * b.w;
  const py = (fy: number) => b.y + fy * b.h;
  const floor = b.y + b.h;
  const fl = px(p.foot[0]);
  const fr = px(p.foot[1]);
  const fc = (fl + fr) / 2;
  const fw = fr - fl;

  // Behind the device: base ring pool on the desk, and a halo behind the glass.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const base = glowOf(z.base);
  const pool = ctx.createRadialGradient(fc, floor, 0, fc, floor, fw * 1.1);
  pool.addColorStop(0, rgba(z.base, 0.75 * base));
  pool.addColorStop(0.5, rgba(z.base, 0.22 * base));
  pool.addColorStop(1, rgba(z.base, 0));
  ctx.fillStyle = pool;
  // Squash the pool into a flat ellipse on the desk; fill the whole radius so no edge shows.
  ctx.save();
  ctx.translate(fc, floor);
  ctx.scale(1, 0.35);
  ctx.translate(-fc, -floor);
  ctx.fillRect(fc - fw * 1.2, floor - fw * 1.2, fw * 2.4, fw * 2.4);
  ctx.restore();

  const gl = glowOf(z.glass);
  const gx = px(p.glass[0]);
  const gy = py(p.glass[1]);
  const hy = gy - b.h * 0.22;
  const hr = b.h * 0.42;
  const halo = ctx.createRadialGradient(gx, hy, 0, gx, hy, hr);
  halo.addColorStop(0, rgba(z.glass, 0.4 * gl));
  halo.addColorStop(0.6, rgba(z.glass, 0.12 * gl));
  halo.addColorStop(1, rgba(z.glass, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(gx - hr, hy - hr, hr * 2, hr * 2);
  ctx.restore();

  // The device itself, with the under-glass light tinting only the glass (above its foot).
  const L = layer.getContext('2d')!;
  if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) {
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
  }
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = 'source-over';
  L.clearRect(0, 0, layer.width, layer.height);
  L.setTransform(dpr, 0, 0, dpr, 0, 0);
  L.drawImage(img, b.x, b.y, b.w, b.h);
  L.globalCompositeOperation = 'source-atop';
  L.save();
  glassPath(L, p, b);
  L.clip();
  const rimY = py(p.rim[p.rim.length - 1]![1]);
  const tint = L.createLinearGradient(0, rimY, 0, py(p.glassTop));
  tint.addColorStop(0, rgba(z.glass, 0.85 * gl));
  tint.addColorStop(0.45, rgba(z.glass, 0.45 * gl));
  tint.addColorStop(1, rgba(z.glass, 0.12 * gl));
  L.fillStyle = tint;
  L.fillRect(b.x, b.y, b.w, rimY - b.y);
  L.restore();
  // Base ring: the light band at the foot.
  const band = L.createLinearGradient(0, floor - b.h * 0.03, 0, floor);
  band.addColorStop(0, rgba(z.base, 0));
  band.addColorStop(1, rgba(z.base, 0.9 * base));
  L.fillStyle = band;
  L.fillRect(fl - fw * 0.1, floor - b.h * 0.03, fw * 1.2, b.h * 0.03);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layer, 0, 0);
  ctx.restore();

  // The under-glass LED fills the see-through glass with light.
  if (gl > 0.05) {
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, layer.width, layer.height);
    L.setTransform(dpr, 0, 0, dpr, 0, 0);
    L.save();
    glassPath(L, p, b);
    L.clip();
    L.drawImage(solidOf(img, b.w * dpr, b.h * dpr), b.x, b.y, b.w, b.h);
    L.globalCompositeOperation = 'source-in';
    const fill = L.createLinearGradient(0, rimY, 0, py(p.glassTop));
    fill.addColorStop(0, rgba(z.glass, 0.6 * gl));
    fill.addColorStop(0.5, rgba(z.glass, 0.24 * gl));
    fill.addColorStop(1, rgba(z.glass, 0.06 * gl));
    L.fillStyle = fill;
    L.fillRect(b.x, b.y, b.w, b.h);
    L.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  // Logo button and the battery ring around it.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bx = px(p.button[0]);
  const by = py(p.button[1]);
  const r = p.buttonR * b.h;
  const m = glowOf(z.mid);
  ctx.strokeStyle = rgba(z.mid, 0.2 + 0.7 * m);
  ctx.lineWidth = Math.max(1, r * 0.3);
  ctx.shadowColor = rgba(z.mid, 0.9);
  ctx.shadowBlur = r * 1.6 * m;
  ctx.beginPath();
  ctx.ellipse(bx, by, r * 1.25, r * 1.45, 0, 0, Math.PI * 2);
  ctx.stroke();
  const l = glowOf(z.logo);
  const dot = ctx.createRadialGradient(bx, by, 0, bx, by, r * 2.2);
  dot.addColorStop(0, rgba(z.logo, 0.95 * l));
  dot.addColorStop(0.35, rgba(z.logo, 0.55 * l));
  dot.addColorStop(1, rgba(z.logo, 0));
  ctx.shadowBlur = 0;
  ctx.fillStyle = dot;
  ctx.fillRect(bx - r * 2.5, by - r * 2.5, r * 5, r * 5);
  ctx.restore();
}

/** Before anything connects, a plain silhouette ("who's that Pokémon"), so no device is implied. */
function drawSilhouette(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, img: HTMLImageElement, b: Box, dpr: number, alpha: number): void {
  const L = layer.getContext('2d')!;
  if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) {
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
  }
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = 'source-over';
  L.clearRect(0, 0, layer.width, layer.height);
  L.setTransform(dpr, 0, 0, dpr, 0, 0);
  L.drawImage(img, b.x, b.y, b.w, b.h);
  L.globalCompositeOperation = 'source-atop';
  const fill = L.createLinearGradient(0, b.y, 0, b.y + b.h);
  fill.addColorStop(0, '#15171d');
  fill.addColorStop(1, '#08090c');
  L.fillStyle = fill;
  L.fillRect(b.x, b.y, b.w, b.h);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  // A faint cool rim so the shape reads against the dark background.
  ctx.shadowColor = 'rgba(170,190,230,0.35)';
  ctx.shadowBlur = 18 * dpr;
  ctx.drawImage(layer, 0, 0);
  ctx.shadowBlur = 0;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

const REVEAL_MS = 900;
const SILHOUETTE: Photo = { ...PHOTOS.onyx, url: silhouetteUrl };

/**
 * Your Peak Pro, from the product photo of its colourway (Pearl, Onyx or Plasma), lit by the live LED zones.
 * Each tick only re-composites when the lights or the size changed.
 */
export function RigPreview({ className = '' }: { className?: string; labels?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const finish = useSettings((s) => s.dockFinish);
  const remembered = useSettings((s) => s.lastColorway);
  const model = usePuffcoStore((s) => s.telemetry?.model ?? null);
  const name = usePuffcoStore((s) => s.telemetry?.deviceName ?? null);
  const connected = usePuffcoStore((s) => s.telemetry !== null);
  const colorway = resolveColorway(finish, model, name, remembered);
  const photo = PHOTOS[photoFor(colorway)];
  const wasConnected = useRef(connected);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const layer = document.createElement('canvas');
    const img = image(photo.url);
    const shadow = image(SILHOUETTE.url);
    // Connecting reveals the real device: the silhouette fades off the lit photo.
    const revealFrom = connected && !wasConnected.current ? performance.now() : -REVEAL_MS;
    wasConnected.current = connected;
    let lastKey = '';

    return onTick(() => {
      const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
      if (!ready(img) || !ready(shadow)) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const W = Math.round(w * dpr);
      const H = Math.round(h * dpr);
      const z = useLightRuntime.getState().zones;
      const veil = connected ? Math.max(0, 1 - (performance.now() - revealFrom) / REVEAL_MS) : 1;
      const lights = connected ? Object.values(z).map((c) => c.map((v) => v | 0).join(',')).join('|') : 'off';
      const key = `${W}x${H}|${lights}|${veil.toFixed(2)}`;
      if (key === lastKey) return;
      lastKey = key;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (veil < 1) drawLights(ctx, layer, photo, img, fit(photo, w, h), z, dpr);
      if (veil > 0) drawSilhouette(ctx, layer, shadow, fit(SILHOUETTE, w, h), dpr, veil * veil * (3 - 2 * veil));
    });
  }, [photo, connected]);

  return (
    <div className={`relative ${className}`}>
      <canvas ref={ref} className="h-full w-full" aria-label={connected ? `${COLORWAY[colorway].label} Peak Pro showing the current lights` : 'Peak Pro silhouette: no device connected'} role="img" />
    </div>
  );
}
