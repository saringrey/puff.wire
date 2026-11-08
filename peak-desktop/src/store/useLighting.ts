import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AudioSource } from '../lighting/audioReactive';
import type { CustomPreset } from '../lighting/presets';
import { demoShow, type LightShow } from '../lighting/show';
import type { LightMode, ZoneColors } from '../services/types';

export type LightSource = 'off' | 'preset' | 'custom' | 'show' | 'audio' | 'screen' | 'hardware' | 'pad' | 'autopilot' | 'album';

import type { MusicStyle } from '../lighting/musicVisuals';
export type { MusicStyle };

export interface AutopilotSettings {
  presetIds: string[];
  everyS: number; // how long each scene plays when no music is listened to
  beats: number; // with music: switch every this many beats
  musicPump: boolean; // scenes breathe with the music while it plays
}

export interface PadSettings {
  colors: string[]; // eight pads
  mode: 'hold' | 'toggle';
  releaseMs: number; // fade after letting go
}

/** Album art: two colours from the cover of what is playing, animated on the device. */
export interface AlbumSettings {
  motion: 'flow' | 'breathe' | 'swap';
  speed: number; // 0.2–3
}

export interface AudioSettings {
  input: AudioSource;
  deviceId: string;
  sensitivity: number; // 0.5–3
  bass: string; // colour for the base ring
  mid: string; // under-glass
  high: string; // logo
  beatFlash: boolean;
  style: MusicStyle;
  /** Take the colours from the cover of what Spotify or Apple Music is playing. */
  albumColors: boolean;
  /** Detect drops (a big hit after a quiet build) and blow the lights up for a moment. */
  drops: boolean;
}

interface LightingState {
  source: LightSource;
  presetId: string;
  customPresets: CustomPreset[];
  customId: string | null;
  shows: LightShow[];
  showId: string | null;
  /** Restart the selected show whenever a heat session starts. */
  showFollowsSession: boolean;
  brightness: number; // 0–1 master
  hardwareMode: LightMode; // the device's own built-in modes
  hardwareColor: string;
  audio: AudioSettings;
  ambientPresetId: string;
  autopilot: AutopilotSettings;
  pad: PadSettings;
  album: AlbumSettings;
  /** Crossfade between scenes, ms; 0 cuts. */
  transitionMs: number;

  set<K extends keyof LightingState>(key: K, value: LightingState[K]): void;
  setAudio(patch: Partial<AudioSettings>): void;
  setAutopilot(patch: Partial<AutopilotSettings>): void;
  setPad(patch: Partial<PadSettings>): void;
  setAlbum(patch: Partial<AlbumSettings>): void;
  saveCustom(p: CustomPreset): void;
  deleteCustom(id: string): void;
  saveShow(s: LightShow): void;
  deleteShow(id: string): void;
}

const firstShow = demoShow();

export const useLighting = create<LightingState>()(
  persist(
    (set) => ({
      source: 'preset',
      presetId: 'night-field',
      customPresets: [
        { id: 'c-gold', name: 'Gold standard', pattern: 'breathe', colors: ['#d8b46a', '#f59e0b'], speed: 0.8, spread: 0.2 },
      ],
      customId: 'c-gold',
      shows: [firstShow],
      showId: firstShow.id,
      showFollowsSession: true,
      brightness: 0.85,
      hardwareMode: 'lantern',
      hardwareColor: '#d8b46a',
      audio: { input: 'system', deviceId: '', sensitivity: 1.4, bass: '#f59e0b', mid: '#8fa6d8', high: '#ffffff', beatFlash: true, style: 'bands', albumColors: true, drops: true },
      ambientPresetId: 'biolume',
      autopilot: { presetIds: ['aurora', 'sunset', 'biolume', 'tide', 'rainbow'], everyS: 20, beats: 32, musicPump: true },
      pad: { colors: ['#ff2d55', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#0a84ff', '#bf5af2', '#ffffff'], mode: 'hold', releaseMs: 350 },
      album: { motion: 'flow', speed: 1 },
      transitionMs: 900,
      set: (key, value) => set({ [key]: value } as Partial<LightingState>),
      setAudio: (patch) => set((s) => ({ audio: { ...s.audio, ...patch } })),
      setAutopilot: (patch) => set((s) => ({ autopilot: { ...s.autopilot, ...patch } })),
      setPad: (patch) => set((s) => ({ pad: { ...s.pad, ...patch } })),
      setAlbum: (patch) => set((s) => ({ album: { ...s.album, ...patch } })),
      saveCustom: (p) =>
        set((s) => ({
          customPresets: s.customPresets.some((x) => x.id === p.id) ? s.customPresets.map((x) => (x.id === p.id ? p : x)) : [...s.customPresets, p],
          customId: p.id,
        })),
      deleteCustom: (id) => set((s) => ({ customPresets: s.customPresets.filter((p) => p.id !== id), customId: s.customId === id ? null : s.customId })),
      saveShow: (show) =>
        set((s) => ({ shows: s.shows.some((x) => x.id === show.id) ? s.shows.map((x) => (x.id === show.id ? show : x)) : [...s.shows, show] })),
      deleteShow: (id) => set((s) => ({ shows: s.shows.filter((x) => x.id !== id), showId: s.showId === id ? null : s.showId })),
    }),
    {
      name: 'peak.lighting',
      version: 2,
      // v2: music styles, album colours, drops, Autopilot, Live pad, crossfades.
      migrate: (old) => {
        const o = old as Record<string, unknown> & { audio?: Record<string, unknown> };
        if (o.audio) o.audio = { style: 'bands', albumColors: true, drops: true, ...o.audio };
        return o as unknown as LightingState;
      },
      merge: (persisted, current) => ({ ...current, ...(persisted as object) }),
    },
  ),
);

/** Live, not persisted: what the engine is outputting right now. */
interface LightRuntime {
  zones: ZoneColors;
  error: string | null;
  ambient: boolean; // idle desk-art mode is active
  /** A preset being hovered or tried out: shown on the preview and the device until cleared. */
  preview: { kind: 'preset' | 'custom'; id: string } | null;
  /** Live pad: the pad lit now, when it was hit or let go, strobe, tapped tempo. */
  pad: { active: number | null; hitAt: number; releasedAt: number; last: number | null; strobe: boolean; bpm: number | null; bpmPulse: boolean };
  /** Lights fade out and switch off at `until` (ms since epoch), over `totalMs`. */
  sleep: { until: number; totalMs: number } | null;
  /** What Spotify or Apple Music is playing, with the colours taken from its cover. */
  nowPlaying: { title: string; artist: string; app: string; art: string | null; palette: string[] | null } | null;
  /** A drop is lighting up the room until this time (performance.now ms). */
  dropUntil: number;
  set(patch: Partial<Omit<LightRuntime, 'set'>>): void;
}

export const useLightRuntime = create<LightRuntime>((set) => ({
  zones: { base: [0, 0, 0], mid: [0, 0, 0], glass: [0, 0, 0], logo: [0, 0, 0] },
  error: null,
  ambient: false,
  preview: null,
  pad: { active: null, hitAt: 0, releasedAt: 0, last: null, strobe: false, bpm: null, bpmPulse: false },
  sleep: null,
  nowPlaying: null,
  dropUntil: 0,
  set: (patch) => set(patch),
}));
