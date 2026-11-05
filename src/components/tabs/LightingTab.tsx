import { AudioLines, Clapperboard, Disc, Cpu, Disc3, Grid3x3, Info, Monitor, Moon, Palette, PowerOff, Sparkles } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ambilight } from '../../lighting/ambilight';
import { audioReactive } from '../../lighting/audioReactive';
import { hex } from '../../lighting/color';
import { AMBIENT_PRESETS, BUILT_IN_PRESETS } from '../../lighting/presets';
import { useLighting, useLightRuntime, type LightSource } from '../../store/useLighting';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { useSettings } from '../../store/useSettings';
import { AmbilightEngine } from '../lighting/AmbilightEngine';
import { AudioReactiveEngine } from '../lighting/AudioReactiveEngine';
import { AlbumArt } from '../lighting/AlbumArt';
import { Autopilot } from '../lighting/Autopilot';
import { LivePad } from '../lighting/LivePad';
import { HardwareModes } from '../lighting/HardwareModes';
import { KeyframeChoreographer } from '../lighting/KeyframeChoreographer';
import { PresetBuilder } from '../lighting/PresetBuilder';
import { PresetGallery, previewHandlers } from '../lighting/PresetGallery';
import { RigPreview } from '../lighting/RigPreview';
import { Column, Group, Switch } from '../ui/controls';
import { Slider } from '../ui/Slider';
import { Tip } from '../ui/Tip';

/** Whether the Peak is actually taking the light writes, with the device's own error if not. */
function LinkStatus({ connected, source }: { connected: boolean; source: LightSource }) {
  const ls = usePuffcoStore((s) => s.lightStatus);
  if (!connected) return <span>Preview only. Connect to light the Peak.</span>;
  if (source === 'off') return <span>The app is leaving the Peak's lights alone.</span>;
  if (!ls) return <span>Waiting for the first light frame…</span>;
  return (
    <span className={`flex items-center gap-1.5 ${ls.ok ? '' : 'text-ember'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ls.ok ? 'bg-ok' : 'bg-ember'}`} />
      {ls.ok ? 'Peak is taking the lights live.' : `Peak rejected the lights: ${ls.detail}`}
    </span>
  );
}

const SLEEP_OPTIONS = [0, 15, 30, 60, 90];

/** Fade the lights to nothing over a while, then switch them off. */
function SleepTimer() {
  const sleep = useLightRuntime((s) => s.sleep);
  const [, force] = useState(0);
  useEffect(() => {
    if (!sleep) return;
    const id = setInterval(() => force((n) => n + 1), 15_000);
    return () => clearInterval(id);
  }, [sleep]);
  const left = sleep ? Math.max(1, Math.round((sleep.until - Date.now()) / 60_000)) : 0;
  return (
    <div className="flex items-center justify-between gap-3 text-[12.5px] text-ink-dim">
      <span className="flex items-center gap-1.5">
        <Moon size={13} /> {sleep ? `Fading out, ${left} min left` : 'Sleep timer'}
      </span>
      <div className="flex gap-1" role="group" aria-label="Sleep timer">
        {SLEEP_OPTIONS.map((m) => {
          const on = m === 0 ? !sleep : sleep?.totalMs === m * 60_000;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              onClick={() => useLightRuntime.getState().set({ sleep: m ? { until: Date.now() + m * 60_000, totalMs: m * 60_000 } : null })}
              className={`gw-chrome gw-hover-only no-drag h-6 rounded-full border px-2 text-[11px] ${on ? 'border-accent/70 text-ink' : 'border-line text-ink-faint hover:text-ink-dim'}`}
            >
              {m ? `${m}m` : 'Off'}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SOURCES: Array<{ id: LightSource; label: string; hint: string; icon: ReactNode }> = [
  { id: 'preset', label: 'Presets', hint: 'Dynamic scenes', icon: <Sparkles size={15} /> },
  { id: 'custom', label: 'My presets', hint: 'Your patterns', icon: <Palette size={15} /> },
  { id: 'show', label: 'Timeline', hint: 'Keyframed shows', icon: <Clapperboard size={15} /> },
  { id: 'audio', label: 'Music sync', hint: 'What your Mac plays', icon: <AudioLines size={15} /> },
  { id: 'album', label: 'Album art', hint: 'Colours from the cover', icon: <Disc size={15} /> },
  { id: 'autopilot', label: 'Autopilot', hint: 'A DJ for scenes', icon: <Disc3 size={15} /> },
  { id: 'pad', label: 'Live pad', hint: 'Play the lights', icon: <Grid3x3 size={15} /> },
  { id: 'screen', label: 'Screen sync', hint: 'Display edges', icon: <Monitor size={15} /> },
  { id: 'hardware', label: 'Device modes', hint: 'Built into the Peak', icon: <Cpu size={15} /> },
  { id: 'off', label: 'Off', hint: 'Leave lights alone', icon: <PowerOff size={15} /> },
];

const EDITOR: Record<LightSource, { title: string; hint: string; body: ReactNode } | null> = {
  preset: { title: 'Presets', hint: 'Hover to preview on the rig, click to keep. Thermal, Progress and Heartbeat follow the session.', body: <PresetGallery /> },
  custom: { title: 'My presets', hint: 'A pattern, up to four colours, speed and spread. Drop in a photo to make a preset from its colours.', body: <PresetBuilder /> },
  show: { title: 'Timeline', hint: 'Choreograph each LED zone over up to two minutes.', body: <KeyframeChoreographer /> },
  audio: { title: 'Music sync', hint: 'Pick a look, then tweak its colours. Bass drives the base ring, mids the glass, highs the logo.', body: <AudioReactiveEngine /> },
  album: { title: 'Album art', hint: 'Two colours from the cover of what Spotify or Apple Music is playing, moving on the Peak. They change with every song.', body: <AlbumArt /> },
  autopilot: { title: 'Autopilot', hint: 'Plays your pick of scenes in turn with crossfades, changing on the beat when music plays.', body: <Autopilot /> },
  pad: { title: 'Live pad', hint: 'Hit a pad and the Peak lights up that colour instantly. Made for parties.', body: <LivePad /> },
  screen: { title: 'Screen sync', hint: 'The rig takes the colours at the edges of your screen.', body: <AmbilightEngine /> },
  hardware: { title: 'Device modes', hint: 'Hand the lights back to the Peak’s own firmware.', body: <HardwareModes /> },
  off: null,
};

/** Lighting Studio: preview, what drives the LEDs, and the editor for it. Three columns, no scrolling. */
export function LightingTab() {
  const source = useLighting((s) => s.source);
  const brightness = useLighting((s) => s.brightness);
  const transitionMs = useLighting((s) => s.transitionMs);
  const ambientPresetId = useLighting((s) => s.ambientPresetId);
  const set = useLighting((s) => s.set);
  const ambient = useLightRuntime((s) => s.ambient);
  const ambientArt = useSettings((s) => s.ambientArt);
  const ambientAfter = useSettings((s) => s.ambientAfterMin);
  const setSetting = useSettings((s) => s.set);
  const connected = usePuffcoStore((s) => s.telemetry !== null);

  // Release the microphone or screen capture when their source is no longer in use.
  useEffect(() => {
    if (source !== 'audio' && audioReactive.running) audioReactive.stop();
    if (source !== 'screen' && ambilight.running) ambilight.stop();
    if (source === 'hardware') {
      const L = useLighting.getState();
      void usePuffcoStore.getState().setLight(L.hardwareMode, hex(L.hardwareColor));
    }
  }, [source]);

  // Never leave a hover preview stuck on after leaving the tab.
  useEffect(() => () => useLightRuntime.getState().set({ preview: null }), []);

  const editor = EDITOR[source];

  return (
    <div className="mx-auto grid h-full max-w-[1400px] grid-cols-[minmax(260px,340px)_230px_minmax(0,1fr)] px-8 pt-2 pb-2 [&>*]:px-6 [&>*:first-child]:pl-0 [&>*:last-child]:pr-0 [&>*+*]:border-l [&>*+*]:border-line">
      <Column>
        <div className="relative min-h-0 flex-1">
          <RigPreview labels className="h-full" />
          {ambient && (
            <span className="absolute top-1 left-1/2 -translate-x-1/2 rounded-full border border-line bg-black/70 px-3 py-1 text-[11.5px] whitespace-nowrap text-ink-dim">
              Desk art. Move the mouse to wake.
            </span>
          )}
        </div>
        <Slider label="Brightness" value={Math.round(brightness * 100)} min={5} max={100} step={1} display={`${Math.round(brightness * 100)}%`} onChange={(v) => set('brightness', v / 100)} />
        <Slider label="Crossfade" value={transitionMs} min={0} max={3000} step={100} display={transitionMs ? `${(transitionMs / 1000).toFixed(1)} s` : 'Cut'} onChange={(v) => set('transitionMs', v)} />
        <SleepTimer />
        <p className="flex items-center gap-1.5 text-[11.5px] text-ink-faint">
          <LinkStatus connected={connected} source={source} />
          <Tip content="The Peak Pro shows one colour at a time plus a brightness per zone. Four-colour designs blend to one hue on the device; the preview shows the design.">
            <Info size={12} className="cursor-help" />
          </Tip>
        </p>
      </Column>

      <Column>
        <Group title="Source">
          <ul className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Light source">
            {SOURCES.map((s) => {
              const on = s.id === source;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    title={s.hint}
                    onClick={() => set('source', s.id)}
                    className={`gw-chrome no-drag flex w-full flex-col items-start gap-1 rounded-xl border border-transparent px-2.5 py-2 text-left ${on ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'}`}
                  >
                    <span className={on ? 'text-accent' : 'text-ink-dim'}>{s.icon}</span>
                    <span className="block text-[12.5px] leading-tight text-ink">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Group>
        <Group title="Desk art" action={<Switch label="Ambient desk art" checked={ambientArt} onChange={(v) => setSetting('ambientArt', v)} />}>
          <p className="text-[11.5px] text-ink-dim">A calm scene after {ambientAfter} idle minutes.</p>
          {ambientArt && (
            <>
              <div className="mt-2.5">
                <Slider label="Idle time" value={ambientAfter} min={1} max={30} step={1} display={`${ambientAfter} min`} onChange={(v) => setSetting('ambientAfterMin', v)} />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {AMBIENT_PRESETS.map((id) => {
                  const p = BUILT_IN_PRESETS.find((x) => x.id === id);
                  if (!p) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={p.name}
                      aria-label={p.name}
                      aria-pressed={id === ambientPresetId}
                      {...previewHandlers('preset', id)}
                      onClick={() => set('ambientPresetId', id)}
                      className={`no-drag h-7 w-7 rounded-full transition ${id === ambientPresetId ? 'ring-2 ring-accent ring-offset-2 ring-offset-black' : 'opacity-80 hover:opacity-100'}`}
                      style={{ background: `linear-gradient(135deg, ${p.swatch.join(',')})` }}
                    />
                  );
                })}
              </div>
            </>
          )}
        </Group>
      </Column>

      <Column className="overflow-y-auto">
        {editor ? (
          <Group title={editor.title}>
            <p className="mb-3 text-[12px] text-ink-dim">{editor.hint}</p>
            {editor.body}
          </Group>
        ) : (
          <p className="pt-8 text-[13px] text-ink-dim">The app is leaving the Peak’s lights alone.</p>
        )}
      </Column>
    </div>
  );
}
