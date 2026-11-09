import {
  authToken,
  decodeBattery,
  decodeChamber,
  decodeLamp,
  decodeLampColor,
  encodeFloat32,
  encodeLampColor,
  decodeCount,
  decodeSeconds,
  decodeString,
  decodeTempF,
  DeviceState,
  encodeSeconds,
  encodeString,
  encodeTempC,
  fToC,
  LANTERN_DISCO,
  LANTERN_TIME_S,
  lampSolid,
  LanternAnim,
  LEGACY_SERVICE,
  LORAX_CHAR_CMD,
  LORAX_CHAR_REPLY,
  LORAX_CHAR_VERSION,
  LORAX_SERVICE,
  MODE,
  OP,
  packCommand,
  packLanternColor,
  packReadShort,
  packWriteShort,
  PATH,
  READ_CHUNK,
  secondsFormat,
  unpackReply,
  WRITE_CHUNK,
  WRITE_TRUNCATE,
  type LampInfo,
  type SecondsFormat,
} from '../lib/lorax';
import { MockPuffcoDriver, ocvFromSoc } from './mockPuffco';
import { clamp, LIMITS } from './types';
import type { DeviceProfile, DriverHandlers, LightMode, PuffcoDriver, Rgb, SessionPhase, Telemetry } from './types';

export type { PuffcoDriver } from './types';

const REPLY_TIMEOUT_MS = 3000;
const POLL_IDLE_MS = 300;
const POLL_HEATING_MS = 120;
const SLOW_POLL_MS = 5000;
/** After a stop command, ignore stale "heating" state reads for this long. */
const STOP_GUARD_MS = 2000;
/** Re-attach attempts after an unexpected drop, with exponential backoff. */
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 16000] as const;

export function isBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator && !!navigator.bluetooth;
}

export function createDriver(kind: 'ble' | 'mock'): PuffcoDriver {
  return kind === 'ble' ? new BlePuffcoDriver() : new MockPuffcoDriver();
}

/** Factory profile color (live-observed on slot 0): blue. Used only when a slot has no valid CBOR on device. */
export const DEFAULT_PROFILE_COLOR: Rgb = [0, 0, 255] as const;

/**
 * True only when a slot's colr file is missing/empty. Unfamiliar non-empty data is left
 * alone: the Puffco app stores metadata-bearing lamp maps and future firmware may add shapes.
 */
export function needsLampColorInstall(bytes: Uint8Array): boolean {
  return bytes.length === 0;
}

function phaseFromState(b: number): SessionPhase {
  switch (b) {
    case DeviceState.HEAT_PREHEAT:
      return 'PREHEAT';
    case DeviceState.HEAT_ACTIVE:
    case DeviceState.READY:
      return 'ACTIVE';
    case DeviceState.HEAT_FADE:
      return 'FADE';
    default:
      return 'IDLE';
  }
}

interface Pending {
  resolve: (r: { status: number; payload: Uint8Array }) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** A whole-file read: empty bytes only when the device answered successfully with no data. */
type FileRead = { ok: true; bytes: Uint8Array } | { ok: false; bytes: Uint8Array; reason: string };

/**
 * Peak Pro over Web Bluetooth using the Lorax VFS protocol.
 * In Electron the device chooser is handled by the main process.
 */
export class BlePuffcoDriver implements PuffcoDriver {
  readonly kind = 'ble' as const;

  private device: BluetoothDevice | null = null;
  private cmdChar: BluetoothRemoteGATTCharacteristic | null = null;
  private replyChar: BluetoothRemoteGATTCharacteristic | null = null;
  private handlers: DriverHandlers | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private queue: Promise<unknown> = Promise.resolve();
  private polling = false;
  private lastSlowPoll = 0;
  private stopGuardUntil = 0;
  private timeFormat: SecondsFormat = 'f32';
  private boostApplied: { deltaF: number; deltaS: number } | null = null;
  /** 'cbor' on firmware API 39+, where every light is a CBOR lamp; 'raw' for the old 8-byte colour. */
  private lightFormat: 'cbor' | 'raw' = 'cbor';
  /** Some macOS Bluetooth stacks reject write-without-response; keep using the response write after that. */
  private needResponse = false;
  private reconnectDelaysMs: readonly number[] = RECONNECT_DELAYS_MS;
  /** Stop pressed while the link is down (reconnect backoff): send it once re-attached. */
  private pendingStop = false;
  /** True while the automatic reconnect loop is running. */
  private reconnecting = false;
  /** Whether to retry when the link drops. An explicit disconnect() never reconnects. */
  autoReconnect = true;

  private t: Telemetry = {
    deviceName: 'Peak Pro',
    firmware: null,
    phase: 'IDLE',
    tempF: null,
    targetF: null,
    timeRemainingS: null,
    totalTimeS: null,
    batteryPct: null,
    charging: null,
    dabs: null,
    chamber: null,
    resistanceOhm: null,
    powerW: null,
    dutyPct: null,
    voltageV: null,
    voltageIsEstimate: true,
    rssi: null,
    activeSlot: 0,
    profiles: [0, 1, 2, 3].map((slot) => ({ slot, name: `Profile ${slot + 1}`, tempF: 500, durationS: 45 })),
    stealth: null,
  };

  async connect(handlers: DriverHandlers): Promise<void> {
    if (!isBluetoothAvailable()) throw new Error('Bluetooth is not available in this window.');
    this.handlers = handlers;

    handlers.onStage('SCANNING');
    const device = await navigator.bluetooth.requestDevice({
      filters: [
        { namePrefix: 'Peak' },
        { namePrefix: 'PEAK' },
        { namePrefix: 'Puffco' },
        { namePrefix: 'PUFFCO' },
        { services: [LORAX_SERVICE] },
      ],
      optionalServices: [LORAX_SERVICE, LEGACY_SERVICE, 'device_information'],
    });
    await this.attach(device);
  }

  /** Connect GATT, authenticate and start polling. Used for the first connect and for reconnects. */
  private async attach(device: BluetoothDevice): Promise<void> {
    const handlers = this.handlers;
    if (!handlers) throw new Error('No connection handler.');

    this.device = device;
    device.addEventListener('gattserverdisconnected', this.onGattDisconnected);

    handlers.onStage('CONNECTING');
    const server = await device.gatt!.connect();
    const svc = await server.getPrimaryService(LORAX_SERVICE);
    this.cmdChar = await svc.getCharacteristic(LORAX_CHAR_CMD);
    this.replyChar = await svc.getCharacteristic(LORAX_CHAR_REPLY);
    this.replyChar.addEventListener('characteristicvaluechanged', this.onReply);
    await this.replyChar.startNotifications();
    await svc
      .getCharacteristic(LORAX_CHAR_VERSION)
      .then((c) => c.readValue())
      .catch(() => undefined);

    await this.authenticate();
    this.t.deviceName = device.name ?? 'Peak Pro';
    this.t.firmware = await this.readFirmware(server);
    this.lightFormat = await this.detectLightFormat();

    await this.pollFast();
    await this.pollSlow();
    // LABS auto-install: ensure every profile slot carries valid lamp CBOR.
    // Non-fatal — a missing colr path must never break the connection.
    try {
      this.t.labsColorInstalled = await this.autoInstallProfileColors();
    } catch {
      this.t.labsColorInstalled = false;
    }
    handlers.onTelemetry(this.snapshot());
    this.polling = true;
    void this.pollLoop();
  }

  async disconnect(): Promise<void> {
    this.polling = false;
    this.pendingStop = false;
    this.reconnecting = false;
    const device = this.device;
    this.teardown();
    if (device?.gatt?.connected) device.gatt.disconnect();
    this.handlers?.onDisconnect(null);
    this.handlers = null;
  }

  async writeProfile(p: DeviceProfile): Promise<void> {
    const tempF = clamp(Math.round(p.tempF), LIMITS.tempMinF, LIMITS.tempMaxF);
    const durationS = clamp(Math.round(p.durationS), LIMITS.durationMinS, LIMITS.durationMaxS);
    const name = p.name.trim().slice(0, 16);
    await this.write(PATH.profileName(p.slot), encodeString(name));
    await this.write(PATH.profileTemp(p.slot), encodeTempC(fToC(tempF)));
    await this.write(PATH.profileTime(p.slot), encodeSeconds(durationS, this.timeFormat));
    const color = p.color;
    let savedColor = this.t.profiles[p.slot]?.color ?? null;
    // Only an explicit solid colour is written. A mood/unknown device lamp (null or absent)
    // must survive the heat push: writing the factory default would truncate it.
    if (color) {
      // Colour is cosmetic: a rejected colr write must never stop Heat from starting.
      try {
        await this.writeProfileColor(p.slot, color);
        savedColor = color;
      } catch (e) {
        // Keep the previous colour; the temperature/time writes above still took effect.
        console.warn('puffcoService: profile colour sync failed; heat will continue', {
          slot: p.slot,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    this.t.profiles[p.slot] = { slot: p.slot, name, tempF, durationS, color: savedColor };
    this.emit();
  }

  /**
   * LABS auto-install (idempotent, run on every connect): for slots 0..3, read
   * /u/app/hc/{slot}/colr. Only a missing/empty file is filled with the factory colour;
   * valid lamp maps (including ones the Puffco app extended with "meta") are preserved.
   * Returns true when all four slots hold lamp data.
   */
  async autoInstallProfileColors(): Promise<boolean> {
    const lamps: LampInfo[] = [];
    for (let slot = 0; slot < 4; slot++) {
      const read = await this.readFile(PATH.profileColor(slot));
      if (!read.ok) {
        // A failed read is not a missing file: preserve whatever the device holds.
        console.warn('puffcoService: profile colour read failed; leaving device state unchanged', {
          slot,
          reason: read.reason,
        });
        lamps.push({ kind: 'unknown' });
        continue;
      }
      let bytes = read.bytes;
      if (needsLampColorInstall(bytes)) {
        const [r, g, b] = DEFAULT_PROFILE_COLOR;
        await this.writeFile(PATH.profileColor(slot), encodeLampColor(r, g, b));
        bytes = encodeLampColor(r, g, b);
      }
      const lamp = decodeLamp(bytes);
      lamps.push(lamp);
      if (lamp.kind === 'solid') this.t.profiles[slot] = { ...this.t.profiles[slot]!, color: lamp.rgb };
      else if (lamp.kind === 'mood') this.t.profiles[slot] = { ...this.t.profiles[slot]!, color: null };
    }
    return lamps.every((lamp) => lamp.kind !== 'unknown');
  }

  async selectProfile(slot: number): Promise<void> {
    await this.write(PATH.activeProfile, new Uint8Array([clamp(slot, 0, 3)]));
    this.t.activeSlot = slot;
    this.t.targetF = this.t.profiles[slot]?.tempF ?? this.t.targetF;
    this.emit();
  }

  async startSession(): Promise<void> {
    this.stopGuardUntil = 0;
    await this.write(PATH.modeControl, new Uint8Array([MODE.START]));
    this.t.phase = 'PREHEAT';
    this.emit();
  }

  async stopSession(): Promise<void> {
    if (!this.cmdChar && this.reconnecting) {
      // The link is down and reconnect() is backing off. Hold Stop instead of losing it.
      this.pendingStop = true;
      return;
    }
    this.stopGuardUntil = Date.now() + STOP_GUARD_MS;
    await this.write(PATH.modeControl, new Uint8Array([MODE.STOP]));
    this.t.phase = 'IDLE';
    this.t.timeRemainingS = null;
    this.emit();
  }

  /** The device boosts by its stored boost settings, so write those first (once per value). */
  async boost(deltaF: number, deltaS: number): Promise<void> {
    if (this.boostApplied?.deltaF !== deltaF || this.boostApplied.deltaS !== deltaS) {
      const timeBytes = await this.read(PATH.boostTime);
      const fmt = timeBytes.length >= 4 ? secondsFormat(timeBytes) : this.timeFormat;
      await this.write(PATH.boostTemp, encodeTempC((deltaF * 5) / 9)); // a delta: no −32 offset
      await this.write(PATH.boostTime, encodeSeconds(deltaS, fmt));
      this.boostApplied = { deltaF, deltaS };
    }
    await this.write(PATH.modeControl, new Uint8Array([MODE.BOOST]));
  }

  async setLight(mode: LightMode, [r, g, b]: Rgb): Promise<void> {
    if (mode === 'stealth') {
      await this.write(PATH.lanternCmd, new Uint8Array([0]));
      await this.write(PATH.stealth, new Uint8Array([1]));
    } else {
      await this.write(PATH.stealth, new Uint8Array([0]));
      await this.write(PATH.lanternCmd, new Uint8Array([1]));
      await this.write(PATH.lanternTime, encodeFloat32(LANTERN_TIME_S)).catch(() => undefined);
      if (this.lightFormat === 'cbor') {
        // Pulse/disco are app-animated on new firmware; only a steady colour is known here.
        await this.writeFile(PATH.lanternColor, lampSolid([r, g, b]));
      } else {
        const payload =
          mode === 'disco'
            ? LANTERN_DISCO
            : packLanternColor(r, g, b, mode === 'pulse' ? LanternAnim.BREATHING : LanternAnim.STATIC);
        await this.write(PATH.lanternColor, payload);
      }
    }
    this.t.stealth = mode === 'stealth';
    this.emit();
  }

  /** One profile colour in this firmware's format: truncating CBOR lamp on API 39+, raw bytes before. */
  private async writeProfileColor(slot: number, [r, g, b]: Rgb): Promise<void> {
    if (this.lightFormat === 'cbor') await this.writeFile(PATH.profileColor(slot), encodeLampColor(r, g, b));
    else await this.write(PATH.profileColor(slot), packLanternColor(r, g, b, LanternAnim.STATIC));
  }

  /**
   * Firmware API 39+ keeps every light as CBOR. Judge from the API level, else from the lantern
   * file itself: a CBOR map starts with 0xa0–0xbf, the old colour is 8 raw bytes.
   */
  private async detectLightFormat(): Promise<'cbor' | 'raw'> {
    const api = await this.read(PATH.fwApi).catch(() => new Uint8Array(0));
    if (api.length >= 1) return (api[0]! + ((api[1] ?? 0) << 8)) >= 39 ? 'cbor' : 'raw';
    const head = await this.read(PATH.lanternColor).catch(() => new Uint8Array(0));
    if (head.length === 8 && (head[0]! & 0xe0) !== 0xa0) return 'raw';
    return 'cbor';
  }

  // ---------------------------------------------------------------- protocol

  private async authenticate(): Promise<void> {
    const seed = await this.send(OP.GET_ACCESS_SEED);
    if (seed.status !== 0 || seed.payload.length < 16) {
      throw new Error(`Device refused the access handshake (seed status ${seed.status}).`);
    }
    const unlock = await this.send(OP.UNLOCK_ACCESS, await authToken(seed.payload));
    if (unlock.status !== 0) throw new Error(`Device refused the access token (status ${unlock.status}).`);
  }

  /** Serialised: Web Bluetooth rejects overlapping GATT operations. */
  private send(opcode: number, payload?: Uint8Array): Promise<{ status: number; payload: Uint8Array }> {
    const run = () =>
      new Promise<{ status: number; payload: Uint8Array }>((resolve, reject) => {
        const char = this.cmdChar;
        if (!char) return reject(new Error('Device is not connected.'));
        this.seq = (this.seq + 1) & 0xffff || 1;
        const seq = this.seq;
        const timer = setTimeout(() => {
          this.pending.delete(seq);
          reject(new Error(`Device did not answer command 0x${opcode.toString(16)}.`));
        }, REPLY_TIMEOUT_MS);
        this.pending.set(seq, { resolve, reject, timer });
        const frame = packCommand(seq, opcode, payload);
        // Some macOS Bluetooth stacks refuse write-without-response; fall back like puff-studio.
        const write = this.needResponse
          ? char.writeValueWithResponse(frame)
          : char.writeValueWithoutResponse(frame).catch((e: unknown) => {
              if (e instanceof DOMException && e.name === 'NotSupportedError') {
                this.needResponse = true;
                return char.writeValueWithResponse(frame);
              }
              throw e;
            });
        write.catch((e: unknown) => {
          clearTimeout(timer);
          this.pending.delete(seq);
          reject(e instanceof Error ? e : new Error(String(e)));
        });
      });
    const task = this.queue.then(run, run);
    this.queue = task.catch(() => undefined);
    return task;
  }

  private onReply = (ev: Event): void => {
    const dv = (ev.target as BluetoothRemoteGATTCharacteristic).value;
    if (!dv) return;
    try {
      const r = unpackReply(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
      const p = this.pending.get(r.seq);
      if (!p) return;
      clearTimeout(p.timer);
      this.pending.delete(r.seq);
      p.resolve({ status: r.status, payload: r.payload });
    } catch {
      // Malformed notification: nothing is waiting on it.
    }
  };

  /** Returns empty bytes when the path is missing on this firmware. */
  private async read(path: string): Promise<Uint8Array> {
    const r = await this.send(OP.READ_SHORT, packReadShort(path));
    return r.status === 0 ? r.payload : new Uint8Array(0);
  }

  private async write(path: string, value: Uint8Array, offset = 0, flags = 0): Promise<void> {
    const r = await this.send(OP.WRITE_SHORT, packWriteShort(path, value, offset, flags));
    if (r.status !== 0) throw new Error(`Device rejected the write to ${path} (status ${r.status}).`);
  }

  /** Replace a whole file: chunks at rising offsets, the last one truncating the old tail. */
  private async writeFile(path: string, data: Uint8Array): Promise<void> {
    for (let off = 0; off < data.length || off === 0; off += WRITE_CHUNK) {
      const last = off + WRITE_CHUNK >= data.length;
      await this.write(path, data.subarray(off, off + WRITE_CHUNK), off, last ? WRITE_TRUNCATE : 0);
      if (last) break;
    }
  }

  /**
   * Read a whole file in chunks; reads longer than ~128 bytes are refused. Capped at 4 KB.
   * A failed/refused read is reported, never flattened into an empty file: "empty" is a
   * successful read that returned no bytes, and only that may trigger a default write.
   */
  private async readFile(path: string): Promise<FileRead> {
    const parts: Uint8Array[] = [];
    let total = 0;
    while (total < 4096) {
      let r: { status: number; payload: Uint8Array };
      try {
        r = await this.send(OP.READ_SHORT, packReadShort(path, READ_CHUNK, total));
      } catch (e) {
        return { ok: false, bytes: new Uint8Array(0), reason: e instanceof Error ? e.message : String(e) };
      }
      if (r.status !== 0) {
        return { ok: false, bytes: new Uint8Array(0), reason: `Device refused the read of ${path} (status ${r.status}).` };
      }
      parts.push(r.payload);
      total += r.payload.length;
      if (r.payload.length < READ_CHUNK) break;
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return { ok: true, bytes: out };
  }

  private async readFirmware(server: BluetoothRemoteGATTServer): Promise<string | null> {
    try {
      const info = await server.getPrimaryService('device_information');
      const c = await info.getCharacteristic('firmware_revision_string');
      const v = await c.readValue();
      return decodeString(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) || null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------- polling

  private async pollLoop(): Promise<void> {
    while (this.polling) {
      try {
        await this.pollFast();
        if (Date.now() - this.lastSlowPoll > SLOW_POLL_MS) await this.pollSlow();
        this.emit();
      } catch {
        // A missed poll is not fatal; a dropped link arrives as gattserverdisconnected.
      }
      await new Promise((r) => setTimeout(r, this.t.phase === 'IDLE' ? POLL_IDLE_MS : POLL_HEATING_MS));
    }
  }

  private async pollFast(): Promise<void> {
    const st = await this.read(PATH.stateId);
    if (st.length > 0) {
      const phase = phaseFromState(st[0]!);
      if (phase === 'IDLE' || Date.now() >= this.stopGuardUntil) this.t.phase = phase;
    }
    const temp = decodeTempF(await this.read(PATH.chamberTemp));
    if (temp !== null) this.t.tempF = temp;
    const target = decodeTempF(await this.read(PATH.targetTemp));
    if (target !== null) this.t.targetF = target;

    if (this.t.phase === 'IDLE') {
      this.t.timeRemainingS = null;
      this.t.totalTimeS = null;
      return;
    }
    let elapsed = decodeSeconds(await this.read(PATH.elapsed));
    let total = decodeSeconds(await this.read(PATH.total));
    if (elapsed !== null && total !== null) {
      if (total > 300) {
        // Some firmware reports milliseconds.
        total /= 1000;
        elapsed /= 1000;
      }
      this.t.totalTimeS = total;
      this.t.timeRemainingS = Math.max(0, total - elapsed);
    }
  }

  private async pollSlow(): Promise<void> {
    this.lastSlowPoll = Date.now();
    const name = decodeString(await this.read(PATH.deviceName));
    if (name) this.t.deviceName = name;

    const soc = decodeBattery(await this.read(PATH.batterySoc));
    if (soc !== null) {
      this.t.batteryPct = soc;
      this.t.voltageV = ocvFromSoc(soc);
    }
    const chg = await this.read(PATH.chargeStat);
    if (chg.length > 0) this.t.charging = chg[0]! <= 1;

    const chamber = decodeChamber(await this.read(PATH.chamberType));
    if (chamber) this.t.chamber = chamber;

    const dabs = decodeCount(await this.read(PATH.dabs));
    if (dabs !== null) this.t.dabs = dabs;

    const stealth = await this.read(PATH.stealth);
    if (stealth.length > 0) this.t.stealth = stealth[0] === 1;

    const active = await this.read(PATH.activeProfile);
    if (active.length > 0) this.t.activeSlot = clamp(active[0]!, 0, 3);

    for (let slot = 0; slot < 4; slot++) {
      const prof = this.t.profiles[slot]!;
      const n = decodeString(await this.read(PATH.profileName(slot)));
      const tf = decodeTempF(await this.read(PATH.profileTemp(slot)));
      const timeBytes = await this.read(PATH.profileTime(slot));
      const s = decodeSeconds(timeBytes);
      if (n) prof.name = n;
      if (tf !== null) prof.tempF = Math.round(tf);
      const col = decodeLampColor(await this.read(PATH.profileColor(slot)));
      if (col) prof.color = [col.r, col.g, col.b];
      if (s !== null && s > 0) {
        prof.durationS = Math.round(s);
        this.timeFormat = secondsFormat(timeBytes);
      }
    }
    if (this.t.phase === 'IDLE') this.t.targetF = this.t.profiles[this.t.activeSlot]?.tempF ?? this.t.targetF;
  }

  // ---------------------------------------------------------------- lifecycle

  private snapshot(): Telemetry {
    return { ...this.t, profiles: this.t.profiles.map((p) => ({ ...p })) };
  }

  private emit(): void {
    this.handlers?.onTelemetry(this.snapshot());
  }

  private onGattDisconnected = (): void => {
    if (!this.polling) return; // our own disconnect()
    this.polling = false;
    const device = this.device;
    this.teardown();
    if (this.autoReconnect && device) void this.reconnect(device);
    else this.dropped();
  };

  private dropped(): void {
    this.handlers?.onDisconnect('The Peak Pro dropped the Bluetooth connection.');
    this.handlers = null;
  }

  /** Re-attach to the same device (no picker) with bounded exponential backoff. */
  private async reconnect(device: BluetoothDevice): Promise<void> {
    this.reconnecting = true;
    try {
      await this.reconnectLoop(device);
    } finally {
      this.reconnecting = false;
    }
  }

  private async reconnectLoop(device: BluetoothDevice): Promise<void> {
    for (let attempt = 0; attempt < this.reconnectDelaysMs.length && this.handlers; attempt++) {
      this.handlers.onStage('CONNECTING');
      await new Promise((r) => setTimeout(r, this.reconnectDelaysMs[attempt] ?? 0));
      if (!this.handlers) return; // the user disconnected meanwhile
      try {
        await this.attach(device);
      } catch {
        this.teardown();
        continue;
      }
      if (this.pendingStop) {
        this.pendingStop = false;
        try {
          await this.stopSession();
        } catch {
          this.teardown();
          continue;
        }
      }
      return;
    }
    // Never pretend a held Stop was delivered if the link never came back.
    this.pendingStop = false;
    this.dropped();
  }

  private teardown(): void {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error('Disconnected.'));
    }
    this.pending.clear();
    this.replyChar?.removeEventListener('characteristicvaluechanged', this.onReply);
    this.device?.removeEventListener('gattserverdisconnected', this.onGattDisconnected);
    this.cmdChar = null;
    this.replyChar = null;
    this.device = null;
  }
}
