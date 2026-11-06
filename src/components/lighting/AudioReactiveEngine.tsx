import { Mic, MonitorSpeaker, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { audioReactive, listInputs, type AudioSource } from '../../lighting/audioReactive';
import { currentBands } from '../../lighting/lightEngine';
import { useLighting, useLightRuntime } from '../../store/useLighting';
import { inputClass, Row, Switch } from '../ui/controls';
import { CtaButton, GwSegmented } from '../ui/motion';
import { Slider } from '../ui/Slider';
import { useCanvasLoop } from '../visualizers/live';
import { ColorField } from './ColorField';
import { MusicPresets } from './MusicPresets';

function why(e: unknown): string {
  if (e instanceof DOMException && e.name === 'NotAllowedError') {
    return 'macOS blocked the capture. Allow grey.wire under System Settings → Privacy & Security → Screen & System Audio Recording (or Microphone), then try again.';
  }
  return e instanceof Error ? e.message : String(e);
}

/** Live spectrum of whatever the light engine is hearing. */
function Spectrum() {
  const audio = useLighting((s) => s.audio);
  const ref = useCanvasLoop((ctx, w, h) => {
    const b = currentBands();
    const bars = b?.spectrum;
    const n = bars?.length ?? 48;
    const gap = 3;
    const bw = (w - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const v = bars ? bars[i]! : 0.03;
      const bh = Math.max(2, v * h);
      ctx.fillStyle = i < n * 0.3 ? audio.bass : i < n * 0.75 ? audio.mid : audio.high;
      ctx.globalAlpha = bars ? 0.35 + 0.65 * v : 0.15;
      ctx.fillRect(i * (bw + gap), h - bh, bw, bh);
    }
    ctx.globalAlpha = 1;
    if (b?.beat && audio.beatFlash) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, w, h);
    }
  });
  return <canvas ref={ref} className="h-[72px] w-full" aria-hidden />;
}


/** The song playing in Spotify or Apple Music, and the colours its cover gave the lights. */
function NowPlayingCard() {
  const np = useLightRuntime((s) => s.nowPlaying);
  const albumColors = useLighting((s) => s.audio.albumColors);
  const setAudio = useLighting.getState().setAudio;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-black/25 p-2.5">
      {np?.art ? (
        <img src={np.art} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
      ) : (
        <div className="h-11 w-11 shrink-0 rounded-lg bg-[conic-gradient(from_200deg,#ff2d55,#ffd60a,#30d158,#0a84ff,#bf5af2,#ff2d55)] opacity-60" />
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] text-ink">{np ? np.title : 'Album colours'}</div>
        <div className="truncate text-[11.5px] text-ink-faint">
          {np ? `${np.artist} · ${np.app}` : 'Play something in Spotify or Apple Music and the lights take its cover colours.'}
        </div>
      </div>
      {np?.palette && albumColors && (
        <div className="flex -space-x-1.5">
          {np.palette.map((c) => (
            <span key={c} className="h-4 w-4 rounded-full border border-black/60" style={{ background: c }} />
          ))}
        </div>
      )}
      <Switch label="Take colours from the album cover" checked={albumColors} onChange={(v) => setAudio({ albumColors: v })} />
    </div>
  );
}

/**
 * Music sync. "This Mac" captures system audio (Spotify, Apple Music, a browser
 * tab); "Input" uses a microphone or a virtual device such as BlackHole.
 */
export function AudioReactiveEngine() {
  const audio = useLighting((s) => s.audio);
  const { setAudio, set } = useLighting.getState();
  const [running, setRunning] = useState(audioReactive.running);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);

  useEffect(() => {
    if (audio.input === 'input') void listInputs().then(setInputs).catch(() => setInputs([]));
  }, [audio.input, running]);

  const start = async () => {
    setPending(true);
    setError(null);
    try {
      await audioReactive.start(audio.input, audio.deviceId || undefined);
      set('source', 'audio');
      setRunning(true);
    } catch (e) {
      setError(why(e));
      setRunning(false);
    } finally {
      setPending(false);
    }
  };
  const stop = () => {
    audioReactive.stop();
    setRunning(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="chapter-actions !mt-0">
        {running ? (
          <CtaButton color="#ff5a6a" icon={<Square size={11} fill="currentColor" />} onClick={stop}>
            Stop listening
          </CtaButton>
        ) : (
          <CtaButton busy={pending} onClick={() => void start()} disabled={pending}>
            {pending ? 'Asking macOS' : 'Start listening'}
          </CtaButton>
        )}
        <GwSegmented<AudioSource>
          label="Audio source"
          value={audio.input}
          onChange={(v) => {
            stop();
            setAudio({ input: v });
          }}
          options={[
            { value: 'system', label: <span className="inline-flex items-center gap-1.5"><MonitorSpeaker size={13} /> This Mac</span> },
            { value: 'input', label: <span className="inline-flex items-center gap-1.5"><Mic size={13} /> Input</span> },
          ]}
        />
      </div>
      {error && <p className="rounded-xl border border-ember/40 bg-ember/10 px-3 py-2 text-[12.5px] text-ember">{error}</p>}

      <MusicPresets />
      <NowPlayingCard />

      <details className="ch-more">
        <summary>Fine tune</summary>
        <div className="flex flex-col gap-3 pt-3">
          {audio.input === 'input' && (
            <select className={`${inputClass} max-w-[320px]`} value={audio.deviceId} aria-label="Input device" onChange={(e) => (stop(), setAudio({ deviceId: e.target.value }))}>
              <option value="">Default input</option>
              {inputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Unnamed input'}
                </option>
              ))}
            </select>
          )}
          <p className="text-[11.5px] leading-relaxed text-ink-faint">
            {audio.input === 'system'
              ? 'Follows whatever your Mac plays. Nothing is recorded or sent anywhere. macOS 13 or later.'
              : 'A microphone reacts to a speaker in the room; BlackHole routes a single app.'}
          </p>
          <div className="rounded-2xl border border-line bg-black/40 p-2">
            <Spectrum />
          </div>
          <div className="grid grid-cols-2 gap-6">
            <Slider label="Sensitivity" value={audio.sensitivity} min={0.5} max={3} step={0.1} display={`${audio.sensitivity.toFixed(1)}×`} onChange={(v) => setAudio({ sensitivity: v })} />
            <div className="flex items-end gap-5">
              {(
                [
                  ['bass', 'Bass → base ring'],
                  ['mid', 'Mids → under-glass'],
                  ['high', 'Highs → logo'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex flex-col items-center gap-1.5 text-[11px] text-ink-dim">
                  <ColorField label={label} value={audio[k]} onChange={(v) => setAudio({ [k]: v })} />
                  {label.split(' → ')[0]}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-6">
            <Row label="Beat flash" hint="Kicks flash the lights.">
              <Switch label="Beat flash" checked={audio.beatFlash} onChange={(v) => setAudio({ beatFlash: v })} />
            </Row>
            <Row label="Drop detector" hint="Goes off when the beat drops.">
              <Switch label="Drop detector" checked={audio.drops} onChange={(v) => setAudio({ drops: v })} />
            </Row>
          </div>
        </div>
      </details>
    </div>
  );
}
