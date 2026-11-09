/** The 21st.dev "my" ASCII/dither recipe, typed and bound verbatim. */

export interface Toggle {
  enabled: boolean;
  intensity: number;
}

export type PfxKey = 'bloom' | 'glitch' | 'filmDust' | 'halftone' | 'pixelate' | 'vignette' | 'chromatic' | 'filmGrain' | 'scanLines';

export interface DitherConfig {
  pfx: Record<PfxKey, Toggle>;
  mask: { enabled: boolean; invert: boolean; dataUrl: string | null };
  tint: string;
  bgBlur: number;
  bgMode: 'blur' | 'solid' | 'original' | 'none';
  invert: boolean;
  lights: { enabled: boolean; points: Array<{ x: number; y: number; radius: number; intensity: number }> };
  charSet: string;
  density: number;
  animated: boolean;
  blurType: string;
  cellSize: number;
  contrast: number;
  coverage: number;
  animSpeed: Toggle;
  animStyle: 'wave' | 'pulse' | 'shimmer' | 'ripple' | 'flicker';
  bgOpacity: number;
  blurAngle: number;
  grayscale: number;
  lensFocus: number;
  tiltFocus: number;
  toneCurve: Array<{ x: number; y: number }>;
  blurAmount: number;
  brightness: number;
  renderMode: 'dither';
  saturation: number;
  styleBlend: GlobalCompositeOperation;
  blurCenterX: number;
  blurCenterY: number;
  customChars: string;
  tiltFeather: number;
  tintOpacity: number;
  edgeEmphasis: number;
  overlayBlend: GlobalCompositeOperation;
  tiltPosition: number;
  animIntensity: Toggle;
  progressiveReverse: boolean;
  progressivePosition: number;
  directionalBothSides: boolean;
}

export const DITHER_CONFIG: DitherConfig = {
  pfx: {
    bloom: { enabled: true, intensity: 45 },
    glitch: { enabled: false, intensity: 20 },
    filmDust: { enabled: false, intensity: 20 },
    halftone: { enabled: false, intensity: 20 },
    pixelate: { enabled: false, intensity: 15 },
    vignette: { enabled: true, intensity: 55 },
    chromatic: { enabled: false, intensity: 15 },
    filmGrain: { enabled: false, intensity: 30 },
    scanLines: { enabled: false, intensity: 40 },
  },
  mask: { enabled: false, invert: false, dataUrl: null },
  tint: '#d8b46a',
  bgBlur: 12,
  bgMode: 'blur',
  invert: false,
  lights: { points: [], enabled: false },
  charSet: 'standard',
  density: 0,
  animated: true,
  blurType: 'off',
  cellSize: 13,
  contrast: 115,
  coverage: 100,
  animSpeed: { enabled: true, intensity: 100 },
  animStyle: 'ripple',
  bgOpacity: 90,
  blurAngle: 0,
  grayscale: 28,
  lensFocus: 40,
  tiltFocus: 35,
  toneCurve: [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ],
  blurAmount: 35,
  brightness: 0,
  renderMode: 'dither',
  saturation: 100,
  styleBlend: 'source-over',
  blurCenterX: 50,
  blurCenterY: 50,
  customChars: '',
  tiltFeather: 15,
  tintOpacity: 38,
  edgeEmphasis: 0,
  overlayBlend: 'soft-light',
  tiltPosition: 50,
  animIntensity: { enabled: true, intensity: 60 },
  progressiveReverse: false,
  progressivePosition: 55,
  directionalBothSides: false,
};
