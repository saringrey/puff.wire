import { onTick } from '../../lib/ticker';
import { Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toHex } from '../../lighting/color';
import { restartShow, showTime } from '../../lighting/lightEngine';
import { demoShow, kfId, sampleTrack, SHOW_MAX_S, type Ease, type Keyframe, type LightShow } from '../../lighting/show';
import { ZONES, type Zone } from '../../services/types';
import { useLighting } from '../../store/useLighting';
import { Button, inputClass, Segmented, Switch } from '../ui/controls';
import { Slider } from '../ui/Slider';
import { ColorField } from './ColorField';

export const ZONE_LABEL: Record<Zone, string> = {
  base: 'Base ring',
  mid: 'Battery ring',
  glass: 'Under-glass',
  logo: 'Logo',
};

const EASES: Array<{ value: Ease; label: string }> = [
  { value: 'linear', label: 'Linear' },
  { value: 'ease-in', label: 'Ease in' },
  { value: 'step', label: 'Stepped' },
];

type Sel = { zone: Zone; id: string } | null;

/** Four-track keyframe editor for timed light shows, up to 120 seconds. */
export function KeyframeChoreographer() {
  const shows = useLighting((s) => s.shows);
  const showId = useLighting((s) => s.showId);
  const follows = useLighting((s) => s.showFollowsSession);
  const { saveShow, deleteShow, set } = useLighting.getState();
  const show = shows.find((s) => s.id === showId) ?? null;
  const [sel, setSel] = useState<Sel>(null);
  const [drag, setDrag] = useState<Sel>(null);
  const lane = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);

  // Playhead follows the engine's show clock without re-rendering React.
  useEffect(
    () =>
      onTick(() => {
        if (show && head.current) {
          const t = show.loop ? showTime() % show.durationS : Math.min(showTime(), show.durationS);
          head.current.style.left = `calc(126px + (100% - 126px) * ${t / show.durationS})`;
        }
      }),
    [show],
  );

  if (!show) {
    return (
      <div className="flex items-center gap-3">
        <p className="text-[13px] text-ink-dim">No show selected.</p>
        <ShowPicker />
      </div>
    );
  }

  const update = (next: LightShow) => saveShow(next);
  const setTrack = (zone: Zone, track: Keyframe[]) => update({ ...show, tracks: { ...show.tracks, [zone]: track } });
  const timeAt = (clientX: number): number => {
    const r = lane.current!.getBoundingClientRect();
    return Math.round(Math.min(show.durationS, Math.max(0, ((clientX - r.left) / r.width) * show.durationS)) * 4) / 4;
  };

  const addAt = (zone: Zone, clientX: number) => {
    const t = timeAt(clientX);
    const color = toHex(sampleTrack(show.tracks[zone], t));
    const k: Keyframe = { id: kfId(), t, color, ease: 'linear' };
    setTrack(zone, [...show.tracks[zone], k]);
    setSel({ zone, id: k.id });
  };

  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const t = timeAt(e.clientX);
    setTrack(drag.zone, show.tracks[drag.zone].map((k) => (k.id === drag.id ? { ...k, t } : k)));
  };

  const selected = sel ? show.tracks[sel.zone].find((k) => k.id === sel.id) ?? null : null;
  const patchSel = (q: Partial<Keyframe>) => sel && setTrack(sel.zone, show.tracks[sel.zone].map((k) => (k.id === sel.id ? { ...k, ...q } : k)));
  const ticks = Array.from({ length: Math.floor(show.durationS / 5) + 1 }, (_, i) => i * 5);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <ShowPicker />
        <input className={`${inputClass} w-[220px]`} value={show.name} maxLength={28} aria-label="Show name" onChange={(e) => update({ ...show, name: e.target.value })} />
      </div>

      <div className="relative mt-4 select-none" onPointerMove={onMove} onPointerUp={() => setDrag(null)} onPointerLeave={() => setDrag(null)}>
        <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-4">
          <div />
          <div className="relative h-5 text-[10.5px] text-ink-faint">
            {ticks.map((t) => (
              <span key={t} className="num absolute -translate-x-1/2" style={{ left: `${(t / show.durationS) * 100}%` }}>
                {t}s
              </span>
            ))}
          </div>
          {ZONES.map((zone) => {
            const track = [...show.tracks[zone]].sort((a, b) => a.t - b.t);
            const stops = track.map((k) => `${k.color} ${(k.t / show.durationS) * 100}%`).join(',');
            return (
              <div key={zone} className="contents">
                <div className="flex h-12 items-center text-[12.5px] text-ink-dim">{ZONE_LABEL[zone]}</div>
                <div
                  ref={zone === 'base' ? lane : undefined}
                  className="relative my-1.5 h-9 cursor-copy rounded-full border border-line"
                  style={{ background: track.length ? `linear-gradient(90deg, ${stops})` : 'rgba(255,255,255,0.03)' }}
                  onDoubleClick={(e) => addAt(zone, e.clientX)}
                  title="Double-click to add a keyframe"
                >
                  {track.map((k) => {
                    const on = sel?.id === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        aria-label={`${ZONE_LABEL[zone]} keyframe at ${k.t}s`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSel({ zone, id: k.id });
                          setDrag({ zone, id: k.id });
                        }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className={`no-drag absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full border-2 ${on ? 'border-white shadow-[0_0_0_3px_var(--color-accent)]' : 'border-black/70'}`}
                        style={{ left: `${(k.t / show.durationS) * 100}%`, background: k.color }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div ref={head} className="pointer-events-none absolute top-5 bottom-0 w-px bg-white/70 shadow-[0_0_8px_white]" />
      </div>

      <div className="mt-3 flex min-h-[44px] flex-wrap items-center gap-3 rounded-2xl border border-line bg-black/25 px-3 py-2">
        {selected && sel ? (
          <>
            <span className="text-[12.5px] text-ink-dim">{ZONE_LABEL[sel.zone]}</span>
            <ColorField label="Keyframe colour" value={selected.color} onChange={(v) => patchSel({ color: v })} />
            <label className="flex items-center gap-2 text-[12.5px] text-ink-dim">
              at
              <input
                type="number"
                className={`${inputClass} num w-[76px] py-1`}
                min={0}
                max={show.durationS}
                step={0.25}
                value={selected.t}
                onChange={(e) => patchSel({ t: Math.min(show.durationS, Math.max(0, Number(e.target.value) || 0)) })}
              />
              s
            </label>
            <Segmented<Ease> label="Easing into this keyframe" size="sm" value={selected.ease} options={EASES} onChange={(v) => patchSel({ ease: v })} />
            <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => (setTrack(sel.zone, show.tracks[sel.zone].filter((k) => k.id !== sel.id)), setSel(null))}>
              Remove
            </Button>
          </>
        ) : (
          <span className="text-[12.5px] text-ink-dim">Double-click a track to add a keyframe. Drag keyframes to retime them, click one to edit its colour and easing.</span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-5">
        <Slider
          label="Length"
          value={show.durationS}
          min={5}
          max={SHOW_MAX_S}
          step={5}
          display={`${show.durationS}s`}
          onChange={(v) => update({ ...show, durationS: v })}
        />
        <label className="flex items-center gap-2.5 pb-1 text-[12.5px] text-ink-dim">
          <Switch label="Loop" checked={show.loop} onChange={(v) => update({ ...show, loop: v })} /> Loop
        </label>
        <label className="flex items-center gap-2.5 pb-1 text-[12.5px] text-ink-dim">
          <Switch label="Restart when a session starts" checked={follows} onChange={(v) => set('showFollowsSession', v)} /> Start with session
        </label>
      </div>
      <div className="mt-4">
        <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={restartShow}>
          Play from start
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<Copy size={13} />}
          onClick={() => {
            const copy: LightShow = { ...structuredClone(show), id: `show-${Date.now().toString(36)}`, name: `${show.name} copy` };
            saveShow(copy);
            set('showId', copy.id);
          }}
        >
          Duplicate
        </Button>
        <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => deleteShow(show.id)}>
          Delete show
        </Button>
      </div>
    </div>
  );
}

function ShowPicker() {
  const shows = useLighting((s) => s.shows);
  const showId = useLighting((s) => s.showId);
  const { saveShow, set } = useLighting.getState();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {shows.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => set('showId', s.id)}
          className={`no-drag rounded-full border px-3.5 py-1.5 text-[12.5px] transition ${s.id === showId ? 'border-accent/60 bg-accent/10 text-ink' : 'border-line text-ink-dim hover:text-ink'}`}
        >
          {s.name}
        </button>
      ))}
      <Button
        size="sm"
        variant="ghost"
        icon={<Plus size={13} />}
        onClick={() => {
          const s = { ...demoShow(), name: `Show ${shows.length + 1}` };
          saveShow(s);
          set('showId', s.id);
        }}
      >
        New show
      </Button>
    </div>
  );
}
