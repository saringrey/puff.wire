import { useLighting, useLightRuntime } from '../store/useLighting';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { totalDuration } from '../lib/curves';
import { ZONES, type Rgb, type ZoneColors } from '../services/types';
import { ambilight } from './ambilight';
import { audioReactive, type Bands } from './audioReactive';
import { hex, hsl, mix, scale, zones } from './color';
import { MusicVisual } from './musicVisuals';
import { BUILT_IN_PRESETS, renderCustom, type LightEnv } from './presets';
import { sampleShow } from './show';
import { toFrame } from './frame';
export { toFrame };

/**
 * Runs the Lighting Studio: computes four zone colours ~30×/s from the active
 * source, publishes them for the preview, and streams them to the device ~8×/s.
 */

const FRAME_MS = 33;
/** Device frames: 80 ms writes were checked on a real Peak (round trip ~43 ms); frames drop when busy. */
const DEVICE_MS = 80;
const OFF: ZoneColors = zones(() => [0, 0, 0]);

let timer: ReturnType<typeof setInterval> | null = null;
let t0 = performance.now();
let showStart = performance.now();
let lastDeviceSend = 0;
let lastBands: Bands | null = null;
let beatGlow = 0;
let lastZonesKey = '';
let wasStreaming = false;

export function currentBands(): Bands | null {
  return lastBands;
}

/** Seconds since the current show started, for the timeline playhead. */
export function showTime(): number {
  return (performance.now() - showStart) / 1000;
}

/** Restart time-based shows (called when a session begins). */
export function restartShow(): void {
  showStart = performance.now();
}

function env(): LightEnv {
  const s = usePuffcoStore.getState();
  const t = s.telemetry;
  let progress = 0;
  if (t?.totalTimeS && t.timeRemainingS !== null) progress = 1 - t.timeRemainingS / t.totalTimeS;
  else if (s.session?.curve && s.session.atTempAt) progress = (Date.now() - s.session.atTempAt) / 1000 / totalDuration(s.session.curve);
  return { tempF: t?.tempF ?? null, targetF: t?.targetF ?? null, phase: t?.phase ?? null, progress: Math.min(1, progress), draw: s.drawIndex };
}

function compute(now: number): ZoneColors {
  const L = useLighting.getState();
  const runtime = useLightRuntime.getState();
  const t = (now - t0) / 1000;

  if (runtime.preview) {
    const pv = runtime.preview;
    if (pv.kind === 'preset') {
      const p = BUILT_IN_PRESETS.find((x) => x.id === pv.id);
      if (p) return p.render(t, env());
    } else {
      const p = L.customPresets.find((x) => x.id === pv.id);
      if (p) return renderCustom(p, t);
    }
  }

  if (runtime.ambient) {
    const p = BUILT_IN_PRESETS.find((x) => x.id === L.ambientPresetId) ?? BUILT_IN_PRESETS[0]!;
    return dim(p.render(t * 0.6, env()), 0.6);
  }

  switch (L.source) {
    case 'preset': {
      const p = BUILT_IN_PRESETS.find((x) => x.id === L.presetId) ?? BUILT_IN_PRESETS[0]!;
      return p.render(t, env());
    }
    case 'custom': {
      const p = L.customPresets.find((x) => x.id === L.customId);
      return p ? renderCustom(p, t) : OFF;
    }
    case 'show': {
      const show = L.shows.find((x) => x.id === L.showId);
      return show ? sampleShow(show, (now - showStart) / 1000) : OFF;
    }
    case 'audio':
      return music(L, now);
    case 'pad':
      return pad(L, now);
    case 'autopilot':
      return autopilot(L, t, now);
    case 'album':
      return album(L, t);
    case 'screen': {
      const e = ambilight.sample();
      if (!e) return OFF;
      return { base: e.bottom, mid: e.sides, glass: e.top, logo: e.average };
    }
    case 'hardware': {
      // Mirror what the firmware does with each mode, so the rig previews the choice.
      const c = hex(L.hardwareColor);
      switch (L.hardwareMode) {
        case 'stealth':
          return OFF;
        case 'pulse':
          return zones(() => scale(c, 0.2 + 0.8 * (0.5 - 0.5 * Math.cos(t * 1.6))));
        case 'disco':
          return zones((_, i) => hsl((t * 90 + i * 70) % 360, 1, 0.5));
        default:
          return zones(() => c);
      }
    }
    default:
      return OFF;
  }
}

// ------------------------------------------------------------------ album art

/** Two colours from the cover; before one arrives, a slow neutral glow. */
export function albumColors(): [Rgb, Rgb] | null {
  const p = useLightRuntime.getState().nowPlaying?.palette;
  return p && p.length ? [hex(p[0]!), hex(p[1] ?? p[0]!)] : null;
}

function album(L: ReturnType<typeof useLighting.getState>, t: number): ZoneColors {
  const pair = albumColors();
  if (!pair) return zones(() => scale([200, 190, 170], 0.15 + 0.15 * (0.5 - 0.5 * Math.cos(t * 1.2))));
  const [a, b] = pair;
  const s = L.album.speed;
  switch (L.album.motion) {
    case 'breathe': {
      // Both colours side by side, breathing together.
      const k = 0.25 + 0.75 * (0.5 - 0.5 * Math.cos(t * 1.4 * s));
      return { base: scale(a, k), mid: scale(mix(a, b, 0.5), k), glass: scale(b, k), logo: scale(b, k) };
    }
    case 'swap': {
      // Hold one colour, glide to the other, hold, glide back.
      const u = (t * 0.25 * s) % 2;
      const x = u < 1 ? Math.min(1, Math.max(0, (u - 0.6) / 0.4)) : 1 - Math.min(1, Math.max(0, (u - 1.6) / 0.4));
      const e = x * x * (3 - 2 * x);
      return zones(() => mix(a, b, e));
    }
    default:
      // Flow: the two colours roll through the zones like a slow wave. The offset is small because
      // the Peak shows one colour (toFrame averages the zones), so the device still swings fully.
      return zones((_, i) => mix(a, b, 0.5 + 0.5 * Math.sin(t * 0.9 * s - i * 0.35)));
  }
}

// ------------------------------------------------------------------ music

const musicVisual = new MusicVisual();
let fastE = 0;
let slowE = 0;
let quietSince = 0;

/** Watch for a drop: a quiet stretch (a build or breakdown), then a big hit. */
function detectDrop(b: Bands, now: number): void {
  fastE += (b.level - fastE) * 0.25;
  slowE += (b.level - slowE) * 0.01;
  if (fastE < slowE * 0.6) quietSince ||= now;
  else if (fastE > slowE * 0.9 && !(b.beat && quietSince)) quietSince = 0;
  if (b.beat && quietSince && now - quietSince > 1500 && fastE > slowE * 1.25) {
    quietSince = 0;
    useLightRuntime.getState().set({ dropUntil: now + 2600 });
  }
}

function music(L: ReturnType<typeof useLighting.getState>, now: number): ZoneColors {
  const b = audioReactive.read(L.audio.sensitivity);
  lastBands = b;
  if (!b) return OFF;
  if (L.audio.drops) detectDrop(b, now);
  const look = musicVisual.render(L.audio, b, now);
  beatGlow = musicVisual.beatGlow;

  // A drop takes over: a fast rainbow that slams white on every beat.
  const dropLeft = useLightRuntime.getState().dropUntil - now;
  if (dropLeft > 0) {
    const k = Math.min(1, dropLeft / 600);
    return zones((_, i) => mix(scale(hsl((now * 0.4 + i * 90) % 360, 1, 0.5), 0.5 + 0.5 * b.level), [255, 255, 255], beatGlow * 0.8 * k));
  }

  return look;
}

// ------------------------------------------------------------------ live pad

function pad(L: ReturnType<typeof useLighting.getState>, now: number): ZoneColors {
  const p = useLightRuntime.getState().pad;
  const idx = p.active ?? p.last;
  const c = hex(idx === null ? '#ffffff' : (L.pad.colors[idx] ?? '#ffffff'));
  if (p.strobe) return ((now / 1000) * 6) % 1 < 0.5 ? zones(() => (p.active === null ? [255, 255, 255] : c)) : OFF;
  if (idx === null) return OFF;
  // Fresh hits punch in bright and settle; letting go fades out.
  let k = p.active !== null ? 0.85 + 0.15 * Math.exp(-(now - p.hitAt) / 120) : Math.max(0, 1 - (now - p.releasedAt) / Math.max(1, L.pad.releaseMs));
  if (p.bpmPulse && p.bpm && p.active !== null) {
    const beat = 60000 / p.bpm;
    k *= 0.25 + 0.75 * Math.exp(-((now - p.hitAt) % beat) / (beat * 0.25));
  }
  return zones(() => scale(c, k));
}

// ------------------------------------------------------------------ autopilot

let apIndex = 0;
let apSince = 0;
let apBeats = 0;
const AP_FADE_MS = 1500;

function autopilot(L: ReturnType<typeof useLighting.getState>, t: number, now: number): ZoneColors {
  const ids = L.autopilot.presetIds.filter((id) => BUILT_IN_PRESETS.some((p) => p.id === id));
  if (ids.length === 0) return OFF;
  const b = audioReactive.running ? audioReactive.read(L.audio.sensitivity) : null;
  lastBands = b ?? lastBands;
  if (b?.beat) {
    apBeats++;
    beatGlow = 1;
  }
  beatGlow *= 0.85;
  if (!apSince) apSince = now;
  const due = b ? apBeats >= L.autopilot.beats : now - apSince >= L.autopilot.everyS * 1000;
  if (due && now - apSince > AP_FADE_MS) {
    apIndex = (apIndex + 1) % ids.length;
    apSince = now;
    apBeats = 0;
  }
  const render = (i: number) => BUILT_IN_PRESETS.find((p) => p.id === ids[i % ids.length])!.render(t, env());
  let z = render(apIndex);
  const fade = (now - apSince) / AP_FADE_MS;
  if (fade < 1 && ids.length > 1) {
    const prev = render((apIndex + ids.length - 1) % ids.length);
    z = zones((n) => mix(prev[n], z[n], fade));
  }
  if (b && L.autopilot.musicPump) z = dim(z, Math.min(1, 0.35 + b.level * 0.9 + beatGlow * 0.3));
  return z;
}

/** Which scene the Autopilot is on, for the UI. */
export function autopilotScene(): number {
  return apIndex;
}

export function skipAutopilot(): void {
  apIndex++;
  apSince = performance.now();
  apBeats = 0;
}

// ------------------------------------------------------------------ helpers

function dim(z: ZoneColors, k: number): ZoneColors {
  return zones((name) => scale(z[name], k));
}

let sceneKey = '';
let fadeFrom: ZoneColors | null = null;
let fadeStart = 0;
let lastOut: ZoneColors = OFF;

/** What counts as a different scene, for crossfades. */
function sceneOf(L: ReturnType<typeof useLighting.getState>): string {
  const pv = useLightRuntime.getState().preview;
  return [L.source, L.presetId, L.customId, L.showId, L.hardwareMode, L.audio.style, pv?.id ?? ''].join('|');
}

/** Sleep timer: dims linearly to nothing, then switches the lights off. Returns the factor. */
function sleepFactor(): number {
  const sl = useLightRuntime.getState().sleep;
  if (!sl) return 1;
  const left = sl.until - Date.now();
  if (left <= 0) {
    useLightRuntime.getState().set({ sleep: null });
    useLighting.getState().set('source', 'off');
    return 0;
  }
  return Math.min(1, left / sl.totalMs);
}

function tick(): void {
  const now = performance.now();
  const L = useLighting.getState();
  let z = compute(now);
  // Crossfade into a new scene instead of cutting.
  const scene = sceneOf(L);
  if (scene !== sceneKey) {
    if (sceneKey && L.transitionMs > 0) {
      fadeFrom = lastOut;
      fadeStart = now;
    }
    sceneKey = scene;
  }
  if (fadeFrom) {
    const u = (now - fadeStart) / L.transitionMs;
    if (u >= 1) fadeFrom = null;
    else {
      const e = u * u * (3 - 2 * u);
      const from = fadeFrom;
      z = zones((n) => mix(from[n], z[n], e));
    }
  }
  lastOut = z;
  z = dim(z, sleepFactor());
  const shown = dim(z, L.brightness);
  // Publish only real changes: every subscriber (preview, Dock icon) skips work on a still scene.
  const key = ZONES.map((n) => shown[n].map((v) => v | 0).join(',')).join('|');
  if (key !== lastZonesKey) {
    lastZonesKey = key;
    useLightRuntime.getState().set({ zones: shown });
  }

  // Everything but Off and Stealth streams; the Peak's own breathing isn't a clean match, so the
  // app animates Pulse and Disco itself. Leaving those hands the LEDs back to the Peak.
  const streaming = L.source !== 'off' && !(L.source === 'hardware' && L.hardwareMode === 'stealth');
  if (streaming && now - lastDeviceSend >= DEVICE_MS) {
    lastDeviceSend = now;
    usePuffcoStore.getState().streamLight(toFrame(z, L.brightness));
  } else if (!streaming && wasStreaming && L.source === 'off') {
    usePuffcoStore.getState().releaseLights();
  }
  wasStreaming = streaming;
}

export function startLightEngine(): () => void {
  t0 = performance.now();
  timer = setInterval(tick, FRAME_MS);
  // Restart shows when a session begins, if asked to.
  let wasLive = false;
  const unsub = usePuffcoStore.subscribe((s) => {
    const live = !!s.session;
    if (live && !wasLive && useLighting.getState().showFollowsSession) restartShow();
    wasLive = live;
  });
  return () => {
    if (timer) clearInterval(timer);
    unsub();
  };
}

