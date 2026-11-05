import { Timer, Zap } from 'lucide-react';
import { PAD_KEYS, padDown, padUp, setStrobe, tapTempo } from '../../lighting/livePad';
import { useLighting, useLightRuntime } from '../../store/useLighting';
import { Button, Segmented, Switch } from '../ui/controls';
import { Slider } from '../ui/Slider';
import { ColorField } from './ColorField';

/** Play the Peak like an instrument: eight colour pads, a strobe, and a tapped tempo. */
export function LivePad() {
  const pad = useLighting((s) => s.pad);
  const setPad = useLighting.getState().setPad;
  const live = useLightRuntime((s) => s.pad);
  const set = useLightRuntime.getState().set;

  return (
    <div>
      <div className="grid grid-cols-4 gap-2.5" role="group" aria-label="Colour pads">
        {pad.colors.map((c, i) => {
          const on = live.active === i;
          return (
            <button
              key={i}
              type="button"
              aria-label={`Pad ${i + 1} (${PAD_KEYS[i]!.toUpperCase()})`}
              aria-pressed={on}
              onPointerDown={() => padDown(i)}
              onPointerUp={() => padUp(i)}
              onPointerLeave={() => padUp(i)}
              className="no-drag relative h-[62px] rounded-2xl border border-white/10 transition-[transform,box-shadow] duration-75 active:scale-[0.97]"
              style={{
                background: `radial-gradient(circle at 50% 120%, ${c}${on ? 'ff' : '66'}, ${c}${on ? '88' : '1a'} 60%, #050505)`,
                boxShadow: on ? `0 0 28px -2px ${c}, inset 0 0 0 1px ${c}` : 'inset 0 1px 0 rgba(255,255,255,0.06)',
              }}
            >
              <span className="absolute top-1.5 left-2.5 font-mono text-[11px] text-white/70">{PAD_KEYS[i]!.toUpperCase()}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-8 justify-items-center">
        {pad.colors.map((c, i) => (
          <ColorField key={i} size={20} label={`Pad ${i + 1} colour`} value={c} onChange={(v) => setPad({ colors: pad.colors.map((x, j) => (j === i ? v : x)) })} />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Segmented<'hold' | 'toggle'>
          label="Pad behaviour"
          size="sm"
          value={pad.mode}
          onChange={(v) => setPad({ mode: v })}
          options={[
            { value: 'hold', label: 'Hold' },
            { value: 'toggle', label: 'Latch' },
          ]}
        />
        <Button size="sm" icon={<Zap size={13} />} onPointerDown={() => setStrobe(true)} onPointerUp={() => setStrobe(false)} onPointerLeave={() => setStrobe(false)} aria-pressed={live.strobe}>
          Strobe (hold Q)
        </Button>
        <Button size="sm" icon={<Timer size={13} />} onClick={() => tapTempo()}>
          Tap (T){live.bpm ? ` · ${live.bpm} BPM` : ''}
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-2 items-center gap-6">
        <Slider label="Release" value={pad.releaseMs} min={0} max={1500} step={50} display={`${pad.releaseMs} ms`} onChange={(v) => setPad({ releaseMs: v })} />
        <label className="flex items-center justify-between gap-3 text-[12.5px] text-ink-dim">
          Pulse held pads on the tempo
          <Switch label="Pulse on the tapped tempo" checked={live.bpmPulse} onChange={(v) => set({ pad: { ...live, bpmPulse: v } })} />
        </label>
      </div>
      <p className="mt-3 text-[11.5px] text-ink-faint">Keys A to K play the pads while the Live pad is on. Hold Q to strobe, tap T four times to set a tempo.</p>
    </div>
  );
}
