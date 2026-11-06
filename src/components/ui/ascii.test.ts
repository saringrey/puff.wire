import { isValidElement, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { megaText } from './ascii';

describe('megaText', () => {
  it('leaves pure ASCII alone', () => {
    expect(megaText('READY WHEN')).toBe('READY WHEN');
  });

  it('spaces the symbols the pixel font lacks', () => {
    const parts = megaText('520°F') as ReactElement<{ className?: string; children?: string }>[];
    const glyphs = parts.filter((p) => isValidElement(p) && p.props.className === 'gw-glyph');
    expect(glyphs.map((g) => g.props.children)).toEqual(['°']);
  });
});
