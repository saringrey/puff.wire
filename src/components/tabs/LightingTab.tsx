import { Info, Moon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ambilight } from '../../lighting/ambilight';
import { audioReactive } from '../../lighting/audioReactive';
import { hex } from '../../lighting/color';
import { useLighting, useLightRuntime, type LightSource } from '../../store/useLighting';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { AlbumArt } from '../lighting/AlbumArt';
import { AmbilightEngine } from '../lighting/AmbilightEngine';
import { AudioReactiveEngine } from '../lighting/AudioReactiveEngine';
import { Autopilot } from '../lighting/Autopilot';
import { HardwareModes } from '../lighting/HardwareModes';
import { KeyframeChoreographer } from '../lighting/KeyframeChoreographer';
import { LivePad } from '../lighting/LivePad';
import { PresetBuilder } from '../lighting/PresetBuilder';
import { PresetGallery } from '../lighting/PresetGallery';
import { RigPreview } from '../lighting/RigPreview';
import { Chapters, type Chapter } from '../ui/chapters';
import { BracketButton, CtaButton, GwSegmented } from '../ui/motion';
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

type ChapterId = 'music' | 'album' | 'scenes' | 'auto' | 'make' | 'pad' | 'screen' | 'peak';

/** Which chapter holds each light source. */
const HOME: Record<LightSource, ChapterId> = {
  audio: 'music',
  album: 'album',
  preset: 'scenes',
  autopilot: 'auto',
  custom: 'make',
  show: 'make',
  pad: 'pad',
  screen: 'screen',
  hardware: 'peak',
  off: 'peak',
};

/** The chapter you were last on, so leaving the tab and coming back keeps your place. */
let lastChapter: ChapterId | null = null;

/** "Put it on the Peak" for a source that does not start itself, or nothing once it is live. */
function UseIt({ source, children }: { source: LightSource; children: ReactNode }) {
  const live = useLighting((s) => s.source === source);
  if (live) return null;
  return (
    <div className="chapter-actions !mt-0 mb-5">
      <CtaButton onClick={() => useLighting.getState().set('source', source)}>{children}</CtaButton>
    </div>
  );
}

/** Your own patterns, or a keyframed show: two ways to make a look, one chapter. */
function MakeYourOwn() {
  const source = useLighting((s) => s.source);
  const [mode, setMode] = useState<'custom' | 'show'>(source === 'show' ? 'show' : 'custom');
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <GwSegmented<'custom' | 'show'>
          label="Make"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'custom', label: 'Pattern' },
            { value: 'show', label: 'Timeline' },
          ]}
        />
        {source !== mode && (
          <CtaButton onClick={() => useLighting.getState().set('source', mode)}>{mode === 'custom' ? 'Light it with this' : 'Play this show'}</CtaButton>
        )}
      </div>
      {mode === 'custom' ? <PresetBuilder /> : <KeyframeChoreographer />}
    </div>
  );
}

/** The Peak's own lantern modes, or the app stepping back from the lights altogether. */
function PeakModes() {
  const source = useLighting((s) => s.source);
  const set = useLighting((s) => s.set);
  return (
    <div>
      <UseIt source="hardware">Hand the lights to the Peak</UseIt>
      <HardwareModes />
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-[12.5px] text-ink-dim">
        {source === 'off' ? (
          <>
            <span>The app is leaving the lights alone.</span>
            <BracketButton onClick={() => set('source', 'preset')}>Light them again</BracketButton>
          </>
        ) : (
          <>
            <span>Or let the app step back entirely.</span>
            <BracketButton onClick={() => set('source', 'off')}>Leave the lights alone</BracketButton>
          </>
        )}
      </div>
    </div>
  );
}

const CHAPTERS: Array<Omit<Chapter, 'live' | 'status'> & { sources: LightSource[] }> = [
  {
    id: 'music',
    rail: 'Music',
    word: 'MUSIC',
    eyebrow: 'Reacts to what your Mac plays',
    title: ['Music', 'sync'],
    hint: 'Pick a look, then press start. Bass drives the base ring, mids the glass, highs the logo.',
    body: <AudioReactiveEngine />,
    sources: ['audio'],
  },
  {
    id: 'album',
    rail: 'Album',
    word: 'ALBUM',
    eyebrow: 'Colours from the cover',
    title: ['Album art', 'color sync'],
    hint: 'The two strongest colours on the cover of what Spotify or Apple Music is playing. They change with every song.',
    body: (
      <>
        <UseIt source="album">Use album colours</UseIt>
        <AlbumArt />
      </>
    ),
    sources: ['album'],
  },
  {
    id: 'scenes',
    rail: 'Scenes',
    word: 'SCENES',
    eyebrow: 'Living scenes',
    title: ['Scenes'],
    hint: 'Hover one to try it on the rig, click to keep it. Thermal, Progress and Heartbeat follow your session.',
    body: <PresetGallery />,
    sources: ['preset'],
  },
  {
    id: 'auto',
    rail: 'Autopilot',
    word: 'AUTO',
    eyebrow: 'A DJ for scenes',
    title: ['Autopilot'],
    hint: 'Plays your pick of scenes in turn with crossfades, changing on the beat when music plays.',
    body: (
      <>
        <UseIt source="autopilot">Start autopilot</UseIt>
        <Autopilot />
      </>
    ),
    sources: ['autopilot'],
  },
  {
    id: 'make',
    rail: 'Make',
    word: 'MAKE',
    eyebrow: 'Patterns and shows',
    title: ['Make', 'your own'],
    hint: 'A pattern of up to four colours (drop a photo in for its colours), or a show you choreograph zone by zone.',
    body: <MakeYourOwn />,
    sources: ['custom', 'show'],
  },
  {
    id: 'pad',
    rail: 'Live pad',
    word: 'PAD',
    eyebrow: 'Play the lights',
    title: ['Live pad'],
    hint: 'Hit a pad and the Peak lights up that colour instantly. Made for parties.',
    body: (
      <>
        <UseIt source="pad">Play the pad</UseIt>
        <LivePad />
      </>
    ),
    sources: ['pad'],
  },
  {
    id: 'screen',
    rail: 'Screen',
    word: 'SCREEN',
    eyebrow: 'Display edges',
    title: ['Screen', 'sync'],
    hint: 'The rig takes the colours at the edges of your screen.',
    body: <AmbilightEngine />,
    sources: ['screen'],
  },
  {
    id: 'peak',
    rail: 'Peak modes',
    word: 'PEAK',
    eyebrow: 'Built into the Peak',
    title: ['Peak', 'modes'],
    hint: 'Hand the lights back to the Peak’s own firmware, or have the app leave them alone.',
    body: <PeakModes />,
    sources: ['hardware', 'off'],
  },
];

/**
 * Lighting Studio: one way to light the Peak at a time, moved through like the setup's steps, with
 * the rig staying put on the right.
 */
export function LightingTab() {
  const source = useLighting((s) => s.source);
  const brightness = useLighting((s) => s.brightness);
  const set = useLighting((s) => s.set);
  const ambient = useLightRuntime((s) => s.ambient);
  const connected = usePuffcoStore((s) => s.telemetry !== null);
  const [at, setAt] = useState<ChapterId>(() => lastChapter ?? HOME[source]);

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

  const chapters: Chapter[] = CHAPTERS.map(({ sources, ...c }) => {
    const live = sources.includes(source) && source !== 'off';
    return { ...c, live, status: live ? <span className="chapter-status">On your Peak now</span> : undefined };
  });

  const aside = (
    <>
      <div className="relative min-h-0 flex-1">
        <RigPreview labels className="h-full" />
        {ambient && (
          <span className="absolute top-1 left-1/2 -translate-x-1/2 rounded-full border border-line bg-black/70 px-3 py-1 text-[11.5px] whitespace-nowrap text-ink-dim">
            Desk art. Move the mouse to wake.
          </span>
        )}
      </div>
      <Slider label="Brightness" value={Math.round(brightness * 100)} min={5} max={100} step={1} display={`${Math.round(brightness * 100)}%`} onChange={(v) => set('brightness', v / 100)} />
      <SleepTimer />
      <p className="flex items-center gap-1.5 text-[11.5px] text-ink-faint">
        <LinkStatus connected={connected} source={source} />
        <Tip content="The Peak Pro shows one colour at a time plus a brightness per zone. Four-colour designs blend to one hue on the device; the previews show the design.">
          <Info size={12} className="cursor-help" />
        </Tip>
      </p>
    </>
  );

  return (
    <Chapters
      label="Lighting Studio"
      chapters={chapters}
      value={at}
      onChange={(id) => {
        lastChapter = id as ChapterId;
        setAt(id as ChapterId);
      }}
      aside={aside}
      className="mx-auto max-w-[1500px]"
    />
  );
}
