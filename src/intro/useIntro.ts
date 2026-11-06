import { create } from 'zustand';
import type { DevicePhoto } from '../components/lighting/RigPreview';
import { photoFor } from '../components/lighting/RigPreview';
import { resolveColorway, useSettings } from '../store/useSettings';

/** What the startup sequence shows: the full first-run setup, the short returning splash, or nothing. */
export type IntroMode = 'setup' | 'splash' | null;

export interface IntroColorway {
  id: DevicePhoto;
  name: string;
  swatch: string;
  /** The finish's own light, used for the stage glow and the hold bar. */
  glow: string;
}

/** The finishes we have real product photos of. */
export const COLORWAYS: IntroColorway[] = [
  { id: 'onyx', name: 'Onyx', swatch: '#141418', glow: '#a9b4c8' },
  { id: 'pearl', name: 'Pearl', swatch: '#f4f3f8', glow: '#eef1f7' },
  { id: 'plasma', name: 'Plasma', swatch: 'linear-gradient(135deg, #8b45f5, #ff9f7a)', glow: '#b48cff' },
];

const KEY = 'greywire.intro';

interface Persisted {
  done: boolean;
  colorway: DevicePhoto;
}

/** The finish grey.wire detected on the real device (or the one picked in Settings). */
function deviceColorway(): DevicePhoto {
  const s = useSettings.getState();
  return photoFor(resolveColorway(s.dockFinish, null, null, s.lastColorway));
}

function load(): Persisted {
  const fallback: Persisted = { done: false, colorway: deviceColorway() };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as Partial<{ done: boolean }>;
    // Every launch opens on the user's own Peak; "Customise me" only previews other finishes.
    return { done: !!p.done, colorway: fallback.colorway };
  } catch {
    // Storage unavailable: treat as a first run.
    return fallback;
  }
}

function save(p: Persisted): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Session only.
  }
}

interface IntroState extends Persisted {
  mode: IntroMode;
  revealing: boolean;
  setColorway(id: DevicePhoto): void;
  /** Back to the user's own Peak. */
  resetColorway(): void;
  beginReveal(): void;
  finish(): void;
  /** Switches the returning splash into the full setup. */
  runSetup(): void;
}

const initial = load();

export const useIntro = create<IntroState>((set, get) => ({
  ...initial,
  mode: initial.done ? 'splash' : 'setup',
  revealing: false,
  setColorway(id) {
    set({ colorway: id });
    save({ done: get().done, colorway: id });
  },
  resetColorway: () => get().setColorway(deviceColorway()),
  beginReveal: () => set({ revealing: true }),
  finish() {
    set({ done: true, mode: null, revealing: false });
    save({ done: true, colorway: get().colorway });
  },
  runSetup: () => set({ mode: 'setup', revealing: false }),
}));
