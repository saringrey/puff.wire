import { create } from 'zustand';

export type MotionPref = 'system' | 'full' | 'reduced';
export type BackgroundPref = 'live' | 'still' | 'off';

export interface Preferences {
  motion: MotionPref;
  background: BackgroundPref;
  /** Seconds of history the heat curve shows. */
  curveWindowS: 60 | 90 | 180;
  /** What one boost adds to a running session. */
  boostF: 5 | 10 | 15 | 20;
  boostS: 10 | 15 | 30;
  /** Soft two-note chime when the chamber reaches temperature. */
  chime: boolean;
  /** System notification when the chamber reaches temperature while the app is in the background. */
  notify: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  motion: 'system',
  background: 'live',
  curveWindowS: 90,
  boostF: 10,
  boostS: 15,
  chime: false,
  notify: false,
};

const KEY = 'peak.settings';
const PREFIX = 'peak.';

function load(): Preferences {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<Preferences>) } : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function save(p: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage unavailable: preferences last for this session only.
  }
}

const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

export function isReducedMotion(motion: MotionPref): boolean {
  return motion === 'reduced' || (motion === 'system' && systemReduced.matches);
}

/** The CSS keys every animation off `html[data-motion]`, so the app's choice beats the OS setting. */
function applyMotion(motion: MotionPref): void {
  document.documentElement.dataset.motion = isReducedMotion(motion) ? 'reduced' : 'full';
}

interface SettingsState extends Preferences {
  /** Whether the Settings view is showing instead of the main controls. */
  open: boolean;
  setOpen(open: boolean): void;
  set<K extends keyof Preferences>(key: K, value: Preferences[K]): void;
  /** Clears every puff.wire preference (units, vapor levels, light, settings) and reloads. */
  resetAll(): void;
}

const initial = load();
applyMotion(initial.motion);

export const useSettings = create<SettingsState>((set, get) => ({
  ...initial,
  open: false,
  setOpen: (open) => set({ open }),
  set(key, value) {
    set({ [key]: value } as Pick<Preferences, typeof key>);
    const { open: _open, setOpen: _s, set: _set, resetAll: _r, ...prefs } = get();
    save(prefs);
    if (key === 'motion') applyMotion(value as MotionPref);
  },
  resetAll() {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
    } catch {
      // Nothing persisted to clear.
    }
    window.location.reload();
  },
}));

systemReduced.addEventListener('change', () => applyMotion(useSettings.getState().motion));
