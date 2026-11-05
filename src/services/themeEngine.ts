import { hex, mix, toHex } from '../lighting/color';
import { kfId, SHOW_MAX_S, type Keyframe, type LightShow } from '../lighting/show';
import { useLighting } from '../store/useLighting';
import { DEFAULT_DITHER, DEFAULT_PALETTE, useSettings, type DitherOverrides, type Palette, type SoundPack } from '../store/useSettings';
import type { Zone } from './types';

/** The shareable `.pufftheme` bundle: desktop look, LED choreography and sounds. */
export interface PuffTheme {
  themeName: string;
  author: string;
  version: string;
  ditherCanvas: Partial<DitherOverrides>;
  ledChoreography?: { zones: Partial<Record<ThemeZone, Array<{ t: number; color: string }>>> };
  soundpack?: string;
  uiPalette?: Partial<Palette>;
}

type ThemeZone = 'baseRing' | 'underGlass' | 'logo' | 'battery';

/** Theme zone names ↔ device brightness-register zones. */
const ZONE_MAP: Record<ThemeZone, Zone> = { baseRing: 'base', underGlass: 'glass', logo: 'logo', battery: 'mid' };

const PACK_IN: Record<string, SoundPack> = { 'cyber-tactical': 'cyber', cyber: 'cyber', '90s-os': 'retro', retro: 'retro', custom: 'custom', off: 'off' };
const PACK_OUT: Record<SoundPack, string> = { cyber: 'cyber-tactical', retro: '90s-os', custom: 'custom', off: 'off' };

const HEX = /^#[0-9a-f]{6}$/i;

export function buildTheme(): PuffTheme {
  const s = useSettings.getState();
  const L = useLighting.getState();
  const show = L.shows.find((x) => x.id === L.showId);
  const theme: PuffTheme = {
    themeName: s.themeName,
    author: s.nickname,
    version: '2.0',
    ditherCanvas: { ...s.dither },
    soundpack: PACK_OUT[s.soundPack],
    uiPalette: { ...s.palette },
  };
  if (show) {
    const zones: NonNullable<PuffTheme['ledChoreography']>['zones'] = {};
    for (const [tz, z] of Object.entries(ZONE_MAP) as Array<[ThemeZone, Zone]>) {
      zones[tz] = show.tracks[z].map((k) => ({ t: k.t, color: k.color }));
    }
    theme.ledChoreography = { zones };
  }
  return theme;
}

/** Validate untrusted JSON into a theme. Throws with a readable message. */
export function parseTheme(text: string): PuffTheme {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!raw || typeof raw !== 'object') throw new Error('This file is not a .pufftheme.');
  const o = raw as Record<string, unknown>;
  if (typeof o.themeName !== 'string' || !o.themeName.trim()) throw new Error('The theme has no themeName.');

  const dc = (o.ditherCanvas ?? {}) as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
  const ditherCanvas: Partial<DitherOverrides> = {};
  if (typeof dc.tint === 'string' && HEX.test(dc.tint)) ditherCanvas.tint = dc.tint;
  const tintOpacity = num(dc.tintOpacity, 0, 100);
  if (tintOpacity !== undefined) ditherCanvas.tintOpacity = tintOpacity;
  const bgBlur = num(dc.bgBlur, 0, 40);
  if (bgBlur !== undefined) ditherCanvas.bgBlur = bgBlur;
  const contrast = num(dc.contrast, 50, 200);
  if (contrast !== undefined) ditherCanvas.contrast = contrast;
  if (dc.animStyle === 'ripple' || dc.animStyle === 'wave' || dc.animStyle === 'pulse') ditherCanvas.animStyle = dc.animStyle;

  const theme: PuffTheme = {
    themeName: o.themeName.slice(0, 40),
    author: typeof o.author === 'string' ? o.author.slice(0, 40) : '',
    version: typeof o.version === 'string' ? o.version : '2.0',
    ditherCanvas,
  };
  if (typeof o.soundpack === 'string' && PACK_IN[o.soundpack]) theme.soundpack = o.soundpack;

  const up = (o.uiPalette ?? {}) as Record<string, unknown>;
  const palette: Partial<Palette> = {};
  if (typeof up.accent === 'string' && HEX.test(up.accent)) palette.accent = up.accent;
  if (typeof up.cardBg === 'string' && /^rgba?\([\d\s.,%]+\)$|^#[0-9a-f]{6,8}$/i.test(up.cardBg)) palette.cardBg = up.cardBg;
  if (typeof up.border === 'string' && /^rgba?\([\d\s.,%]+\)$|^#[0-9a-f]{6,8}$/i.test(up.border)) palette.border = up.border;
  theme.uiPalette = palette;

  const lc = (o.ledChoreography as { zones?: Record<string, unknown> } | undefined)?.zones;
  if (lc && typeof lc === 'object') {
    const zones: NonNullable<PuffTheme['ledChoreography']>['zones'] = {};
    for (const tz of Object.keys(ZONE_MAP) as ThemeZone[]) {
      const arr = lc[tz];
      if (!Array.isArray(arr)) continue;
      zones[tz] = arr
        .filter((k): k is { t: number; color: string } => !!k && typeof k.t === 'number' && typeof k.color === 'string' && HEX.test(k.color))
        .map((k) => ({ t: Math.min(SHOW_MAX_S, Math.max(0, k.t)), color: k.color }));
    }
    theme.ledChoreography = { zones };
  }
  return theme;
}

/** Apply a theme to settings, lighting and sounds. */
export function applyTheme(theme: PuffTheme): void {
  const s = useSettings.getState();
  s.set('themeName', theme.themeName);
  s.set('dither', { ...DEFAULT_DITHER, ...theme.ditherCanvas });
  s.set('palette', { ...DEFAULT_PALETTE, ...theme.uiPalette });
  if (theme.soundpack && PACK_IN[theme.soundpack]) s.set('soundPack', PACK_IN[theme.soundpack]!);

  const zones = theme.ledChoreography?.zones;
  if (zones && Object.keys(zones).length) {
    const tracks = { base: [], mid: [], glass: [], logo: [] } as Record<Zone, Keyframe[]>;
    let end = 0;
    for (const [tz, z] of Object.entries(ZONE_MAP) as Array<[ThemeZone, Zone]>) {
      tracks[z] = (zones[tz] ?? []).map((k) => ({ id: kfId(), t: k.t, color: k.color, ease: 'linear' as const }));
      for (const k of tracks[z]) end = Math.max(end, k.t);
    }
    const show: LightShow = { id: `show-${Date.now().toString(36)}`, name: theme.themeName, durationS: Math.max(10, Math.ceil(end) || 30), loop: true, tracks };
    const L = useLighting.getState();
    L.saveShow(show);
    L.set('showId', show.id);
  }
}

export function downloadTheme(): void {
  const theme = buildTheme();
  const blob = new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${theme.themeName.replace(/[^\w-]+/g, '-').toLowerCase() || 'theme'}.pufftheme`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- profile morphing

const COOL = hex('#a78bfa'); // frost violet for low-temp flavor profiles
const HOT = hex('#f59e0b'); // amber for high-temp cloud profiles
const LOW_F = 475;
const HIGH_F = 550;

/** Look for a profile temperature: cool and calm at ≤475°F, hot and fast at ≥550°F. */
export function morphFor(targetF: number | null, base: { tint: string; accent: string }) {
  if (targetF === null) return { tint: base.tint, accent: base.accent, intensity: 1, speed: 1 };
  const u = Math.max(0, Math.min(1, (targetF - LOW_F) / (HIGH_F - LOW_F)));
  const pick = (mid: string) => toHex(u < 0.5 ? mix(COOL, hex(mid), u * 2) : mix(hex(mid), HOT, (u - 0.5) * 2));
  return { tint: pick(base.tint), accent: pick(base.accent), intensity: 0.7 + 0.65 * u, speed: 0.8 + 0.5 * u };
}

/** Push palette colours into the CSS variables the UI is styled with. */
export function applyPalette(p: Palette, accent: string = p.accent): void {
  const root = document.documentElement.style;
  root.setProperty('--color-accent', accent);
  root.setProperty('--card-bg', p.cardBg);
  root.setProperty('--card-border', p.border);
}
