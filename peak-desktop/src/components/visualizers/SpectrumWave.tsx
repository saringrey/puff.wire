import { currentBands } from '../../lighting/lightEngine';
import { accentColor, useCanvasLoop } from './live';

const BARS = 48;

/** Equaliser bars: real music bands when the lights follow audio, otherwise driven by draw strength and the session timer. */
export function SpectrumWave() {
  const ref = useCanvasLoop((ctx, w, h, t, f) => {
    const bands = currentBands();
    const gap = 3;
    const bw = (w - gap * (BARS - 1)) / BARS;
    const mid = h / 2;
    const accent = accentColor();
    const energy = f.phase === 'ACTIVE' ? 0.35 + (f.draw / 100) * 0.65 : f.phase === 'PREHEAT' ? 0.3 : 0.12;
    for (let i = 0; i < BARS; i++) {
      let v: number;
      if (bands) v = bands.spectrum[i] ?? 0;
      else {
        const wave = 0.5 + 0.5 * Math.sin(i * 0.35 - t * (2 + energy * 5)) * Math.cos(i * 0.12 + t * 1.3);
        v = energy * (0.25 + 0.75 * wave);
      }
      const done = i / BARS < f.progress;
      const bh = Math.max(2, v * (h * 0.9));
      ctx.fillStyle = done ? accent : 'rgba(220,228,245,0.55)';
      ctx.globalAlpha = 0.45 + 0.55 * v;
      ctx.beginPath();
      ctx.roundRect(i * (bw + gap), mid - bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
  return <canvas ref={ref} className="h-full w-full" role="img" aria-label="Spectrum bars" />;
}
