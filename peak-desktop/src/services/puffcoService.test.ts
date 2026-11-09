import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_COLOR, needsLampColorInstall } from './puffcoService';
import { cborEncode, decodeLampColor, decodeLamp, encodeLampColor } from '../lib/lorax';

describe('LABS auto-install decision', () => {
  it('installs only when colr is missing or empty', () => {
    expect(needsLampColorInstall(new Uint8Array(0))).toBe(true);
    expect(needsLampColorInstall(new Uint8Array([1, 2, 3, 4]))).toBe(false);
  });

  it('leaves valid lamp CBOR alone (existing colors never clobbered)', () => {
    expect(needsLampColorInstall(encodeLampColor(9, 8, 7))).toBe(false);
    expect(decodeLampColor(encodeLampColor(...DEFAULT_PROFILE_COLOR))).toEqual({
      r: DEFAULT_PROFILE_COLOR[0], g: DEFAULT_PROFILE_COLOR[1], b: DEFAULT_PROFILE_COLOR[2],
    });
  });

  it('recognises metadata-bearing lamp maps', () => {
    const lamp = cborEncode({
      meta: { author: 'puffco' },
      lamp: { name: 'solid', param: { color: new Uint8Array([1, 2, 3]) } },
    });
    expect(needsLampColorInstall(lamp)).toBe(false);
    expect(decodeLamp(lamp)).toEqual({ kind: 'solid', rgb: [1, 2, 3] });
  });
});
