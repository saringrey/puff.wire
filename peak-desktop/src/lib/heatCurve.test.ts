import { describe, expect, it } from 'vitest';
import { curveX, windowedHistory } from './heatCurve';

const sample = (t: number, temp: number, target: number | null = null) => ({ t, temp, target });

describe('heat-curve window', () => {
  const now = 1_000_000;
  const history = [sample(now - 150_000, 300), sample(now - 80_000, 400), sample(now - 30_000, 500), sample(now - 2_000, 520)];

  for (const windowS of [60, 90]) {
    it(`keeps only samples inside the ${windowS}s window`, () => {
      const visible = windowedHistory(history, now, windowS);
      expect(visible.every((p) => p.t >= now - windowS * 1000)).toBe(true);
      expect(visible).toHaveLength(windowS === 60 ? 2 : 3);

      for (const p of visible) {
        const x = curveX(p.t, now, windowS, 32, 8, 480);
        expect(x).toBeGreaterThanOrEqual(32);
        expect(x).toBeLessThanOrEqual(472);
      }
    });
  }

  it('leaves the axis gutter empty when every sample is stale', () => {
    expect(windowedHistory([sample(now - 200_000, 300)], now, 60)).toEqual([]);
  });
});
