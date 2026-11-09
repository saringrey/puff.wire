import type { ChamberKind } from '../lib/lorax';

export type ConnectionState = 'DISCONNECTED' | 'SCANNING' | 'CONNECTING' | 'CONNECTED' | 'HEATING' | 'READY';

/** Where a heat cycle is. FADE is the heater winding down at the end of a session. */
export type SessionPhase = 'IDLE' | 'PREHEAT' | 'ACTIVE' | 'FADE';

export type LightMode = 'lantern' | 'pulse' | 'stealth' | 'disco';

export type Rgb = readonly [number, number, number];

/** One of the four heat-profile slots stored on the device. */
export interface DeviceProfile {
  slot: number;
  name: string;
  tempF: number;
  durationS: number;
  /** Lamp color for this profile (CBOR at /u/app/hc/{slot}/colr); null if unread. */
  color?: Rgb | null;
}

/**
 * A full telemetry snapshot. `null` means the value is not known: either not read
 * yet, or not exposed by the firmware over BLE (power draw, resistance, RSSI).
 */
export interface Telemetry {
  deviceName: string;
  firmware: string | null;
  phase: SessionPhase;
  tempF: number | null;
  targetF: number | null;
  timeRemainingS: number | null;
  totalTimeS: number | null;
  batteryPct: number | null;
  charging: boolean | null;
  dabs: number | null;
  chamber: ChamberKind | null;
  resistanceOhm: number | null;
  powerW: number | null;
  dutyPct: number | null;
  voltageV: number | null;
  /** True when voltageV is derived from battery % rather than measured. */
  voltageIsEstimate: boolean;
  rssi: number | null;
  activeSlot: number;
  profiles: DeviceProfile[];
  /** True once /u/app/hc/{slot}/colr holds valid lamp CBOR on every slot (auto-install on connect). */
  labsColorInstalled?: boolean;
  stealth: boolean | null;
}

export interface DriverHandlers {
  onStage: (stage: 'SCANNING' | 'CONNECTING') => void;
  onTelemetry: (t: Telemetry) => void;
  onDisconnect: (reason: string | null) => void;
}

/** What the store needs from a device, real or simulated. Methods throw on failure. */
export interface PuffcoDriver {
  readonly kind: 'ble' | 'mock';
  connect(handlers: DriverHandlers): Promise<void>;
  disconnect(): Promise<void>;
  writeProfile(profile: DeviceProfile): Promise<void>;
  selectProfile(slot: number): Promise<void>;
  startSession(): Promise<void>;
  stopSession(): Promise<void>;
  boost(deltaF: number, deltaS: number): Promise<void>;
  setLight(mode: LightMode, rgb: Rgb): Promise<void>;
}

/** Device-side limits, matching the ranges the Puffco app allows. */
export const LIMITS = {
  tempMinF: 400,
  tempMaxF: 620,
  durationMinS: 15,
  durationMaxS: 120,
} as const;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
