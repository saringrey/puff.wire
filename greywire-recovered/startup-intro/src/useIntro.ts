import { create } from 'zustand';

/** What the startup sequence shows: the full first-run setup, the short returning splash, or nothing. */
export type IntroMode = 'setup' | 'splash' | null;

export interface Colorway {
  id: string;
  name: string;
  body: string;
  swatch: string;
  metalness: number;
  roughness: number;
}

/** Peak Pro finishes the intro can preview. Values are tuned for the studio lighting, not Pantone. */
export const COLORWAYS: Colorway[] = [
  { id: 'onyx', name: 'Onyx', body: '#141418', swatch: '#141418', metalness: 0.55, roughness: 0.32 },
  { id: 'pearl', name: 'Pearl', body: '#ecebf2', swatch: '#f4f3f8', metalness: 0.2, roughness: 0.28 },
  { id: 'ultraviolet', name: 'Ultraviolet', body: '#6d3fd6', swatch: '#8b5cf6', metalness: 0.45, roughness: 0.3 },
  { id: 'desert', name: 'Desert', body: '#c9a982', swatch: '#d6b892', metalness: 0.3, roughness: 0.4 },
];

const KEY = 'greywire.intro';

interface Persisted {
  done: boolean;
  colorway: string;
}

/** Starts from the colourway greyWIRE last detected on the real device, when there is one. */
function deviceColorway(): string {
  try {
    const s = (JSON.parse(localStorage.getItem('peak.settings') ?? 'null') as { state?: { lastColorway?: string } } | null)?.state;
    const id = s?.lastColorway;
    if (id && COLORWAYS.some((c) => c.id === id)) return id;
  } catch {
    // Fall through.
  }
  return 'onyx';
}

function load(): Persisted {
  const fallback = { done: false, colorway: deviceColorway() };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fallback, ...(JSON.parse(raw) as Partial<Persisted>) };
  } catch {
    // Storage unavailable: treat as a first run.
  }
  return fallback;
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
  setColorway(id: string): void;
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
  beginReveal: () => set({ revealing: true }),
  finish() {
    set({ done: true, mode: null, revealing: false });
    save({ done: true, colorway: get().colorway });
  },
  runSetup: () => set({ mode: 'setup', revealing: false }),
}));
