import type { Rgb, ZoneColors } from '../services/types';
import type { Bands } from './audioReactive';
import { hex, hsl, mix, noise1, palette, scale, zones } from './color';

/** How music drives the lights. */
export type MusicStyle = 'bands' | 'pulse' | 'rainbow' | 'strobe' | 'meter' | 'wave' | 'ember' | 'spectrum';

export interface MusicLook {
  style: MusicStyle;
  bass: string;
  mid: string;
  high: string;
  beatFlash: boolean;
}

/** A named look for music sync: a style plus its three colours, picked from a gallery. */
export interface MusicPreset extends MusicLook {
  id: string;
  name: string;
}

export const MUSIC_PRESETS: readonly MusicPreset[] = [
  { id: 'classic', name: 'Classic', style: 'bands', bass: '#f59e0b', mid: '#8fa6d8', high: '#ffffff', beatFlash: true },
  { id: 'neon-pulse', name: 'Neon Pulse', style: 'pulse', bass: '#ff2d95', mid: '#7c4dff', high: '#00e5ff', beatFlash: true },
  { id: 'club', name: 'Club Strobe', style: 'strobe', bass: '#ff1744', mid: '#e0e0ff', high: '#ffffff', beatFlash: true },
  { id: 'prism', name: 'Prism', style: 'rainbow', bass: '#ff0000', mid: '#00ff00', high: '#0000ff', beatFlash: true },
  { id: 'vu', name: 'VU Meter', style: 'meter', bass: '#1a237e', mid: '#00e676', high: '#ff1744', beatFlash: false },
  { id: 'spectrum', name: 'Spectrum', style: 'spectrum', bass: '#ff3d00', mid: '#00e5ff', high: '#d500f9', beatFlash: true },
  { id: 'ocean', name: 'Ocean Wave', style: 'wave', bass: '#0a3d91', mid: '#0a84ff', high: '#7ffcff', beatFlash: false },
  { id: 'campfire', name: 'Campfire', style: 'ember', bass: '#ff3d00', mid: '#ff9100', high: '#ffd180', beatFlash: false },
  { id: 'synthwave', name: 'Synthwave', style: 'bands', bass: '#ff00aa', mid: '#7c4dff', high: '#00e5ff', beatFlash: true },
  { id: 'toxic', name: 'Toxic', style: 'wave', bass: '#1b5e20', mid: '#39ff14', high: '#eaff00', beatFlash: true },
  { id: 'vapor', name: 'Vapor', style: 'pulse', bass: '#b388ff', mid: '#ff80ab', high: '#84ffff', beatFlash: false },
  { id: 'ice', name: 'Ice Strobe', style: 'strobe', bass: '#2979ff', mid: '#80d8ff', high: '#ffffff', beatFlash: true },
];

const clamp255 = (v: number) => Math.max(0, Math.min(255, v));

/** Energy ramp for the meter style: deep blue, cyan, green, yellow, red. */
const METER: Rgb[] = ['#1a237e', '#00b8d4', '#00e676', '#ffd600', '#ff1744'].map(hex);

/**
 * Turns audio bands into zone colours for one look. Each instance keeps its own beat glow and
 * motion, so the device and every gallery tile animate independently.
 */
export class MusicVisual {
  beatGlow = 0;
  private hue = 0;
  private phase = 0;
  private lastNow = 0;
  private demoBeat = -1;

  render(look: MusicLook, b: Bands, now: number): ZoneColors {
    const z = this.compute(look, b, now);
    return zones((n) => [clamp255(z[n][0]), clamp255(z[n][1]), clamp255(z[n][2])]);
  }

  private compute(look: MusicLook, b: Bands, now: number): ZoneColors {
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    if (b.beat) {
      this.beatGlow = 1;
      this.hue = (this.hue + 47) % 360;
    }
    this.beatGlow *= 0.85;
    const flash = look.beatFlash ? this.beatGlow : 0;
    const bass = hex(look.bass);
    const mid = hex(look.mid);
    const high = hex(look.high);
    // Motion speeds up with the music, so quiet passages drift and loud ones race.
    this.phase += dt * (0.6 + b.level * 3);

    switch (look.style) {
      case 'pulse': {
        const c = mix(bass, high, Math.min(1, b.high * 1.2));
        const k = Math.min(1, 0.08 + b.bass * 1.1 + flash * 0.5);
        return zones(() => scale(c, k));
      }
      case 'rainbow':
        return zones((_, i) => scale(hsl((this.hue + i * 25) % 360, 1, 0.5), Math.min(1, 0.2 + b.level * 1.2 + flash * 0.4)));
      case 'strobe': {
        const c = mix(mid, [255, 255, 255], 0.6);
        return zones((name) => scale(name === 'base' ? bass : c, this.beatGlow > 0.55 ? 1 : this.beatGlow * 0.25));
      }
      case 'meter': {
        const ramp = (v: number) => palette(METER, (Math.min(0.999, v) * (METER.length - 1)) / METER.length);
        return { base: ramp(b.bass), mid: ramp(b.level), glass: ramp(b.mid), logo: ramp(b.high) };
      }
      case 'wave': {
        // The three colours roll up through the zones; a kick pushes the wave forward.
        this.phase += flash * 0.08;
        const k = Math.min(1, 0.25 + b.level * 1.1 + flash * 0.3);
        return zones((_, i) => scale(palette([bass, mid, high], this.phase * 0.35 - i * 0.12), k));
      }
      case 'ember': {
        // Fire: warm flicker whose height follows the bass and whose sparks follow the highs.
        const t = now / 1000;
        const flick = (i: number) => 0.55 + 0.45 * noise1(t * (3 + b.level * 6) + i * 3.7, i);
        return {
          base: scale(mix(bass, mid, b.bass), Math.min(1, (0.35 + b.bass) * flick(0) + flash * 0.3)),
          mid: scale(mix(bass, mid, 0.5 + b.mid * 0.5), Math.min(1, (0.25 + b.mid) * flick(1))),
          glass: scale(mix(mid, high, b.high), Math.min(1, (0.15 + b.level) * flick(2))),
          logo: scale(high, Math.min(1, 0.1 + b.high * 1.4 * flick(3) + flash * 0.4)),
        };
      }
      case 'spectrum': {
        // Colour follows the brightness of the sound: bass-heavy reads warm, cymbals read cool.
        const total = b.bass + b.mid + b.high + 1e-6;
        const centroid = (b.mid * 0.5 + b.high) / total;
        const c = centroid < 0.5 ? mix(bass, mid, centroid * 2) : mix(mid, high, centroid * 2 - 1);
        const k = Math.min(1, 0.15 + b.level * 1.2 + flash * 0.4);
        return zones((_, i) => mix(scale(c, k), [255, 255, 255], flash * 0.25 * (i === 3 ? 1 : 0.3)));
      }
      default: {
        return {
          base: scale(bass, Math.min(1, b.bass * 1.2 + flash * 0.5)),
          mid: scale(mix(bass, mid, 0.5), b.level),
          glass: scale(mid, Math.min(1, b.mid * 1.3)),
          logo: mix(scale(high, b.high * 1.5), [255, 255, 255], flash * 0.3),
        };
      }
    }
  }

  /** A stand-in song for previews: four-on-the-floor kick at 124 bpm, offbeat hats, a wandering mid. */
  demo(now: number): Bands {
    const t = now / 1000;
    const beatLen = 60 / 124;
    const n = Math.floor(t / beatLen);
    const u = (t % beatLen) / beatLen;
    const bar = n % 16 < 12 ? 1 : 0.55; // a breakdown every four bars
    const bass = Math.exp(-u * 6) * 0.95 * bar;
    const high = Math.exp(-(((u + 0.5) % 1) * 14)) * 0.7 + 0.1 * noise1(t * 9, 2);
    const mid = 0.35 + 0.3 * noise1(t * 0.9, 1) + 0.15 * bass;
    const beat = n !== this.demoBeat && bar === 1;
    this.demoBeat = n;
    return { bass, mid, high, level: Math.min(1, (bass + mid + high) / 2), beat, spectrum: new Float32Array(0) };
  }
}

/** Which gallery preset the current settings match, if any. */
export function matchPreset(look: MusicLook): MusicPreset | null {
  return MUSIC_PRESETS.find((p) => p.style === look.style && p.bass === look.bass && p.mid === look.mid && p.high === look.high && p.beatFlash === look.beatFlash) ?? null;
}
