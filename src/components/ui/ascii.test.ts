import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { megaText, noise } from './ascii';

type Part = ReactElement<{ className?: string; style?: { letterSpacing?: string }; children?: string }>;

/** Each run of text with the letter-spacing it gets (null = the default tracking). */
const runs = (node: ReactNode): [string, string | null][] =>
  (node as Part[]).map((p) => [String(p.props.children), isValidElement(p) && p.props.style ? (p.props.style.letterSpacing ?? null) : null]);

describe('megaText', () => {
  it('gives a narrow I its own width so DEVICE has no hole', () => {
    expect(runs(megaText('DEVICE'))).toEqual([
      ['DE', null],
      ['V', '-0.3125em'],
      ['I', '-0.4375em'],
      ['CE', null],
    ]);
  });

  it('keeps digits at one width so changing numbers do not shift', () => {
    expect(runs(megaText('1907'))).toEqual([['1907', null]]);
  });

  it('spaces the symbols the pixel font lacks at the mono width', () => {
    const parts = megaText('520°F') as Part[];
    const glyphs = parts.filter((p) => isValidElement(p) && p.props.className === 'gw-glyph');
    expect(glyphs.map((g) => g.props.children)).toEqual(['°']);
  });

  it('closes up word spaces and the dot in grey.wire', () => {
    expect(runs(megaText('grey.wire'))).toEqual([
      ['gr', null],
      ['ey', '-0.3125em'],
      ['.', '-0.5em'],
      ['w', null],
      ['i', '-0.3125em'],
      ['r', null],
      ['e', '-0.3125em'],
    ]);
    expect(runs(megaText('A B')).map(([, s]) => s)).toEqual(['-0.3125em', '-0.5em', null]);
  });
});

describe('noise', () => {
  it('only uses glyphs that fit the slot of the letter they stand in for', () => {
    for (let n = 0; n < 50; n++) {
      const out = noise('I.|', 0);
      expect('|[]!').toContain(out[0]);
      expect('|[]').toContain(out[1]);
      expect(out[2]).toBe('|');
    }
  });

  it('keeps spaces and settles the whole text at the end', () => {
    expect(noise('READY WHEN', 0)[5]).toBe(' ');
    expect(noise('READY WHEN', 1)).toBe('READY WHEN');
  });
});
