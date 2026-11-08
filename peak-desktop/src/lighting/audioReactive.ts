/**
 * Audio-reactive input. "System audio" captures whatever the Mac is playing
 * (Spotify, Apple Music, a browser tab) through Electron's loopback screen-share
 * audio, which needs macOS 13 or later. "Input device" uses a microphone or a
 * virtual device such as BlackHole.
 */

export type AudioSource = 'system' | 'input';

export interface Bands {
  bass: number; // 0–1, roughly 20–250 Hz
  mid: number; // 250–4000 Hz
  high: number; // 4–16 kHz
  level: number; // overall
  beat: boolean; // bass onset this frame
  spectrum: Float32Array; // 0–1 per bar, for the visualiser
}

const BARS = 48;

export class AudioReactive {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private freq = new Uint8Array(0);
  private bassAvg = 0;
  private lastBeat = 0;
  private smooth = { bass: 0, mid: 0, high: 0, level: 0 };
  readonly spectrum = new Float32Array(BARS);

  get running(): boolean {
    return !!this.analyser;
  }

  async start(source: AudioSource, deviceId?: string): Promise<void> {
    this.stop();
    let stream: MediaStream;
    if (source === 'system') {
      // The main process answers this with the screen plus loopback audio; we only keep the audio.
      stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
      stream.getVideoTracks().forEach((t) => t.stop());
      if (stream.getAudioTracks().length === 0) {
        throw new Error('macOS did not share system audio. Allow audio capture for grey.wire, or pick an input device.');
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    }
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    an.smoothingTimeConstant = 0.6;
    ctx.createMediaStreamSource(stream).connect(an); // not connected to output: no echo
    this.ctx = ctx;
    this.stream = stream;
    this.analyser = an;
    this.freq = new Uint8Array(an.frequencyBinCount);
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.stream = null;
    this.analyser = null;
  }

  /** Read the current bands. `sensitivity` 0.5–3 scales the response. */
  read(sensitivity = 1): Bands | null {
    const an = this.analyser;
    const ctx = this.ctx;
    if (!an || !ctx) return null;
    an.getByteFrequencyData(this.freq);
    const hzPerBin = ctx.sampleRate / an.fftSize;
    const band = (lo: number, hi: number): number => {
      const a = Math.max(1, Math.floor(lo / hzPerBin));
      const b = Math.min(this.freq.length - 1, Math.ceil(hi / hzPerBin));
      let sum = 0;
      for (let i = a; i <= b; i++) sum += this.freq[i]!;
      return Math.min(1, (sum / (b - a + 1) / 255) * sensitivity);
    };
    const raw = { bass: band(20, 250), mid: band(250, 4000), high: band(4000, 16000) };
    const level = Math.min(1, (raw.bass + raw.mid + raw.high) / 2);
    const k = 0.45;
    this.smooth.bass += (raw.bass - this.smooth.bass) * k;
    this.smooth.mid += (raw.mid - this.smooth.mid) * k;
    this.smooth.high += (raw.high - this.smooth.high) * k;
    this.smooth.level += (level - this.smooth.level) * k;

    // Beat: bass well above its running average, at most ~5 per second.
    this.bassAvg += (raw.bass - this.bassAvg) * 0.05;
    const now = performance.now();
    const beat = raw.bass > this.bassAvg * 1.35 + 0.05 && now - this.lastBeat > 200;
    if (beat) this.lastBeat = now;

    // Log-spaced bars for the visualiser.
    for (let i = 0; i < BARS; i++) {
      const lo = 30 * Math.pow(16000 / 30, i / BARS);
      const hi = 30 * Math.pow(16000 / 30, (i + 1) / BARS);
      this.spectrum[i] = band(lo, hi);
    }
    return { ...this.smooth, beat, spectrum: this.spectrum };
  }
}

export async function listInputs(): Promise<MediaDeviceInfo[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'audioinput');
}

export const audioReactive = new AudioReactive();
