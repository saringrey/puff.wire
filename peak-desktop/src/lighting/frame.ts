import { ZONES, type LightFrame, type Rgb, type ZoneColors } from '../services/types';

/**
 * Collapse four zone colours into what the Peak can show: one colour (puff-studio drives the
 * lantern this way). Intensity rides in the colour itself, so a kick drum makes the Peak flash
 * even on firmware without per-zone brightness. The slider is sent separately as `master`.
 */
export function toFrame(z: ZoneColors, master: number): LightFrame {
  let r = 0;
  let g = 0;
  let b = 0;
  let w = 0;
  let top = 0;
  const brightness = ZONES.map((name) => {
    const c = z[name];
    const peak = Math.max(c[0], c[1], c[2]) / 255;
    const weight = peak * peak + 1e-6;
    r += c[0] * weight;
    g += c[1] * weight;
    b += c[2] * weight;
    w += weight;
    top = Math.max(top, peak);
    return Math.round(255 * peak * master);
  }) as unknown as LightFrame['brightness'];
  const avg: Rgb = [r / w, g / w, b / w];
  const m = Math.max(avg[0], avg[1], avg[2], 1);
  const k = (top * 255) / m;
  return { rgb: [avg[0] * k, avg[1] * k, avg[2] * k], brightness, master };
}

