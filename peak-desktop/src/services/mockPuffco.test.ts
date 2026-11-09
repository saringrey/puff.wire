import { describe, expect, it } from 'vitest';
import { MockPuffcoDriver, ocvFromSoc } from './mockPuffco';

function run(d: MockPuffcoDriver, seconds: number, until?: () => boolean): number {
  let t = 0;
  while (t < seconds) {
    d.step(0.1);
    t += 0.1;
    if (until?.()) break;
  }
  return t;
}

describe('mock thermal model', () => {
  it('preheats a 3DXL to 520°F in a realistic 20–45 s, then holds within a few degrees', async () => {
    const d = new MockPuffcoDriver({ chamber: '3DXL' });
    await d.selectProfile(1); // Balanced, 520°F / 45 s
    await d.startSession();
    const t = run(d, 120, () => d.snapshot().phase === 'ACTIVE');
    expect(t).toBeGreaterThan(20);
    expect(t).toBeLessThan(45);
    run(d, 10);
    expect(Math.abs(d.snapshot().tempF! - 520)).toBeLessThan(15);
  });

  it('ends the session, counts a dab, then cools toward ambient', async () => {
    const d = new MockPuffcoDriver();
    const before = d.snapshot().dabs!;
    await d.startSession();
    run(d, 200, () => d.snapshot().phase === 'IDLE');
    expect(d.snapshot().dabs).toBe(before + 1);
    const hot = d.snapshot().tempF!;
    run(d, 60);
    expect(d.snapshot().tempF!).toBeLessThan(hot - 100);
  });

  it('boost adds temperature and time only during a session', async () => {
    const d = new MockPuffcoDriver();
    await expect(d.boost(10, 15)).rejects.toThrow();
    await d.startSession();
    const s0 = d.snapshot();
    await d.boost(10, 15);
    const s1 = d.snapshot();
    expect(s1.targetF).toBe(s0.targetF! + 10);
    expect(s1.timeRemainingS).toBeCloseTo(s0.timeRemainingS! + 15, 5);
  });

  it('drains battery while heating', async () => {
    const d = new MockPuffcoDriver({ batteryPct: 50 });
    await d.startSession();
    run(d, 60);
    expect(d.snapshot().batteryPct!).toBeLessThan(50);
  });

  it('maps state of charge to a Li-ion voltage curve', () => {
    expect(ocvFromSoc(0)).toBeCloseTo(3.3);
    expect(ocvFromSoc(100)).toBeCloseTo(4.2);
    expect(ocvFromSoc(50)).toBeCloseTo(3.8);
  });
});
