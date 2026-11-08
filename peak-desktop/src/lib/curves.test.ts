import { describe, expect, it } from 'vitest';
import { BUILT_IN_CURVES, setpointAt, stageAt, totalDuration, type HeatCurve } from './curves';
import { DrawEstimator } from './draw';

const terp = BUILT_IN_CURVES[0]!;
const ramp: HeatCurve = { ...terp, interp: 'linear_ramp' };
const smooth: HeatCurve = { ...terp, interp: 'smooth_bezier' };

describe('heat curves', () => {
  it('sums stage durations', () => expect(totalDuration(terp)).toBe(63));
  it('steps instantly at stage boundaries', () => {
    expect(setpointAt(terp, 0)).toBe(460);
    expect(setpointAt(terp, 17.9)).toBe(460);
    expect(setpointAt(terp, 18)).toBe(510);
    expect(setpointAt(terp, 62)).toBe(535);
    expect(setpointAt(terp, 999)).toBe(535);
  });
  it('ramps linearly over the transition window, then holds', () => {
    expect(setpointAt(ramp, 18)).toBe(460);
    expect(setpointAt(ramp, 22)).toBeCloseTo(485); // halfway through an 8 s window
    expect(setpointAt(ramp, 30)).toBe(510);
  });
  it('eases with a smoothstep', () => {
    expect(setpointAt(smooth, 20)).toBeLessThan(setpointAt(ramp, 20));
    expect(setpointAt(smooth, 22)).toBeCloseTo(485);
  });
  it('reports the running stage', () => {
    expect(stageAt(terp, 5)).toBe(0);
    expect(stageAt(terp, 20)).toBe(1);
    expect(stageAt(terp, 70)).toBe(2);
  });
});

describe('draw estimator', () => {
  it('reads zero while holding steady and rises on a dip with rising duty', () => {
    const d = new DrawEstimator();
    let t = 0;
    for (let i = 0; i < 10; i++) d.update((t += 100), 520, 30, true);
    expect(d.update((t += 100), 520, 30, true)).toBeLessThan(1);
    let v = 0;
    for (let i = 0; i < 5; i++) v = d.update((t += 100), 520 - (i + 1) * 1.5, 30 + (i + 1) * 6, true);
    expect(v).toBeGreaterThan(30);
  });
  it('ignores samples outside a held session', () => {
    const d = new DrawEstimator();
    expect(d.update(0, 300, 100, false)).toBe(0);
    expect(d.update(100, 200, 0, false)).toBe(0);
  });
});
