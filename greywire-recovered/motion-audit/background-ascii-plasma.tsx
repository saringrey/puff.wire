"use client";

const { useEffect, useRef } = R;

// ---------------------------------------------------------------------------
// GlyphTide — a full-bleed animated ASCII plasma field. Three octaves of
// traveling sine waves (slow isotropic swell, mid-frequency interference
// bands, fast fine ripple) sum into a scalar field, gamma-shaped for tonal
// depth, and mapped through a density ramp to a monospace glyph grid. The
// pointer doesn't paint — it WARPS: at each cell the sample coordinate is
// pushed away from the cursor (falloff by distance, magnitude by a decaying
// "energy" scalar that rises on pointer movement and relaxes over ~1.3s), so
// content from further out gets sampled into the touched cell — the field
// reads as pushed outward, like dragging a finger through liquid, and settles
// back on its own once the cursor stops. Canvas 2D, direct-DOM rAF, no React
// state on the hot path, char+alpha-bucket buffers reused every frame.
//
// Pass 1's per-cell field sample is the hot spot: fieldValue() is 7 Math.sin
// calls, and away from the cursor 6 of its 7 sine arguments only ever depend
// on x, on y, on (x-y), or on (x+y) individually — never on x and y mixed
// with different weights. So for the idle (unwarped) grid those 6 terms are
// hoisted into 1-D tables built once per frame (O(cols+rows) sines) and
// pass 1 becomes table lookups + adds; only the true xy-cross term
// (0.29x + 0.24y) and the warp-perturbed cells near the cursor still call
// fieldValue() directly. Same operand order as fieldValue() throughout, so
// output is bit-identical. Pass 2 walks only the lit cells bucketed in pass
// 1 instead of rescanning the full grid once per alpha bucket.
// ---------------------------------------------------------------------------

const RAMP = " .'`,:-=+*#%@";
const ALPHA_BUCKETS = 6;
const FIELD_SPEED = 1; // t units / s
const WARP_TAU = 1.3; // s — energy relaxation time constant
const WARP_RADIUS = 9; // grid cells — falloff sigma
const WARP_MAX = 1.4; // grid cells — max sample displacement
const ENERGY_GAIN = 0.055; // energy added per px/frame of pointer speed
const CURSOR_EASE = 0.15; // per-frame lerp toward raw pointer position

function fieldValue(x: number, y: number, t: number): number {
  // octave A — slow, low-frequency isotropic swell (the big drifting bands)
  const a =
    Math.sin(x * 0.045 + t * 0.16) +
    Math.sin(y * 0.05 - t * 0.12) +
    Math.sin((x - y) * 0.03 + t * 0.07);
  // octave B — mid frequency, travels at an angle to A: this is where the
  // two wave sets cross and produce visible interference bands
  const b = Math.sin(x * 0.13 - t * 0.34) + Math.sin(y * 0.11 + t * 0.27);
  // octave C — fast fine ripple, small amplitude, keeps the surface alive
  // up close instead of reading as flat once the eye adapts to A+B
  const c =
    Math.sin(x * 0.29 + y * 0.24 + t * 0.85) +
    Math.sin((x + y) * 0.34 - t * 1.05);
  const v = a * 0.42 + b * 0.34 + c * 0.24;
  return v / 5 + 0.5; // rough-normalize to ~0..1
}

export interface GlyphTideProps {
  /** grid cell size in px */
  cellSize?: number;
  /** extra classes merged onto the rendered root element */
  className?: string;
}

export function GlyphTide({ cellSize = 12, className = "" }: GlyphTideProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = media.matches;
    const isIntro = Boolean(canvas.closest(".intro"));
    const covered = () => !isIntro && oi.getState().mode !== null;

    let fg = "currentColor";
    let cellW = cellSize;
    let cellH = cellSize;
    let cols = 0;
    let rows = 0;
    let dpr = 1;
    let charBuf = new Uint8Array(0);
    let previous = new Uint8Array(0);
    const atlas = document.createElement("canvas");
    let atlasW = 0, atlasH = 0;
    let originX = 0, originY = 0;
    // per-bucket lists of lit cell indices, rebuilt each frame in pass 1 and
    // walked once each in pass 2 — replaces a full grid rescan per bucket
    const bucketLists: number[][] = Array.from(
      { length: ALPHA_BUCKETS },
      () => [],
    );
    let sized = false;
    let viewW = 0, viewH = 0;
    let ready = false;
    let disposed = false;
    let raf = 0;
    let last = 0;
    let t = 0;

    // 1-D sine tables for the idle-grid fast path in pass 1 — sized on
    // resize, refilled every frame in draw() (values depend on t)
    let sinAx = new Float64Array(0); // sin(x*0.045 + t*0.16), indexed by gx
    let sinAy = new Float64Array(0); // sin(y*0.05 - t*0.12), indexed by gy
    let sinAxy = new Float64Array(0); // sin((x-y)*0.03 + t*0.07), indexed by (gx-gy)+rows-1
    let sinBx = new Float64Array(0); // sin(x*0.13 - t*0.34), indexed by gx
    let sinBy = new Float64Array(0); // sin(y*0.11 + t*0.27), indexed by gy
    let sinCxy = new Float64Array(0); // sin((x+y)*0.34 - t*1.05), indexed by gx+gy

    const cursor = { x: -1e5, y: -1e5, tx: -1e5, ty: -1e5, energy: 0 };

    const readTokens = () => {
      fg = "#ffffff";
    };

    // measured post-fonts.ready — a fallback-font advance width bakes in the
    // wrong grid ratio otherwise, since GeistMono's metrics differ from the
    // system mono fallback used before the webfont resolves.
    const measureCell = (fontFamily: string) => {
      const off = document.createElement("canvas");
      const octx = off.getContext("2d");
      if (!octx) return;
      octx.font = `${cellSize}px ${fontFamily}`;
      cellW = Math.max(4, Math.ceil(octx.measureText("MMMMMMMMMM").width / 10 * dpr) / dpr);
      cellH = cellSize; // control the row pitch directly — no inherited line-height
    };

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (width < 2 || height < 2) {
        sized = false;
        return;
      }
      const isCard = !!canvas.closest("[data-autoplay-root]");
      const ratio = isCard ? Math.min(0.6, window.devicePixelRatio || 1) : Math.min(window.devicePixelRatio || 1, 1.5);
      if (sized && width === viewW && height === viewH && ratio === dpr) return;
      dpr = ratio; viewW = width; viewH = height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fontFamily = getComputedStyle(canvas).fontFamily;
      measureCell(fontFamily);
      ctx.font = `${cellSize}px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      cols = Math.max(1, Math.floor(width / cellW));
      rows = Math.max(1, Math.floor(height / cellH));
      charBuf = new Uint8Array(cols * rows);
      previous = new Uint8Array(cols * rows);
      originX = Math.floor((width - cols * cellW) / 2 * dpr) / dpr;
      originY = Math.floor((height - rows * cellH) / 2 * dpr) / dpr;
      atlasW = Math.ceil(cellW * dpr);
      atlasH = Math.ceil(cellH * dpr);
      atlas.width = atlasW * RAMP.length;
      atlas.height = atlasH;
      const ac = atlas.getContext("2d")!;
      ac.setTransform(dpr, 0, 0, dpr, 0, 0);
      ac.font = `${cellSize}px ${fontFamily}`;
      ac.textAlign = "center"; ac.textBaseline = "middle"; ac.fillStyle = "#ffffff";
      for (let ci = 1; ci < RAMP.length; ci++) ac.fillText(RAMP[ci], ci * atlasW / dpr + cellW / 2, cellH / 2);
      sinAx = new Float64Array(cols);
      sinBx = new Float64Array(cols);
      sinAy = new Float64Array(rows);
      sinBy = new Float64Array(rows);
      sinAxy = new Float64Array(cols + rows - 1);
      sinCxy = new Float64Array(cols + rows - 1);
      sized = true;
    };

    let resizeFrame = 0;
    const onResize = () => {
      if (!ready || resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        resize(); draw(); refresh();
      });
    };
    const sizes = new ResizeObserver(onResize);
    sizes.observe(canvas);

    const draw = () => {
      if (!sized) return;


      const cgx = cursor.x / cellW;
      const cgy = cursor.y / cellH;
      const r2 = WARP_RADIUS * WARP_RADIUS;
      const energy = cursor.energy;

      for (let b = 0; b < ALPHA_BUCKETS; b++) bucketLists[b].length = 0;

      // fill the 1-D tables for this frame's t — same operand order as
      // fieldValue() so the idle-path sum below is bit-identical to it
      const rowOff = rows - 1; // offset so (gx-gy) never indexes negative
      for (let gx = 0; gx < cols; gx++) {
        sinAx[gx] = Math.sin(gx * 0.045 + t * 0.16);
        sinBx[gx] = Math.sin(gx * 0.13 - t * 0.34);
      }
      for (let gy = 0; gy < rows; gy++) {
        sinAy[gy] = Math.sin(gy * 0.05 - t * 0.12);
        sinBy[gy] = Math.sin(gy * 0.11 + t * 0.27);
      }
      for (let n = 0; n < cols + rows - 1; n++) {
        sinAxy[n] = Math.sin((n - rowOff) * 0.03 + t * 0.07); // n-rowOff = gx-gy
        sinCxy[n] = Math.sin(n * 0.34 - t * 1.05); // n = gx+gy
      }

      let i = 0;
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++, i++) {
          let sx = gx;
          let sy = gy;
          let warped = false;
          if (energy > 0.002) {
            const dx = gx - cgx;
            const dy = gy - cgy;
            const d2 = dx * dx + dy * dy;
            if (d2 < r2 * 6) {
              const falloff = Math.exp(-d2 / r2);
              const push = energy * falloff * WARP_MAX;
              const dist = Math.sqrt(d2) || 1e-4;
              sx = gx + (dx / dist) * push;
              sy = gy + (dy / dist) * push;
              warped = true;
            }
          }
          let v: number;
          if (warped) {
            v = fieldValue(sx, sy, t);
          } else {
            // idle grid: gx/gy are integers, so every table lookup below is
            // exactly the sine term it replaces from fieldValue()
            const a = sinAx[gx] + sinAy[gy] + sinAxy[gx - gy + rowOff];
            const b = sinBx[gx] + sinBy[gy];
            const c =
              Math.sin(gx * 0.29 + gy * 0.24 + t * 0.85) + sinCxy[gx + gy];
            v = (a * 0.42 + b * 0.34 + c * 0.24) / 5 + 0.5;
          }
          v = v < 0 ? 0 : v > 1 ? 1 : v;
          const lum = Math.pow(v, 1.2); // gamma: deepens the floor, crests pop
          const bucket = Math.min(
            ALPHA_BUCKETS - 1,
            Math.floor(lum * ALPHA_BUCKETS),
          );
          const ci = Math.floor(lum * (RAMP.length - 1));
          charBuf[i] = ci; // ci === 0 is RAMP[0] === " " — skipped below
          const appearance = 1 + ci * ALPHA_BUCKETS + bucket;
          if (previous[i] === appearance) continue;
          previous[i] = appearance;
          const x = originX + gx * cellW, y = originY + gy * cellH;
          ctx.clearRect(x, y, cellW, cellH);
          if (ci !== 0) bucketLists[bucket].push(i);
        }
      }

      // pass 2 only walks the lit cells collected per bucket above, instead
      // of rescanning the full grid once per alpha bucket
      ctx.fillStyle = fg;
      for (let b = 0; b < ALPHA_BUCKETS; b++) {
        const list = bucketLists[b];
        ctx.globalAlpha = 0.18 + (b / (ALPHA_BUCKETS - 1)) * 0.82;
        for (let k = 0; k < list.length; k++) {
          const idx = list[k];
          const gx = idx % cols;
          const gy = (idx - gx) / cols;
          ctx.drawImage(atlas, charBuf[idx] * atlasW, 0, atlasW, atlasH,
            originX + gx * cellW, originY + gy * cellH, cellW, cellH);
        }
      }
      ctx.globalAlpha = 1;
    };

    let lastDraw = 0;
    const live = () => ready && !disposed && !document.hidden && !reduced && !covered();
    const loop = (now: number) => {
      raf = 0;
      if (!live()) return;
      const saving = Oo.getState().active;
      const fps = saving ? 20 : cursor.energy > 0.06 ? 60 : document.hasFocus() ? 30 : 20;
      if (now - lastDraw >= 1000 / fps - 0.5) {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / fps;
        last = now;
        lastDraw = now;
        t += dt * FIELD_SPEED;
        const ease = 1 - Math.exp(-dt / 0.10);
        cursor.x += (cursor.tx - cursor.x) * ease;
        cursor.y += (cursor.ty - cursor.y) * ease;
        cursor.energy *= Math.exp(-dt / WARP_TAU);
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    const refresh = () => {
      cancelAnimationFrame(raf); raf = 0;
      reduced = media.matches;
      last = 0; lastDraw = 0;
      if (!ready || disposed || covered() || document.hidden) return;
      if (reduced) { cursor.energy = 0; draw(); }
      else raf = requestAnimationFrame(loop);
    };

    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      if (cursor.tx > -1e4) {
        const dx = nx - cursor.tx;
        const dy = ny - cursor.ty;
        const speed = Math.hypot(dx, dy);
        cursor.energy = Math.min(1, cursor.energy + speed * ENERGY_GAIN * 0.02);
      }
      if (cursor.tx < -1e4) { cursor.x = nx; cursor.y = ny; }
      cursor.tx = nx;
      cursor.ty = ny;
    };
    const onLeave = () => {
      cursor.energy *= 0.5;
    };
    const onVis = refresh;
    const offIntro = oi.subscribe(refresh);
    media.addEventListener("change", refresh);
    const mo = new MutationObserver(() => {
      readTokens();
      draw();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // rasterize only once the mono webfont is loaded — a fallback-font
    // measurement would bake in the wrong cell aspect ratio
    document.fonts.ready.then(() => {
      if (disposed) return;
      readTokens();
      resize();
      ready = true;
      draw();
      refresh();
    });

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer);
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeFrame);
      sizes.disconnect();
      mo.disconnect();
      offIntro();
      media.removeEventListener("change", refresh);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [cellSize]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`glyph-tide pointer-events-none absolute inset-0 h-full w-full font-mono ${className}`}
      style={{ color: "#fff", opacity: 0.68 }}
    />
  );
}

