import {
  authToken,
  decodeBattery,
  decodeChamber,
  decodeCount,
  decodeSeconds,
  decodeString,
  decodeTempF,
  DeviceState,
  encodeSeconds,
  encodeString,
  encodeTempC,
  fToC,
  encodeFloat32,
  decodeLamp,
  lampSolid,
  LANTERN_TIME_S,
  LanternAnim,
  READ_CHUNK,
  WRITE_CHUNK,
  WRITE_TRUNCATE,
  type LampInfo,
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
  secondsFormat,
  tempFormat,
  unpackReply,
  type SecondsFormat,
  type TempFormat,
} from '../lib/lorax';
import { modelFromCode, parseModelCode } from '../lib/colorways';
import { ocvFromSoc } from '../lib/battery';
import { clamp, LIMITS } from './types';
import type { DeviceProfile, DriverHandlers, LightFrame, LightMode, PuffcoDriver, Rgb, SessionPhase, Telemetry } from './types';

export type { PuffcoDriver } from './types';

const REPLY_TIMEOUT_MS = 3000;
/** Re-arm the lantern well before its two-hour run time ends. */
const LANTERN_REFRESH_MS = 30 * 60_000;
const POLL_IDLE_MS = 300;
const POLL_HEATING_MS = 120;
const SLOW_POLL_MS = 5000;
/** After a stop command, ignore stale "heating" state reads for this long. */
const STOP_GUARD_MS = 2000;

export function isBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator && !!navigator.bluetooth;
}

/**
 * The Bluetooth driver. Agent tooling (the run-peak-desktop skill) can hand in a stand-in
 * through `window.__GREYWIRE_TEST_DRIVER__` to drive the UI without a Peak; the app ships none.
 */
export function createDriver(): PuffcoDriver {
  const test = (globalThis as { __GREYWIRE_TEST_DRIVER__?: () => PuffcoDriver }).__GREYWIRE_TEST_DRIVER__;
  return test ? test() : new BlePuffcoDriver();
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
  private liveFormat: TempFormat | null = null;
  private lightBusy = false;
  private lanternOn = false;
  private lanternStartedAt = 0;
  private lastMaster = -1;
  private needResponse = false;
  private lightErrors = 0;
  private lastFrameKey = '';
  /** 'cbor' on firmware API 39+, where every light is a CBOR lamp; 'raw' for the old 8-byte colour. */
  private lightFormat: 'cbor' | 'raw' = 'cbor';
  /** The user's own zone brightness, put back when the app hands the lights back. */
  private savedBrightness: Uint8Array | null = null;

  private t: Telemetry = {
    deviceName: 'Peak Pro',
    firmware: null,
    serial: null,
    model: null,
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
    const handlers = this.handlers!;
    this.device = device;
    this.lanternOn = false; // a fresh link: arm the lantern again on the first light frame
    this.lastFrameKey = '';
    this.lastMaster = -1;
    this.savedBrightness = null;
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
    this.t.firmware = await this.readInfo(server, 'firmware_revision_string');
    // The model code names the exact Peak Pro, colourway included.
    const gattModel = await this.readInfo(server, 'model_number_string');
    const code = parseModelCode(await this.read(PATH.modelCode).catch(() => null)) ?? parseModelCode(gattModel);
    this.t.model = modelFromCode(code)?.name ?? gattModel;
    this.t.serial = decodeString(await this.read(PATH.serial)) || null;
    this.lightFormat = await this.detectLightFormat();
    this.t.profileLamps = await this.readProfileLamps();

    await this.pollFast();
    await this.pollSlow();
    handlers.onTelemetry(this.snapshot());
    this.polling = true;
    void this.pollLoop();
  }

  async disconnect(): Promise<void> {
    this.polling = false;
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
    this.t.profiles[p.slot] = { slot: p.slot, name, tempF, durationS };
    this.emit();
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

  async setLight(mode: LightMode, rgb: Rgb): Promise<void> {
    try {
      if (mode === 'stealth') {
        await this.write(PATH.lanternCmd, new Uint8Array([0]));
        await this.write(PATH.stealth, new Uint8Array([1]));
        this.lanternOn = false;
        this.lightOk('Stealth: lights off');
      } else {
        // Pulse and disco are animated by the app (streamLight); this shows their colour at once.
        await this.ensureLantern(true);
        await this.writeLantern(rgb);
        this.lightOk(`Device mode: ${mode}`);
      }
    } catch (e) {
      this.lightFailed(e);
      throw e;
    }
    this.t.stealth = mode === 'stealth';
    this.lastFrameKey = '';
    this.emit();
  }

  async setProfileLight(slot: number, rgb: Rgb): Promise<void> {
    try {
      // Never the 8-byte colour on new firmware: it overwrites the head of the CBOR and the Peak ignores it.
      if (this.lightFormat === 'cbor') await this.writeFile(PATH.profileColor(slot), lampSolid(rgb));
      else await this.write(PATH.profileColor(slot), packLanternColor(rgb[0], rgb[1], rgb[2], LanternAnim.STATIC));
      const lamps = this.t.profileLamps ?? [];
      lamps[slot] = decodeLamp(await this.readFile(PATH.profileColor(slot)));
      this.t.profileLamps = lamps;
      this.lightOk(`Profile ${slot + 1} colour saved on the Peak`);
      this.emit();
    } catch (e) {
      this.lightFailed(e);
      throw e;
    }
  }

  /** Lantern off, so the Peak shows its own idle lights again, and the user's brightness put back. */
  async releaseLights(): Promise<void> {
    if (!this.cmdChar) return;
    this.lanternOn = false;
    this.lastFrameKey = '';
    await this.write(PATH.lanternCmd, new Uint8Array([0])).catch(() => undefined);
    if (this.savedBrightness) {
      await this.write(PATH.ledBrightness, this.savedBrightness).catch(() => undefined);
      this.lastMaster = -1;
    }
  }

  async setLiveTarget(tempF: number): Promise<void> {
    if (!this.liveFormat) {
      // Read the session's own setpoint once to learn how this firmware stores it.
      const cur = await this.read(PATH.liveTarget);
      this.liveFormat = tempFormat(cur);
    }
    const f = clamp(tempF, LIMITS.liveMinF, LIMITS.tempMaxF);
    await this.write(PATH.liveTarget, encodeTempC(fToC(f), this.liveFormat));
    this.t.targetF = f;
    this.emit();
  }

  async streamLight(frame: LightFrame): Promise<void> {
    if (this.lightBusy) return; // drop: never queue animation frames behind telemetry
    // Quantize so tiny flickers don't cost a Bluetooth round trip.
    const rgb = frame.rgb.map((v) => clamp(Math.round(v / 4) * 4, 0, 255)) as unknown as Rgb;
    const master = Math.round(clamp(frame.master ?? 1, 0.02, 1) * 255);
    const key = rgb.join(',');
    const fresh = Date.now() - this.lanternStartedAt < LANTERN_REFRESH_MS;
    if (key === this.lastFrameKey && master === this.lastMaster && this.lanternOn && fresh) return;
    this.lightBusy = true;
    try {
      // puff-studio's order: lantern on, run time, then colour.
      await this.ensureLantern(false);
      if (master !== this.lastMaster) await this.setLanternBrightness(master);
      await this.writeLantern(rgb);
      this.lastFrameKey = key;
      this.lightOk(`rgb(${rgb.join(', ')})`);
    } catch (e) {
      this.lightFailed(e);
    } finally {
      this.lightBusy = false;
    }
  }

  /** Lantern brightness for all four zones; some firmware only takes one byte (puff-studio). */
  private async setLanternBrightness(v: number): Promise<void> {
    if (!this.savedBrightness) {
      const cur = await this.read(PATH.ledBrightness).catch(() => new Uint8Array(0));
      this.savedBrightness = cur.length > 0 ? cur : new Uint8Array([255, 255, 255, 255]);
    }
    this.lastMaster = v;
    try {
      await this.write(PATH.ledBrightness, new Uint8Array([v, v, v, v]));
    } catch {
      await this.write(PATH.ledBrightness, new Uint8Array([v, 0, 0, 0])).catch(() => undefined);
    }
  }

  /**
   * Switch the lantern on the way puff-studio does: leave stealth, start the lantern, then give it
   * a two-hour run time. Re-armed periodically so a long music session never times out.
   */
  private async ensureLantern(force: boolean): Promise<void> {
    if (!force && this.lanternOn && Date.now() - this.lanternStartedAt < LANTERN_REFRESH_MS) return;
    if (this.t.stealth !== false) {
      await this.write(PATH.stealth, new Uint8Array([0])).catch(() => undefined);
      this.t.stealth = false;
    }
    await this.write(PATH.lanternCmd, new Uint8Array([1]));
    await this.write(PATH.lanternTime, encodeFloat32(LANTERN_TIME_S)).catch(() => undefined);
    this.lanternOn = true;
    this.lanternStartedAt = Date.now();
  }

  /** One steady lantern colour, in this firmware's format. */
  private async writeLantern([r, g, b]: Rgb): Promise<void> {
    if (this.lightFormat === 'cbor') await this.writeFile(PATH.lanternColor, lampSolid([r, g, b]));
    else await this.write(PATH.lanternColor, packLanternColor(r, g, b, LanternAnim.STATIC));
  }

  /**
   * Firmware API 39+ keeps every light as CBOR. Judge from the API level, else from the lantern
   * file itself: a CBOR map starts with 0xa0–0xbf, the old colour is 8 raw bytes.
   */
  private async detectLightFormat(): Promise<'cbor' | 'raw'> {
    const api = await this.read(PATH.fwApi).catch(() => new Uint8Array(0));
    if (api.length >= 1) return api[0]! + ((api[1] ?? 0) << 8) >= 39 ? 'cbor' : 'raw';
    const head = await this.read(PATH.lanternColor).catch(() => new Uint8Array(0));
    if (head.length === 8 && (head[0]! & 0xe0) !== 0xa0) return 'raw';
    return 'cbor';
  }

  private async readProfileLamps(): Promise<LampInfo[]> {
    const out: LampInfo[] = [];
    for (let slot = 0; slot < 4; slot++) out.push(decodeLamp(await this.readFile(PATH.profileColor(slot)).catch(() => new Uint8Array(0))));
    return out;
  }

  private lightOk(detail: string): void {
    this.lightErrors = 0;
    this.handlers?.onLightStatus?.({ ok: true, detail, at: Date.now() });
  }

  private lightFailed(e: unknown): void {
    this.lightErrors++;
    this.lanternOn = false; // re-arm on the next frame
    this.handlers?.onLightStatus?.({ ok: false, detail: e instanceof Error ? e.message : String(e), at: Date.now() });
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

  /** Read a whole file in chunks; reads longer than ~128 bytes are refused. Capped at 4 KB. */
  private async readFile(path: string): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let total = 0;
    while (total < 4096) {
      const r = await this.send(OP.READ_SHORT, packReadShort(path, READ_CHUNK, total));
      if (r.status !== 0) break;
      parts.push(r.payload);
      total += r.payload.length;
      if (r.payload.length < READ_CHUNK) break;
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const p of parts) (out.set(p, o), (o += p.length));
    return out;
  }

  /** Read a Device Information string; null when the firmware does not expose it. */
  private async readInfo(server: BluetoothRemoteGATTServer, char: BluetoothCharacteristicUUID): Promise<string | null> {
    try {
      const info = await server.getPrimaryService('device_information');
      const c = await info.getCharacteristic(char);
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

  /** Whether to retry when the link drops; set by the store from Settings. */
  autoReconnect = true;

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

  /** Re-attach to the same device (no picker) with backoff: 1, 2, 4, 8, 16 s. */
  private async reconnect(device: BluetoothDevice): Promise<void> {
    for (let attempt = 0; attempt < 5 && this.handlers; attempt++) {
      this.handlers.onStage('CONNECTING');
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      if (!this.handlers) return; // the user disconnected meanwhile
      try {
        await this.attach(device);
        return;
      } catch {
        this.teardown();
      }
    }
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
