import { describe, expect, it } from 'vitest';
import {
  cborDecode,
  cborEncode,
  decodeLamp,
  decodeLampColor,
  lampSolid,
  packLanternColor,
} from './lorax';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('lamp CBOR (firmware API 39)', () => {
  it('encodes solid red byte for byte as the Peak accepted it', () => {
    expect(hex(lampSolid([255, 0, 0]))).toBe(
      'a1646c616d70a2646e616d6565736f6c696465706172616da165636f6c6f7243ff0000',
    );
    expect(lampSolid([1, 2, 3]).length).toBe(35);
  });

  it('round-trips floats, ints, arrays and bytes', () => {
    const v = {
      lamp: { name: 'pikaled2', param: { anim: 3, speed: 9, speedDi0: 1.8, offset: [20, 300, 70000], color: new Uint8Array([1, 2]) } },
      meta: { a: -5 },
    };
    expect(cborDecode(cborEncode(v))).toEqual(v);
    expect([...cborEncode(1.8)].slice(0, 1)).toEqual([0xfb]); // float64, as the firmware writes
  });

  it('reads back solid, mood and old-firmware colours', () => {
    expect(decodeLamp(lampSolid([0, 0, 255]))).toEqual({ kind: 'solid', rgb: [0, 0, 255] });
    expect(decodeLamp(cborEncode({ meta: { mood: 'x' }, lamp: { name: 'migrtn1', param: {} } }))).toEqual({
      kind: 'mood',
      name: 'migrtn1',
      fromPuffcoApp: true,
    });
    expect(decodeLamp(new Uint8Array([10, 20, 30, 0, 1, 0, 0, 0]))).toEqual({ kind: 'solid', rgb: [10, 20, 30] });
    expect(decodeLamp(new Uint8Array(0))).toEqual({ kind: 'unknown' });
  });

  it('keeps valid colors from CBOR maps the Puffco app has extended with metadata', () => {
    const withMeta = cborEncode({
      meta: { mood: 'ghost', author: 'puffco' },
      lamp: { name: 'solid', param: { color: new Uint8Array([12, 34, 56]) } },
    });
    expect(decodeLampColor(withMeta)).toEqual({ r: 12, g: 34, b: 56 });
    expect(decodeLamp(withMeta)).toEqual({ kind: 'solid', rgb: [12, 34, 56] });
  });

  it('does not mistake old-firmware bytes for lamp CBOR', () => {
    expect(decodeLampColor(packLanternColor(1, 2, 3, 1))).toBeNull();
  });
});
