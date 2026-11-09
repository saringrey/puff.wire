import { create } from 'zustand';
import { createDriver, isBluetoothAvailable } from '../services/puffcoService';
import { clamp, LIMITS } from '../services/types';
import type { ConnectionState, DeviceProfile, LightMode, PuffcoDriver, Telemetry } from '../services/types';
import { useSettings } from './useSettings';

export type VaporLevel = 'standard' | 'max' | 'cloud';
export type TempUnit = 'F' | 'C';

/** What each vapor level adds on top of the profile when it is pushed to the device. */
export const VAPOR_OFFSETS: Record<VaporLevel, { tempF: number; durationS: number; label: string }> = {
  standard: { tempF: 0, durationS: 0, label: 'Standard' },
  max: { tempF: 10, durationS: 0, label: 'Max' },
  cloud: { tempF: 20, durationS: 15, label: '3DXL Cloud' },
};

export interface HistoryPoint {
  t: number; // ms epoch
  temp: number; // °F
  target: number | null;
}

// Long enough for the widest heat-curve setting (3 minutes).
const HISTORY_WINDOW_MS = 180_000;
const HISTORY_STEP_MS = 200;
const LIGHT_DEBOUNCE_MS = 140;

const prefs = {
  read<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`peak.${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  write(key: string, value: unknown): void {
    try {
      localStorage.setItem(`peak.${key}`, JSON.stringify(value));
    } catch {
      // Storage unavailable: preference lasts for this session only.
    }
  },
};

interface PuffcoState {
  mockMode: boolean;
  connection: ConnectionState;
  telemetry: Telemetry | null;
  error: string | null;
  unit: TempUnit;
  history: HistoryPoint[];
  sessionStartedAt: number | null;
  boostsThisSession: number;
  /** Edits not yet pushed to the device, by slot. */
  drafts: Record<number, DeviceProfile>;
  vapor: Record<number, VaporLevel>;
  light: { mode: LightMode; hex: string };
  busy: boolean;

  setMockMode(on: boolean): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  toggleUnit(): void;
  editProfile(slot: number, patch: Partial<Omit<DeviceProfile, 'slot'>>): void;
  setVapor(slot: number, level: VaporLevel): void;
  runProfile(slot: number): Promise<void>;
  stopSession(): Promise<void>;
  boost(): Promise<void>;
  setLight(mode: LightMode, hex?: string): void;
  dismissError(): void;
}

let driver: PuffcoDriver | null = null;
let lightTimer: ReturnType<typeof setTimeout> | null = null;
/** Stop pressed while another command held the device: run it as soon as that command ends. */
let pendingStop = false;

function connectionFor(t: Telemetry): ConnectionState {
  if (t.phase === 'PREHEAT') return 'HEATING';
  if (t.phase === 'ACTIVE' || t.phase === 'FADE') return 'READY';
  return 'CONNECTED';
}

function message(e: unknown): string {
  if (e instanceof DOMException && e.name === 'NotFoundError') return 'No Peak Pro was selected. Turn it on, wake it, and try again.';
  return e instanceof Error ? e.message : String(e);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The profile exactly as it will be written: draft edits plus the vapor-level offset. */
export function effectiveProfile(base: DeviceProfile, vapor: VaporLevel): DeviceProfile {
  const o = VAPOR_OFFSETS[vapor];
  return {
    ...base,
    tempF: clamp(base.tempF + o.tempF, LIMITS.tempMinF, LIMITS.tempMaxF),
    durationS: clamp(base.durationS + o.durationS, LIMITS.durationMinS, LIMITS.durationMaxS),
  };
}

export const usePuffcoStore = create<PuffcoState>((set, get) => {
  const guard = async (fn: () => Promise<void>): Promise<void> => {
    if (!driver || get().busy) return;
    set({ busy: true, error: null });
    try {
      await fn();
    } catch (e) {
      set({ error: message(e) });
    } finally {
      set({ busy: false });
      if (pendingStop) {
        pendingStop = false;
        const priorError = get().error;
        await get().stopSession();
        // guard() cleared the error to start the drained Stop; do not lose the
        // failure that made the user press Stop in the first place.
        if (priorError !== null && get().error === null) set({ error: priorError });
      }
    }
  };

  const onTelemetry = (t: Telemetry): void => {
    const s = get();
    const now = Date.now();
    const next: Partial<PuffcoState> = { telemetry: t, connection: connectionFor(t) };

    const live = t.phase !== 'IDLE';
    if (live && s.sessionStartedAt === null) {
      next.sessionStartedAt = now;
      next.boostsThisSession = 0;
    } else if (!live && s.sessionStartedAt !== null) {
      next.sessionStartedAt = null;
    }

    const last = s.history[s.history.length - 1];
    if (t.tempF !== null && (!last || now - last.t >= HISTORY_STEP_MS)) {
      const cutoff = now - HISTORY_WINDOW_MS;
      const kept = s.history.filter((p) => p.t >= cutoff);
      next.history = [...kept, { t: now, temp: t.tempF, target: live ? t.targetF : null }];
    }
    set(next);
  };

  return {
    mockMode: prefs.read('mockMode', !isBluetoothAvailable()),
    connection: 'DISCONNECTED',
    telemetry: null,
    error: null,
    unit: prefs.read<TempUnit>('unit', 'F'),
    history: [],
    sessionStartedAt: null,
    boostsThisSession: 0,
    drafts: {},
    vapor: prefs.read<Record<number, VaporLevel>>('vapor', {}),
    light: prefs.read('light', { mode: 'lantern' as LightMode, hex: '#d8b46a' }),
    busy: false,

    async setMockMode(on) {
      if (!on && !isBluetoothAvailable()) {
        set({ error: 'Bluetooth is not available here, so the simulated Peak Pro stays on.' });
        return;
      }
      await get().disconnect();
      prefs.write('mockMode', on);
      set({ mockMode: on, error: null });
    },

    async connect() {
      const s = get();
      if (s.connection !== 'DISCONNECTED') return;
      pendingStop = false;
      const d = createDriver(s.mockMode ? 'mock' : 'ble');
      driver = d;
      set({ error: null, history: [], drafts: {}, sessionStartedAt: null });
      try {
        await d.connect({
          onStage: (stage) => set({ connection: stage }),
          onTelemetry: (t) => {
            if (driver === d) onTelemetry(t);
          },
          onDisconnect: (reason) => {
            if (driver !== d) return;
            driver = null;
            set({ connection: 'DISCONNECTED', telemetry: null, sessionStartedAt: null, error: reason });
          },
        });
      } catch (e) {
        if (driver === d) driver = null;
        set({ connection: 'DISCONNECTED', telemetry: null, error: message(e) });
      }
    },

    async disconnect() {
      const d = driver;
      driver = null;
      pendingStop = false;
      set({ connection: 'DISCONNECTED', telemetry: null, sessionStartedAt: null });
      await d?.disconnect().catch(() => undefined);
    },

    toggleUnit() {
      const unit = get().unit === 'F' ? 'C' : 'F';
      prefs.write('unit', unit);
      set({ unit });
    },

    editProfile(slot, patch) {
      const base = get().drafts[slot] ?? get().telemetry?.profiles[slot];
      if (!base) return;
      set({ drafts: { ...get().drafts, [slot]: { ...base, ...patch, slot } } });
    },

    setVapor(slot, level) {
      const vapor = { ...get().vapor, [slot]: level };
      prefs.write('vapor', vapor);
      set({ vapor });
    },

    async runProfile(slot) {
      await guard(async () => {
        const s = get();
        const base = s.drafts[slot] ?? s.telemetry?.profiles[slot];
        if (!base || !driver) return;
        const level = s.vapor[slot] ?? 'standard';
        const usable = level !== 'cloud' || s.telemetry?.chamber === '3DXL' ? level : 'standard';
        if (s.telemetry && s.telemetry.phase !== 'IDLE') await driver.stopSession();
        await driver.writeProfile(effectiveProfile(base, usable));
        await driver.selectProfile(slot);
        await driver.startSession();
        // The device now holds the pushed values; keep the base edit as the draft so offsets don't stack.
        set({ drafts: { ...get().drafts, [slot]: base } });
      });
    },

    async stopSession() {
      if (!driver) return;
      if (get().busy) {
        // Never drop Stop: hold it until the in-flight command releases the device.
        pendingStop = true;
        return;
      }
      await guard(async () => {
        await driver!.stopSession();
      });
    },

    async boost() {
      await guard(async () => {
        const { boostF, boostS } = useSettings.getState();
        await driver!.boost(boostF, boostS);
        set({ boostsThisSession: get().boostsThisSession + 1 });
      });
    },

    setLight(mode, hex) {
      const light = { mode, hex: hex ?? get().light.hex };
      prefs.write('light', light);
      set({ light });
      if (lightTimer) clearTimeout(lightTimer);
      lightTimer = setTimeout(() => {
        const d = driver;
        if (!d) return;
        d.setLight(light.mode, hexToRgb(light.hex)).catch((e: unknown) => set({ error: message(e) }));
      }, LIGHT_DEBOUNCE_MS);
    },

    dismissError() {
      set({ error: null });
    },
  };
});

/** Convert a °F reading for display. */
export function toUnit(f: number, unit: TempUnit): number {
  return unit === 'F' ? f : ((f - 32) * 5) / 9;
}
