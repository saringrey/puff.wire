import { formatClock } from '../lib/format';
import type { ConnectionState, SessionPhase } from '../services/types';
import { toUnit, type TempUnit } from '../store/usePuffcoStore';
import { useTweened } from './ui/motion';

interface Props {
  tempF: number | null;
  targetF: number | null;
  phase: SessionPhase | null;
  connection: ConnectionState;
  unit: TempUnit;
  timeRemainingS: number | null;
  totalTimeS: number | null;
}

const SIZE = 380;
const C = SIZE / 2;
const START_DEG = 135; // gauge opens at the bottom
const SWEEP_DEG = 270;
const SCALE = {
  F: { min: 50, max: 650, major: 100, minor: 25 },
  C: { min: 10, max: 345, major: 50, minor: 10 },
} as const;

function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function arcPath(r: number, fromDeg: number, toDeg: number): string {
  const [x0, y0] = polar(r, fromDeg);
  const [x1, y1] = polar(r, toDeg);
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

const PHASE_LABEL: Record<SessionPhase, string> = {
  IDLE: 'Standing by',
  PREHEAT: 'Heating',
  ACTIVE: 'At temperature',
  FADE: 'Winding down',
};

/** Live chamber gauge: temperature arc, target notch, session ring, and rim state. */
export function ChamberDial({ tempF, targetF, phase, connection, unit, timeRemainingS, totalTimeS }: Props) {
  const s = SCALE[unit];
  const frac = (f: number | null): number =>
    f === null ? 0 : Math.min(1, Math.max(0, (toUnit(f, unit) - s.min) / (s.max - s.min)));

  const tempFrac = frac(tempF);
  const targetFrac = frac(targetF);
  const targetDeg = START_DEG + targetFrac * SWEEP_DEG;
  const heating = connection === 'HEATING';
  const atTemp = connection === 'READY';
  const live = phase !== null && phase !== 'IDLE';
  const sessionFrac = live && totalTimeS && timeRemainingS !== null ? timeRemainingS / totalTimeS : 0;

  const ticks: Array<{ v: number; major: boolean }> = [];
  for (let v = Math.ceil(s.min / s.minor) * s.minor; v <= s.max; v += s.minor) {
    ticks.push({ v, major: v % s.major === 0 });
  }

  const label = connection === 'DISCONNECTED' ? 'Not connected' : phase ? PHASE_LABEL[phase] : 'Connecting';
  const shownF = useTweened(tempF, 380);
  const reading = shownF === null ? '--' : Math.round(toUnit(shownF, unit)).toString();

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[380px]" role="img" aria-label={`Chamber ${reading}°${unit}, ${label}`}>
      {/* Scrim keeps the gauge legible over the dither field without adding another container. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[8%] rounded-full bg-[radial-gradient(closest-side,rgb(5_6_10/0.75),rgb(5_6_10/0.3)_60%,transparent_100%)]"
      />
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="tempArc" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#8c7646" />
            <stop offset="0.6" stopColor="#d8b46a" />
            <stop offset="1" stopColor="#f59e0b" />
          </linearGradient>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer rim: quiet when idle, pulsing amber while heating, solid gold at temperature. */}
        <circle cx={C} cy={C} r={182} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={1} />
        <g style={{ opacity: heating || atTemp ? 1 : 0, transition: 'opacity 600ms var(--ease-out)' }}>
          <circle
            cx={C}
            cy={C}
            r={182}
            fill="none"
            stroke={heating ? '#f59e0b' : '#e3bd6c'}
            strokeWidth={2.5}
            filter="url(#glow)"
            className={heating ? 'rim-pulse' : undefined}
            style={{ transition: 'stroke 600ms var(--ease-out)' }}
          />
        </g>

        {/* Scale ticks and labels. */}
        {ticks.map(({ v, major }) => {
          const deg = START_DEG + ((v - s.min) / (s.max - s.min)) * SWEEP_DEG;
          const [x0, y0] = polar(major ? 156 : 160, deg);
          const [x1, y1] = polar(166, deg);
          const [lx, ly] = polar(140, deg);
          return (
            <g key={v}>
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={major ? 'rgb(236 230 216 / 0.55)' : 'rgb(236 230 216 / 0.18)'} strokeWidth={major ? 1.5 : 1} />
              {major && (
                <text x={lx} y={ly} fill="rgb(236 230 216 / 0.42)" fontSize={11} textAnchor="middle" dominantBaseline="central" className="num">
                  {v}
                </text>
              )}
            </g>
          );
        })}

        {/* Track and live temperature arc. */}
        <path d={arcPath(122, START_DEG, START_DEG + SWEEP_DEG)} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={8} strokeLinecap="round" />
        <path
          d={arcPath(122, START_DEG, START_DEG + SWEEP_DEG)}
          fill="none"
          stroke="url(#tempArc)"
          strokeWidth={8}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${tempFrac} 1`}
          style={{ transition: 'stroke-dasharray 450ms var(--ease-out)' }}
        />
        {/* Glow copy of the arc fades in at temperature instead of the filter snapping on. */}
        <path
          d={arcPath(122, START_DEG, START_DEG + SWEEP_DEG)}
          fill="none"
          stroke="url(#tempArc)"
          strokeWidth={8}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${tempFrac} 1`}
          filter="url(#glow)"
          style={{
            opacity: atTemp ? 1 : 0,
            transition: 'stroke-dasharray 450ms var(--ease-out), opacity 600ms var(--ease-out)',
          }}
        />

        {/* Session time remaining. */}
        <path
          d={arcPath(108, START_DEG, START_DEG + SWEEP_DEG)}
          fill="none"
          stroke="rgb(216 180 106 / 0.5)"
          strokeWidth={2}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${sessionFrac} 1`}
          style={{
            opacity: live ? 1 : 0,
            transition: 'stroke-dasharray 600ms var(--ease-out), opacity 400ms var(--ease-out)',
          }}
        />

        {/* Target notch. */}
        <g
          style={{
            opacity: targetF !== null && connection !== 'DISCONNECTED' ? 1 : 0,
            transform: `rotate(${targetDeg}deg)`,
            transformOrigin: `${C}px ${C}px`,
            transformBox: 'view-box',
            transition: 'transform 700ms var(--ease-out), opacity 400ms var(--ease-out)',
          }}
        >
          <line x1={C + 112} y1={C} x2={C + 170} y2={C} stroke="#d8b46a" strokeWidth={2} />
          <circle cx={C + 174} cy={C} r={3.5} fill="#d8b46a" />
        </g>
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span key={label} className="animate-fade-in text-[12px] text-ink-dim">
          {label}
        </span>
        <div className="flex items-start">
          <span
            className={`num text-[84px] leading-none font-medium tracking-tight transition-[color,text-shadow] duration-700 ease-(--ease-out) ${
              heating ? 'text-heat [text-shadow:0_0_28px_rgb(245_158_11/0.35)]' : atTemp ? 'text-brass [text-shadow:0_0_28px_rgb(216_180_106/0.3)]' : 'text-ink'
            }`}
          >
            {reading}
          </span>
          <span className="num mt-3 ml-1 text-[20px] text-ink-dim">°{unit}</span>
        </div>
        <span className="num mt-1 text-[13px] text-ink-dim transition-opacity duration-300">
          {targetF === null || connection === 'DISCONNECTED' ? ' ' : `Target ${Math.round(toUnit(targetF, unit))}°${unit}`}
        </span>
        <span className={`num mt-0.5 h-4 text-[12px] text-brass/80 transition-opacity duration-300 ${live ? 'opacity-100' : 'opacity-0'}`}>
          {live ? `${formatClock(timeRemainingS)} left` : ''}
        </span>
      </div>
    </div>
  );
}
