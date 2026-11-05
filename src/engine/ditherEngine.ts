import { adjust, hexToRgb, luminance, mixRgb, rgbCss, type RGB } from './color';
import type { DitherConfig } from './ditherConfig';
import { DitherGL } from './ditherGL';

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
// The dots are 13 px cells, so rendering at 1× and letting the compositor scale costs nothing visible
// and cuts per-frame pixel work by 4× on Retina screens.
const MAX_DPR = 1;
const FPS_ACTIVE = 30; // the ripple reads as smooth at 30 fps; 120 Hz ProMotion would otherwise run it 4×
const FPS_BACKGROUND = 8; // window visible but not focused
const BLOOM_SCALE = 8; // bloom buffer is 1/8 size; upscaling with smoothing is the blur

/** exp(-d/600), tabulated: called once per cell per frame. */
const FALLOFF = Float32Array.from({ length: 512 }, (_, i) => Math.exp(-(i * 8) / 600));
function falloff(d: number): number {
  return FALLOFF[Math.min(511, (d / 8) | 0)]!;
}

/** Dot threshold for one cell: luminance·1.25 − Bayer value. Positive means draw. */
export function ditherThreshold(lum: number, col: number, row: number): number {
  return lum * 1.25 - BAYER_4X4[row & 3]![col & 3]!;
}

/** Draw `img` to cover a w×h canvas, centred, like CSS object-fit: cover. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number): void {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * k;
  const dh = img.naturalHeight * k;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/** Live look adjustments layered on the recipe: theme tint, profile morphing, idle calm. */
export interface Morph {
  tint: string; // replaces cfg.tint
  intensity: number; // multiplies ripple amplitude
  speed: number; // multiplies ripple speed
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
  private ctx!: CanvasRenderingContext2D; // Canvas2D fallback only
  /** GPU path; null when WebGL2 is unavailable. */
  private gl: DitherGL | null = null;
  private backdrop = document.createElement('canvas');
  private bloom = document.createElement('canvas');
  private vignette = document.createElement('canvas');
  private fpsCap = FPS_ACTIVE;
  private lastFrameAt = 0;
  private onVisibility = (): void => this.updateCadence();
  private cells: Cell[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private running = false;
  private readonly reducedMotion: boolean;

  private epicenter = { x: 0, y: 0 };
  private pointer: { x: number; y: number } | null = null;
  private lastPointerAt = 0;
  private heat = 0;
  private heatTarget = 0;
  private morph = { tint: [216, 180, 106] as RGB, intensity: 1, speed: 1 };
  private morphTarget = { tint: [216, 180, 106] as RGB, intensity: 1, speed: 1 };
  private phase = 0; // integrated animation phase, so speed changes never jump
  private lastT: number | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private cfg: DitherConfig,
    private source: HTMLImageElement,
  ) {
    try {
      // ?render=2d forces the Canvas2D path (for comparing the two renderers).
      if (new URLSearchParams(location.search).get('render') === '2d') throw new Error('2d forced');
      this.gl = new DitherGL(canvas);
    } catch {
      this.gl = null;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Canvas2D is unavailable.');
      this.ctx = ctx;
    }
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tint = hexToRgb(cfg.tint);
    this.morph.tint = tint;
    this.morphTarget.tint = [...tint] as RGB;
  }

  resize(w: number, h: number, devicePixelRatio: number): void {
    this.w = Math.max(1, Math.floor(w));
    this.h = Math.max(1, Math.floor(h));
    // The GPU path renders at full Retina resolution for crisp dots; Canvas2D stays at 1×.
    this.dpr = Math.min(this.gl ? 2 : MAX_DPR, devicePixelRatio || 1);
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

  setSource(img: HTMLImageElement): void {
    this.source = img;
    this.prepare();
    if (!this.running || this.reducedMotion) this.renderFrame(0);
  }

  /** Swap recipe values (from a theme). Re-samples the source. */
  setConfig(cfg: DitherConfig): void {
    this.cfg = cfg;
    this.prepare();
    if (!this.running || this.reducedMotion) this.renderFrame(0);
  }

  setMorph(m: Morph): void {
    this.morphTarget = { tint: hexToRgb(m.tint), intensity: m.intensity, speed: m.speed };
    if (this.reducedMotion) {
      this.morph = { ...this.morphTarget };
      this.renderFrame(0);
    }
  }

  private heatTint: RGB = [...HEAT_TINT] as RGB;

  /** Colour the background warms toward while heating (the running profile's colour). */
  setHeatTint(hex: string | null): void {
    this.heatTint = hex ? hexToRgb(hex) : ([...HEAT_TINT] as RGB);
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
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('focus', this.onVisibility);
    window.addEventListener('blur', this.onVisibility);
    this.updateCadence();
    this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (ms: number): void => {
    if (!this.running) return;
    // Skip frames to hold the cap; a small slack keeps 30 fps steady on a 60/120 Hz display.
    if (ms - this.lastFrameAt >= 1000 / this.fpsCap - 2) {
      this.lastFrameAt = ms;
      this.renderFrame(ms / 1000);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Full rate when focused, a trickle when in the background, nothing when hidden. */
  private updateCadence(): void {
    if (!this.running || this.fpsCapOverride <= 0) return;
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      return;
    }
    // The GPU path is cheap enough for 60 fps; the 2D fallback holds 30.
    this.fpsCap = Math.min(this.fpsCapOverride, document.hasFocus() ? (this.gl ? 60 : FPS_ACTIVE) : FPS_BACKGROUND);
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  }

  /** Lower the frame cap, e.g. for a power-saving mode. 0 renders one still frame. */
  setMaxFps(fps: number): void {
    this.fpsCapOverride = Math.max(0, fps);
    if (fps <= 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.renderFrame(performance.now() / 1000);
      return;
    }
    this.updateCadence();
  }
  private fpsCapOverride = Infinity;

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('focus', this.onVisibility);
    window.removeEventListener('blur', this.onVisibility);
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
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, w, h);
    if (this.source.complete && this.source.naturalWidth > 0) drawCover(sctx, this.source, w, h);

    // Backdrop per bgMode, colour-adjusted once (it is static).
    this.backdrop.width = w;
    this.backdrop.height = h;
    const bctx = this.backdrop.getContext('2d')!; // GPU-backed: it is drawn every frame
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

    if (this.gl) {
      const data = new Uint8Array(cols * rows * 4);
      this.cells.forEach((cell, i) => {
        data[i * 4] = cell.rgb[0];
        data[i * 4 + 1] = cell.rgb[1];
        data[i * 4 + 2] = cell.rgb[2];
        data[i * 4 + 3] = cell.keep ? 1 + Math.round(Math.max(0, Math.min(1, cell.lum)) * 254) : 0;
      });
      this.gl.setCells(data, cols, rows);
      this.gl.setBackdrop(this.backdrop);
      return;
    }

    this.bloom.width = Math.max(1, Math.round(w / BLOOM_SCALE));
    this.bloom.height = Math.max(1, Math.round(h / BLOOM_SCALE));

    // The vignette never changes between resizes: draw it once.
    this.vignette.width = Math.max(1, Math.round(w / 4));
    this.vignette.height = Math.max(1, Math.round(h / 4));
    const vctx = this.vignette.getContext('2d')!;
    const vw = this.vignette.width;
    const vh = this.vignette.height;
    const r = Math.hypot(vw, vh) / 2;
    const g = vctx.createRadialGradient(vw / 2, vh / 2, r * 0.3, vw / 2, vh / 2, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${cfg.pfx.vignette.intensity / 100})`);
    vctx.clearRect(0, 0, vw, vh);
    vctx.fillStyle = g;
    vctx.fillRect(0, 0, vw, vh);
  }

  // ------------------------------------------------------------ per frame

  renderFrame(t: number): void {
    const { ctx, cfg, w, h, dpr } = this;
    if (this.cells.length === 0) return;

    // Ease heat, the theme/profile morph, and the ripple epicenter.
    this.heat += (this.heatTarget - this.heat) * 0.04;
    const m = this.morph;
    const mt = this.morphTarget;
    m.tint = mixRgb(m.tint, mt.tint, 0.03);
    m.intensity += (mt.intensity - m.intensity) * 0.03;
    m.speed += (mt.speed - m.speed) * 0.03;
    const dtPhase = this.lastT === null ? 0 : Math.max(0, Math.min(0.1, t - this.lastT));
    this.lastT = t;
    const idle = !this.pointer || performance.now() - this.lastPointerAt > IDLE_RECENTER_MS;
    const goal = idle ? { x: w / 2, y: h / 2 } : this.pointer!;
    this.epicenter.x += (goal.x - this.epicenter.x) * 0.08;
    this.epicenter.y += (goal.y - this.epicenter.y) * 0.08;

    if (this.gl) {
      const speedG = cfg.animSpeed.enabled ? (cfg.animSpeed.intensity / 100) * BASE_SPEED * m.speed * (1 + 0.6 * this.heat) : 0;
      this.phase += speedG * dtPhase;
      this.gl.draw({
        w,
        h,
        dpr,
        phase: this.phase,
        amp: cfg.animIntensity.enabled ? (cfg.animIntensity.intensity / 100) * BASE_AMPLITUDE * m.intensity * (1 + 1.2 * this.heat) : 0,
        pulse: Math.sin(this.phase * 0.5),
        style: cfg.animStyle === 'wave' ? 1 : cfg.animStyle === 'pulse' ? 2 : 0,
        epicenter: this.epicenter,
        density: cfg.density / 200,
        bgOpacity: cfg.bgMode === 'none' ? 0 : cfg.bgOpacity / 100,
        tint: mixRgb(m.tint, this.heatTint, this.heat),
        tintAlpha: Math.min(1, (cfg.tintOpacity / 100) * (1 + 0.25 * this.heat)),
        bloom: cfg.pfx.bloom.enabled ? cfg.pfx.bloom.intensity / 100 : 0,
        vignette: cfg.pfx.vignette.enabled ? cfg.pfx.vignette.intensity / 100 : 0,
        cellSize: cfg.cellSize,
      });
      return;
    }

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
    const speed = cfg.animSpeed.enabled ? (cfg.animSpeed.intensity / 100) * BASE_SPEED * m.speed * (1 + 0.6 * this.heat) : 0;
    this.phase += speed * dtPhase;
    const amp = cfg.animIntensity.enabled
      ? (cfg.animIntensity.intensity / 100) * BASE_AMPLITUDE * m.intensity * (1 + 1.2 * this.heat)
      : 0;
    const style = cfg.animStyle;
    const pulse = Math.sin(this.phase * 0.5);
    const maxR = cfg.cellSize * 0.5;
    const densityOffset = cfg.density / 200;
    const { x: ex, y: ey } = this.epicenter;

    // Batch by quantised colour: one fill per bucket instead of one per dot.
    const buckets = new Map<number, Path2D>();
    for (const cell of this.cells) {
      if (!cell.keep) continue;
      let wave: number;
      if (style === 'wave') wave = Math.sin(cell.x * RIPPLE_K * 0.6 + cell.y * RIPPLE_K * 0.2 - this.phase) * amp;
      else if (style === 'pulse') wave = pulse * amp;
      else {
        const dx = cell.x - ex;
        const dy = cell.y - ey;
        const dist = Math.sqrt(dx * dx + dy * dy);
        wave = Math.sin(dist * RIPPLE_K - this.phase) * amp * (0.35 + 0.65 * falloff(dist));
      }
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
    ctx.fillStyle = rgbCss(mixRgb(m.tint, this.heatTint, this.heat));
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 5. Post effects (the recipe enables bloom and vignette).
    if (cfg.pfx.bloom.enabled) this.applyBloom(cfg.pfx.bloom.intensity / 100);
    if (cfg.pfx.vignette.enabled) ctx.drawImage(this.vignette, 0, 0, w, h);
  }

  /**
   * Glow: shrink the frame to 1/8 size and stretch it back with smoothing, screen-blended on top.
   * Same look as a blur filter at a fraction of the cost (canvas `filter` blur runs on the CPU).
   */
  private applyBloom(strength: number): void {
    const { ctx, bloom, canvas, w, h } = this;
    const b = bloom.getContext('2d')!;
    b.imageSmoothingEnabled = true;
    b.imageSmoothingQuality = 'low';
    b.clearRect(0, 0, bloom.width, bloom.height);
    b.drawImage(canvas, 0, 0, bloom.width, bloom.height);
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = strength;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }


}
