import { create } from 'zustand';
import type { DevicePhoto } from '../components/lighting/RigPreview';
import { photoFor } from '../components/lighting/RigPreview';
import { resolveColorway, useSettings } from '../store/useSettings';
import { resetLeave } from './host';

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

interface Stored {
  done: boolean;
  /** When grey.wire was last opened, for "Back already" / "Long time no see". */
  openedAt?: number;
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    // Storage unavailable: treat as a first run.
    return null;
  }
}

function write(p: Stored): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Session only.
  }
}

/** The finish grey.wire detected on the real device (or the one picked in Settings). */
function deviceColorway(): DevicePhoto {
  const s = useSettings.getState();
  return photoFor(resolveColorway(s.dockFinish, null, null, s.lastColorway));
}

/** The previous launch's time, read once; this launch is recorded straight away. */
const stored = read();
export const previousOpenAt: number | null = typeof stored?.openedAt === 'number' ? stored.openedAt : null;
write({ done: !!stored?.done, openedAt: Date.now() });

function save(done: boolean): void {
  write({ done, openedAt: read()?.openedAt ?? Date.now() });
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
  /**
   * Plays the intro again over the running app (Settings → Startup). 'setup' starts over as a first
   * run: until it is finished or skipped, the next launch runs the setup too.
   */
  replay(mode: 'setup' | 'splash'): void;
}

const done = !!stored?.done;

export const useIntro = create<IntroState>((set, get) => ({
  // Every launch opens on the user's own Peak; "Customise me" only previews other finishes.
  done,
  colorway: deviceColorway(),
  mode: done ? 'splash' : 'setup',
  revealing: false,
  setColorway: (id) => set({ colorway: id }),
  resetColorway: () => get().setColorway(deviceColorway()),
  beginReveal: () => set({ revealing: true }),
  finish() {
    set({ done: true, mode: null, revealing: false });
    save(true);
  },
  runSetup: () => set({ mode: 'setup', revealing: false }),
  replay(mode) {
    if (get().mode !== null) return;
    resetLeave();
    if (mode === 'setup') save(false);
    set({ mode, done: mode === 'splash', revealing: false, colorway: deviceColorway() });
  },
}));
