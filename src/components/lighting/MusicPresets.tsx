import { useRef } from 'react';
import { toFrame } from '../../lighting/frame';
import { matchPreset, MUSIC_PRESETS, MusicVisual, type MusicPreset } from '../../lighting/musicVisuals';
import { ZONES } from '../../services/types';
import { useLighting } from '../../store/useLighting';
import { useCanvasLoop } from '../visualizers/live';

const rgb = (c: readonly [number, number, number], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/**
 * One gallery tile, playing the look against a stand-in beat. The big glow is the single colour the
 * Peak itself shows; the four dots underneath are the zones (base ring, mid, glass, logo).
 */
function Tile({ preset, active }: { preset: MusicPreset; active: boolean }) {
  const visual = useRef(new MusicVisual());
  const ref = useCanvasLoop((ctx, w, h, t) => {
    const z = visual.current.render(preset, visual.current.demo(t * 1000), t * 1000);
    const f = toFrame(z, 1);
    const k = Math.sqrt(Math.max(...f.brightness) / 255);
    // The look's own colours, faint, so a tile reads even between beats.
    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, preset.bass + '30');
    base.addColorStop(0.5, preset.mid + '30');
    base.addColorStop(1, preset.high + '30');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, w * 0.75);
    g.addColorStop(0, rgb(f.rgb, 0.95 * k));
    g.addColorStop(0.55, rgb(f.rgb, 0.3 * k));
    g.addColorStop(1, rgb(f.rgb, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ZONES.forEach((n, i) => {
      const c = z[n];
      ctx.fillStyle = rgb(c, 0.35 + 0.65 * (Math.max(c[0], c[1], c[2]) / 255));
      ctx.beginPath();
      ctx.arc(w / 2 + (i - 1.5) * 9, h - 7, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  const apply = () => {
    const { style, bass, mid, high, beatFlash } = preset;
    // A preset brings its own colours, so album covers stop overwriting them.
    useLighting.getState().setAudio({ style, bass, mid, high, beatFlash, albumColors: false });
  };
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={apply}
      className={`no-drag group relative overflow-hidden rounded-xl border bg-black/50 text-left transition ${active ? 'border-accent/70 ring-1 ring-accent/40' : 'border-line hover:border-line-strong'}`}
    >
      <canvas ref={ref} className="block h-[50px] w-full" aria-hidden />
      <span className={`block truncate px-2 pt-1 pb-1.5 text-[11px] leading-none ${active ? 'text-ink' : 'text-ink-dim group-hover:text-ink'}`}>{preset.name}</span>
    </button>
  );
}

/** Gallery of music-sync looks, each animating to a stand-in beat. */
export function MusicPresets() {
  const audio = useLighting((s) => s.audio);
  const active = matchPreset(audio);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[11px] tracking-[0.14em] text-ink-faint uppercase">Visual presets</span>
        <span className="text-[11px] text-ink-faint">{active ? active.name : 'Custom colours'}</span>
      </div>
      <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Music visual preset">
        {MUSIC_PRESETS.map((p) => (
          <Tile key={p.id} preset={p} active={active?.id === p.id} />
        ))}
      </div>
    </div>
  );
}
