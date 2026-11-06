import { useRef } from 'react';
import { matchPreset, MUSIC_PRESETS, MusicVisual, type MusicPreset } from '../../lighting/musicVisuals';
import { ZONES } from '../../services/types';
import { useLighting } from '../../store/useLighting';
import { useCanvasLoop } from '../visualizers/live';

const rgb = (c: readonly [number, number, number], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/** Two hex digits of alpha, for appending to a #rrggbb colour. */
const alpha = (a: number) => Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0');

/**
 * One gallery tile, playing the look against a stand-in beat: its bass, mid and high colours each
 * swell with their band (the Peak blends them to one hue; the four dots are what each zone gets).
 */
function Tile({ preset, active }: { preset: MusicPreset; active: boolean }) {
  const visual = useRef(new MusicVisual());
  const ref = useCanvasLoop((ctx, w, h, t) => {
    const b = visual.current.demo(t * 1000);
    const z = visual.current.render(preset, b, t * 1000);
    // The look's own three colours, each swelling with its band: bass low left, mids centre, highs up right.
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const blobs: Array<[string, number, number, number]> = [
      [preset.bass, 0.2, 0.85, b.bass],
      [preset.mid, 0.52, 0.45, b.mid],
      [preset.high, 0.84, 0.15, b.high],
    ];
    for (const [c, x, y, v] of blobs) {
      const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, w * (0.42 + 0.18 * v));
      g.addColorStop(0, c + alpha(0.45 + 0.5 * v));
      g.addColorStop(1, c + '00');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
    // What each zone of the Peak gets right now.
    ZONES.forEach((n, i) => {
      const c = z[n];
      ctx.fillStyle = rgb(c, 0.45 + 0.55 * (Math.max(c[0], c[1], c[2]) / 255));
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
      className={`gw-chrome gw-hover-only no-drag group rounded-xl border bg-black/50 text-left ${active ? 'border-accent/70 ring-1 ring-accent/40' : 'border-line'}`}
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
