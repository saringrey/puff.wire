import { describe, expect, it } from 'vitest';
import { detectColorway, modelFromCode, parseModelCode } from './colorways';

describe('model code → colourway', () => {
  it('reads uint32, single-byte and ASCII model codes', () => {
    expect(parseModelCode(new Uint8Array([15, 0, 0, 0]))).toBe(15);
    expect(parseModelCode(new Uint8Array([13]))).toBe(13);
    expect(parseModelCode('74')).toBe(74);
    expect(parseModelCode(new Uint8Array(0))).toBeNull();
    expect(parseModelCode('Peak Pro')).toBeNull();
  });

  it('names the Peak and its colourway', () => {
    expect(modelFromCode(15)).toEqual({ name: 'Desert Peak Pro', colorway: 'desert' });
    expect(modelFromCode(4)!.colorway).toBe('guardian');
    expect(modelFromCode(72)!.colorway).toBe('pearl');
    expect(modelFromCode(999)).toEqual({ name: 'Peak Pro', colorway: 'onyx' });
    expect(detectColorway(modelFromCode(17)!.name)).toBe('flourish');
    expect(modelFromCode(12)!.colorway).toBe('pearl');
  });

  it('spots the Plasma edition by name', () => {
    expect(detectColorway('Plasma Peak Pro')).toBe('plasma');
    expect(detectColorway('Peak Pro', 'PLASMA 3DXL')).toBe('plasma');
  });
});
