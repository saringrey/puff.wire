import type { ChamberKind } from '../lib/lorax';
import { clamp, LIMITS } from './types';
import type { DeviceProfile, DriverHandlers, LightMode, PuffcoDriver, Rgb, SessionPhase, Telemetry } from './types';

/**
 * Simulated Peak Pro for development without hardware.
 *
 * Thermal model: one lumped mass. C·dT/dt = P − k·(T − T_ambient).
 * The heater runs flat-out during preheat, then holds target with
 * feed-forward + proportional control. Numbers are tuned so a 3DXL
 * reaches ~520°F in roughly 30 s and cools with a ~100 s time constant.
 */

interface ChamberModel {
  maxPowerW: number;
  heatCapacity: number; // J per °F
  lossWPerF: number;
  r0Ohm: number; // cold resistance
}

const CHAMBERS: Record<'STANDARD' | '3DXL', ChamberModel> = {
  STANDARD: { maxPowerW: 28, heatCapacity: 1.45, lossWPerF: 0.016, r0Ohm: 0.92 },
  '3DXL': { maxPowerW: 34, heatCapacity: 1.9, lossWPerF: 0.018, r0Ohm: 0.68 },
};

const AMBIENT_F = 72;
const BATTERY_J = 32_000; // ~9 Wh pack
const R_INTERNAL = 0.05;
const TCR_PER_F = 0.0019; // resistance rises with temperature
const HOLD_GAIN_W_PER_F = 0.9;
const FADE_S = 4;
const TICK_MS = 100;

/** Li-ion open-circuit voltage from state of charge (1S pack). */
export function ocvFromSoc(soc: number): number {
  const pts: Array<[number, number]> = [
    [0, 3.3], [5, 3.5], [20, 3.65], [50, 3.8], [80, 4.0], [100, 4.2],
  ];
  for (let i = 1; i < pts.length; i++) {
    const [s1, v1] = pts[i]!;
    const [s0, v0] = pts[i - 1]!;
    if (soc <= s1) return v0 + ((soc - s0) / (s1 - s0)) * (v1 - v0);
  }
  return 4.2;
}

const DEFAULT_PROFILES: DeviceProfile[] = [
  { slot: 0, name: 'Flavor', tempF: 490, durationS: 45 },
  { slot: 1, name: 'Balanced', tempF: 520, durationS: 45 },
  { slot: 2, name: 'Clouds', tempF: 545, durationS: 40 },
  { slot: 3, name: 'Hot Rip', tempF: 575, durationS: 30 },
];

export class MockPuffcoDriver implements PuffcoDriver {
  readonly kind = 'mock' as const;

  private handlers: DriverHandlers | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private chamber: 'STANDARD' | '3DXL';
  private tempF = AMBIENT_F;
  private targetF = 520;
  private phase: SessionPhase = 'IDLE';
  private remainingS = 0;
  private totalS = 0;
  private fadeS = 0;
  private powerW = 0;
  private socJ: number;
  private charging = false;
  private dabs = 1287;
  private rssi = -58;
  private stealth = false;
  private activeSlot = 1;
  private profiles: DeviceProfile[] = DEFAULT_PROFILES.map((p) => ({ ...p }));
  private inhaleS = 0; // remaining seconds of a simulated draw (extra cooling)

  constructor(opts: { chamber?: 'STANDARD' | '3DXL'; batteryPct?: number } = {}) {
    this.chamber = opts.chamber ?? '3DXL';
    this.socJ = ((opts.batteryPct ?? 82) / 100) * BATTERY_J;
  }

  async connect(handlers: DriverHandlers): Promise<void> {
    this.handlers = handlers;
    handlers.onStage('SCANNING');
    await delay(650);
    handlers.onStage('CONNECTING');
    await delay(450);
    this.timer = setInterval(() => {
      this.step(TICK_MS / 1000);
      this.handlers?.onTelemetry(this.snapshot());
    }, TICK_MS);
    handlers.onTelemetry(this.snapshot());
  }

  async disconnect(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.handlers?.onDisconnect(null);
    this.handlers = null;
  }

  async writeProfile(profile: DeviceProfile): Promise<void> {
    const p = {
      ...profile,
      name: profile.name.slice(0, 16),
      tempF: clamp(Math.round(profile.tempF), LIMITS.tempMinF, LIMITS.tempMaxF),
      durationS: clamp(Math.round(profile.durationS), LIMITS.durationMinS, LIMITS.durationMaxS),
    };
    this.profiles[p.slot] = p;
    if (p.slot === this.activeSlot && this.phase === 'IDLE') this.targetF = p.tempF;
  }

  async selectProfile(slot: number): Promise<void> {
    this.activeSlot = clamp(slot, 0, 3);
    if (this.phase === 'IDLE') this.targetF = this.profiles[this.activeSlot]!.tempF;
  }

  async startSession(): Promise<void> {
    if (this.phase === 'PREHEAT' || this.phase === 'ACTIVE') return;
    const p = this.profiles[this.activeSlot]!;
    this.targetF = p.tempF;
    this.totalS = p.durationS;
    this.remainingS = p.durationS;
    this.phase = 'PREHEAT';
  }

  async stopSession(): Promise<void> {
    if (this.phase === 'IDLE') return;
    this.phase = 'IDLE';
    this.remainingS = 0;
  }

  async boost(deltaF: number, deltaS: number): Promise<void> {
    if (this.phase !== 'PREHEAT' && this.phase !== 'ACTIVE') throw new Error('Boost needs an active session');
    this.targetF = clamp(this.targetF + deltaF, LIMITS.tempMinF, LIMITS.tempMaxF);
    this.remainingS += deltaS;
    this.totalS += deltaS;
  }

  async setLight(mode: LightMode, _rgb: Rgb): Promise<void> {
    this.stealth = mode === 'stealth';
  }

  /** Advance the simulation by dt seconds. Public so tests can drive it. */
  step(dt: number): void {
    const m = CHAMBERS[this.chamber];

    // Heater control.
    let power = 0;
    if (this.phase === 'PREHEAT') {
      power = m.maxPowerW;
      if (this.tempF >= this.targetF - 3) this.phase = 'ACTIVE';
    }
    if (this.phase === 'ACTIVE') {
      const feedForward = m.lossWPerF * (this.tempF - AMBIENT_F);
      power = clamp(feedForward + HOLD_GAIN_W_PER_F * (this.targetF - this.tempF), 0, m.maxPowerW);
      this.remainingS -= dt;
      // A draw every ~12 s pulls heat out of the bowl for ~2.5 s.
      if (this.inhaleS <= 0 && Math.random() < dt / 12) this.inhaleS = 2.5;
      if (this.remainingS <= 0) {
        this.remainingS = 0;
        this.phase = 'FADE';
        this.fadeS = FADE_S;
        this.dabs += 1;
      }
    } else if (this.phase === 'FADE') {
      this.fadeS -= dt;
      if (this.fadeS <= 0) this.phase = 'IDLE';
    }
    if (this.socJ <= 0) power = 0;

    // Thermal integration.
    const inhaleLoss = this.inhaleS > 0 ? 4 * m.lossWPerF : 0;
    this.inhaleS = Math.max(0, this.inhaleS - dt);
    const loss = (m.lossWPerF + inhaleLoss) * (this.tempF - AMBIENT_F);
    this.tempF += ((power - loss) / m.heatCapacity) * dt;
    this.powerW = power;

    // Battery: drain from heater energy plus a small idle draw; auto-charge when low.
    this.socJ = Math.max(0, this.socJ - (power + 0.05) * dt);
    const pct = (this.socJ / BATTERY_J) * 100;
    if (!this.charging && pct < 8) this.charging = true;
    if (this.charging) {
      this.socJ = Math.min(BATTERY_J, this.socJ + BATTERY_J * 0.005 * dt); // accelerated: 0.5 %/s
      if (this.socJ >= BATTERY_J) this.charging = false;
    }

    // Radio: bounded random walk.
    this.rssi = clamp(this.rssi + (Math.random() - 0.5) * 1.6, -74, -46);
  }

  snapshot(): Telemetry {
    const m = CHAMBERS[this.chamber];
    const pct = (this.socJ / BATTERY_J) * 100;
    const ocv = ocvFromSoc(pct);
    const current = this.powerW / ocv;
    const live = this.phase !== 'IDLE';
    return {
      deviceName: 'Peak Pro (simulated)',
      firmware: 'SIM-1.0',
      phase: this.phase,
      tempF: this.tempF + (Math.random() - 0.5) * 0.8,
      targetF: this.targetF,
      timeRemainingS: live ? this.remainingS : null,
      totalTimeS: live ? this.totalS : null,
      batteryPct: Math.round(pct),
      charging: this.charging,
      dabs: this.dabs,
      chamber: this.chamber as ChamberKind,
      resistanceOhm: m.r0Ohm * (1 + TCR_PER_F * (this.tempF - AMBIENT_F)),
      powerW: this.powerW,
      dutyPct: (this.powerW / m.maxPowerW) * 100,
      voltageV: ocv - current * R_INTERNAL,
      voltageIsEstimate: false,
      rssi: Math.round(this.rssi),
      activeSlot: this.activeSlot,
      profiles: this.profiles.map((p) => ({ ...p })),
      stealth: this.stealth,
    };
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
