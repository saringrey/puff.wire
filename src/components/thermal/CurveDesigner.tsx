import { Plus, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { setpointAt, totalDuration, type HeatCurve, type Interp } from '../../lib/curves';
import { LIMITS } from '../../services/types';
import { toUnit } from '../../store/usePuffcoStore';
import type { TempUnit } from '../../store/useSettings';
import { inputClass, Segmented } from '../ui/controls';

const H = 210;
const PAD = { top: 18, right: 18, bottom: 28, left: 44 };
const T_MIN = 420;
const T_MAX = LIMITS.tempMaxF;
const MIN_STAGE_S = 5;
const MAX_STAGES = 6;

const INTERP: Array<{ value: Interp; label: string }> = [
  { value: 'instant_step', label: 'Step' },
  { value: 'linear_ramp', label: 'Linear' },
  { value: 'smooth_bezier', label: 'Smooth' },
];

type Drag = { kind: 'temp' | 'edge'; i: number } | null;

/** Drag stage plateaus up and down for temperature, and stage edges sideways for duration. */
export function CurveDesigner({ curve, onChange, unit }: { curve: HeatCurve; onChange: (c: HeatCurve) => void; unit: TempUnit }) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(640);
  const [drag, setDrag] = useState<Drag>(null);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const total = Math.max(totalDuration(curve), 1);
  const span = Math.min(LIMITS.durationMaxS, Math.ceil(total / 10) * 10 + 10);
  const x = (t: number) => PAD.left + (t / span) * (w - PAD.left - PAD.right);
  const y = (f: number) => PAD.top + (1 - (f - T_MIN) / (T_MAX - T_MIN)) * (H - PAD.top - PAD.bottom);
  const invX = (px: number) => ((px - PAD.left) / (w - PAD.left - PAD.right)) * span;
  const invY = (py: number) => T_MIN + (1 - (py - PAD.top) / (H - PAD.top - PAD.bottom)) * (T_MAX - T_MIN);

  const starts: number[] = [];
  curve.stages.reduce((acc, s) => (starts.push(acc), acc + s.durationS), 0);

  let path = '';
  for (let t = 0; t <= total; t += 0.25) path += `${t ? 'L' : 'M'}${x(t).toFixed(1)},${y(setpointAt(curve, t)).toFixed(1)}`;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const rect = svg.current!.getBoundingClientRect();
    const stages = curve.stages.map((s) => ({ ...s }));
    if (drag.kind === 'temp') {
      stages[drag.i]!.tempF = Math.round(Math.min(T_MAX, Math.max(T_MIN, invY(e.clientY - rect.top))) / 5) * 5;
    } else {
      const end = Math.round(invX(e.clientX - rect.left));
      const others = total - stages[drag.i]!.durationS;
      stages[drag.i]!.durationS = Math.max(MIN_STAGE_S, Math.min(LIMITS.durationMaxS - others, end - starts[drag.i]!));
    }
    onChange({ ...curve, stages });
  };

  const addStage = () => {
    const last = curve.stages[curve.stages.length - 1] ?? { tempF: 500, durationS: 15 };
    const dur = Math.min(15, LIMITS.durationMaxS - total);
    if (dur < MIN_STAGE_S || curve.stages.length >= MAX_STAGES) return;
    onChange({ ...curve, stages: [...curve.stages, { tempF: Math.min(T_MAX, last.tempF + 15), durationS: dur }] });
  };
  const removeStage = (i: number) => curve.stages.length > 1 && onChange({ ...curve, stages: curve.stages.filter((_, j) => j !== i) });

  const grid = unit === 'F' ? [450, 500, 550, 600] : [450, 500, 550, 600];
  const deg = (f: number) => `${Math.round(toUnit(f, unit))}°`;

  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <input
          value={curve.name}
          disabled={curve.builtIn}
          onChange={(e) => onChange({ ...curve, name: e.target.value.slice(0, 32) })}
          aria-label="Curve name"
          className={`${inputClass} w-44 py-1.5`}
        />
        <Segmented size="sm" label="Interpolation" value={curve.interp} options={INTERP} onChange={(interp) => onChange({ ...curve, interp })} />
        <span className="num ml-auto text-[12.5px] text-ink-dim">
          {curve.stages.length} stages, {total}s total
        </span>
      </div>

      <div ref={box} className="relative rounded-2xl border border-line bg-black/30">
        <svg
          ref={svg}
          width={w}
          height={H}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(null)}
          onPointerLeave={() => setDrag(null)}
          className="touch-none"
          role="img"
          aria-label={`Heat curve with ${curve.stages.length} stages`}
        >
          {grid.map((f) => (
            <g key={f}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(f)} y2={y(f)} stroke="rgb(255 255 255 / 0.06)" />
              <text x={PAD.left - 8} y={y(f)} fill="rgb(238 241 247 / 0.45)" fontSize={10.5} textAnchor="end" dominantBaseline="central">
                {deg(f)}
              </text>
            </g>
          ))}
          {[0, span / 2, span].map((t) => (
            <text key={t} x={x(t)} y={H - 8} fill="rgb(238 241 247 / 0.45)" fontSize={10.5} textAnchor={t === 0 ? 'start' : t === span ? 'end' : 'middle'}>
              {Math.round(t)}s
            </text>
          ))}
          <path d={`${path}L${x(total)},${y(T_MIN)}L${x(0)},${y(T_MIN)}Z`} style={{ fill: 'var(--color-accent)', opacity: 0.08 }} />
          <path d={path} fill="none" strokeWidth={2} strokeLinejoin="round" style={{ stroke: 'var(--color-accent)' }} />

          {curve.stages.map((s, i) => {
            const cx = x(starts[i]! + s.durationS / 2);
            const ex = x(starts[i]! + s.durationS);
            return (
              <g key={i}>
                {/* Edge handle: duration. */}
                <line x1={ex} x2={ex} y1={PAD.top} y2={H - PAD.bottom} stroke="rgb(255 255 255 / 0.12)" strokeDasharray="3 4" />
                <rect
                  x={ex - 6}
                  y={H - PAD.bottom - 22}
                  width={12}
                  height={20}
                  rx={4}
                  className="cursor-ew-resize fill-white/15 hover:fill-white/30"
                  onPointerDown={(e) => {
                    (e.target as Element).setPointerCapture?.(e.pointerId);
                    setDrag({ kind: 'edge', i });
                  }}
                >
                  <title>Drag to change stage {i + 1} duration</title>
                </rect>
                {/* Plateau handle: temperature. */}
                <circle
                  cx={cx}
                  cy={y(s.tempF)}
                  r={8}
                  className="cursor-ns-resize"
                  style={{ fill: 'var(--color-void)', stroke: 'var(--color-accent)', strokeWidth: 2 }}
                  onPointerDown={(e) => {
                    (e.target as Element).setPointerCapture?.(e.pointerId);
                    setDrag({ kind: 'temp', i });
                  }}
                >
                  <title>Drag to change stage {i + 1} temperature</title>
                </circle>
                <text x={cx} y={y(s.tempF) - 16} fill="rgb(238 241 247 / 0.85)" fontSize={11} textAnchor="middle">
                  {deg(s.tempF)} {s.durationS}s
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {curve.stages.map((s, i) => (
          <span key={i} className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[12px] text-ink-dim">
            <span className="num text-ink">
              {deg(s.tempF)}
              {unit} for {s.durationS}s
            </span>
            {curve.stages.length > 1 && (
              <button type="button" aria-label={`Remove stage ${i + 1}`} onClick={() => removeStage(i)} className="no-drag text-ink-faint hover:text-ember">
                <Trash2 size={12} />
              </button>
            )}
          </span>
        ))}
        <button
          type="button"
          onClick={addStage}
          disabled={curve.stages.length >= MAX_STAGES || total + MIN_STAGE_S > LIMITS.durationMaxS}
          className="no-drag flex items-center gap-1 rounded-full border border-dashed border-line-strong px-3 py-1 text-[12px] text-ink-dim hover:text-ink disabled:opacity-40"
        >
          <Plus size={12} /> Add stage
        </button>
      </div>
    </div>
  );
}
