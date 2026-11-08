/** Per-channel colour math for the dither pipeline. Channels are 0–255. */

export type RGB = [number, number, number];

const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function rgbCss([r, g, b]: RGB): string {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/** Rec. 601 luma, 0–1. */
export function luminance(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export interface Adjustments {
  brightness: number; // −100..100, 0 = unchanged
  contrast: number; // percent, 100 = unchanged (CSS contrast())
  saturation: number; // percent, 100 = unchanged
  grayscale: number; // percent desaturation
}

/**
 * Brightness → contrast → saturation → grayscale, in that order.
 * Contrast is a percentage around mid-grey, like CSS contrast(): the 21st.dev
 * render of the reference photo at contrast 115 matches this, while the 8-bit
 * 259-formula reading (×2.6) would crush that photo to black.
 */
export function adjust(r: number, g: number, b: number, a: Adjustments): RGB {
  const bOff = a.brightness * 2.55;
  r += bOff;
  g += bOff;
  b += bOff;

  const f = a.contrast / 100;
  r = clamp255(f * (r - 128) + 128);
  g = clamp255(f * (g - 128) + 128);
  b = clamp255(f * (b - 128) + 128);

  const s = a.saturation / 100;
  if (s !== 1) {
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = clamp255(l + (r - l) * s);
    g = clamp255(l + (g - l) * s);
    b = clamp255(l + (b - l) * s);
  }

  const gs = a.grayscale / 100;
  if (gs > 0) {
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r += (l - r) * gs;
    g += (l - g) * gs;
    b += (l - b) * gs;
  }
  return [r, g, b];
}
