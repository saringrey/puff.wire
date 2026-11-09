import { useLayoutEffect, useRef, useState } from 'react';
import { curveX, windowedHistory } from '../lib/heatCurve';
import { toUnit, type HistoryPoint, type TempUnit } from '../store/usePuffcoStore';

interface Props {
  history: HistoryPoint[];
  unit: TempUnit;
  windowS?: number;
}

const H = 96;
const PAD = { top: 8, right: 8, bottom: 17, left: 32 };

/** Rolling chart of chamber temperature against the session target. */
export function HeatCurve({ history, unit, windowS = 90 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(480);

  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const now = history.length ? history[history.length - 1]!.t : Date.now();
  const visible = windowedHistory(history, now, windowS);
  const temps = visible.map((p) => toUnit(p.temp, unit));
  const targets = visible.flatMap((p) => (p.target === null ? [] : [toUnit(p.target, unit)]));
  const lo = unit === 'F' ? 50 : 10;
  const hi = Math.max(unit === 'F' ? 600 : 315, ...temps, ...targets.map((t) => t + 10));

  const x = (t: number) => curveX(t, now, windowS, PAD.left, PAD.right, w);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);

  const line = visible.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(temps[i]!).toFixed(1)}`).join('');
  const area = visible.length > 1 ? `${line}L${x(now).toFixed(1)},${y(lo)}L${x(visible[0]!.t).toFixed(1)},${y(lo)}Z` : '';

  // Target as a stepped line, only where a session was running.
  let target = '';
  let drawing = false;
  for (const p of visible) {
    if (p.target === null) {
      drawing = false;
      continue;
    }
    const py = y(toUnit(p.target, unit)).toFixed(1);
    target += drawing ? `H${x(p.t).toFixed(1)}V${py}` : `M${x(p.t).toFixed(1)},${py}`;
    drawing = true;
  }

  const gridStep = unit === 'F' ? 200 : 100;
  const grid: number[] = [];
  for (let v = Math.ceil(lo / gridStep) * gridStep; v <= hi; v += gridStep) grid.push(v);

  return (
    <div ref={ref} className="w-full animate-fade-in">
      <svg width={w} height={H} role="img" aria-label={`Chamber temperature over the last ${windowS} seconds`}>
        <defs>
          <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f59e0b" stopOpacity="0.28" />
            <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
          </linearGradient>
        </defs>
        {grid.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={w - PAD.right} y1={y(v)} y2={y(v)} stroke="rgb(255 255 255 / 0.09)" />
            <text x={PAD.left - 6} y={y(v)} fill="rgb(236 230 216 / 0.5)" fontSize={10} textAnchor="end" dominantBaseline="central" className="num">
              {v}°
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 4} fill="rgb(236 230 216 / 0.5)" fontSize={10} className="num">
          −{windowS >= 120 ? `${windowS / 60}m` : `${windowS}s`}
        </text>
        <text x={w - PAD.right} y={H - 4} fill="rgb(236 230 216 / 0.5)" fontSize={10} textAnchor="end" className="num">
          now
        </text>
        {area && <path d={area} fill="url(#curveFill)" />}
        {target && <path d={target} fill="none" stroke="#d8b46a" strokeWidth={1.25} strokeDasharray="4 4" />}
        {line && <path d={line} fill="none" stroke="#f59e0b" strokeWidth={1.75} strokeLinejoin="round" />}
      </svg>
    </div>
  );
}
