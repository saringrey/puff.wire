import { create } from 'zustand';
import { setpointAt, totalDuration, type HeatCurve } from '../lib/curves';
import { detectColorway } from '../lib/colorways';
import { DRAW_THRESHOLD, DrawEstimator } from '../lib/draw';
import { sessionEvents } from '../services/events';
import { createDriver } from '../services/puffcoService';
import { clamp, LIMITS } from '../services/types';
import type { ConnectionState, DeviceProfile, LightFrame, LightMode, LightStatus, PuffcoDriver, Rgb, Telemetry } from '../services/types';
import { findCurve, useProfileColor, useSessionPlan, VAPOR_OFFSETS, type VaporLevel } from './useSessionPlan';
import { useSettings, type TempUnit } from './useSettings';
import { useLighting } from './useLighting';

export type { TempUnit } from './useSettings';

export const BOOST = { tempF: 10, durationS: 15 } as const;
export const SWAB = { tempF: 135, durationS: 20 } as const;

export interface HistoryPoint {
  t: number; // ms epoch
  temp: number; // °F
  target: number | null;
}

/** What is running on the device right now, from the app's point of view. */
export type SessionKind = 'profile' | 'curve' | 'swab';

export interface LiveSession {
  kind: SessionKind;
  name: string;
  /** Device profile slot being run; drives the heat theme and lighting scene. */
  slot: number | null;
  batteryStart: number | null;
  startedAt: number;
  atTempAt: number | null; // when the chamber first reached temperature
  curve: HeatCurve | null;
  boosts: number;
  peakF: number;
  sumAtTemp: number;
  nAtTemp: number;
  draws: number;
  warned: boolean;
  autoBoosted: boolean;
}

const HISTORY_WINDOW_MS = 120_000;
const HISTORY_STEP_MS = 200;
const DRAW_DEBOUNCE_MS = 3500;

interface PuffcoState {
  connection: ConnectionState;
  telemetry: Telemetry | null;
  error: string | null;
  notice: string | null; // short positive toast, e.g. "Ready to swab"
  /** Whether the Peak accepted the latest light write. */
  lightStatus: LightStatus | null;
  busy: boolean;
  history: HistoryPoint[];
  session: LiveSession | null;
  drawIndex: number;
  chargeEtaS: number | null;
  /** Edits not yet pushed to the device, by slot. */
  drafts: Record<number, DeviceProfile>;

  connect(): Promise<void>;
  disconnect(): Promise<void>;
  editProfile(slot: number, patch: Partial<Omit<DeviceProfile, 'slot'>>): void;
  saveProfile(slot: number): Promise<void>;
  runProfile(slot: number): Promise<void>;
  stopSession(): Promise<void>;
  boost(): Promise<void>;
  warmSwab(): Promise<void>;
  setLight(mode: LightMode, rgb: Rgb): Promise<void>;
  /** Write a steady colour into the profile on the Peak. Resolves true when the Peak took it. */
  setProfileLight(slot: number, rgb: Rgb): Promise<boolean>;
  /** Hand the LEDs back to the Peak's own idle lights. */
  releaseLights(): void;
  streamLight(frame: LightFrame): void;
  dismissError(): void;
  dismissNotice(): void;
}

let driver: PuffcoDriver | null = null;
const draw = new DrawEstimator();
let lastDrawEventAt = 0;
let curveBusy = false;
let swabTimer: ReturnType<typeof setTimeout> | null = null;
let chargeSamples: Array<{ t: number; soc: number }> = [];
let dockAlerted = false;
let lastThermalTick = 0;

function message(e: unknown): string {
  if (e instanceof DOMException && e.name === 'NotFoundError') return 'No Peak Pro was selected. Wake it up and try again.';
  return e instanceof Error ? e.message : String(e);
}

/** The Peak was readable until now: the welcome's "seen 2 hours ago" counts from here. */
function stampLastSeen(): void {
  const s = useSettings.getState();
  if (s.lastSeen) s.set('lastSeen', { ...s.lastSeen, at: Date.now() });
}

function connectionFor(t: Telemetry): ConnectionState {
  if (t.phase === 'PREHEAT') return 'HEATING';
  if (t.phase === 'ACTIVE' || t.phase === 'FADE') return 'READY';
  return 'CONNECTED';
}

/** The profile exactly as it will be written: edits plus the vapor-level offset. */
export function effectiveProfile(base: DeviceProfile, vapor: VaporLevel): DeviceProfile {
  const o = VAPOR_OFFSETS[vapor];
  return {
    ...base,
    tempF: clamp(base.tempF + o.tempF, LIMITS.tempMinF, LIMITS.tempMaxF),
    durationS: clamp(base.durationS + o.durationS, LIMITS.durationMinS, LIMITS.durationMaxS),
  };
}

export function toUnit(f: number, unit: TempUnit): number {
  return unit === 'F' ? f : ((f - 32) * 5) / 9;
}

/** Charge time left from the recent rate of change of battery %. */
function estimateCharge(soc: number, charging: boolean, now: number): number | null {
  if (!charging) {
    chargeSamples = [];
    return null;
  }
  chargeSamples.push({ t: now, soc });
  chargeSamples = chargeSamples.filter((s) => now - s.t < 5 * 60_000);
  const first = chargeSamples[0]!;
  const dt = (now - first.t) / 1000;
  const dSoc = soc - first.soc;
  if (dt < 20 || dSoc <= 0) return null;
  return ((100 - soc) / dSoc) * dt;
}

export const usePuffcoStore = create<PuffcoState>((set, get) => {
  const guard = async (fn: (d: PuffcoDriver) => Promise<void>): Promise<void> => {
    const d = driver;
    if (!d || get().busy) return;
    set({ busy: true, error: null });
    try {
      await fn(d);
    } catch (e) {
      set({ error: message(e) });
    } finally {
      set({ busy: false });
    }
  };

  const finishSession = (t: Telemetry | null, completed: boolean): void => {
    const s = get().session;
    if (!s) return;
    const stats = draw.stats();
    if (s.kind !== 'swab') {
      useSessionPlan.getState().record({
        id: `${s.startedAt}`,
        startedAt: s.startedAt,
        durationS: Math.round((Date.now() - s.startedAt) / 1000),
        name: s.name,
        targetF: t?.targetF ?? null,
        peakF: s.peakF > 0 ? s.peakF : null,
        avgAtTempF: s.nAtTemp ? s.sumAtTemp / s.nAtTemp : null,
        boosts: s.boosts,
        avgDraw: stats.avgDraw,
        stability: stats.stability,
        draws: s.draws,
        completed,
        batteryUsed: s.batteryStart !== null && t?.batteryPct != null && !t.charging ? Math.max(0, s.batteryStart - t.batteryPct) : null,
      });
      if (completed) sessionEvents.emit('SESSION_COMPLETE');
    }
    draw.reset();
    set({ session: null, drawIndex: 0 });
  };

  /** Advance curves, auto-boost and warnings for the running session. */
  const driveSession = (t: Telemetry, now: number): void => {
    const s = get().session;
    if (!s || !driver) return;
    if (t.tempF !== null) s.peakF = Math.max(s.peakF, t.tempF);

    if (t.phase === 'ACTIVE' && s.atTempAt === null) {
      s.atTempAt = now;
      sessionEvents.emit(s.kind === 'swab' ? 'SWAB_READY' : 'TEMP_REACHED');
      if (s.kind === 'swab') set({ notice: 'Chamber is warm. Ready to swab.' });
    }
    // Warm swab: hold 20 s once warm, then switch the heater off.
    if (s.kind === 'swab' && s.atTempAt !== null && now - s.atTempAt >= SWAB.durationS * 1000 && !curveBusy) {
      curveBusy = true;
      const d = driver;
      void d
        .stopSession()
        .then(() => finishSession(t, false))
        .catch((e: unknown) => set({ error: message(e) }))
        .finally(() => (curveBusy = false));
      return;
    }
    if (t.phase === 'ACTIVE' && t.tempF !== null) {
      s.sumAtTemp += t.tempF;
      s.nAtTemp += 1;
    }

    if (s.kind !== 'swab' && t.timeRemainingS !== null && t.phase === 'ACTIVE') {
      if (!s.warned && t.timeRemainingS <= 10) {
        s.warned = true;
        sessionEvents.emit('TEN_SECOND_WARNING');
      }
      const autoAt = useSessionPlan.getState().autoBoostAtS;
      if (autoAt !== null && !s.autoBoosted && t.timeRemainingS <= autoAt && !s.curve) {
        s.autoBoosted = true;
        void get().boost();
      }
    }

    // Curves: stream the setpoint while the chamber holds temperature.
    if (s.curve && s.atTempAt !== null && t.phase === 'ACTIVE' && !curveBusy) {
      const sp = Math.round(setpointAt(s.curve, (now - s.atTempAt) / 1000));
      if (t.targetF === null || Math.abs(sp - t.targetF) >= 1) {
        curveBusy = true;
        driver
          .setLiveTarget(sp)
          .catch((e: unknown) => set({ error: `Curve paused: ${message(e)}` }))
          .finally(() => (curveBusy = false));
      }
    }

    // Draw meter.
    const v = draw.update(now, t.tempF, t.dutyPct, t.phase === 'ACTIVE' && s.kind !== 'swab');
    if (v > DRAW_THRESHOLD && now - lastDrawEventAt > DRAW_DEBOUNCE_MS) {
      lastDrawEventAt = now;
      s.draws += 1;
      sessionEvents.emit('DRAW_DETECTED');
    }
    set({ drawIndex: v, session: { ...s } });
  };

  /** Keeps name, battery and dabs for the next launch's welcome. Writes only when one of them changes. */
  const rememberDevice = (t: Telemetry, now: number): void => {
    const s = useSettings.getState();
    const prev = s.lastSeen;
    const next = { name: t.deviceName, batteryPct: t.batteryPct ?? prev?.batteryPct ?? null, charging: t.charging, dabs: t.dabs ?? prev?.dabs ?? null };
    if (prev && prev.name === next.name && prev.batteryPct === next.batteryPct && prev.charging === next.charging && prev.dabs === next.dabs) return;
    s.set('lastSeen', { ...next, at: now });
  };

  const trackDevice = (t: Telemetry, now: number): void => {
    const settings = useSettings.getState();
    // Heater-on hours.
    if (t.phase !== 'IDLE' && lastThermalTick) settings.addThermalSeconds((now - lastThermalTick) / 1000);
    lastThermalTick = t.phase !== 'IDLE' ? now : 0;

    // Cold chamber resistance, for drift tracking.
    if (t.resistanceOhm !== null && t.phase === 'IDLE' && t.tempF !== null && t.tempF < 110) {
      const last = settings.chamberLatest;
      if (!last || now - last.at > 60_000) {
        const sample = { ohm: t.resistanceOhm, at: now };
        settings.set('chamberLatest', sample);
        if (!settings.chamberBaseline) settings.set('chamberBaseline', sample);
      }
    }

    // Charge estimate and dock mode.
    if (t.batteryPct !== null) {
      set({ chargeEtaS: estimateCharge(t.batteryPct, !!t.charging, now) });
      if (!t.charging) dockAlerted = false;
      if (settings.dockMode && t.charging && t.batteryPct >= settings.dockThreshold && !dockAlerted) {
        dockAlerted = true;
        const text = `Battery at ${t.batteryPct}%. Unplug the Peak Pro to protect the battery.`;
        set({ notice: text });
        try {
          new Notification('Peak Pro charged', { body: text });
        } catch {
          // Notifications unavailable: the in-app notice still shows.
        }
        if (settings.dockWebhook) {
          void import('../services/desktop').then(({ desktop }) =>
            desktop.postWebhook(settings.dockWebhook, { event: 'dock_threshold', battery: t.batteryPct, threshold: settings.dockThreshold }),
          );
        }
      }
    }
  };

  const onTelemetry = (t: Telemetry): void => {
    const prev = get().telemetry;
    const now = Date.now();
    set({ telemetry: t, connection: connectionFor(t) });
    // Remember which Peak this is, so the device view shows it even before it connects.
    const cw = detectColorway(t.model, t.deviceName);
    if (cw && cw !== useSettings.getState().lastColorway) useSettings.getState().set('lastColorway', cw);
    rememberDevice(t, now);

    // A session started from the device itself (button press) still gets tracked.
    if (t.phase !== 'IDLE' && !get().session) {
      const profile = t.profiles[t.activeSlot];
      set({ session: newSession('profile', profile?.name ?? 'Session', null, now, t.activeSlot, t.batteryPct) });
      sessionEvents.emit('HEATING_START');
    }
    if (t.phase !== 'IDLE') driveSession(t, now);
    if (t.phase === 'IDLE' && prev && prev.phase !== 'IDLE') finishSession(t, prev.phase === 'FADE' || prev.timeRemainingS === 0);

    trackDevice(t, now);

    const h = get().history;
    const last = h[h.length - 1];
    if (t.tempF !== null && (!last || now - last.t >= HISTORY_STEP_MS)) {
      const kept = h.filter((p) => p.t >= now - HISTORY_WINDOW_MS);
      set({ history: [...kept, { t: now, temp: t.tempF, target: t.phase !== 'IDLE' ? t.targetF : null }] });
    }
  };

  const newSession = (kind: SessionKind, name: string, curve: HeatCurve | null, now: number, slot: number | null = null, batteryStart: number | null = null): LiveSession => ({
    kind,
    name,
    slot,
    batteryStart,
    startedAt: now,
    atTempAt: null,
    curve,
    boosts: 0,
    peakF: 0,
    sumAtTemp: 0,
    nAtTemp: 0,
    draws: 0,
    warned: false,
    autoBoosted: false,
  });

  return {
    connection: 'DISCONNECTED',
    telemetry: null,
    error: null,
    notice: null,
    lightStatus: null,
    busy: false,
    history: [],
    session: null,
    drawIndex: 0,
    chargeEtaS: null,
    drafts: {},

    async connect() {
      if (get().connection !== 'DISCONNECTED') return;
      const d = createDriver();
      if ('autoReconnect' in d) (d as { autoReconnect: boolean }).autoReconnect = useSettings.getState().autoReconnect;
      driver = d;
      draw.reset();
      set({ error: null, history: [], drafts: {}, session: null });
      try {
        await d.connect({
          onStage: (stage) => set({ connection: stage }),
          onLightStatus: (ls) => {
            if (driver !== d) return;
            const prev = get().lightStatus;
            // Avoid a re-render per frame: only publish changes of state, or at most twice a second.
            if (!prev || prev.ok !== ls.ok || ls.at - prev.at > 500) set({ lightStatus: ls });
          },
          onTelemetry: (t) => driver === d && onTelemetry(t),
          onDisconnect: (reason) => {
            if (driver !== d) return;
            driver = null;
            stampLastSeen();
            set({ connection: 'DISCONNECTED', telemetry: null, session: null, error: reason, lightStatus: null });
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
      if (get().telemetry) stampLastSeen();
      set({ connection: 'DISCONNECTED', telemetry: null, session: null, lightStatus: null });
      await d?.disconnect().catch(() => undefined);
    },

    editProfile(slot, patch) {
      const base = get().drafts[slot] ?? get().telemetry?.profiles[slot];
      if (!base) return;
      set({ drafts: { ...get().drafts, [slot]: { ...base, ...patch, slot } } });
    },

    async saveProfile(slot) {
      await guard(async (d) => {
        const p = get().drafts[slot];
        if (!p) return;
        await d.writeProfile(p);
        const { [slot]: _, ...rest } = get().drafts;
        set({ drafts: rest });
      });
    },

    async runProfile(slot) {
      await guard(async (d) => {
        const t = get().telemetry;
        const base = get().drafts[slot] ?? t?.profiles[slot];
        if (!base || !t) return;
        const plan = useSessionPlan.getState();
        const curve = findCurve(plan.activeCurveId);
        const level = plan.vapor[slot] ?? 'standard';
        const usable = level === 'cloud' && t.chamber !== '3DXL' ? 'standard' : level;

        let toWrite = effectiveProfile(base, usable);
        if (curve) {
          // Preheat to the first stage; the curve's length becomes the session length.
          toWrite = {
            ...base,
            tempF: clamp(curve.stages[0]!.tempF, LIMITS.tempMinF, LIMITS.tempMaxF),
            durationS: clamp(totalDuration(curve), LIMITS.durationMinS, LIMITS.durationMaxS),
          };
        }
        if (t.phase !== 'IDLE') {
          await d.stopSession();
          finishSession(t, false);
        }
        await d.writeProfile(toWrite);
        await d.selectProfile(slot);
        set({ session: newSession(curve ? 'curve' : 'profile', curve ? `${base.name}: ${curve.name}` : base.name, curve, Date.now(), slot, t.batteryPct) });
        await d.startSession();
        sessionEvents.emit('HEATING_START');
        // Keep the user's base values as the draft so offsets never stack.
        set({ drafts: { ...get().drafts, [slot]: base } });
      });
    },

    async stopSession() {
      await guard(async (d) => {
        if (swabTimer) clearTimeout(swabTimer);
        swabTimer = null;
        const t = get().telemetry;
        await d.stopSession();
        finishSession(t, false);
      });
    },

    async boost() {
      await guard(async (d) => {
        await d.boost(BOOST.tempF, BOOST.durationS);
        const s = get().session;
        if (s) set({ session: { ...s, boosts: s.boosts + 1 } });
        sessionEvents.emit('BOOST_APPLIED');
      });
    },

    /** Warm the chamber to 135°F for 20 s so cotton swabs neither tear nor scorch. */
    async warmSwab() {
      await guard(async (d) => {
        const t = get().telemetry;
        if (!t) return;
        if (t.phase !== 'IDLE') {
          await d.stopSession();
          finishSession(t, false);
        }
        set({ session: newSession('swab', 'Warm swab', null, Date.now(), null, t.batteryPct) });
        await d.startSession();
        await d.setLiveTarget(SWAB.tempF);
        // Safety net: never leave the heater on if telemetry stalls.
        if (swabTimer) clearTimeout(swabTimer);
        swabTimer = setTimeout(() => {
          swabTimer = null;
          if (get().session?.kind === 'swab') void get().stopSession();
        }, 60_000);
      });
    },

    async setLight(mode, rgb) {
      const d = driver;
      if (!d) return;
      try {
        await d.setLight(mode, rgb);
      } catch (e) {
        set({ error: message(e) });
      }
    },

    async setProfileLight(slot, rgb) {
      const d = driver;
      if (!d) return false;
      try {
        await d.setProfileLight(slot, rgb);
        // Show it now: the Peak lights the selected profile's colour while idle, unless the app's
        // own lantern is on top of it.
        const t = get().telemetry;
        if (t && t.phase === 'IDLE') {
          if (t.activeSlot !== slot) await d.selectProfile(slot);
          if (useLighting.getState().source === 'off') await d.releaseLights();
        }
        const streaming = useLighting.getState().source !== 'off';
        set({
          notice: streaming
            ? `Saved on the Peak. The Lighting Studio is driving the lights right now; set it to Off to see ${t?.profiles[slot]?.name ?? 'the profile'}'s colour.`
            : `${t?.profiles[slot]?.name ?? 'Profile'} now glows this colour on the Peak.`,
        });
        return true;
      } catch (e) {
        set({ error: `The Peak didn't take the profile colour: ${message(e)}` });
        return false;
      }
    },

    releaseLights() {
      driver?.releaseLights().catch(() => undefined);
    },

    streamLight(frame) {
      driver?.streamLight(frame).catch(() => undefined); // a dropped frame is fine
    },

    dismissError: () => set({ error: null }),
    dismissNotice: () => set({ notice: null }),
  };
});

// Quitting while connected: the Peak was still in reach at this moment.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (usePuffcoStore.getState().telemetry) stampLastSeen();
  });
}

/**
 * The colour the whole UI takes on while a profile heats, or null when idle.
 * Warm swab keeps the normal look.
 */
export function useHeatTheme(): string | null {
  const slot = usePuffcoStore((s) => (s.session && s.session.kind !== 'swab' && s.telemetry?.phase !== 'IDLE' ? (s.session.slot ?? s.telemetry?.activeSlot ?? null) : null));
  return useProfileColor(slot);
}
