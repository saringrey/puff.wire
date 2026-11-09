import { describe, expect, it, vi } from 'vitest';
import {
  cborEncode,
  decodeLampColor,
  OP,
  PATH,
  WRITE_TRUNCATE,
} from '../lib/lorax';
import { BlePuffcoDriver } from './puffcoService';

interface Write {
  path: string;
  data: number[];
  offset: number;
  flags: number;
}

/** A driver whose Lorax writes are recorded instead of sent. */
function rig(opts: { reject?: (path: string) => boolean; files?: Record<string, Uint8Array> } = {}) {
  const d = new BlePuffcoDriver();
  const writes: Write[] = [];
  const files: Record<string, Uint8Array> = { ...opts.files };
  const x = d as unknown as Record<string, unknown>;

  x.write = async (path: string, value: Uint8Array, offset = 0, flags = 0) => {
    writes.push({ path, data: [...value], offset, flags });
    if (opts.reject?.(path)) throw new Error(`Device rejected the write to ${path} (status 2).`);
    files[path] = value;
  };
  x.read = async (path: string) => files[path] ?? new Uint8Array(0);
  x.readFile = async (path: string) => ({ ok: true, bytes: files[path] ?? new Uint8Array(0) });
  x.cmdChar = {};
  x.handlers = { onStage: () => undefined, onTelemetry: () => undefined, onDisconnect: () => undefined };
  return { d, writes, files };
}

/**
 * A driver wired at the command boundary, so a failed READ_SHORT exercises the
 * real readFile/autoInstall path instead of a pre-cooked empty byte array.
 */
function wireRig(
  opts: { failRead?: (path: string) => boolean; readStatus?: (path: string) => number; files?: Record<string, Uint8Array> } = {},
) {
  const d = new BlePuffcoDriver();
  const writes: Write[] = [];
  const files: Record<string, Uint8Array> = { ...opts.files };
  const x = d as unknown as Record<string, unknown>;

  x.cmdChar = {};
  x.handlers = { onStage: () => undefined, onTelemetry: () => undefined, onDisconnect: () => undefined };
  x.send = async (opcode: number, payload = new Uint8Array(0)) => {
    if (opcode === OP.READ_SHORT) {
      const path = new TextDecoder().decode(payload.slice(4));
      if (opts.failRead?.(path)) throw new Error(`Device did not answer the read of ${path}.`);
      const status = opts.readStatus?.(path) ?? 0;
      return { status, payload: status === 0 ? (files[path] ?? new Uint8Array(0)) : new Uint8Array(0) };
    }
    if (opcode === OP.WRITE_SHORT) {
      const end = payload.indexOf(0, 3);
      const path = new TextDecoder().decode(payload.slice(3, end));
      const value = payload.slice(end + 1);
      writes.push({ path, data: [...value], offset: payload[0]! | (payload[1]! << 8), flags: payload[2]! });
      files[path] = value;
    }
    return { status: 0, payload: new Uint8Array(0) };
  };
  return { d, writes, files };
}

const float32 = (data: number[]): number => new DataView(Uint8Array.from(data).buffer).getFloat32(0, true);

describe('light format detection', () => {
  it('uses the API level when firmware reports it', async () => {
    const { d } = rig({ files: { [PATH.fwApi]: new Uint8Array([39, 0, 0, 0]) } });
    expect(await (d as unknown as { detectLightFormat(): Promise<string> }).detectLightFormat()).toBe('cbor');
  });

  it('uses the old 8-byte form on pre-API-39 firmware', async () => {
    const { d } = rig({ files: { [PATH.fwApi]: new Uint8Array([3, 0, 0, 0]) } });
    expect(await (d as unknown as { detectLightFormat(): Promise<string> }).detectLightFormat()).toBe('raw');
  });

  it('falls back to the lantern file shape when the API level is unavailable', async () => {
    const raw = rig({ files: { [PATH.lanternColor]: new Uint8Array([1, 2, 3, 0, 1, 0, 0, 0]) } });
    expect(await (raw.d as unknown as { detectLightFormat(): Promise<string> }).detectLightFormat()).toBe('raw');

    const cbor = rig({ files: { [PATH.lanternColor]: new Uint8Array([0xa1, 0, 0]) } });
    expect(await (cbor.d as unknown as { detectLightFormat(): Promise<string> }).detectLightFormat()).toBe('cbor');
  });
});

describe('lighting writes over Lorax', () => {
  it('arms the lantern with a run time, then writes a truncating CBOR lamp', async () => {
    const { d, writes } = rig();
    (d as unknown as { lightFormat: string }).lightFormat = 'cbor';

    await d.setLight('lantern', [255, 0, 128]);

    const paths = writes.map((w) => w.path);
    expect(paths).toEqual([PATH.stealth, PATH.lanternCmd, PATH.lanternTime, PATH.lanternColor]);
    expect(writes[0]!.data).toEqual([0]);
    expect(writes[1]!.data).toEqual([1]);
    expect(float32(writes[2]!.data)).toBe(7200);
    const colr = writes[3]!;
    expect(colr.offset).toBe(0);
    expect(colr.flags).toBe(WRITE_TRUNCATE);
    expect(decodeLampColor(Uint8Array.from(colr.data))).toEqual({ r: 255, g: 0, b: 128 });
  });

  it('uses the old 8-byte colour only on old firmware', async () => {
    const { d, writes } = rig();
    (d as unknown as { lightFormat: string }).lightFormat = 'raw';

    await d.setLight('lantern', [255, 0, 128]);

    expect(writes.filter((w) => w.path === PATH.lanternColor).at(-1)!.data).toEqual([255, 0, 128, 0, 1, 0, 0, 0]);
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

describe('profile colours', () => {
  it('never clobbers a metadata-bearing lamp the Puffco app wrote', async () => {
    const meta = cborEncode({
      meta: { mood: 'ghost' },
      lamp: { name: 'solid', param: { color: new Uint8Array([9, 8, 7]) } },
    });
    const { d, writes } = rig({ files: { [PATH.profileColor(0)]: meta } });

    await d.autoInstallProfileColors();

    expect(writes.some((w) => w.path === PATH.profileColor(0))).toBe(false);
    const t = (d as unknown as { t: { profiles: Array<{ color?: number[] }> } }).t;
    expect(t.profiles[0]!.color).toEqual([9, 8, 7]);
    // Only genuinely missing slots get the factory colour.
    expect(writes.filter((w) => w.path.startsWith('/u/app/hc/')).map((w) => w.path)).toEqual([
      PATH.profileColor(1),
      PATH.profileColor(2),
      PATH.profileColor(3),
    ]);
  });

  it('does not write a default colour when the colr read is rejected', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { d, writes } = wireRig({ failRead: (p) => p === PATH.profileColor(0) });

    await expect(d.autoInstallProfileColors()).resolves.toBe(false);

    expect(writes.some((w) => w.path === PATH.profileColor(0))).toBe(false);
    expect(writes.filter((w) => w.path.startsWith('/u/app/hc/')).map((w) => w.path)).toEqual([
      PATH.profileColor(1),
      PATH.profileColor(2),
      PATH.profileColor(3),
    ]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('treats a non-zero read status as unknown, not as a missing file', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { d, writes } = wireRig({ readStatus: (p) => (p === PATH.profileColor(0) ? 5 : 0) });

    await expect(d.autoInstallProfileColors()).resolves.toBe(false);

    expect(writes.some((w) => w.path === PATH.profileColor(0))).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('installs the factory colour after a successful empty read', async () => {
    const { d, writes } = wireRig();

    await expect(d.autoInstallProfileColors()).resolves.toBe(true);

    expect(writes.map((w) => w.path)).toEqual([0, 1, 2, 3].map((slot) => PATH.profileColor(slot)));
  });

  it('does not clobber an unrecognised non-empty colour file', async () => {
    const unknown = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    const { d, writes } = rig({ files: { [PATH.profileColor(0)]: unknown } });

    await d.autoInstallProfileColors();

    expect(writes.some((w) => w.path === PATH.profileColor(0))).toBe(false);
  });

  it('leaves the device lamp alone when a profile has no explicit colour', async () => {
    const { d, writes } = rig();
    (d as unknown as { lightFormat: string }).lightFormat = 'cbor';

    await d.writeProfile({ slot: 0, name: 'Mood', tempF: 500, durationS: 45, color: null });
    await d.writeProfile({ slot: 1, name: 'Unknown', tempF: 500, durationS: 45 });

    // Metadata only: a mood/unknown lamp must survive the heat push untouched.
    expect(writes.map((w) => w.path)).toEqual([
      PATH.profileName(0),
      PATH.profileTemp(0),
      PATH.profileTime(0),
      PATH.profileName(1),
      PATH.profileTemp(1),
      PATH.profileTime(1),
    ]);
    expect(writes.some((w) => w.path === PATH.profileColor(0))).toBe(false);
    expect(writes.some((w) => w.path === PATH.profileColor(1))).toBe(false);
  });

  it('does not re-use a cached colour when the pushed profile does not carry one', async () => {
    const { d, writes } = rig();
    const x = d as unknown as { lightFormat: string; t: { profiles: Array<{ color?: number[] | null }> } };
    x.lightFormat = 'cbor';
    x.t.profiles[0]!.color = [9, 8, 7];

    await d.writeProfile({ slot: 0, name: 'Naked', tempF: 500, durationS: 45 });

    expect(writes.some((w) => w.path === PATH.profileColor(0))).toBe(false);
    // The known cached colour is preserved in telemetry rather than replaced by a default.
    expect(x.t.profiles[0]!.color).toEqual([9, 8, 7]);
  });

  it('warns but still heats when the profile colour write is rejected', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { d, writes } = rig({ reject: (p) => p === PATH.profileColor(0) });
    (d as unknown as { lightFormat: string }).lightFormat = 'raw';

    await expect(d.writeProfile({ slot: 0, name: 'Flavor', tempF: 500, durationS: 45, color: [1, 2, 3] })).resolves.toBeUndefined();
    await d.startSession();

    expect(writes.map((w) => w.path)).toEqual([
      PATH.profileName(0),
      PATH.profileTemp(0),
      PATH.profileTime(0),
      PATH.profileColor(0),
      PATH.modeControl,
    ]);
    expect(writes.at(-1)!.data).toEqual([7]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('profile colour sync failed'), expect.anything());
    warn.mockRestore();
  });
});
