import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILT_IN_CURVES, type HeatCurve } from '../lib/curves';

export type VaporLevel = 'standard' | 'max' | 'cloud';

/** What each vapor level adds on top of the profile when it is pushed to the device. */
export const VAPOR_OFFSETS: Record<VaporLevel, { tempF: number; durationS: number; label: string }> = {
  standard: { tempF: 0, durationS: 0, label: 'Standard' },
  max: { tempF: 10, durationS: 0, label: 'Max' },
  cloud: { tempF: 20, durationS: 15, label: '3DXL Cloud' },
};

export interface SessionRecord {
  id: string;
  startedAt: number;
  durationS: number;
  name: string; // profile or curve name
  targetF: number | null;
  peakF: number | null;
  avgAtTempF: number | null;
  boosts: number;
  avgDraw: number | null;
  stability: number | null;
  draws: number;
  completed: boolean; // ran to the end rather than being stopped
  /** Battery percentage points used, when known. */
  batteryUsed?: number | null;
}

/** Default profile colours by slot: cool flavour to hot clouds. Editable per profile. */
export const DEFAULT_PROFILE_COLORS = ['#7c8cff', '#5fd3a0', '#f59e0b', '#ff4d6d'];

interface PlanState {
  customCurves: HeatCurve[];
  /** Curve applied when a profile is heated, or null for a flat profile hold. */
  activeCurveId: string | null;
  vapor: Record<number, VaporLevel>;
  favoriteSlot: number;
  autoBoostAtS: number | null; // fire one boost this many seconds before the end
  log: SessionRecord[];
  /** The colour the whole app takes on while this profile heats. */
  profileColors: Record<number, string>;
  /** Lighting preset to switch to while this profile heats, or none. */
  profileScenes: Record<number, string | null>;

  curves(): HeatCurve[];
  setProfileColor(slot: number, color: string): void;
  setProfileScene(slot: number, presetId: string | null): void;
  saveCurve(c: HeatCurve): void;
  deleteCurve(id: string): void;
  setActiveCurve(id: string | null): void;
  setVapor(slot: number, v: VaporLevel): void;
  setFavorite(slot: number): void;
  setAutoBoost(s: number | null): void;
  record(r: SessionRecord): void;
  clearLog(): void;
}

const LOG_LIMIT = 200;

export const useSessionPlan = create<PlanState>()(
  persist(
    (set, get) => ({
      customCurves: [],
      activeCurveId: null,
      vapor: {},
      favoriteSlot: 1,
      autoBoostAtS: null,
      log: [],
      profileColors: {},
      profileScenes: {},
      setProfileColor: (slot, color) => set((s) => ({ profileColors: { ...s.profileColors, [slot]: color } })),
      setProfileScene: (slot, id) => set((s) => ({ profileScenes: { ...s.profileScenes, [slot]: id } })),
      curves: () => [...BUILT_IN_CURVES, ...get().customCurves],
      saveCurve: (c) =>
        set((s) => ({
          customCurves: s.customCurves.some((x) => x.id === c.id)
            ? s.customCurves.map((x) => (x.id === c.id ? c : x))
            : [...s.customCurves, c],
        })),
      deleteCurve: (id) =>
        set((s) => ({
          customCurves: s.customCurves.filter((c) => c.id !== id),
          activeCurveId: s.activeCurveId === id ? null : s.activeCurveId,
        })),
      setActiveCurve: (id) => set({ activeCurveId: id }),
      setVapor: (slot, v) => set((s) => ({ vapor: { ...s.vapor, [slot]: v } })),
      setFavorite: (slot) => set({ favoriteSlot: slot }),
      setAutoBoost: (sec) => set({ autoBoostAtS: sec }),
      record: (r) => set((s) => ({ log: [r, ...s.log].slice(0, LOG_LIMIT) })),
      clearLog: () => set({ log: [] }),
    }),
    { name: 'peak.session', version: 1 },
  ),
);

export function findCurve(id: string | null): HeatCurve | null {
  if (!id) return null;
  return useSessionPlan.getState().curves().find((c) => c.id === id) ?? null;
}

export function profileColor(slot: number): string {
  return useSessionPlan.getState().profileColors[slot] ?? DEFAULT_PROFILE_COLORS[slot % DEFAULT_PROFILE_COLORS.length]!;
}

/** Hook form of profileColor. */
export function useProfileColor(slot: number | null): string | null {
  const custom = useSessionPlan((s) => (slot === null ? undefined : s.profileColors[slot]));
  if (slot === null) return null;
  return custom ?? DEFAULT_PROFILE_COLORS[slot % DEFAULT_PROFILE_COLORS.length]!;
}
