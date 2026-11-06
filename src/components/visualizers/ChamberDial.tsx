import { useRef } from 'react';
import { formatClock } from '../../lib/format';
import type { ConnectionState, SessionPhase } from '../../services/types';
import { toUnit, usePuffcoStore, type TempUnit } from '../../store/usePuffcoStore';
import { megaText } from '../ui/ascii';
import { gwReducedMotion } from '../ui/motion';
import { accentColor, useCanvasLoop } from './live';

interface Props {
  tempF: number | null;
  targetF: number | null;
  phase: SessionPhase | null;
  connection: ConnectionState;
  unit: TempUnit;
  timeRemainingS: number | null;
  totalTimeS: number | null;
}

const PHASE_LABEL: Record<SessionPhase, string> = {
  IDLE: 'Standing by',
  PREHEAT: 'Heating',
  ACTIVE: 'At temperature',
  FADE: 'Winding down',
};

/** Room temperature: where the vessel reads empty. */
const AMBIENT_F = 70;
/** The outer scale, in °F. */
const SCALE_MIN = 50;
const SCALE_MAX = 650;
const START = (135 * Math.PI) / 180;
const SWEEP = (270 * Math.PI) / 180;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6), 16);
  return Number.isNaN(n) ? `rgba(216,180,106,${a})` : `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** A four-point glint. */
function sparkle(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  g.save();
  g.translate(x, y);
  g.globalAlpha = a;
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    g.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    g.lineTo(Math.cos(ang + Math.PI / 4) * r * 0.18, Math.sin(ang + Math.PI / 4) * r * 0.18);
  }
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.restore();
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  v: number;
}

/**
 * The chamber as a vessel of light that fills with power as it heats: empty at room temperature,
 * brimming at the target. The surface rolls, bubbles rise while it heats, and once it's ready a
 * shimmer sweeps through it and glints sparkle around the rim. The outer ring is the absolute scale
 * with the target notch.
 */
export function ChamberDial({ tempF, targetF, phase, connection, unit, timeRemainingS, totalTimeS }: Props) {
  const state = useRef({ level: 0, temp: 0, last: 0, bubbles: [] as Bubble[], readyAt: 0 });

  const ref = useCanvasLoop((g, w, h, t) => {
    const st = state.current;
    const s = usePuffcoStore.getState();
    const tel = s.telemetry;
    const conn = s.connection;
    const reduced = gwReducedMotion();
    const now = t;
    const dt = Math.min(0.1, st.last ? now - st.last : 0.033);
    st.last = now;

    const temp = tel?.tempF ?? null;
    const goal = tel ? (tel.phase !== 'IDLE' ? tel.targetF : (tel.profiles[tel.activeSlot]?.tempF ?? null)) : null;
    const heating = tel?.phase === 'PREHEAT';
    const ready = conn === 'READY' || tel?.phase === 'ACTIVE';
    const fill = temp !== null && goal ? clamp01((temp - AMBIENT_F) / Math.max(1, goal - AMBIENT_F)) : 0;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 3.2);
    st.level += (fill - st.level) * k;
    st.temp += ((temp ?? SCALE_MIN) - st.temp) * k;
    if (ready && !st.readyAt) st.readyAt = now;
    if (!ready) st.readyAt = 0;

    const accent = accentColor();
    const R = Math.min(w, h) / 2 - 2;
    const cx = w / 2;
    const cy = h / 2;

    // Outer scale: fine ticks, brighter where the heat has reached.
    const tempFrac = clamp01((st.temp - SCALE_MIN) / (SCALE_MAX - SCALE_MIN));
    const ticks = 60;
    for (let i = 0; i <= ticks; i++) {
      const f = i / ticks;
      const a = START + f * SWEEP;
      const major = i % 10 === 0;
      const r0 = R * (major ? 0.9 : 0.925);
      const lit = f <= tempFrac && temp !== null;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97);
      g.strokeStyle = lit ? rgba(accent, major ? 0.95 : 0.6) : `rgba(238,241,247,${major ? 0.32 : 0.12})`;
      g.lineWidth = major ? 1.6 : 1;
      g.stroke();
    }

    // Power arc with a glowing head.
    const arcR = R * 0.83;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy, arcR, START, START + SWEEP);
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 4;
    g.stroke();
    if (temp !== null && tempFrac > 0.002) {
      const end = START + tempFrac * SWEEP;
      g.beginPath();
      g.arc(cx, cy, arcR, START, end);
      const grad = g.createLinearGradient(cx - arcR, cy + arcR, cx + arcR, cy - arcR);
      grad.addColorStop(0, rgba(accent, 0.25));
      grad.addColorStop(1, rgba(accent, 1));
      g.strokeStyle = grad;
      g.lineWidth = 4;
      g.shadowColor = rgba(accent, 0.8);
      g.shadowBlur = heating || ready ? 14 : 6;
      g.stroke();
      g.shadowBlur = 0;
      const hx = cx + Math.cos(end) * arcR;
      const hy = cy + Math.sin(end) * arcR;
      const head = g.createRadialGradient(hx, hy, 0, hx, hy, 12);
      head.addColorStop(0, 'rgba(255,255,255,0.95)');
      head.addColorStop(0.35, rgba(accent, 0.7));
      head.addColorStop(1, rgba(accent, 0));
      g.fillStyle = head;
      g.beginPath();
      g.arc(hx, hy, 12, 0, Math.PI * 2);
      g.fill();
    }

    // Target notch.
    if (goal && conn !== 'DISCONNECTED') {
      const a = START + clamp01((goal - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * SWEEP;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * R * 0.76, cy + Math.sin(a) * R * 0.76);
      g.lineTo(cx + Math.cos(a) * R * 0.99, cy + Math.sin(a) * R * 0.99);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.stroke();
    }

    // The vessel.
    const V = R * 0.66;
    g.save();
    g.beginPath();
    g.arc(cx, cy, V, 0, Math.PI * 2);
    const well = g.createRadialGradient(cx, cy - V * 0.3, V * 0.1, cx, cy, V);
    well.addColorStop(0, 'rgba(255,255,255,0.05)');
    well.addColorStop(1, 'rgba(255,255,255,0.015)');
    g.fillStyle = well;
    g.fill();
    g.clip();

    const level = st.level;
    if (temp !== null && level > 0.003) {
      const surface = cy + V - level * 2 * V;
      const calm = reduced ? 0 : 1;
      const amp = V * (0.035 + (heating ? 0.03 : 0) + (ready ? 0.012 : 0)) * calm * Math.min(1, level * 6) * Math.min(1, (1 - level) * 8 + 0.25);
      const wave = (phase: number, speed: number, a: number) => {
        g.beginPath();
        g.moveTo(cx - V, cy + V);
        for (let x = cx - V; x <= cx + V + 4; x += 4) {
          const u = (x - cx) / V;
          g.lineTo(x, surface + Math.sin(u * 3.1 + now * speed + phase) * a + Math.sin(u * 5.3 - now * speed * 0.7 + phase) * a * 0.45);
        }
        g.lineTo(cx + V, cy + V);
        g.closePath();
      };
      // Back wave, then the body.
      wave(1.7, 1.3, amp * 1.2);
      g.fillStyle = rgba(accent, 0.2);
      g.fill();
      wave(0, 1.9, amp);
      const body = g.createLinearGradient(0, surface - amp, 0, cy + V);
      // Kept translucent so the reading on top stays legible when it brims.
      body.addColorStop(0, rgba(accent, ready ? 0.66 : 0.6));
      body.addColorStop(0.5, rgba(accent, 0.36));
      body.addColorStop(1, rgba(accent, 0.2));
      g.fillStyle = body;
      g.fill();
      // A bright line of energy along the surface.
      g.save();
      g.clip();
      g.globalCompositeOperation = 'lighter';
      const lip = g.createLinearGradient(0, surface - amp * 2, 0, surface + V * 0.16);
      lip.addColorStop(0, 'rgba(255,255,255,0.4)');
      lip.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lip;
      g.fillRect(cx - V, surface - amp * 2, V * 2, V * 0.2);

      // Bubbles while heating.
      if (heating && !reduced && Math.random() < 0.35) {
        st.bubbles.push({ x: cx + (Math.random() - 0.5) * V * 1.4, y: cy + V, r: 1 + Math.random() * 2.6, v: 30 + Math.random() * 50 });
      }
      st.bubbles = st.bubbles.filter((b) => b.y > surface);
      for (const b of st.bubbles) {
        b.y -= b.v * dt;
        b.x += Math.sin(b.y * 0.08) * 0.3;
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = 1;
        g.stroke();
      }

      // Ready: a shimmer sweeps through every few seconds.
      if (ready && !reduced) {
        const cycle = ((now - st.readyAt) % 2.6) / 2.6;
        const sx = cx - V * 1.8 + cycle * V * 3.6;
        const band = g.createLinearGradient(sx - V * 0.35, cy + V * 0.35, sx + V * 0.35, cy - V * 0.35);
        band.addColorStop(0, 'rgba(255,255,255,0)');
        band.addColorStop(0.5, 'rgba(255,255,255,0.22)');
        band.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = band;
        g.fillRect(cx - V, cy - V, V * 2, V * 2);
      }
      g.restore();
    }
    g.restore();

    // Glass: rim and a soft highlight.
    g.beginPath();
    g.arc(cx, cy, V, 0, Math.PI * 2);
    g.strokeStyle = ready ? rgba(accent, 0.7) : 'rgba(255,255,255,0.16)';
    g.lineWidth = ready ? 1.6 : 1;
    if (ready || heating) {
      g.shadowColor = rgba(accent, 0.9);
      g.shadowBlur = heating ? 8 + 6 * (0.5 + 0.5 * Math.sin(now * 4.2)) : 16;
    }
    g.stroke();
    g.shadowBlur = 0;
    g.beginPath();
    g.arc(cx, cy, V * 0.9, Math.PI * 1.08, Math.PI * 1.42);
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 2;
    g.stroke();

    // Ready: glints twinkle around the rim.
    if (ready && !reduced) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const life = (now * 0.55 + i * 0.37) % 1;
        const seed = Math.floor(now * 0.55 + i * 0.37) * 7 + i;
        const ang = ((Math.sin(seed * 12.9898) * 43758.5453) % 1) * Math.PI * 2;
        const rr = V * (1.04 + 0.12 * Math.abs(Math.sin(seed * 3.7)));
        const a = Math.sin(life * Math.PI);
        sparkle(g, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 4 + 5 * a, a * 0.9);
      }
      g.globalCompositeOperation = 'source-over';
    }
  });

  const label = connection === 'DISCONNECTED' ? 'Not connected' : phase ? PHASE_LABEL[phase] : 'Connecting';
  const reading = tempF === null ? '--' : Math.round(toUnit(tempF, unit)).toString();
  const live = phase !== null && phase !== 'IDLE';

  return (
    <div className="chamber-dial" role="img" aria-label={`Chamber ${reading}°${unit}, ${label}`}>
      <canvas ref={ref} aria-hidden="true" />
      <div className="chamber-dial-readout" aria-hidden="true">
        <span className="chamber-dial-phase">{label}</span>
        <span className="chamber-dial-temp num">
          {megaText(reading)}
          <sup>°{unit}</sup>
        </span>
        <span className="chamber-dial-target num">
          {targetF === null || connection === 'DISCONNECTED' ? ' ' : `Target ${Math.round(toUnit(targetF, unit))}°${unit}`}
          {live && totalTimeS ? ` · ${formatClock(timeRemainingS)} left` : ''}
        </span>
      </div>
    </div>
  );
}
