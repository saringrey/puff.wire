/**
 * Puffco "Lorax" BLE protocol: packet framing, the SHA-256 access handshake,
 * and byte decoders. Ported from puffco-py (protocol.py / constants.py) and
 * puff-studio (puffco-ble.js); see README for links.
 */

export const LORAX_SERVICE = 'e276967f-ea8a-478a-a92e-d78f5dd15dd5';
export const LEGACY_SERVICE = '06caf9c0-74d3-454f-9be9-e30cd999c17a';
export const LORAX_CHAR_CMD = '60133d5c-5727-4f2c-9697-d842c5292a3c';
export const LORAX_CHAR_REPLY = '8dc5ec05-8f7d-45ad-99db-3fbde65dbd9c';
export const LORAX_CHAR_VERSION = '05434bca-cc7f-4ef6-bbb3-b1c520b9800c';

export const OP = {
  GET_ACCESS_SEED: 0x00,
  UNLOCK_ACCESS: 0x01,
  READ_SHORT: 0x10,
  WRITE_SHORT: 0x11,
} as const;

/** Virtual-filesystem paths exposed by Peak Pro firmware over Lorax. */
export const PATH = {
  modeControl: '/p/app/mc',
  stateId: '/p/app/stat/id',
  elapsed: '/p/app/stat/elap',
  total: '/p/app/stat/tott',
  chamberTemp: '/p/app/htr/temp',
  targetTemp: '/p/app/htr/ttag',
  /** Live session setpoint; writable mid-session without restarting (puff-studio). */
  liveTarget: '/p/app/thc/temp',
  chamberType: '/p/htr/chmt',
  batterySoc: '/p/bat/soc',
  chargeStat: '/p/bat/chg/stat',
  dabs: '/p/app/odom/0/nc',
  deviceName: '/u/sys/name',
  /** Hardware serial number, a UTF-8 string (puff-studio). GATT 0x2A25 is blocklisted in Chromium. */
  serial: '/p/sys/hw/ser',
  /** Numeric model code; tells the colourway apart (see lib/colorways modelFromCode). */
  modelCode: '/p/sys/hw/mdcd',
  activeProfile: '/p/app/hcs',
  stealth: '/u/app/ui/stlm',
  lanternCmd: '/p/app/ltrn/cmd',
  /** The lantern colour. On firmware API 39+ a CBOR lamp (see lampSolid); older firmware took 8 raw bytes. */
  lanternColor: '/p/app/ltrn/colr',
  /** Firmware API level, uint32 LE (39 on 2025 Peak Pro firmware). */
  fwApi: '/p/sys/fw/api',
  /** How long the lantern stays lit, float32 seconds. Without it the lantern never shows. */
  lanternTime: '/p/app/ltrn/time',
  /** Four brightness bytes in ZONES order: base ring, mid section, glass/top, logo (checked on a real Peak). Persisted. */
  ledBrightness: '/u/app/ui/lbrt',
  boostTemp: '/u/app/bst/temp',
  boostTime: '/u/app/bst/time',
  profileName: (slot: number) => `/u/app/hc/${slot}/name`,
  profileTemp: (slot: number) => `/u/app/hc/${slot}/temp`,
  profileTime: (slot: number) => `/u/app/hc/${slot}/time`,
  /** The light the Peak shows for this profile: a CBOR lamp, often with an extra "meta" from the Puffco app. */
  profileColor: (slot: number) => `/u/app/hc/${slot}/colr`,
} as const;

/** Single-byte commands written to PATH.modeControl. */
export const MODE = { START: 0x07, STOP: 0x08, BOOST: 0x09 } as const;

/** Firmware operating-state byte read from PATH.stateId. */
export const DeviceState = {
  OFF: 1,
  BOOTING: 2,
  SLEEP: 3,
  IDLE: 5,
  TEMP_SELECT: 6,
  HEAT_PREHEAT: 7,
  HEAT_ACTIVE: 8,
  HEAT_FADE: 9,
  READY: 10,
  COOLDOWN: 11,
  ERROR: 12,
  SHUTDOWN: 13,
} as const;

/** Lantern animation byte, 5th byte of the PATH.lanternColor payload. */
export const LanternAnim = { STATIC: 0x01, BREATHING: 0x05 } as const;

const MASTER_KEY = new Uint8Array([
  0x64, 0xc6, 0x45, 0x62, 0x56, 0xf2, 0x6f, 0x5b, 0x1c, 0xa1, 0x27, 0x37, 0xa5, 0xdd, 0x71, 0xfb,
]);

const enc = new TextEncoder();
const dec = new TextDecoder();

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** [seq u16 LE][opcode u8][payload] */
export function packCommand(seq: number, opcode: number, payload: Uint8Array = new Uint8Array(0)): Uint8Array<ArrayBuffer> {
  return concat(new Uint8Array([seq & 0xff, (seq >> 8) & 0xff, opcode & 0xff]), payload);
}

/** [seq u16 LE][status u8][payload] */
export function unpackReply(data: Uint8Array): { seq: number; status: number; payload: Uint8Array } {
  if (data.length < 3) throw new Error(`Lorax reply too short (${data.length} bytes)`);
  return { seq: data[0]! | (data[1]! << 8), status: data[2]!, payload: data.slice(3) };
}

/** READ_SHORT payload: [offset u16][maxLen u16][path]. Ask for at most READ_CHUNK bytes per read. */
export function packReadShort(path: string, maxLen = 240, offset = 0): Uint8Array {
  return concat(new Uint8Array([offset & 0xff, (offset >> 8) & 0xff, maxLen & 0xff, (maxLen >> 8) & 0xff]), enc.encode(path));
}

/** Longer reads are refused (status 122), so files are read in chunks of this size. */
export const READ_CHUNK = 100;
/** Data bytes per WRITE_SHORT when a value is split across several writes. */
export const WRITE_CHUNK = 80;
/** WRITE_SHORT flag: cut the file to offset + length. Without it a shorter value leaves the old tail behind. */
export const WRITE_TRUNCATE = 0x04;

/** WRITE_SHORT payload: [offset u16][flags u8][path][0x00][value] */
export function packWriteShort(path: string, value: Uint8Array, offset = 0, flags = 0): Uint8Array {
  return concat(new Uint8Array([offset & 0xff, (offset >> 8) & 0xff, flags & 0xff]), enc.encode(path), new Uint8Array([0]), value);
}

// ------------------------------------------------------------------- CBOR

/** Values the lamp files use. Non-integer numbers become float64, as the firmware writes them. */
export type CborValue = number | string | boolean | null | Uint8Array | CborValue[] | { [key: string]: CborValue };

function cborHead(major: number, n: number): number[] {
  const m = major << 5;
  if (n < 24) return [m | n];
  if (n < 0x100) return [m | 24, n];
  if (n < 0x10000) return [m | 25, n >> 8, n & 0xff];
  return [m | 26, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** Minimal CBOR encoder: shortest-form ints, float64, text keys in insertion order. */
export function cborEncode(v: CborValue): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  const put = (x: CborValue): void => {
    if (x === null) out.push(0xf6);
    else if (x === true) out.push(0xf5);
    else if (x === false) out.push(0xf4);
    else if (typeof x === 'number') {
      if (Number.isInteger(x) && Math.abs(x) <= 0xffffffff) out.push(...(x >= 0 ? cborHead(0, x) : cborHead(1, -1 - x)));
      else {
        const b = new Uint8Array(8);
        new DataView(b.buffer).setFloat64(0, x);
        out.push(0xfb, ...b);
      }
    } else if (typeof x === 'string') {
      const b = enc.encode(x);
      out.push(...cborHead(3, b.length), ...b);
    } else if (x instanceof Uint8Array) out.push(...cborHead(2, x.length), ...x);
    else if (Array.isArray(x)) {
      out.push(...cborHead(4, x.length));
      x.forEach(put);
    } else {
      const keys = Object.keys(x);
      out.push(...cborHead(5, keys.length));
      for (const k of keys) {
        put(k);
        put(x[k]!);
      }
    }
  };
  put(v);
  return new Uint8Array(out);
}

/** Minimal CBOR decoder for the same subset. Throws on anything else. */
export function cborDecode(b: Uint8Array): CborValue {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 0;
  const need = (n: number) => {
    if (i + n > b.length) throw new Error('CBOR value is cut short');
  };
  const len = (info: number): number => {
    if (info < 24) return info;
    const n = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : 0;
    if (!n) throw new Error(`Unsupported CBOR length ${info}`);
    need(n);
    const v = n === 1 ? b[i]! : n === 2 ? dv.getUint16(i) : dv.getUint32(i);
    i += n;
    return v;
  };
  const get = (): CborValue => {
    need(1);
    const ib = b[i++]!;
    const major = ib >> 5;
    const info = ib & 31;
    switch (major) {
      case 0:
        return len(info);
      case 1:
        return -1 - len(info);
      case 2: {
        const n = len(info);
        need(n);
        return b.slice(i, (i += n));
      }
      case 3: {
        const n = len(info);
        need(n);
        return dec.decode(b.subarray(i, (i += n)));
      }
      case 4:
        return Array.from({ length: len(info) }, get);
      case 5: {
        const o: Record<string, CborValue> = {};
        for (let n = len(info); n > 0; n--) o[String(get())] = get();
        return o;
      }
      default:
        if (ib === 0xf4) return false;
        if (ib === 0xf5) return true;
        if (ib === 0xf6) return null;
        if (ib === 0xfa) return need(4), (i += 4), dv.getFloat32(i - 4);
        if (ib === 0xfb) return need(8), (i += 8), dv.getFloat64(i - 8);
        throw new Error(`Unsupported CBOR byte 0x${ib.toString(16)}`);
    }
  };
  return get();
}

const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/**
 * A steady colour as Peak Pro firmware API 39+ stores it, for /p/app/ltrn/colr and /u/app/hc/N/colr:
 * {"lamp":{"name":"solid","param":{"color":h'RRGGBB'}}}. 35 bytes. Write it with WRITE_TRUNCATE.
 */
export function lampSolid([r, g, b]: readonly [number, number, number]): Uint8Array<ArrayBuffer> {
  return cborEncode({ lamp: { name: 'solid', param: { color: new Uint8Array([clampByte(r), clampByte(g), clampByte(b)]) } } });
}

/** What a lamp file holds, in words the UI can show. */
export type LampInfo =
  | { kind: 'solid'; rgb: [number, number, number] }
  /** An animated mood (pikaled2, migrtn1…), usually made in the Puffco app. */
  | { kind: 'mood'; name: string; fromPuffcoApp: boolean }
  | { kind: 'unknown' };

export function decodeLamp(b: Uint8Array): LampInfo {
  if (b.length === 0) return { kind: 'unknown' };
  if ((b[0]! & 0xe0) !== 0xa0) {
    // Old firmware: [r, g, b, 0, anim, 0, 0, 0].
    return b.length >= 3 ? { kind: 'solid', rgb: [b[0]!, b[1]!, b[2]!] } : { kind: 'unknown' };
  }
  try {
    const v = cborDecode(b) as Record<string, CborValue>;
    const lamp = v.lamp as Record<string, CborValue> | undefined;
    const name = typeof lamp?.name === 'string' ? lamp.name : '';
    const color = (lamp?.param as Record<string, CborValue> | undefined)?.color;
    if (name === 'solid' && color instanceof Uint8Array && color.length >= 3) return { kind: 'solid', rgb: [color[0]!, color[1]!, color[2]!] };
    return name ? { kind: 'mood', name, fromPuffcoApp: 'meta' in v } : { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  }
}

/** Access token = SHA256(masterKey ‖ seed[0:16])[0:16]. */
export async function authToken(seed: Uint8Array): Promise<Uint8Array> {
  if (seed.length < 16) throw new Error('Lorax access seed must be at least 16 bytes');
  const digest = await crypto.subtle.digest('SHA-256', concat(MASTER_KEY, seed.slice(0, 16)));
  return new Uint8Array(digest).slice(0, 16);
}

export const cToF = (c: number): number => (c * 9) / 5 + 32;
export const fToC = (f: number): number => ((f - 32) * 5) / 9;

function view(b: Uint8Array): DataView {
  return new DataView(b.buffer, b.byteOffset, b.byteLength);
}

/** Peak Pro stores temperatures as float32 °C; some firmware uses int32 tenths of °C. Returns °F or null. */
export function decodeTempF(b: Uint8Array): number | null {
  if (b.length < 4) return null;
  const f = view(b).getFloat32(0, true);
  if (Number.isFinite(f) && f >= 5 && f <= 450) return cToF(f);
  const i = view(b).getInt32(0, true);
  if (i >= 50 && i <= 4500) return cToF(i / 10);
  return null;
}

export type TempFormat = 'f32' | 'i10';

export function encodeTempC(c: number, fmt: TempFormat = 'f32'): Uint8Array {
  const b = new Uint8Array(4);
  if (fmt === 'i10') view(b).setInt32(0, Math.round(c * 10), true);
  else view(b).setFloat32(0, c, true);
  return b;
}

/** How this firmware stores a temperature, judged from a value it reported. */
export function tempFormat(b: Uint8Array): TempFormat {
  if (b.length < 4) return 'f32';
  const f = view(b).getFloat32(0, true);
  return Number.isFinite(f) && f >= 5 && f <= 450 ? 'f32' : 'i10';
}

/** Durations are float32 seconds on Peak Pro; older firmware used uint32. */
export type SecondsFormat = 'f32' | 'u32';

export function secondsFormat(b: Uint8Array): SecondsFormat {
  const f = view(b).getFloat32(0, true);
  return Number.isFinite(f) && f >= 0 && f < 1e6 && !(f !== 0 && f < 1e-3) ? 'f32' : 'u32';
}

export function decodeSeconds(b: Uint8Array): number | null {
  if (b.length < 4) return null;
  return secondsFormat(b) === 'f32' ? view(b).getFloat32(0, true) : view(b).getUint32(0, true);
}

/** Encode in the same format the device itself used for that value. */
export function encodeSeconds(s: number, fmt: SecondsFormat = 'f32'): Uint8Array {
  const b = new Uint8Array(4);
  if (fmt === 'f32') view(b).setFloat32(0, s, true);
  else view(b).setUint32(0, Math.max(0, Math.round(s)), true);
  return b;
}

export function decodeBattery(b: Uint8Array): number | null {
  if (b.length === 0) return null;
  if (b.length < 4) return Math.min(100, b[0]!);
  const u = view(b).getUint32(0, true);
  if (u <= 100) return u;
  const f = view(b).getFloat32(0, true);
  if (Number.isFinite(f) && f >= 0 && f <= 100) return Math.round(f);
  return null;
}

export function decodeCount(b: Uint8Array): number | null {
  if (b.length >= 4) {
    const f = view(b).getFloat32(0, true);
    if (Number.isInteger(f) && f >= 1 && f < 1e6) return f;
    return view(b).getUint32(0, true);
  }
  if (b.length === 2) return view(b).getUint16(0, true);
  if (b.length === 1) return b[0]!;
  return null;
}

export function decodeString(b: Uint8Array): string {
  const end = b.indexOf(0);
  return dec.decode(end === -1 ? b : b.subarray(0, end)).trim();
}

export function encodeString(s: string): Uint8Array {
  return enc.encode(s);
}

/** Old firmware's lantern colour: [r][g][b][0][anim][0][0][0]. Never write this to API 39+ firmware. */
export function packLanternColor(r: number, g: number, b: number, anim: number): Uint8Array {
  return new Uint8Array([clampByte(r), clampByte(g), clampByte(b), 0, anim & 0xff, 0, 0, 0]);
}

/** Seconds the lantern runs per start; the Puffco app uses two hours. Re-sent periodically. */
export const LANTERN_TIME_S = 7200;

export function encodeFloat32(v: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setFloat32(0, v, true);
  return b;
}


/** Chamber byte read from PATH.chamberType on Peak Pro (puff-studio mapping). */
export type ChamberKind = 'NONE' | 'STANDARD' | '3D' | '3DXL';
export function decodeChamber(b: Uint8Array): ChamberKind | null {
  if (b.length === 0) return null;
  switch (b[0]) {
    case 1:
      return 'STANDARD';
    case 2:
      return '3DXL';
    case 3:
      return '3D';
    case 0:
      return 'NONE';
    default:
      return null;
  }
}
