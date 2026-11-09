export interface CurveSample {
  t: number;
  temp: number;
  target: number | null;
}

/**
 * Samples inside the visible window. The store keeps up to 180 s of history, so a
 * 60/90 s chart must filter older points or they are drawn in the axis gutter.
 */
export function windowedHistory<T extends CurveSample>(history: readonly T[], now: number, windowS: number): T[] {
  const from = now - windowS * 1000;
  return history.filter((p) => p.t >= from && p.t <= now);
}

/** Plot x for a timestamp, clamped to the drawing area so rounding never paints outside it. */
export function curveX(t: number, now: number, windowS: number, left: number, right: number, width: number): number {
  const span = Math.max(1, windowS * 1000);
  const raw = left + ((t - (now - span)) / span) * (width - left - right);
  return Math.min(width - right, Math.max(left, raw));
}
