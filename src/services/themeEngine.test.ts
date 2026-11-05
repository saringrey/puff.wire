import { describe, expect, it } from 'vitest';
import { morphFor, parseTheme } from './themeEngine';

const SAMPLE = {
  themeName: 'Ghost Pearl',
  author: 'Sarin',
  version: '2.0',
  ditherCanvas: { tint: '#d8b46a', tintOpacity: 38, bgBlur: 12, contrast: 115, animStyle: 'ripple' },
  ledChoreography: {
    zones: {
      baseRing: [{ t: 0, color: '#10141a' }, { t: 30, color: '#f59e0b' }],
      underGlass: [{ t: 0, color: '#d8b46a' }],
      logo: [{ t: 0, color: '#ffffff' }],
      battery: [{ t: 0, color: '#d8b46a' }],
    },
  },
  soundpack: 'cyber-tactical',
  uiPalette: { cardBg: 'rgba(14, 16, 22, 0.65)', accent: '#d8b46a', border: 'rgba(255, 255, 255, 0.08)' },
};

describe('.pufftheme parsing', () => {
  it('accepts the documented example', () => {
    const t = parseTheme(JSON.stringify(SAMPLE));
    expect(t.themeName).toBe('Ghost Pearl');
    expect(t.ditherCanvas.contrast).toBe(115);
    expect(t.ledChoreography?.zones.baseRing).toHaveLength(2);
    expect(t.uiPalette?.cardBg).toBe('rgba(14, 16, 22, 0.65)');
    expect(t.soundpack).toBe('cyber-tactical');
  });
  it('drops invalid values instead of applying them', () => {
    const t = parseTheme(
      JSON.stringify({ themeName: 'x', ditherCanvas: { tint: 'red', contrast: 9999 }, uiPalette: { cardBg: 'url(evil)' }, soundpack: 'nope' }),
    );
    expect(t.ditherCanvas.tint).toBeUndefined();
    expect(t.ditherCanvas.contrast).toBe(200);
    expect(t.uiPalette?.cardBg).toBeUndefined();
    expect(t.soundpack).toBeUndefined();
  });
  it('rejects non-themes', () => {
    expect(() => parseTheme('nope')).toThrow();
    expect(() => parseTheme('{}')).toThrow();
  });
});

describe('profile morphing', () => {
  const base = { tint: '#d8b46a', accent: '#d8b46a' };
  it('goes lavender and calm for low-temp profiles', () => {
    const m = morphFor(470, base);
    expect(m.tint).toBe('#a78bfa');
    expect(m.intensity).toBeLessThan(1);
  });
  it('goes amber and fast for hot profiles', () => {
    const m = morphFor(560, base);
    expect(m.tint).toBe('#f59e0b');
    expect(m.speed).toBeGreaterThan(1);
  });
  it('keeps the theme tint in the middle', () => expect(morphFor(512.5, base).tint).toBe('#d8b46a'));
});
