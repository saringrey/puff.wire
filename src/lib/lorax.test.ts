import { describe, expect, it } from 'vitest';
import {
  authToken,
  decodeBattery,
  decodeSeconds,
  decodeTempF,
  encodeSeconds,
  encodeTempC,
  packCommand,
  packLanternColor,
  packReadShort,
  packWriteShort,
  unpackReply,
} from './lorax';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('lorax framing', () => {
  it('packs seq little-endian, then opcode, then payload', () => {
    expect(hex(packCommand(1, 0x00))).toBe('010000');
    expect(hex(packCommand(0x1234, 0x01, new Uint8Array([0xaa, 0xbb])))).toBe('341201aabb');
  });

  it('unpacks replies', () => {
    const r = unpackReply(new Uint8Array([0x05, 0x00, 0x00, 0xde, 0xad, 0xbe, 0xef]));
    expect(r.seq).toBe(5);
    expect(r.status).toBe(0);
    expect(hex(r.payload)).toBe('deadbeef');
    expect(() => unpackReply(new Uint8Array([1, 2]))).toThrow();
  });

  it('packs READ_SHORT and WRITE_SHORT payloads', () => {
    const read = packReadShort('/p/app/htr/temp', 64);
    expect(hex(read.slice(0, 4))).toBe('00004000');
    expect(new TextDecoder().decode(read.slice(4))).toBe('/p/app/htr/temp');
    const write = packWriteShort('/p/app/mc', new Uint8Array([0x07]));
    expect(hex(write)).toBe('000000' + hex(new TextEncoder().encode('/p/app/mc')) + '0007');
  });
});

describe('lorax handshake', () => {
  it('matches SHA256(master ‖ seed)[0:16] computed by puffco-py', async () => {
    const seed = Uint8Array.from({ length: 16 }, (_, i) => i);
    expect(hex(await authToken(seed))).toBe('cc4af4246a24eb8bb512bc7dc5157b9c');
  });
  it('rejects short seeds', async () => {
    await expect(authToken(new Uint8Array(3))).rejects.toThrow();
  });
});

describe('decoders', () => {
  it('round-trips float32 °C temperatures as °F', () => {
    expect(hex(encodeTempC(260))).toBe('00008243');
    expect(decodeTempF(encodeTempC(260))).toBeCloseTo(500, 3);
  });
  it('decodes int32 tenths of °C', () => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, 2650, true);
    expect(decodeTempF(b)).toBeCloseTo(509, 3);
  });
  it('decodes float and uint32 seconds', () => {
    expect(decodeSeconds(encodeSeconds(45))).toBe(45);
    const u = new Uint8Array(4);
    new DataView(u.buffer).setUint32(0, 30, true);
    expect(decodeSeconds(u)).toBe(30);
  });
  it('decodes battery from 1-byte and 4-byte forms', () => {
    expect(decodeBattery(new Uint8Array([87]))).toBe(87);
    expect(decodeBattery(new Uint8Array([64, 0, 0, 0]))).toBe(64);
  });
  it('clamps lantern colors', () => {
    expect(Array.from(packLanternColor(300, -4, 127.6, 5))).toEqual([255, 0, 128, 0, 5, 0, 0, 0]);
  });
});

describe('seconds format', () => {
  it('writes back in the format the device used', () => {
    expect(decodeSeconds(encodeSeconds(42, 'u32'))).toBe(42);
    expect(hex(encodeSeconds(42, 'u32'))).toBe('2a000000');
  });
});
