import { useState, type CSSProperties } from 'react';
import { BUILT_IN_PRESETS, type LightEnv, type PresetDef } from '../../lighting/presets';
import { useLighting, useLightRuntime } from '../../store/useLighting';
import { useCanvasLoop, type LiveFrame } from '../visualizers/live';
import { paintZones } from './orb';

/** Hover a preset to try it on the rig (and the Peak); click to keep it. */
export function previewHandlers(kind: 'preset' | 'custom', id: string) {
  const setRt = useLightRuntime.getState().set;
  return {
    onPointerEnter: () => setRt({ preview: { kind, id } }),
    onPointerLeave: () => setRt({ preview: null }),
    onFocus: () => setRt({ preview: { kind, id } }),
    onBlur: () => setRt({ preview: null }),
  };
}

/**
 * What a preview reacts to. During a session it is the real one; otherwise a stand-in session loops,
 * so Thermal, Progress and Heartbeat show their colours instead of sitting idle.
 */
function previewEnv(t: number, f: LiveFrame): LightEnv {
  if (f.phase && f.phase !== 'IDLE') return { tempF: f.tempF, targetF: f.targetF, phase: f.phase, progress: f.progress, draw: f.draw };
  const loop = (t % 12) / 12;
  const heating = loop < 0.4;
  return {
    tempF: heating ? 180 + (loop / 0.4) * 370 : 550,
    targetF: 550,
    phase: heating ? 'PREHEAT' : 'ACTIVE',
    progress: heating ? 0 : (loop - 0.4) / 0.6,
    draw: Math.max(0, Math.sin(t * 1.3)) ** 6 * 100,
  };
}

/** A small live orb playing a preset: one glow per zone, so its colours all show. */
export function PresetOrb({ preset, size = 56 }: { preset: PresetDef; size?: number }) {
  const ref = useCanvasLoop((ctx, w, h, t, f) => paintZones(ctx, w, h, preset.render(t, previewEnv(t, f)), t, true));
  return <canvas ref={ref} className="block shrink-0" style={{ width: size, height: size }} aria-hidden />;
}

/** Built-in scenes as live orbs. Hover to try one on the rig and the Peak, click to keep it. */
export function PresetGallery() {
  const presetId = useLighting((s) => s.presetId);
  const source = useLighting((s) => s.source);
  const set = useLighting((s) => s.set);
  const [hover, setHover] = useState<PresetDef | null>(null);
  const kept = BUILT_IN_PRESETS.find((p) => p.id === presetId) ?? null;
  const shown = hover ?? kept;
  return (
    <div>
      <div className="preset-grid" role="radiogroup" aria-label="Scenes">
        {BUILT_IN_PRESETS.map((p, i) => {
          const on = source === 'preset' && p.id === presetId;
          const pv = previewHandlers('preset', p.id);
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={p.name}
              title={p.description}
              style={{ '--r': i } as CSSProperties}
              onPointerEnter={() => (pv.onPointerEnter(), setHover(p))}
              onPointerLeave={() => (pv.onPointerLeave(), setHover(null))}
              onFocus={() => (pv.onFocus(), setHover(p))}
              onBlur={() => (pv.onBlur(), setHover(null))}
              onClick={() => {
                set('presetId', p.id);
                set('source', 'preset');
                useLightRuntime.getState().set({ preview: null });
              }}
              className="preset-tile no-drag"
            >
              <PresetOrb preset={p} />
              <span className="preset-tile-name">{p.name}</span>
            </button>
          );
        })}
      </div>
      <p className="preset-caption" aria-live="polite">
        {shown ? (
          <>
            <span>{shown.name}</span> {shown.description}
          </>
        ) : (
          'Hover a scene to try it, click to keep it.'
        )}
      </p>
    </div>
  );
}
