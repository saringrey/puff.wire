import type { Rgb } from '../services/types';

/**
 * Screen ambilight: samples the edges of the main display a few times a second.
 * Needs macOS Screen Recording permission for grey.wire.
 */
export interface EdgeColors {
  top: Rgb;
  bottom: Rgb;
  sides: Rgb;
  average: Rgb;
}

const W = 64;
const H = 36;
const EDGE = 4; // pixels of the downscaled frame counted as edge

export class Ambilight {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas = document.createElement('canvas');
  latest: EdgeColors | null = null;

  get running(): boolean {
    return !!this.stream;
  }

  async start(): Promise<void> {
    this.stop();
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 10 }, audio: false });
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    this.stream = stream;
    this.video = video;
    this.canvas.width = W;
    this.canvas.height = H;
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video = null;
    this.latest = null;
  }

  sample(): EdgeColors | null {
    const v = this.video;
    if (!v || v.readyState < 2) return this.latest;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(v, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const avg = (x0: number, y0: number, x1: number, y1: number): Rgb => {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * W + x) * 4;
          r += d[i]!;
          g += d[i + 1]!;
          b += d[i + 2]!;
          n++;
        }
      return [r / n, g / n, b / n];
    };
    const left = avg(0, 0, EDGE, H);
    const right = avg(W - EDGE, 0, W, H);
    this.latest = {
      top: avg(0, 0, W, EDGE),
      bottom: avg(0, H - EDGE, W, H),
      sides: [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2],
      average: avg(0, 0, W, H),
    };
    return this.latest;
  }
}

export const ambilight = new Ambilight();
