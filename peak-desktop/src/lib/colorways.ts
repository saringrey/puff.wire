/**
 * Peak Pro colourways. The Peak reports a numeric model code at Lorax `/p/sys/hw/mdcd`
 * (also GATT 0x2A24); `modelFromCode` maps it to the product name and colourway, merging the
 * tables in HA-Puff puffco_ble, puffcopc and desk_Puff. Words in the name are a fallback.
 */

export const COLORWAYS = ['onyx', 'pearl', 'plasma', 'desert', 'guardian', 'flourish', 'indiglow', 'opal', 'ultraviolet', 'storm', 'daybreak'] as const;
export type Colorway = (typeof COLORWAYS)[number];

export interface ColorwaySpec {
  label: string;
  body: [string, string, string, string]; // left shadow, highlight, mid, right shadow
  foot: string; // the band the base light shines out of
  metal: [string, string, string];
  glassTint: string; // rgba, the faint body colour of the glass
}

export const COLORWAY: Record<Colorway, ColorwaySpec> = {
  onyx: { label: 'Onyx', body: ['#08090b', '#3c3e45', '#1a1b20', '#060708'], foot: '#050506', metal: ['#2b2d33', '#c9ccd4', '#3b3e46'], glassTint: 'rgba(200,215,235,0.06)' },
  pearl: { label: 'Pearl', body: ['#8f8a80', '#f6f2ea', '#d9d4c9', '#7d786f'], foot: '#c9c3b7', metal: ['#7c7f86', '#f1f2f5', '#9a9da4'], glassTint: 'rgba(230,236,245,0.08)' },
  desert: { label: 'Desert', body: ['#6e5a42', '#e3cfae', '#bba27d', '#5c4a35'], foot: '#4e3f2d', metal: ['#6e6152', '#e9dcc6', '#8d7d68'], glassTint: 'rgba(240,220,190,0.07)' },
  guardian: { label: 'Guardian', body: ['#0f1a14', '#4c6b58', '#24372c', '#0b130e'], foot: '#09100c', metal: ['#2f3a33', '#c4d2c8', '#46564b'], glassTint: 'rgba(190,230,205,0.07)' },
  flourish: { label: 'Flourish', body: ['#7a5560', '#f3d4da', '#d8a9b4', '#664550'], foot: '#5a3c46', metal: ['#7a6a70', '#f4e6ea', '#9d8a90'], glassTint: 'rgba(250,215,225,0.08)' },
  indiglow: { label: 'Indiglow', body: ['#06070d', '#2c3252', '#141831', '#05060a'], foot: '#04050a', metal: ['#272b3d', '#b8c2ec', '#3a4160'], glassTint: 'rgba(150,170,255,0.09)' },
  opal: { label: 'Opal', body: ['#8d93a0', '#fbf8ff', '#dde3ef', '#7b8190'], foot: '#c4cad8', metal: ['#7e8496', '#f6f4ff', '#a3a9bb'], glassTint: 'rgba(225,235,255,0.1)' },
  storm: { label: 'Storm', body: ['#1b1f26', '#6b7584', '#3a414c', '#14171c'], foot: '#101318', metal: ['#3a3f48', '#d0d6de', '#525a66'], glassTint: 'rgba(200,215,235,0.07)' },
  daybreak: { label: 'Daybreak', body: ['#7d5a4c', '#f6d8c4', '#dcae94', '#68493d'], foot: '#5c4136', metal: ['#7d6e66', '#f5e8df', '#a08f86'], glassTint: 'rgba(250,220,200,0.08)' },
  // Limited edition: violet base, a copper-to-pink chamber cover, glass from ember to deep purple.
  plasma: { label: 'Plasma', body: ['#2a0b5c', '#8b45f5', '#5b1fc4', '#1d0645'], foot: '#c8bfe6', metal: ['#7a2e22', '#ffb08f', '#c95a46'], glassTint: 'rgba(170,110,255,0.12)' },
  ultraviolet: { label: 'Ultraviolet', body: ['#150c24', '#5b3f8c', '#2d1d4a', '#0f081a'], foot: '#0c0614', metal: ['#2e2640', '#d2c4f0', '#463a60'], glassTint: 'rgba(200,170,255,0.09)' },
};

/** Find a colourway word in what the device told us about itself. */
export function detectColorway(...hints: Array<string | null | undefined>): Colorway | null {
  const text = hints.filter(Boolean).join(' ').toLowerCase();
  return COLORWAYS.find((c) => text.includes(c)) ?? null;
}

/** Model codes read from `/p/sys/hw/mdcd`. Unknown codes fall back to a plain Peak Pro. */
const MODEL_CODES: Record<number, { name: string; colorway: Colorway }> = {
  0: { name: 'Peak Pro', colorway: 'onyx' },
  1: { name: 'Opal Peak Pro', colorway: 'opal' },
  2: { name: 'Indiglow Peak Pro', colorway: 'indiglow' },
  4: { name: 'Guardian Peak Pro', colorway: 'guardian' },
  12: { name: 'Pearl Peak Pro', colorway: 'pearl' },
  13: { name: 'Onyx Peak Pro', colorway: 'onyx' },
  15: { name: 'Desert Peak Pro', colorway: 'desert' },
  17: { name: 'Flourish Peak Pro', colorway: 'flourish' },
  19: { name: 'Storm Peak Pro', colorway: 'storm' },
  21: { name: 'Peak Pro', colorway: 'onyx' },
  22: { name: 'Opal Peak Pro', colorway: 'opal' },
  23: { name: 'Daybreak Peak Pro', colorway: 'daybreak' },
  25: { name: 'Guardian Peak Pro', colorway: 'guardian' },
  26: { name: 'Guardian Peak Pro', colorway: 'guardian' },
  51: { name: 'Peak Pro', colorway: 'onyx' },
  71: { name: 'Onyx Peak Pro', colorway: 'onyx' },
  72: { name: 'Pearl Peak Pro', colorway: 'pearl' },
  74: { name: 'Desert Peak Pro', colorway: 'desert' },
};

export function modelFromCode(code: number | null): { name: string; colorway: Colorway } | null {
  if (code === null) return null;
  return MODEL_CODES[code] ?? { name: 'Peak Pro', colorway: 'onyx' };
}

/** `/p/sys/hw/mdcd` is a uint32 on most firmware, a single byte on some, ASCII digits over GATT. */
export function parseModelCode(b: Uint8Array | string | null): number | null {
  if (b === null) return null;
  if (typeof b === 'string') return /^\s*\d+\s*$/.test(b) ? Number(b.trim()) : null;
  if (b.length >= 4) return new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true);
  if (b.length >= 1) return b[0]!;
  return null;
}
