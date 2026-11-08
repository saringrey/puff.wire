import { ZONES, type Rgb, type Zone, type ZoneColors } from '../services/types';
import { hex, mix } from './color';

export type Ease = 'linear' | 'ease-in' | 'step';

export interface Keyframe {
  id: string;
  t: number; // seconds
  color: string;
  ease: Ease; // how we arrive at this keyframe from the previous one
}

/** A keyframed light show: one track per LED zone, up to 120 s, optionally looping. */
export interface LightShow {
  id: string;
  name: string;
  durationS: number;
  loop: boolean;
  tracks: Record<Zone, Keyframe[]>;
}

export const SHOW_MAX_S = 120;

let n = 0;
export const kfId = (): string => `k${Date.now().toString(36)}${(n++).toString(36)}`;

export function sampleTrack(track: Keyframe[], t: number): Rgb {
  if (track.length === 0) return [0, 0, 0];
  const kfs = [...track].sort((a, b) => a.t - b.t);
  if (t <= kfs[0]!.t) return hex(kfs[0]!.color);
  for (let i = 1; i < kfs.length; i++) {
    const b = kfs[i]!;
    if (t < b.t) {
      const a = kfs[i - 1]!;
      const u = (t - a.t) / (b.t - a.t);
      const e = b.ease === 'step' ? 0 : b.ease === 'ease-in' ? u * u : u;
      return mix(hex(a.color), hex(b.color), e);
    }
  }
  return hex(kfs[kfs.length - 1]!.color);
}

export function sampleShow(show: LightShow, t: number): ZoneColors {
  const time = show.loop ? t % show.durationS : Math.min(t, show.durationS);
  const out = {} as ZoneColors;
  for (const z of ZONES) out[z] = sampleTrack(show.tracks[z], time);
  return out;
}

export function demoShow(): LightShow {
  const k = (t: number, color: string, ease: Ease = 'linear'): Keyframe => ({ id: kfId(), t, color, ease });
  return {
    id: `show-${Date.now().toString(36)}`,
    name: 'Ghost pearl',
    durationS: 30,
    loop: true,
    tracks: {
      base: [k(0, '#10141a'), k(10, '#f59e0b', 'ease-in'), k(20, '#d8b46a'), k(30, '#10141a')],
      mid: [k(0, '#d8b46a'), k(15, '#3a2a10'), k(30, '#d8b46a')],
      glass: [k(0, '#8fa6d8'), k(12, '#e8ecf5'), k(24, '#1b2a4a'), k(30, '#8fa6d8')],
      logo: [k(0, '#ffffff'), k(15, '#ffffff', 'step'), k(16, '#202020', 'step'), k(30, '#ffffff', 'step')],
    },
  };
}
