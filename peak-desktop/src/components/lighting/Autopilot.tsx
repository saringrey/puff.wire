import { SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { audioReactive } from '../../lighting/audioReactive';
import { autopilotScene, skipAutopilot } from '../../lighting/lightEngine';
import { BUILT_IN_PRESETS } from '../../lighting/presets';
import { useLighting } from '../../store/useLighting';
import { Button, Switch } from '../ui/controls';
import { Slider } from '../ui/Slider';

/** A DJ for the lights: plays your pick of scenes in turn, crossfading, on the beat if music plays. */
export function Autopilot() {
  const ap = useLighting((s) => s.autopilot);
  const setAp = useLighting.getState().setAutopilot;
  const [now, setNow] = useState(0);
  const listening = audioReactive.running;
  useEffect(() => {
    const id = setInterval(() => setNow(autopilotScene()), 500);
    return () => clearInterval(id);
  }, []);
  const ids = ap.presetIds.filter((id) => BUILT_IN_PRESETS.some((p) => p.id === id));
  const current = ids.length ? ids[now % ids.length] : null;

  const toggle = (id: string) => setAp({ presetIds: ap.presetIds.includes(id) ? ap.presetIds.filter((x) => x !== id) : [...ap.presetIds, id] });

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Scenes in the mix">
        {BUILT_IN_PRESETS.map((p) => {
          const on = ap.presetIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p.id)}
              className={`gw-chrome gw-hover-only no-drag flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-[12px] ${
                p.id === current ? 'border-accent/70 bg-accent/10 text-ink' : on ? 'border-line-strong text-ink' : 'border-line text-ink-faint hover:text-ink-dim'
              }`}
            >
              <span className={`h-4.5 w-4.5 rounded-full ${on ? '' : 'opacity-30'}`} style={{ background: `linear-gradient(135deg, ${p.swatch.join(',')})` }} aria-hidden />
              {p.name}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-3 text-[12.5px] text-ink-dim">
        <span className="min-w-0 flex-1 truncate">
          Now playing: <span className="text-ink">{current ? BUILT_IN_PRESETS.find((p) => p.id === current)!.name : 'pick some scenes'}</span>
        </span>
        <Button size="sm" icon={<SkipForward size={13} />} onClick={skipAutopilot} disabled={ids.length < 2}>
          Next scene
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-6">
        <Slider label="Without music, change every" value={ap.everyS} min={5} max={120} step={5} display={`${ap.everyS} s`} onChange={(v) => setAp({ everyS: v })} />
        <Slider label="With music, change every" value={ap.beats} min={8} max={64} step={8} display={`${ap.beats} beats`} onChange={(v) => setAp({ beats: v })} />
      </div>
      <label className="mt-3 flex items-center justify-between gap-3 text-[12.5px] text-ink-dim">
        <span>
          Breathe with the music
          <span className="block text-[11.5px] text-ink-faint">{listening ? 'Listening now.' : 'Start listening in Music sync and the scenes pump to the beat.'}</span>
        </span>
        <Switch label="Breathe with the music" checked={ap.musicPump} onChange={(v) => setAp({ musicPump: v })} />
      </label>
    </div>
  );
}
