import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SessionEvent } from '../services/events';

export type TempUnit = 'F' | 'C';
export type Visualizer = 'dial' | 'hourglass' | 'column' | 'spectrum' | 'clock';
export type SoundPack = 'off' | 'retro' | 'cyber' | 'custom';
import { detectColorway, type Colorway } from '../lib/colorways';

/** Device colourway for the rig preview and Dock icon; 'auto' reads it from the device when it can. */
export type Finish = 'auto' | Colorway;
export type Glassware = 'none' | 'recycler' | 'drytop' | 'chugger' | 'stock';
export type AtomizerBadge = '3dxl-gold' | 'pearl' | 'standard-3d' | 'auto';

export interface Palette {
  accent: string;
  cardBg: string;
  border: string;
}

export const DEFAULT_PALETTE: Palette = {
  accent: '#d8b46a',
  cardBg: 'rgba(14, 16, 22, 0.65)',
  border: 'rgba(255, 255, 255, 0.08)',
};

export interface DitherOverrides {
  tint: string;
  tintOpacity: number;
  bgBlur: number;
  contrast: number;
  animStyle: 'ripple' | 'wave' | 'pulse';
}

export const DEFAULT_DITHER: DitherOverrides = {
  tint: '#d8b46a',
  tintOpacity: 38,
  bgBlur: 12,
  contrast: 115,
  animStyle: 'ripple',
};

export interface LastSeen {
  name: string;
  batteryPct: number | null;
  charging: boolean | null;
  dabs: number | null;
  /** When these were read (ms epoch). */
  at: number;
}

interface SettingsState {
  unit: TempUnit;
  /** The colourway of the last Peak that connected, so the device view is right while offline. */
  lastColorway: Colorway | null;
  /** What the last Peak said about itself, for the welcome screen at the next launch. */
  lastSeen: LastSeen | null;
  /** Startup checklist: macOS already granted system-audio capture / app control. */
  musicAllowed: boolean;
  albumAllowed: boolean;
  visualizer: Visualizer;

  nickname: string;
  serialTag: string;
  glassware: Glassware;
  atomizerBadge: AtomizerBadge;

  soundPack: SoundPack;
  volume: number; // 0–1
  /** Which events have a custom file stored (files live in IndexedDB). */
  customSounds: Partial<Record<SessionEvent, string>>; // event → file name

  palette: Palette;
  dither: DitherOverrides;
  themeName: string;
  profileMorph: boolean;
  /** Background photo stored in IndexedDB under this key, or null for the bundled photo. */
  customBackground: boolean;

  menuBar: boolean;
  hotkeys: boolean;
  dockIcon: boolean;
  dockFinish: Finish;

  ambientArt: boolean;
  ambientAfterMin: number;

  dockMode: boolean;
  dockThreshold: number;
  dockWebhook: string;

  watchBridge: boolean;
  watchPort: number;

  /** Lower frame rates: never, automatically on battery power, or always. */
  powerSaver: 'off' | 'battery' | 'always';
  /** System notifications for ready / done when the app is not in front. */
  notify: boolean;
  autoReconnect: boolean;
  /** Remind to clean the chamber after this many dabs; 0 turns it off. */
  cleanEvery: number;
  /** Lifetime dab count when the chamber was last marked clean. */
  cleanedAtDabs: number | null;

  thermalSeconds: number; // lifetime heater-on time tracked by the app
  /** First and latest cold chamber resistance seen, for drift tracking. */
  chamberBaseline: { ohm: number; at: number } | null;
  chamberLatest: { ohm: number; at: number } | null;

  set<K extends keyof SettingsState>(key: K, value: SettingsState[K]): void;
  addThermalSeconds(s: number): void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      unit: 'F',
      lastColorway: null,
      lastSeen: null,
      musicAllowed: false,
      albumAllowed: false,
      visualizer: 'dial',
      nickname: '', // empty shows the name stored on the device
      serialTag: '',
      glassware: 'stock',
      atomizerBadge: 'auto',
      soundPack: 'cyber',
      volume: 0.6,
      customSounds: {},
      palette: DEFAULT_PALETTE,
      dither: DEFAULT_DITHER,
      themeName: 'Night Field',
      profileMorph: true,
      customBackground: false,
      menuBar: true,
      hotkeys: true,
      dockIcon: true,
      dockFinish: 'auto',
      ambientArt: true,
      ambientAfterMin: 3,
      dockMode: false,
      dockThreshold: 80,
      dockWebhook: '',
      watchBridge: false,
      watchPort: 8787,
      powerSaver: 'battery',
      notify: true,
      autoReconnect: true,
      cleanEvery: 40,
      cleanedAtDabs: null,
      thermalSeconds: 0,
      chamberBaseline: null,
      chamberLatest: null,
      set: (key, value) => set({ [key]: value } as Partial<SettingsState>),
      addThermalSeconds: (s) => set((st) => ({ thermalSeconds: st.thermalSeconds + s })),
    }),
    {
      name: 'peak.settings',
      version: 5,
      // v2: the nameplate and colourway now come from the device unless the user set them.
      migrate: (old, version) => {
        const o = old as Record<string, unknown>;
        if (version < 2) {
          if (o.nickname === 'Peak Pro') o.nickname = '';
          if (o.dockFinish === 'onyx') o.dockFinish = 'auto';
        }
        // v3: the simulator no longer sticks; connecting goes to the real Peak unless asked.
        if (version < 3) o.mockMode = null;
        // v4: the simulator is gone.
        delete o.mockMode;
        o.lastColorway ??= null;
        // v5: the welcome screen remembers the last Peak's name, battery and dab count.
        o.lastSeen ??= null;
        return o as unknown as SettingsState;
      },
    },
  ),
);

/**
 * The colourway to draw: the user's pick, or what the connected device says it is. Before any device
 * has connected it is the owner's own Peak, the Pearl, so the intro and the Device tab open on the real
 * thing instead of a stand-in finish.
 */
export function resolveColorway(finish: Finish, model: string | null | undefined, name: string | null | undefined, remembered: Colorway | null = null): Colorway {
  if (finish !== 'auto') return finish;
  return detectColorway(model, name) ?? remembered ?? 'pearl';
}
