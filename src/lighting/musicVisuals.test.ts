import { describe, expect, it } from 'vitest';
import { ZONES } from '../services/types';
import { matchPreset, MUSIC_PRESETS, MusicVisual } from './musicVisuals';

describe('music visual presets', () => {
  it('have unique ids and names', () => {
    expect(new Set(MUSIC_PRESETS.map((p) => p.id)).size).toBe(MUSIC_PRESETS.length);
    expect(new Set(MUSIC_PRESETS.map((p) => p.name)).size).toBe(MUSIC_PRESETS.length);
  });

  it('every preset renders valid, moving colours to a beat', () => {
    for (const p of MUSIC_PRESETS) {
      const v = new MusicVisual();
      const peaks: number[] = [];
      for (let ms = 0; ms < 4000; ms += 33) {
        const z = v.render(p, v.demo(ms), ms);
        for (const n of ZONES) for (const c of z[n]) expect(Number.isFinite(c) && c >= 0 && c <= 255.5).toBe(true);
        peaks.push(Math.max(...ZONES.map((n) => Math.max(...z[n]))));
      }
      // Something on the rig must change with the music, or the look is not reacting.
      expect(Math.max(...peaks) - Math.min(...peaks), p.name).toBeGreaterThan(20);
    }
  });

  it('the stand-in song beats at 124 bpm', () => {
    const v = new MusicVisual();
    let beats = 0;
    for (let ms = 0; ms < 60_000; ms += 33) if (v.demo(ms).beat) beats++;
    // 124 kicks a minute, minus the breakdown bars (a quarter of the time).
    expect(beats).toBeGreaterThan(85);
    expect(beats).toBeLessThan(100);
  });

  it('matches settings back to their preset', () => {
    const p = MUSIC_PRESETS[3]!;
    expect(matchPreset({ ...p })?.id).toBe(p.id);
    expect(matchPreset({ ...p, bass: '#123456' })).toBeNull();
  });
});
