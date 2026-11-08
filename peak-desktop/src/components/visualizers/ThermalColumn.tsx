import { accentColor, useCanvasLoop } from './live';

const MAX_F = 650;

/** A shimmering heat column: height follows chamber temperature, grains rise faster when hotter. */
export function ThermalColumn() {
  const ref = useCanvasLoop((ctx, w, h, t, f) => {
    const colW = Math.min(150, w * 0.32);
    const x0 = (w - colW) / 2;
    const top = 16;
    const bottom = h - 16;
    const span = bottom - top;
    const temp = f.tempF ?? 70;
    const heat = Math.max(0, Math.min(1, (temp - 70) / (MAX_F - 70)));
    const level = bottom - heat * span;
    const accent = accentColor();

    // Glass tube.
    ctx.strokeStyle = 'rgba(220,228,245,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0, top, colW, span, colW / 2);
    ctx.stroke();

    // Target line.
    if (f.targetF !== null) {
      const ty = bottom - Math.max(0, Math.min(1, (f.targetF - 70) / (MAX_F - 70))) * span;
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(x0 - 24, ty);
      ctx.lineTo(x0 + colW + 24, ty);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Heat body with shimmering surface.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0 + 3, top + 3, colW - 6, span - 6, colW / 2);
    ctx.clip();
    const g = ctx.createLinearGradient(0, bottom, 0, level);
    g.addColorStop(0, 'rgba(245,158,11,0.85)');
    g.addColorStop(1, accent);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, bottom);
    for (let x = 0; x <= colW; x += 4) ctx.lineTo(x0 + x, level + Math.sin(x * 0.12 + t * (2 + heat * 6)) * (2 + heat * 4));
    ctx.lineTo(x0 + colW, bottom);
    ctx.fill();

    // Rising grains: density and speed scale with temperature.
    const n = Math.round(30 + heat * 160);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < n; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const gx = x0 + 6 + ((seed / 233280) * (colW - 12) + Math.sin(t * 3 + i) * 3);
      const speed = 20 + heat * 140;
      const gy = bottom - (((seed % 997) / 997) * span + t * speed) % (bottom - level);
      ctx.globalAlpha = 0.2 + 0.6 * ((seed % 13) / 13);
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  });
  return <canvas ref={ref} className="h-full w-full" role="img" aria-label="Heat column showing chamber temperature" />;
}
