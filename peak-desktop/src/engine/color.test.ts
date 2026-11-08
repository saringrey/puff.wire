import { describe, expect, it } from 'vitest';
import { adjust, hexToRgb, luminance } from './color';

const neutral = { brightness: 0, contrast: 100, saturation: 100, grayscale: 0 };

describe('colour adjustments', () => {
  it('is the identity at neutral settings', () => {
    expect(adjust(10, 128, 240, neutral)).toEqual([10, 128, 240]);
  });
  it('applies percentage contrast around mid-grey', () => {
    const [r] = adjust(148, 148, 148, { ...neutral, contrast: 115 });
    expect(r).toBeCloseTo(1.15 * 20 + 128, 5);
    expect(adjust(128, 128, 128, { ...neutral, contrast: 115 })[0]).toBe(128);
  });
  it('grayscale 100 collapses to luma', () => {
    const [r, g, b] = adjust(255, 0, 0, { ...neutral, grayscale: 100 });
    expect(r).toBeCloseTo(g);
    expect(g).toBeCloseTo(b);
    expect(r).toBeCloseTo(255 * 0.299);
  });
  it('parses hex and computes luma', () => {
    expect(hexToRgb('#d8b46a')).toEqual([216, 180, 106]);
    expect(luminance(255, 255, 255)).toBeCloseTo(1);
  });
});
