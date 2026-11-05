import { BAYER_4X4 } from '../../engine/ditherEngine';
import { accentColor, useCanvasLoop } from './live';

const CELL = 11;
const RAMP = ['.', ':', '*', '%', '#'];

/** Retro hourglass: sand dither-dissolves from the top bulb into the bottom as the session runs. */
export function AsciiHourglass() {
  const ref = useCanvasLoop((ctx, w, h, t, f) => {
    const cols = Math.floor(w / CELL);
    const rows = Math.floor(h / CELL);
    const cx = cols / 2;
    const mid = rows / 2;
    const halfW = Math.min(cols * 0.42, rows * 0.36);
    const sand = f.phase === 'ACTIVE' || f.phase === 'FADE' ? f.progress : 0; // fraction fallen
    const accent = accentColor();
    ctx.font = `${CELL + 1}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let r = 1; r < rows - 1; r++) {
      const dy = Math.abs(r - mid) / (mid - 1); // 0 at neck, 1 at rim
      const half = Math.max(0.6, halfW * dy);
      for (let c = 0; c < cols; c++) {
        const dx = Math.abs(c - cx);
        const x = c * CELL + CELL / 2;
        const y = r * CELL + CELL / 2;
        if (Math.abs(dx - half) < 0.6 || r === 1 || r === rows - 2) {
          if (dx <= half + 0.6) {
            ctx.fillStyle = 'rgba(220,228,245,0.45)';
            ctx.fillText(r === 1 || r === rows - 2 ? '=' : c < cx ? (r < mid ? '\\' : '/') : r < mid ? '/' : '\\', x, y);
          }
          continue;
        }
        if (dx > half) continue;
        const bayer = BAYER_4X4[r & 3]![c & 3]!;
        // Top bulb loses grains in Bayer order; bottom bulb gains them from the floor up.
        const top = r < mid;
        const depth = top ? (r - 1) / (mid - 1) : (rows - 2 - r) / (mid - 1); // 0 at rim
        const level = top ? 1 - sand : sand;
        const filled = top ? depth + (1 - level) * 1.05 < 1 && bayer < level * 1.3 : depth < level * 1.1 - bayer * 0.15;
        if (!filled) continue;
        const k = Math.min(RAMP.length - 1, Math.floor((0.4 + 0.6 * (1 - bayer)) * RAMP.length));
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.55 + 0.45 * (1 - bayer);
        ctx.fillText(RAMP[k]!, x, y);
        ctx.globalAlpha = 1;
      }
    }
    // Falling stream through the neck while the session runs.
    if (f.phase === 'ACTIVE' && sand < 1) {
      ctx.fillStyle = accent;
      for (let r = Math.floor(mid) - 1; r < rows - 2 - sand * mid; r++) {
        if ((r + Math.floor(t * 12)) % 2) ctx.fillText(':', Math.floor(cx) * CELL + CELL / 2, r * CELL + CELL / 2);
      }
    }
  });
  return <canvas ref={ref} className="h-full w-full" role="img" aria-label="Hourglass showing session time" />;
}
