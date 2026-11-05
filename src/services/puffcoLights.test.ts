import { describe, expect, it } from 'vitest';
import { cborDecode, cborEncode, decodeLamp, lampSolid, packCommand, OP, packWriteShort, PATH, WRITE_TRUNCATE } from '../lib/lorax';
import { BlePuffcoDriver } from './puffcoService';
import type { LightStatus } from './types';

const hexBytes = (s: string) => s.split(' ').map((h) => parseInt(h, 16));

/** A BLE driver whose Lorax writes are recorded instead of sent. */
function rig(reject: (path: string) => boolean = () => false, files: Record<string, Uint8Array> = {}) {
  const d = new BlePuffcoDriver();
  const writes: Array<{ path: string; data: number[]; offset: number; flags: number }> = [];
  const statuses: LightStatus[] = [];
  const x = d as unknown as Record<string, unknown>;
  x.write = async (path: string, v: Uint8Array, offset = 0, flags = 0) => {
    writes.push({ path, data: [...v], offset, flags });
    if (reject(path)) throw new Error(`Device rejected the write to ${path} (status 2).`);
    files[path] = v;
  };
  x.read = async (path: string) => files[path] ?? new Uint8Array([255, 255, 255, 255]);
  x.readFile = async (path: string) => files[path] ?? new Uint8Array(0);
  x.cmdChar = {};
  x.handlers = { onLightStatus: (s: LightStatus) => statuses.push(s), onTelemetry: () => undefined };
  return { d, writes, statuses, paths: () => writes.map((w) => w.path) };
}

const frame = { rgb: [255, 0, 128] as [number, number, number], brightness: [200, 100, 50, 25] as const };

describe('lamp format (firmware API 39, checked on a real Peak Pro)', () => {
  it('encodes solid red byte for byte as the Peak accepted it', () => {
    const frameBytes = packCommand(1, OP.WRITE_SHORT, packWriteShort(PATH.lanternColor, lampSolid([255, 0, 0]), 0, WRITE_TRUNCATE));
    expect([...frameBytes]).toEqual(
      hexBytes(
        '01 00 11 00 00 04 2f 70 2f 61 70 70 2f 6c 74 72 6e 2f 63 6f 6c 72 00 a1 64 6c 61 6d 70 a2 64 6e 61 6d 65 65 73 6f 6c 69 64 65 70 61 72 61 6d a1 65 63 6f 6c 6f 72 43 ff 00 00',
      ),
    );
    expect(lampSolid([1, 2, 3]).length).toBe(35);
  });

  it('round-trips floats, ints, arrays and bytes', () => {
    const v = { lamp: { name: 'pikaled2', param: { anim: 3, speed: 9, speedDi0: 1.8, offset: [20, 300, 70000], color: new Uint8Array([1, 2]) } }, meta: { a: -5 } };
    expect(cborDecode(cborEncode(v))).toEqual(v);
    expect([...cborEncode(1.8)].slice(0, 1)).toEqual([0xfb]); // float64, as the firmware writes
  });

  it('reads back what a profile lights up as', () => {
    expect(decodeLamp(lampSolid([0, 0, 255]))).toEqual({ kind: 'solid', rgb: [0, 0, 255] });
    expect(decodeLamp(cborEncode({ meta: { mood: 'x' }, lamp: { name: 'migrtn1', param: {} } }))).toEqual({ kind: 'mood', name: 'migrtn1', fromPuffcoApp: true });
    expect(decodeLamp(new Uint8Array([10, 20, 30, 0, 1, 0, 0, 0]))).toEqual({ kind: 'solid', rgb: [10, 20, 30] });
    expect(decodeLamp(new Uint8Array(0))).toEqual({ kind: 'unknown' });
  });
});

describe('lighting over Lorax', () => {
  it('arms the lantern, then writes the colour as a truncating CBOR lamp', async () => {
    const { d, writes, paths } = rig();
    await d.streamLight({ ...frame, master: 1 });
    expect(paths()).toEqual([PATH.stealth, PATH.lanternCmd, PATH.lanternTime, PATH.ledBrightness, PATH.lanternColor]);
    expect(writes[1]!.data).toEqual([1]);
    const colr = writes[4]!;
    expect(colr.flags).toBe(WRITE_TRUNCATE);
    expect(colr.offset).toBe(0);
    expect(decodeLamp(Uint8Array.from(colr.data))).toEqual({ kind: 'solid', rgb: [0xff, 0, 0x80] });
  });

  it('then streams colour only', async () => {
    const { d, paths } = rig();
    await d.streamLight({ ...frame, master: 1 });
    const n = paths().length;
    await d.streamLight({ rgb: [0, 255, 0], brightness: [255, 255, 255, 255], master: 1 });
    expect(paths().slice(n)).toEqual([PATH.lanternColor]);
  });

  it('uses the old 8-byte colour only on old firmware', async () => {
    const { d, writes } = rig();
    (d as unknown as { lightFormat: string }).lightFormat = 'raw';
    await d.streamLight({ ...frame, master: 1 });
    expect(writes.at(-1)!.data).toEqual([0xff, 0, 0x80, 0, 1, 0, 0, 0]);
  });

  it('reports a rejected colour write to the UI', async () => {
    const { d, statuses } = rig((p) => p === PATH.lanternColor);
    await d.streamLight(frame);
    expect(statuses.at(-1)).toMatchObject({ ok: false });
    expect(statuses.at(-1)!.detail).toContain('/p/app/ltrn/colr');
  });

  it('hands the lights back: lantern off and the user brightness restored', async () => {
    const files = { [PATH.ledBrightness]: new Uint8Array([10, 20, 30, 40]) };
    const { d, writes } = rig(() => false, files);
    await d.streamLight({ ...frame, master: 0.5 });
    await d.releaseLights();
    expect(writes.slice(-2).map((w) => [w.path, w.data])).toEqual([
      [PATH.lanternCmd, [0]],
      [PATH.ledBrightness, [10, 20, 30, 40]],
    ]);
  });

  it('saves a profile colour into the profile as a CBOR lamp and reads it back', async () => {
    const { d, writes, statuses } = rig();
    await d.setProfileLight(2, [255, 0, 255]);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.path).toBe(PATH.profileColor(2));
    expect(writes[0]!.flags).toBe(WRITE_TRUNCATE);
    expect(writes[0]!.data.length).toBe(35);
    const t = (d as unknown as { t: { profileLamps: unknown[] } }).t;
    expect(t.profileLamps[2]).toEqual({ kind: 'solid', rgb: [255, 0, 255] });
    expect(statuses.at(-1)!.ok).toBe(true);
  });

  it('splits long files into chunks, truncating on the last', async () => {
    const { d, writes } = rig();
    await (d as unknown as { writeFile(p: string, b: Uint8Array): Promise<void> }).writeFile('/x', new Uint8Array(200));
    expect(writes.map((w) => [w.offset, w.data.length, w.flags])).toEqual([
      [0, 80, 0],
      [80, 80, 0],
      [160, 40, WRITE_TRUNCATE],
    ]);
  });
});

describe('toFrame', () => {
  it('carries intensity in the colour so music hits show on the device', async () => {
    const { toFrame } = await import('../lighting/frame');
    const dim = toFrame({ base: [60, 0, 0], mid: [0, 0, 0], glass: [0, 0, 0], logo: [0, 0, 0] }, 1);
    const hit = toFrame({ base: [255, 0, 0], mid: [0, 0, 0], glass: [0, 0, 0], logo: [0, 0, 0] }, 1);
    expect(Math.round(dim.rgb[0])).toBe(60);
    expect(Math.round(hit.rgb[0])).toBe(255);
  });
});
