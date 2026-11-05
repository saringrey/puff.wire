import { formatClock } from '../../lib/format';
import type { ConnectionState, SessionPhase } from '../../services/types';
import { toUnit, type TempUnit } from '../../store/usePuffcoStore';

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
  const reading = tempF === null ? '00' : Math.round(toUnit(tempF, unit)).toString();

  return (
    <div className="relative mx-auto aspect-square h-full max-h-[380px] max-w-full" role="img" aria-label={`Chamber ${reading}°${unit}, ${label}`}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="tempArc" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#8c7646" />
            <stop offset="0.6" style={{ stopColor: 'var(--color-accent)' }} />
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
        {(heating || atTemp) && (
          <circle
            cx={C}
            cy={C}
            r={182}
            fill="none"
            stroke={heating ? '#f59e0b' : 'var(--color-accent)'}
            strokeWidth={2.5}
            filter="url(#glow)"
            className={heating ? 'rim-pulse' : undefined}
          />
        )}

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
                <text x={lx} y={ly} fill="rgb(236 230 216 / 0.42)" fontSize={11} textAnchor="middle" dominantBaseline="central" className="num font-display">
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
          style={{ transition: 'stroke-dasharray 180ms linear' }}
          filter={atTemp ? 'url(#glow)' : undefined}
        />

        {/* Session time remaining. */}
        {live && (
          <path
            d={arcPath(108, START_DEG, START_DEG + SWEEP_DEG)}
            fill="none"
            strokeWidth={2}
            pathLength={1}
            strokeDasharray={`${sessionFrac} 1`}
            style={{ stroke: 'var(--color-accent)', opacity: 0.5, transition: 'stroke-dasharray 300ms linear' }}
          />
        )}

        {/* Target notch. */}
        {targetF !== null && connection !== 'DISCONNECTED' && (
          <g style={{ transition: 'transform 300ms ease' }}>
            <line
              x1={polar(112, targetDeg)[0]}
              y1={polar(112, targetDeg)[1]}
              x2={polar(170, targetDeg)[0]}
              y2={polar(170, targetDeg)[1]}
              style={{ stroke: 'var(--color-accent)' }}
              strokeWidth={2}
            />
            <circle cx={polar(174, targetDeg)[0]} cy={polar(174, targetDeg)[1]} r={3.5} style={{ fill: 'var(--color-accent)' }} />
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[12px] text-ink-dim">{label}</span>
        <div className="flex items-start">
          <span className={`num font-display text-[72px] leading-none font-medium tracking-tight ${heating ? 'text-heat' : atTemp ? 'text-accent' : 'text-ink'}`}>
            {reading}
          </span>
          <span className="num mt-3 ml-1 text-[20px] text-ink-dim">°{unit}</span>
        </div>
        <span className="num mt-1 text-[13px] text-ink-dim">
          {targetF === null || connection === 'DISCONNECTED' ? ' ' : `Target ${Math.round(toUnit(targetF, unit))}°${unit}`}
        </span>
        <span className="num mt-0.5 h-4 text-[12px] text-accent/80">{live ? `${formatClock(timeRemainingS)} left` : ''}</span>
      </div>
    </div>
  );
}
