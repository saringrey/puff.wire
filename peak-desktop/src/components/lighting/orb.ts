import type { Rgb, ZoneColors } from '../../services/types';
import { ZONES } from '../../services/types';

/** Where each zone's glow sits in a preview, roughly where it sits on the Peak: base low, logo high. */
const SPOTS: Record<(typeof ZONES)[number], [number, number]> = {
  base: [0.5, 0.86],
  mid: [0.2, 0.52],
  glass: [0.76, 0.4],
  logo: [0.42, 0.14],
};

/** The zone's hue at full strength, and how strongly it is lit (0–1). Dim zones keep their colour. */
function hue(c: Rgb): [string, number] | null {
  const m = Math.max(c[0], c[1], c[2]);
  if (m < 2) return null;
  const k = 255 / m;
  return [`${(c[0] * k) | 0},${(c[1] * k) | 0},${(c[2] * k) | 0}`, m / 255];
}

/**
 * A live preview of a look: one soft glow per LED zone, so a four-colour design shows four colours
 * (the Peak itself blends them to one hue). `round` clips it to a circle with a glass rim.
 */
export function paintZones(ctx: CanvasRenderingContext2D, w: number, h: number, z: ZoneColors, t: number, round: boolean): void {
  const r = Math.min(w, h) / 2;
  ctx.save();
  if (round) {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r - 0.5, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.fillStyle = '#05060a';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const span = round ? r * 2 : Math.max(w, h);
  ZONES.forEach((n, i) => {
    const h0 = hue(z[n]);
    if (!h0) return;
    const [rgb, lit] = h0;
    const [sx, sy] = SPOTS[n];
    const x = (round ? w / 2 - r : 0) + (sx + 0.05 * Math.sin(t * 0.7 + i * 1.9)) * (round ? r * 2 : w);
    const y = (round ? h / 2 - r : 0) + (sy + 0.05 * Math.cos(t * 0.6 + i * 2.3)) * (round ? r * 2 : h);
    const rad = span * (0.42 + 0.22 * lit);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${rgb},${0.3 + 0.62 * lit})`);
    g.addColorStop(0.5, `rgba(${rgb},${0.12 + 0.28 * lit})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  ctx.globalCompositeOperation = 'source-over';
  if (round) {
    // Glass: a soft highlight up top and a thin rim.
    const s = ctx.createRadialGradient(w / 2 - r * 0.35, h / 2 - r * 0.45, 0, w / 2 - r * 0.35, h / 2 - r * 0.45, r * 0.8);
    s.addColorStop(0, 'rgba(255,255,255,0.22)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r - 0.75, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }
  ctx.restore();
}
