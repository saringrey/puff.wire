import type { Rgb, ZoneColors } from '../services/types';
import { COLORWAY, type Colorway } from './colorways';

/**
 * 32×32 pixel-art Peak Pro, coloured by the live LED zones. Used for the Dock
 * icon. Each row string is one pixel row: . empty, g glass, G glass highlight,
 * c chamber, b body, B body shade, L base ring LED, m battery-ring LED, o logo.
 */
const ART = [
  '................................',
  '..............gggg..............',
  '..............gGgg..............',
  '..............gGgg..............',
  '..............gGgg..............',
  '..............gGgg..............',
  '...........gggggggggg...........',
  '.........ggGGgggggggggg.........',
  '........ggGGg........ggg........',
  '.......ggGg............gg.......',
  '.......gGg.............gg.......',
  '.......gGg.............gg.......',
  '.......ggg.............gg.......',
  '........gg............gg........',
  '.........ggg........ggg.........',
  '...........gggggggggg...........',
  '.............gggggg.............',
  '............cccccccc............',
  '............cccccccc............',
  '..........bbbbbbbbbbbb..........',
  '.........bbbbbbbbbbbbbB.........',
  '........bbbbbbbbbbbbbbBB........',
  '........bbbbbbboobbbbbBB........',
  '........bbbbbbbbbbbbbbBB........',
  '........bmmmmmmmmmmmmmmB........',
  '........bbbbbbbbbbbbbbBB........',
  '........bbbbbbbbbbbbbbBB........',
  '.......LLLLLLLLLLLLLLLLLL.......',
  '.......bbbbbbbbbbbbbbbbBB.......',
  '........bbbbbbbbbbbbbbBB........',
  '................................',
  '................................',
];


const css = ([r, g, b]: Rgb, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Draw the icon into a canvas of `size` px (a multiple of 32 keeps pixels crisp). */
export function drawPixelRig(canvas: HTMLCanvasElement, size: number, finish: Colorway, z: ZoneColors): void {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const px = size / 32;
  ctx.imageSmoothingEnabled = false;

  // macOS-style rounded tile.
  ctx.fillStyle = '#0b0d13';
  ctx.beginPath();
  ctx.roundRect(px, px, size - 2 * px, size - 2 * px, px * 7);
  ctx.fill();

  // Under-glass glow behind the bulb.
  const glow = ctx.createRadialGradient(16 * px, 11 * px, 0, 16 * px, 11 * px, 9 * px);
  glow.addColorStop(0, css(z.glass, 0.85));
  glow.addColorStop(1, css(z.glass, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const spec = COLORWAY[finish];
  const f = { body: spec.body[2], shade: spec.body[3] };
  const color: Record<string, string> = {
    g: 'rgba(210,220,235,0.75)',
    G: 'rgba(255,255,255,0.95)',
    c: '#8a8d96',
    b: f.body,
    B: f.shade,
    L: css(z.base),
    m: css(z.mid),
    o: css(z.logo),
  };
  ART.forEach((row, y) => {
    for (let x = 0; x < 32; x++) {
      const c = color[row[x]!];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x * px, y * px, px, px);
    }
  });
}
