import { adjust, hexToRgb, luminance, mixRgb, rgbCss, type RGB } from './color';
import type { DitherConfig } from './ditherConfig';

/** Normalised 4×4 Bayer matrix. */
export const BAYER_4X4: readonly (readonly number[])[] = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

const HEAT_TINT: RGB = hexToRgb('#f59e0b');
const RIPPLE_K = 0.035; // radians per CSS pixel
const BASE_SPEED = 2.4; // radians per second at animSpeed 100
const BASE_AMPLITUDE = 0.18; // luminance swing at animIntensity 100
const IDLE_RECENTER_MS = 2500;
const MAX_DPR = 2;

/** Dot threshold for one cell: luminance·1.25 − Bayer value. Positive means draw. */
export function ditherThreshold(lum: number, col: number, row: number): number {
  return lum * 1.25 - BAYER_4X4[row & 3]![col & 3]!;
}

/**
 * Procedural source "photo": a Peak Pro silhouette under a warm key light.
 * Drawn once per resize; everything downstream samples it.
 */
function drawSource(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Base sits just above the contrast knee (raw luma ≈ 0.34–0.40), so after the
  // 115 contrast it lands near black with a sparse dot field instead of crushing to zero.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#5e5b56');
  bg.addColorStop(1, '#54514c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Thermal haze: large soft pools that give the dither field structure across the window.
  const pools: Array<[number, number, number, string]> = [
    [0.12, 0.2, 0.45, 'rgba(150,140,125,0.55)'],
    [0.88, 0.78, 0.5, 'rgba(140,135,128,0.5)'],
    [0.9, 0.12, 0.3, 'rgba(120,128,135,0.4)'],
    [0.15, 0.9, 0.35, 'rgba(70,66,60,0.6)'],
  ];
  for (const [px, py, pr, color] of pools) {
    const r = Math.max(w, h) * pr;
    const g = ctx.createRadialGradient(w * px, h * py, 0, w * px, h * py, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  const cx = w * 0.5;
  const unit = Math.min(h * 0.86, w * 0.9) / 10; // device is 10 units tall
  const bottom = h * 0.5 + unit * 5;

  // Key light behind the subject.
  const halo = ctx.createRadialGradient(cx, h * 0.4, 0, cx, h * 0.4, unit * 6);
  halo.addColorStop(0, 'rgba(232,196,120,0.42)');
  halo.addColorStop(0.5, 'rgba(160,128,80,0.14)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Floor glow.
  const floor = ctx.createRadialGradient(cx, bottom, 0, cx, bottom, unit * 6);
  floor.addColorStop(0, 'rgba(200,190,170,0.22)');
  floor.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, bottom - unit * 2, w, unit * 4);

  // Body tones stay mid-to-bright so the whole silhouette dithers, with a rim light on both edges.
  const body = (x0: number, x1: number): CanvasGradient => {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, '#aaa395');
    g.addColorStop(0.08, '#6e6a63');
    g.addColorStop(0.3, '#b3ad9f');
    g.addColorStop(0.55, '#77726a');
    g.addColorStop(0.92, '#65615a');
    g.addColorStop(1, '#9d9688');
    return g;
  };

  // Base: wide, slightly bulged, rounded at the foot.
  const baseW = unit * 3.4;
  const baseTop = bottom - unit * 3.3;
  ctx.fillStyle = body(cx - baseW / 2, cx + baseW / 2);
  ctx.beginPath();
  ctx.moveTo(cx - baseW * 0.4, baseTop);
  ctx.lineTo(cx + baseW * 0.4, baseTop);
  ctx.bezierCurveTo(cx + baseW * 0.52, baseTop + unit * 1.2, cx + baseW * 0.52, bottom - unit * 0.6, cx + baseW * 0.44, bottom);
  ctx.lineTo(cx - baseW * 0.44, bottom);
  ctx.bezierCurveTo(cx - baseW * 0.52, bottom - unit * 0.6, cx - baseW * 0.52, baseTop + unit * 1.2, cx - baseW * 0.4, baseTop);
  ctx.fill();

  // Light band around the base.
  ctx.fillStyle = 'rgba(232,180,96,0.85)';
  ctx.fillRect(cx - baseW * 0.47, bottom - unit * 1.1, baseW * 0.94, unit * 0.14);

  // Chamber collar.
  const chW = unit * 1.6;
  const chTop = baseTop - unit * 0.8;
  ctx.fillStyle = body(cx - chW / 2, cx + chW / 2);
  ctx.fillRect(cx - chW / 2, chTop, chW, unit * 0.85);

  // Glass: drawn as rim-lit outlines with a faint fill, the way glass photographs.
  const bulbCy = chTop - unit * 1.9;
  const glassPath = new Path2D();
  glassPath.moveTo(cx - unit * 0.5, chTop);
  glassPath.lineTo(cx - unit * 0.5, bulbCy + unit * 1.35);
  glassPath.bezierCurveTo(cx - unit * 1.9, bulbCy + unit * 1.1, cx - unit * 1.8, bulbCy - unit * 1.5, cx - unit * 0.3, bulbCy - unit * 1.45);
  glassPath.lineTo(cx - unit * 0.2, bulbCy - unit * 3.0);
  glassPath.lineTo(cx + unit * 0.2, bulbCy - unit * 3.0);
  glassPath.lineTo(cx + unit * 0.3, bulbCy - unit * 1.45);
  glassPath.bezierCurveTo(cx + unit * 1.8, bulbCy - unit * 1.5, cx + unit * 1.9, bulbCy + unit * 1.1, cx + unit * 0.5, bulbCy + unit * 1.35);
  glassPath.lineTo(cx + unit * 0.5, chTop);
  glassPath.closePath();
  ctx.fillStyle = 'rgba(200,205,210,0.22)';
  ctx.fill(glassPath);
  ctx.strokeStyle = 'rgba(245,240,230,0.9)';
  ctx.lineWidth = unit * 0.16;
  ctx.stroke(glassPath);
  // Specular streak on the bulb.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = unit * 0.12;
  ctx.beginPath();
  ctx.ellipse(cx - unit * 0.55, bulbCy - unit * 0.1, unit * 0.45, unit * 0.9, 0.2, Math.PI * 0.9, Math.PI * 1.45);
  ctx.stroke();
}

interface Cell {
  x: number; // centre, CSS px
  y: number;
  col: number;
  row: number;
  lum: number; // adjusted luminance, 0–1
  rgb: RGB; // adjusted colour
  keep: boolean; // inside `coverage`
}

export class DitherEngine {
  private ctx: CanvasRenderingContext2D;
  private backdrop = document.createElement('canvas');
  private bloom = document.createElement('canvas');
  private cells: Cell[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private running = false;
  private reducedMotion: boolean;

  private epicenter = { x: 0, y: 0 };
  private pointer: { x: number; y: number } | null = null;
  private lastPointerAt = 0;
  private heat = 0;
  private heatTarget = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private cfg: DitherConfig,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas2D is unavailable.');
    this.ctx = ctx;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  resize(w: number, h: number, devicePixelRatio: number): void {
    this.w = Math.max(1, Math.floor(w));
    this.h = Math.max(1, Math.floor(h));
    this.dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.epicenter = { x: this.w / 2, y: this.h / 2 };
    this.prepare();
    if (!this.running || this.reducedMotion) this.renderFrame(0);
  }

  setPointer(x: number, y: number): void {
    this.pointer = { x, y };
    this.lastPointerAt = performance.now();
  }

  clearPointer(): void {
    this.pointer = null;
  }

  /** 0 = idle, 1 = heating. Eased per frame. */
  setHeat(level: number): void {
    this.heatTarget = Math.max(0, Math.min(1, level));
    if (this.reducedMotion) {
      this.heat = this.heatTarget;
      this.renderFrame(0);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    if (this.reducedMotion || !this.cfg.animated) {
      this.renderFrame(0);
      return;
    }
    const loop = (ms: number): void => {
      if (!this.running) return;
      this.renderFrame(ms / 1000);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Switch between the animated field and a single still frame without rebuilding the engine. */
  setStill(still: boolean): void {
    if (still === this.reducedMotion) return;
    this.reducedMotion = still;
    if (!this.running) return;
    this.stop();
    this.start();
  }

  // ------------------------------------------------------------ preparation

  /** Steps 1–2 plus the static part of step 4: source, backdrop, per-cell samples. */
  private prepare(): void {
    const { w, h, cfg } = this;
    const adj = {
      brightness: cfg.brightness,
      contrast: cfg.contrast,
      saturation: cfg.saturation,
      grayscale: cfg.grayscale,
    };

    // 1. Source photo at target size.
    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    const sctx = src.getContext('2d', { willReadFrequently: true })!;
    drawSource(sctx, w, h);

    // Backdrop per bgMode, colour-adjusted once (it is static).
    this.backdrop.width = w;
    this.backdrop.height = h;
    const bctx = this.backdrop.getContext('2d', { willReadFrequently: true })!;
    bctx.clearRect(0, 0, w, h);
    if (cfg.bgMode === 'blur' || cfg.bgMode === 'original') {
      bctx.filter = cfg.bgMode === 'blur' ? `blur(${cfg.bgBlur}px)` : 'none';
      bctx.drawImage(src, 0, 0);
      bctx.filter = 'none';
      const img = bctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = adjust(d[i]!, d[i + 1]!, d[i + 2]!, adj);
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      }
      bctx.putImageData(img, 0, 0);
    }

    // 2. Average colour per cell: let the browser box-filter the source down to one pixel per cell.
    const cs = cfg.cellSize;
    const cols = Math.ceil(w / cs);
    const rows = Math.ceil(h / cs);
    const small = document.createElement('canvas');
    small.width = cols;
    small.height = rows;
    const smctx = small.getContext('2d', { willReadFrequently: true })!;
    smctx.imageSmoothingEnabled = true;
    smctx.imageSmoothingQuality = 'high';
    smctx.drawImage(src, 0, 0, cols * cs, rows * cs, 0, 0, cols, rows);
    const px = smctx.getImageData(0, 0, cols, rows).data;

    const lumAt = (c: number, r: number): number => {
      const i = (Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))) * 4;
      return luminance(px[i]!, px[i + 1]!, px[i + 2]!);
    };

    this.cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 4;
        const rgb = adjust(px[i]!, px[i + 1]!, px[i + 2]!, adj);
        let lum = luminance(rgb[0], rgb[1], rgb[2]);
        if (cfg.invert) lum = 1 - lum;
        if (cfg.edgeEmphasis > 0) {
          const gx = lumAt(c + 1, r) - lumAt(c - 1, r);
          const gy = lumAt(c, r + 1) - lumAt(c, r - 1);
          lum = Math.min(1, lum + Math.hypot(gx, gy) * (cfg.edgeEmphasis / 100));
        }
        // Deterministic per-cell hash decides coverage.
        const hash = ((c * 73856093) ^ (r * 19349663)) >>> 0;
        const keep = hash % 100 < cfg.coverage;
        this.cells.push({ x: c * cs + cs / 2, y: r * cs + cs / 2, col: c, row: r, lum, rgb, keep });
      }
    }

    this.bloom.width = Math.max(1, Math.round((w * this.dpr) / 4));
    this.bloom.height = Math.max(1, Math.round((h * this.dpr) / 4));
  }

  // ------------------------------------------------------------ per frame

  renderFrame(t: number): void {
    const { ctx, cfg, w, h, dpr } = this;
    if (this.cells.length === 0) return;

    // Ease heat and the ripple epicenter.
    this.heat += (this.heatTarget - this.heat) * 0.04;
    const idle = !this.pointer || performance.now() - this.lastPointerAt > IDLE_RECENTER_MS;
    const goal = idle ? { x: w / 2, y: h / 2 } : this.pointer!;
    this.epicenter.x += (goal.x - this.epicenter.x) * 0.08;
    this.epicenter.y += (goal.y - this.epicenter.y) * 0.08;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);

    // 1. Backdrop.
    if (cfg.bgMode !== 'none') {
      ctx.globalAlpha = cfg.bgOpacity / 100;
      ctx.drawImage(this.backdrop, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    // 3. Dither dots, modulated by the ripple (step 8).
    const speed = cfg.animSpeed.enabled ? (cfg.animSpeed.intensity / 100) * BASE_SPEED * (1 + 0.6 * this.heat) : 0;
    const amp = cfg.animIntensity.enabled
      ? (cfg.animIntensity.intensity / 100) * BASE_AMPLITUDE * (1 + 1.2 * this.heat)
      : 0;
    const maxR = cfg.cellSize * 0.5;
    const densityOffset = cfg.density / 200;
    const { x: ex, y: ey } = this.epicenter;

    // Batch by quantised colour: one fill per bucket instead of one per dot.
    const buckets = new Map<number, Path2D>();
    for (const cell of this.cells) {
      if (!cell.keep) continue;
      const dist = Math.hypot(cell.x - ex, cell.y - ey);
      const wave = Math.sin(dist * RIPPLE_K - t * speed) * amp * (0.35 + 0.65 * Math.exp(-dist / 600));
      const threshold = ditherThreshold(cell.lum + wave, cell.col, cell.row) + densityOffset;
      if (threshold <= 0) continue;
      const k = Math.min(1, threshold);
      // Dots sit brighter than the backdrop they are drawn over, more so the stronger the cell.
      const lift = 1.25 + 0.6 * k;
      const add = 26 * k;
      const key =
        (Math.min(15, (cell.rgb[0] * lift + add) >> 4) << 8) |
        (Math.min(15, (cell.rgb[1] * lift + add) >> 4) << 4) |
        Math.min(15, (cell.rgb[2] * lift + add) >> 4);
      let path = buckets.get(key);
      if (!path) buckets.set(key, (path = new Path2D()));
      const radius = Math.max(0.6, k * maxR);
      path.moveTo(cell.x + radius, cell.y);
      path.arc(cell.x, cell.y, radius, 0, Math.PI * 2);
    }
    ctx.globalCompositeOperation = cfg.styleBlend;
    for (const [key, path] of buckets) {
      ctx.fillStyle = `rgb(${((key >> 8) & 15) * 17},${((key >> 4) & 15) * 17},${(key & 15) * 17})`;
      ctx.fill(path);
    }

    // 4. Tint via overlay blend; heat pulls it toward amber.
    ctx.globalCompositeOperation = cfg.overlayBlend;
    ctx.globalAlpha = (cfg.tintOpacity / 100) * (1 + 0.25 * this.heat);
    ctx.fillStyle = rgbCss(mixRgb(hexToRgb(cfg.tint), HEAT_TINT, this.heat));
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 5. Post effects (the recipe enables bloom and vignette).
    if (cfg.pfx.bloom.enabled) this.applyBloom(cfg.pfx.bloom.intensity / 100);
    if (cfg.pfx.vignette.enabled) this.applyVignette(cfg.pfx.vignette.intensity / 100);
  }

  /** Quarter-res blurred copy, screen-blended back on top. */
  private applyBloom(strength: number): void {
    const { ctx, bloom, canvas, w, h } = this;
    const b = bloom.getContext('2d')!;
    b.filter = 'blur(6px)';
    b.clearRect(0, 0, bloom.width, bloom.height);
    b.drawImage(canvas, 0, 0, bloom.width, bloom.height);
    b.filter = 'none';
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = strength;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private applyVignette(strength: number): void {
    const { ctx, w, h } = this;
    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.3, w / 2, h / 2, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}
