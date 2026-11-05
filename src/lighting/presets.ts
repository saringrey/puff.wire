import type { Rgb, ZoneColors } from '../services/types';
import { hex, hsl, mix, noise1, palette, scale, zones } from './color';

/** What a dynamic preset can react to besides time. */
export interface LightEnv {
  tempF: number | null;
  targetF: number | null;
  phase: 'IDLE' | 'PREHEAT' | 'ACTIVE' | 'FADE' | null;
  progress: number; // 0–1 through the timed part of a session
  draw: number; // 0–100
}

export interface PresetDef {
  id: string;
  name: string;
  description: string;
  swatch: string[]; // for the preview chip
  render(t: number, env: LightEnv): ZoneColors;
}

const AMBER = hex('#f59e0b');
const GOLD = hex('#d8b46a');

const breathe = (t: number, period: number) => 0.5 - 0.5 * Math.cos((t / period) * Math.PI * 2);

export const BUILT_IN_PRESETS: PresetDef[] = [
  {
    id: 'night-field',
    name: 'Night field',
    description: 'Deep blue sky with a slow silver shimmer.',
    swatch: ['#1b2a4a', '#8fa6d8', '#e8ecf5'],
    render: (t) =>
      zones((_, i) => {
        const s = noise1(t * 0.35 + i * 3.1, i);
        return mix(hex('#14203c'), hex('#b8c8ee'), 0.25 + 0.6 * s * s);
      }),
  },
  {
    id: 'ember-breath',
    name: 'Ember breath',
    description: 'Amber that breathes in and out, strongest at the base.',
    swatch: ['#3a1d05', '#f59e0b'],
    render: (t) => {
      const b = breathe(t, 4.5);
      return zones((z) => scale(AMBER, (z === 'base' ? 0.35 : 0.2) + (z === 'base' ? 0.65 : 0.5) * b));
    },
  },
  {
    id: 'candle',
    name: 'Candle flicker',
    description: 'Warm, uneven flicker like a live flame.',
    swatch: ['#ff9a3c', '#ffcf7a'],
    render: (t) =>
      zones((_, i) => {
        const f = 0.55 + 0.45 * noise1(t * 7 + i * 1.7, 3) * noise1(t * 2.3 + i, 9);
        return scale(mix(hex('#ff7a1a'), hex('#ffd27a'), noise1(t * 1.5 + i, 5)), f);
      }),
  },
  {
    id: 'biolume',
    name: 'Bioluminescent drift',
    description: 'Teal and violet drifting slowly between zones.',
    swatch: ['#0ff0c8', '#4b6bff', '#a64bff'],
    render: (t) =>
      zones((_, i) => {
        const c = palette([hex('#08e0b8'), hex('#2a66ff'), hex('#9d4bff')], t * 0.04 + i * 0.18);
        return scale(c, 0.35 + 0.65 * noise1(t * 0.5 + i * 2.2, 7));
      }),
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Green and violet curtains rolling upward.',
    swatch: ['#2bff88', '#22c3ff', '#b14bff'],
    render: (t) => zones((_, i) => palette([hex('#2bff88'), hex('#22c3ff'), hex('#b14bff')], t * 0.08 - i * 0.12)),
  },
  {
    id: 'tide',
    name: 'Ocean tide',
    description: 'A blue wave that travels from the base to the logo.',
    swatch: ['#03264d', '#2a9df4'],
    render: (t) => zones((_, i) => mix(hex('#03264d'), hex('#6cc4ff'), 0.5 + 0.5 * Math.sin(t * 1.6 - i * 1.1))),
  },
  {
    id: 'sunset',
    name: 'Sunset fade',
    description: 'Orange through magenta to violet, slowly.',
    swatch: ['#ff6a00', '#ff2e88', '#6a2eff'],
    render: (t) => zones((_, i) => palette([hex('#ff6a00'), hex('#ff2e88'), hex('#6a2eff')], t * 0.03 + i * 0.08)),
  },
  {
    id: 'rainbow',
    name: 'Rainbow orbit',
    description: 'Full spectrum spinning around the rig.',
    swatch: ['#ff0040', '#00ff80', '#4000ff'],
    render: (t) => zones((_, i) => hsl((t * 60 + i * 90) % 360, 1, 0.5)),
  },
  {
    id: 'heartbeat',
    name: 'Heartbeat',
    description: 'A red double pulse, about 70 beats a minute.',
    swatch: ['#300008', '#ff2040'],
    render: (t) => {
      const p = t % 0.86;
      const k = Math.exp(-((p - 0.05) ** 2) / 0.002) + 0.7 * Math.exp(-((p - 0.25) ** 2) / 0.002);
      return zones(() => scale(hex('#ff2040'), 0.12 + 0.88 * Math.min(1, k)));
    },
  },
  {
    id: 'thermal',
    name: 'Thermal glow',
    description: 'Follows the chamber: cool blue when cold, gold at temp, red when hot.',
    swatch: ['#3a7bff', '#d8b46a', '#ff3b1a'],
    render: (_t, env) => {
      const f = env.tempF ?? 70;
      const u = Math.max(0, Math.min(1, (f - 80) / 520));
      const c = u < 0.75 ? mix(hex('#3a7bff'), GOLD, u / 0.75) : mix(GOLD, hex('#ff3b1a'), (u - 0.75) / 0.25);
      return zones((z) => (z === 'base' ? c : scale(c, 0.75)));
    },
  },
  {
    id: 'progress',
    name: 'Session progress',
    description: 'Zones fill as the session runs; pulses when you draw.',
    swatch: ['#2b2b2b', '#d8b46a', '#ffffff'],
    render: (t, env) => {
      if (!env.phase || env.phase === 'IDLE') return zones(() => scale(GOLD, 0.15 + 0.1 * breathe(t, 5)));
      if (env.phase === 'PREHEAT') return zones((_, i) => scale(AMBER, 0.2 + 0.8 * breathe(t + i * 0.2, 1.2)));
      const filled = env.progress * 4;
      const kick = env.draw / 100;
      return zones((_, i) => {
        const on = Math.max(0, Math.min(1, filled - i));
        return mix(scale(GOLD, 0.12 + 0.88 * (1 - on)), hex('#ffffff'), kick * 0.6);
      });
    },
  },
  {
    id: 'dither-rain',
    name: 'Dither rain',
    description: 'Sparse silver sparkles falling down the rig.',
    swatch: ['#0a0f1a', '#cfd8ff'],
    render: (t) =>
      zones((_, i) => {
        const drop = noise1(t * 3 - i * 0.9, 11);
        const spark = drop > 0.78 ? (drop - 0.78) / 0.22 : 0;
        return mix(hex('#0a1020'), hex('#dfe6ff'), spark);
      }),
  },
];

/** Presets suited to the idle desk-art mode. */
export const AMBIENT_PRESETS = ['biolume', 'candle', 'dither-rain', 'night-field'];

// ---------------------------------------------------------------- custom presets

export type Pattern = 'solid' | 'breathe' | 'wave' | 'flicker' | 'cycle' | 'strobe';

export interface CustomPreset {
  id: string;
  name: string;
  pattern: Pattern;
  colors: string[]; // 1–4 hex colours
  speed: number; // 0.2–3, cycles-ish per second scale
  spread: number; // 0–1 phase offset between zones
}

export const PATTERN_LABEL: Record<Pattern, string> = {
  solid: 'Solid',
  breathe: 'Breathe',
  wave: 'Wave',
  flicker: 'Flicker',
  cycle: 'Colour cycle',
  strobe: 'Strobe',
};

export function renderCustom(p: CustomPreset, t: number): ZoneColors {
  const cols: Rgb[] = (p.colors.length ? p.colors : ['#ffffff']).map(hex);
  const s = p.speed;
  return zones((_, i) => {
    const ph = i * p.spread;
    const c = cols[i % cols.length]!;
    switch (p.pattern) {
      case 'solid':
        return c;
      case 'breathe':
        return scale(c, 0.1 + 0.9 * breathe(t * s + ph * 4, 3));
      case 'wave':
        return palette(cols, t * s * 0.25 - ph);
      case 'flicker':
        return scale(c, 0.35 + 0.65 * noise1(t * s * 6 + i * 2.3, i));
      case 'cycle':
        return palette(cols, t * s * 0.1 + ph);
      case 'strobe':
        return ((t * s * 4 + ph * 2) % 1) < 0.18 ? c : [0, 0, 0];
    }
  });
}
