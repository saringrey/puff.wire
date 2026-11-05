import { BUILT_IN_PRESETS } from '../../lighting/presets';
import { useLighting, useLightRuntime } from '../../store/useLighting';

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

/** Built-in dynamic presets. Some react to temperature, session progress or draws. */
export function PresetGallery() {
  const presetId = useLighting((s) => s.presetId);
  const source = useLighting((s) => s.source);
  const set = useLighting((s) => s.set);
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
      {BUILT_IN_PRESETS.map((p) => {
        const on = source === 'preset' && p.id === presetId;
        return (
          <button
            key={p.id}
            type="button"
            {...previewHandlers('preset', p.id)}
            onClick={() => {
              set('presetId', p.id);
              set('source', 'preset');
              useLightRuntime.getState().set({ preview: null });
            }}
            aria-pressed={on}
            className={`no-drag flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${on ? 'bg-white/[0.09]' : 'hover:bg-white/[0.045]'}`}
          >
            <span
              className={`h-8 w-8 shrink-0 rounded-full ${on ? 'ring-2 ring-accent ring-offset-2 ring-offset-black' : ''}`}
              style={{ background: `conic-gradient(${[...p.swatch, p.swatch[0]].join(',')})` }}
              aria-hidden
            />
            <span className="min-w-0">
              <span className="block text-[13px] text-ink">{p.name}</span>
              <span className="block truncate text-[11.5px] text-ink-dim">{p.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
