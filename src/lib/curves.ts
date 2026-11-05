/**
 * Multi-stage heat curves. Each stage holds a temperature for a duration; the
 * interpolation mode decides how the setpoint moves into the next stage.
 */

export type Interp = 'instant_step' | 'linear_ramp' | 'smooth_bezier';

export interface Stage {
  tempF: number;
  durationS: number;
}

export interface HeatCurve {
  id: string;
  name: string;
  interp: Interp;
  stages: Stage[];
  builtIn?: boolean;
}

/** Longest transition into a stage, in seconds; capped at 40% of that stage. */
export const TRANSITION_S = 8;

export const BUILT_IN_CURVES: HeatCurve[] = [
  {
    id: 'terpene-step',
    name: 'Terpene step-ramp',
    interp: 'instant_step',
    builtIn: true,
    stages: [
      { tempF: 460, durationS: 18 },
      { tempF: 510, durationS: 30 },
      { tempF: 535, durationS: 15 },
    ],
  },
  {
    id: 'slow-climb',
    name: 'Slow climb',
    interp: 'linear_ramp',
    builtIn: true,
    stages: [
      { tempF: 480, durationS: 20 },
      { tempF: 520, durationS: 20 },
      { tempF: 560, durationS: 20 },
    ],
  },
  {
    id: 'flavor-chase',
    name: 'Flavor chase',
    interp: 'smooth_bezier',
    builtIn: true,
    stages: [
      { tempF: 540, durationS: 20 },
      { tempF: 500, durationS: 25 },
      { tempF: 470, durationS: 20 },
    ],
  },
];

export function totalDuration(c: HeatCurve): number {
  return c.stages.reduce((n, s) => n + s.durationS, 0);
}

const smoothstep = (u: number): number => u * u * (3 - 2 * u);

/** Setpoint (°F) at `t` seconds into the timed part of the session. */
export function setpointAt(c: HeatCurve, t: number): number {
  if (c.stages.length === 0) return 0;
  let start = 0;
  for (let i = 0; i < c.stages.length; i++) {
    const s = c.stages[i]!;
    const end = start + s.durationS;
    if (t < end || i === c.stages.length - 1) {
      const prev = c.stages[i - 1];
      if (!prev || c.interp === 'instant_step') return s.tempF;
      const window = Math.min(TRANSITION_S, s.durationS * 0.4);
      const u = Math.min(1, Math.max(0, (t - start) / window));
      const e = c.interp === 'smooth_bezier' ? smoothstep(u) : u;
      return prev.tempF + (s.tempF - prev.tempF) * e;
    }
    start = end;
  }
  return c.stages[c.stages.length - 1]!.tempF;
}

/** Index of the stage running at `t`. */
export function stageAt(c: HeatCurve, t: number): number {
  let start = 0;
  for (let i = 0; i < c.stages.length; i++) {
    start += c.stages[i]!.durationS;
    if (t < start) return i;
  }
  return c.stages.length - 1;
}
