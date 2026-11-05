/**
 * Virtual draw meter. The Peak Pro has no airflow sensor, but a draw pulls heat
 * out of the bowl: the temperature dips and the heater raises its duty cycle to
 * compensate. V = max(0, ΔDuty/Δt − k·ΔT/Δt). On hardware that does not report
 * duty, only the temperature term is available.
 */

const K = 4; // weight of the temperature term (%duty per °F)
const FULL_SCALE = 120; // raw value that reads as 100
const SMOOTH = 0.35; // EMA factor per sample
export const DRAW_THRESHOLD = 22; // index above which we call it a draw

export class DrawEstimator {
  private last: { t: number; temp: number; duty: number | null } | null = null;
  private value = 0;
  private samples: number[] = [];

  /** Feed one telemetry sample (t in ms). Returns the 0–100 draw index. */
  update(t: number, tempF: number | null, dutyPct: number | null, atTemp: boolean): number {
    if (tempF === null || !atTemp) {
      this.last = tempF === null ? null : { t, temp: tempF, duty: dutyPct };
      this.value *= 0.7;
      return this.value;
    }
    const prev = this.last;
    this.last = { t, temp: tempF, duty: dutyPct };
    if (!prev) return this.value;
    const dt = (t - prev.t) / 1000;
    if (dt <= 0 || dt > 2) return this.value;
    const dTemp = (tempF - prev.temp) / dt;
    const dDuty = dutyPct !== null && prev.duty !== null ? (dutyPct - prev.duty) / dt : 0;
    const raw = Math.max(0, dDuty - K * dTemp);
    const index = Math.min(100, (raw / FULL_SCALE) * 100);
    this.value += (index - this.value) * SMOOTH;
    if (this.value > DRAW_THRESHOLD) this.samples.push(this.value);
    return this.value;
  }

  /** Average draw strength and steadiness across the draws of this session. */
  stats(): { avgDraw: number | null; stability: number | null } {
    const n = this.samples.length;
    if (n < 3) return { avgDraw: null, stability: null };
    const mean = this.samples.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(this.samples.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    return { avgDraw: mean, stability: Math.max(0, Math.min(100, 100 - (sd / mean) * 100)) };
  }

  reset(): void {
    this.last = null;
    this.value = 0;
    this.samples = [];
  }
}
