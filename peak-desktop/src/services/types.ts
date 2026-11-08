import type { ChamberKind, LampInfo } from '../lib/lorax';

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
}

/**
 * A full telemetry snapshot. `null` means the value is not known: either not read
 * yet, or not exposed by the firmware over BLE (power draw, resistance, RSSI).
 */
export interface Telemetry {
  deviceName: string;
  firmware: string | null;
  /** Hardware serial from the device itself (Lorax /p/sys/hw/ser). */
  serial: string | null;
  /** GATT model-number string, e.g. "Peak Pro V2", when the firmware exposes it. */
  model: string | null;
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
  stealth: boolean | null;
  /** What each profile slot lights up as on the Peak itself (/u/app/hc/N/colr), when read. */
  profileLamps?: LampInfo[];
}

export interface DriverHandlers {
  onStage: (stage: 'SCANNING' | 'CONNECTING') => void;
  onTelemetry: (t: Telemetry) => void;
  onDisconnect: (reason: string | null) => void;
  /** Result of the latest light write, so the UI can show whether the Peak accepted it. */
  onLightStatus?: (s: LightStatus) => void;
}

export interface LightStatus {
  ok: boolean;
  detail: string;
  at: number;
}

/** Four LED zones, in the order of the device brightness register. */
export const ZONES = ['base', 'mid', 'glass', 'logo'] as const;
export type Zone = (typeof ZONES)[number];
export type ZoneColors = Record<Zone, Rgb>;

/**
 * What one lighting frame becomes on the device. The Peak Pro takes a single
 * lantern colour plus a brightness per zone, so per-zone colour collapses here.
 */
export interface LightFrame {
  rgb: Rgb;
  brightness: readonly [number, number, number, number]; // 0–255, ZONES order
  /** Overall brightness 0–1 from the Lighting Studio slider. */
  master?: number;
}

/** What the store needs from a device, real or simulated. Methods throw on failure. */
export interface PuffcoDriver {
  readonly kind: 'ble' | 'test';
  connect(handlers: DriverHandlers): Promise<void>;
  disconnect(): Promise<void>;
  writeProfile(profile: DeviceProfile): Promise<void>;
  selectProfile(slot: number): Promise<void>;
  startSession(): Promise<void>;
  stopSession(): Promise<void>;
  boost(deltaF: number, deltaS: number): Promise<void>;
  setLight(mode: LightMode, rgb: Rgb): Promise<void>;
  /** Change the live setpoint of a running session without restarting it. */
  setLiveTarget(tempF: number): Promise<void>;
  /** Push one animation frame to the LEDs. Drops the frame if the link is busy. */
  streamLight(frame: LightFrame): Promise<void>;
  /** Store a steady colour in the profile on the Peak itself; replaces any Puffco-app mood. */
  setProfileLight(slot: number, rgb: Rgb): Promise<void>;
  /** Stop app-driven lights so the Peak goes back to its own idle lights. */
  releaseLights(): Promise<void>;
}

/** Device-side limits, matching the ranges the Puffco app allows. */
export const LIMITS = {
  tempMinF: 400,
  /** Lowest live setpoint the app will send, used by the warm-swab macro. */
  liveMinF: 120,
  tempMaxF: 620,
  durationMinS: 15,
  durationMaxS: 120,
} as const;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
