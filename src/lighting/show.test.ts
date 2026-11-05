import { describe, expect, it } from 'vitest';
import { renderCustom } from './presets';
import { sampleShow, sampleTrack, type Keyframe } from './show';

const k = (t: number, color: string, ease: Keyframe['ease'] = 'linear'): Keyframe => ({ id: String(t), t, color, ease });

describe('light show sampling', () => {
  it('interpolates linearly, eases in, and steps', () => {
    expect(sampleTrack([k(0, '#000000'), k(10, '#ffffff')], 5)[0]).toBeCloseTo(127.5);
    expect(sampleTrack([k(0, '#000000'), k(10, '#ffffff', 'ease-in')], 5)[0]).toBeCloseTo(63.75);
    expect(sampleTrack([k(0, '#000000'), k(10, '#ffffff', 'step')], 9.9)[0]).toBe(0);
  });
  it('holds before the first and after the last keyframe, unsorted input ok', () => {
    const tr = [k(8, '#ffffff'), k(2, '#000000')];
    expect(sampleTrack(tr, 0)[0]).toBe(0);
    expect(sampleTrack(tr, 20)[0]).toBe(255);
  });
  it('loops shows', () => {
    const track = [k(0, '#000000'), k(10, '#ffffff')];
    const show = { id: 's', name: 's', durationS: 10, loop: true, tracks: { base: track, mid: track, glass: track, logo: track } };
    expect(sampleShow(show, 15).base[0]).toBeCloseTo(127.5);
  });
  it('strobe custom preset blinks', () => {
    const p = { id: 'x', name: 'x', pattern: 'strobe' as const, colors: ['#ffffff'], speed: 1, spread: 0 };
    expect(renderCustom(p, 0).base[0]).toBe(255);
    expect(renderCustom(p, 0.1).base[0]).toBe(0);
  });
});
