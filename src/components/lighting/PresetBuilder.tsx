import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { paletteFromImage } from '../../lighting/palette';
import { PATTERN_LABEL, type CustomPreset, type Pattern } from '../../lighting/presets';
import { useLighting } from '../../store/useLighting';
import { Button, inputClass, Segmented } from '../ui/controls';
import { Slider } from '../ui/Slider';
import { ColorField } from './ColorField';
import { previewHandlers } from './PresetGallery';

const MAX_COLORS = 4;

function blank(n: number): CustomPreset {
  return { id: `c-${Date.now().toString(36)}`, name: `My preset ${n}`, pattern: 'wave', colors: ['#a78bfa', '#f59e0b'], speed: 1, spread: 0.25 };
}

/** Make your own presets from a pattern, up to four colours, speed and spread. */
export function PresetBuilder() {
  const presets = useLighting((s) => s.customPresets);
  const customId = useLighting((s) => s.customId);
  const { saveCustom, deleteCustom, set } = useLighting.getState();
  const p = presets.find((x) => x.id === customId) ?? null;
  const patch = (q: Partial<CustomPreset>) => p && saveCustom({ ...p, ...q });
  const file = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  /** Any photo becomes a preset: its four strongest colours, drifting as a wave. */
  const fromImage = async (f: File | undefined) => {
    if (!f || !f.type.startsWith('image/')) return;
    const url = URL.createObjectURL(f);
    try {
      const colors = await paletteFromImage(url, 4);
      const name = f.name.replace(/\.[^.]+$/, '').slice(0, 28) || 'From a photo';
      saveCustom({ id: `c-${Date.now().toString(36)}`, name, pattern: 'wave', colors, speed: 0.8, spread: 0.3 });
      set('source', 'custom');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setDragging(true))}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void fromImage(e.dataTransfer.files[0]);
      }}
      className={`rounded-2xl transition ${dragging ? 'outline-2 outline-offset-4 outline-dashed outline-accent/70' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((x) => (
          <button
            key={x.id}
            type="button"
            {...previewHandlers('custom', x.id)}
            onClick={() => {
              set('customId', x.id);
              set('source', 'custom');
            }}
            className={`no-drag flex items-center gap-2 rounded-full border py-1.5 pr-3.5 pl-1.5 text-[12.5px] transition ${
              x.id === customId ? 'border-accent/60 bg-accent/10 text-ink' : 'border-line text-ink-dim hover:text-ink'
            }`}
          >
            <span className="h-5 w-5 rounded-full" style={{ background: `linear-gradient(135deg, ${x.colors.join(',')})` }} aria-hidden />
            {x.name}
          </button>
        ))}
        <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => saveCustom(blank(presets.length + 1))}>
          New preset
        </Button>
        <Button size="sm" variant="ghost" icon={<ImagePlus size={13} />} onClick={() => file.current?.click()} title="Or drop a photo anywhere here">
          From a photo
        </Button>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void fromImage(e.target.files?.[0])} />
      </div>

      {p ? (
        <div className="mt-5 space-y-5">
          <div className="flex items-center gap-3">
            <input className={`${inputClass} w-[260px]`} value={p.name} maxLength={28} aria-label="Preset name" onChange={(e) => patch({ name: e.target.value })} />
            <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => deleteCustom(p.id)}>
              Delete
            </Button>
          </div>
          <div>
            <div className="mb-2 text-[12.5px] text-ink-dim">Pattern</div>
            <Segmented<Pattern>
              label="Pattern"
              size="sm"
              value={p.pattern}
              onChange={(v) => patch({ pattern: v })}
              options={(Object.keys(PATTERN_LABEL) as Pattern[]).map((v) => ({ value: v, label: PATTERN_LABEL[v] }))}
            />
          </div>
          <div>
            <div className="mb-2 text-[12.5px] text-ink-dim">Colours</div>
            <div className="flex items-center gap-3">
              {p.colors.map((c, i) => (
                <span key={i} className="group relative">
                  <ColorField size={36} label={`Colour ${i + 1}`} value={c} onChange={(v) => patch({ colors: p.colors.map((x, j) => (j === i ? v : x)) })} />
                  {p.colors.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove colour ${i + 1}`}
                      onClick={() => patch({ colors: p.colors.filter((_, j) => j !== i) })}
                      className="no-drag absolute -top-1.5 -right-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-black text-ink-dim group-hover:flex"
                    >
                      <X size={10} />
                    </button>
                  )}
                </span>
              ))}
              {p.colors.length < MAX_COLORS && (
                <button
                  type="button"
                  aria-label="Add colour"
                  onClick={() => patch({ colors: [...p.colors, '#ffffff'] })}
                  className="no-drag flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-line-strong text-ink-dim hover:text-ink"
                >
                  <Plus size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <Slider label="Speed" value={p.speed} min={0.2} max={3} step={0.1} display={`${p.speed.toFixed(1)}×`} onChange={(v) => patch({ speed: v })} />
            <Slider label="Zone spread" value={p.spread} min={0} max={1} step={0.05} display={`${Math.round(p.spread * 100)}%`} onChange={(v) => patch({ spread: v })} />
          </div>
        </div>
      ) : (
        <p className="mt-6 text-[13px] text-ink-dim">Pick a preset above or make a new one.</p>
      )}
    </div>
  );
}
