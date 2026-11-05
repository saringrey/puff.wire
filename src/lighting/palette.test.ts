import { describe, expect, it } from 'vitest';
import { paletteFromPixels } from './palette';

const px = (...cols: Array<[number, number, number, number]>) => cols.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());

describe('paletteFromPixels', () => {
  it('ranks the dominant vivid colours and lifts them for LEDs', () => {
    const p = paletteFromPixels(px([200, 20, 20, 60], [20, 20, 180, 30], [128, 128, 128, 200]), 2);
    const [red, blue] = p.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    expect(red![0]).toBeGreaterThan(230); // red first: it covers more of the image
    expect(red![2]).toBeLessThan(30);
    expect(blue![2]).toBeGreaterThan(230);
    expect(blue![0]).toBeLessThan(30);
  });
  it('falls back to white for a colourless image', () => {
    expect(paletteFromPixels(px([90, 90, 90, 50]), 2)).toEqual(['#ffffff', '#ffffff']);
  });
});
