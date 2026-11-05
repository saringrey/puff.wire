import { AudioLines, Bell, Bluetooth, Check, Disc3, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import connectedUrl from '../../assets/connected.mp3';
import onyxUrl from '../../assets/devices/peak-onyx.png';
import pearlUrl from '../../assets/devices/peak-pearl.png';
import revealUrl from '../../assets/ui-reveal.mp3';
import wordmarkUrl from '../../assets/wordmark.png';
import { audioReactive } from '../../lighting/audioReactive';
import { desktop } from '../../services/desktop';
import { isBluetoothAvailable } from '../../services/puffcoService';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { resolveColorway, useSettings } from '../../store/useSettings';
import { DitherField } from '../background/DitherField';
import { photoFor } from '../lighting/RigPreview';
import { LiquidMetalButton } from '../ui/liquid-metal-button';

/** height / width of src/assets/wordmark.png */
const WORDMARK_RATIO = 278 / 1220;
/** The intro plays this long before the setup screen takes over (a click or Enter skips it). */
const INTRO_MS = 2600;
/** After connecting: hold on the lit device, then dissolve into the app. */
const CONNECTED_HOLD_MS = 1500;
const LEAVE_MS = 1100;

type Phase = 'intro' | 'setup' | 'connected' | 'leaving' | 'gone';
type StepState = 'idle' | 'busy' | 'done' | 'failed';

function play(url: string): () => void {
  const { soundPack, volume } = useSettings.getState();
  if (soundPack === 'off' || volume === 0) return () => undefined;
  const a = new Audio(url);
  a.volume = Math.min(1, volume);
  void a.play().catch(() => undefined);
  return () => a.pause();
}

/** One line of the startup checklist: what it is, why, and a button or a tick. */
function Step({ icon, title, hint, state, action, onAction, delay }: { icon: ReactNode; title: string; hint: string; state: StepState; action?: string; onAction?: () => void; delay: number }) {
  return (
    <li className="splash-step flex items-center gap-3.5 py-2.5" style={{ animationDelay: `${delay}ms` }}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${state === 'done' ? 'border-ok/50 text-ok' : 'border-line-strong text-ink-dim'}`}>
        {state === 'done' ? <Check size={14} /> : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-ink">{title}</span>
        <span className={`block text-[11.5px] ${state === 'failed' ? 'text-ember' : 'text-ink-faint'}`}>{hint}</span>
      </span>
      {state === 'done' ? (
        <span className="font-mono text-[10.5px] tracking-[0.14em] text-ok uppercase">Ready</span>
      ) : !action ? null : (
        <button type="button" onClick={onAction} disabled={state === 'busy'} className="btn-metal no-drag h-7 rounded-full px-3 text-[11.5px] disabled:opacity-50">
          {state === 'busy' ? <Loader2 size={12} className="animate-spin" /> : action}
        </button>
      )}
    </li>
  );
}

/**
 * Startup: the intro (device rises, wordmark resolves, reveal sound) flows into the setup screen,
 * where the user grants permissions and connects the Peak. On connection the connect sound plays,
 * the device lights up, and everything dissolves into the main UI.
 */
export function Splash({ onLeave }: { onLeave: () => void }) {
  const [phase, setPhase] = useState<Phase>('intro');
  const connection = usePuffcoStore((s) => s.connection);
  const telemetry = usePuffcoStore((s) => s.telemetry);
  const finish = useSettings((s) => s.dockFinish);
  // Until a Peak connects, only its silhouette; the connect reveals the real one.
  const colorway = resolveColorway(finish, telemetry?.model ?? null, telemetry?.deviceName ?? null, null);
  const device = telemetry && photoFor(colorway) === 'pearl' ? pearlUrl : onyxUrl;
  const error = usePuffcoStore((s) => s.error);
  const bt = isBluetoothAvailable();
  const [notify, setNotify] = useState<StepState>(typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'done' : 'idle');
  const [music, setMusic] = useState<StepState>(useSettings.getState().musicAllowed ? 'done' : 'idle');
  const [album, setAlbum] = useState<StepState>(useSettings.getState().albumAllowed ? 'done' : 'idle');
  const [musicHint, setMusicHint] = useState('So the lights can follow what your Mac plays.');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Intro: reveal sound, then the setup screen.
  useEffect(() => {
    const stop = play(revealUrl);
    const id = setTimeout(() => setPhase((p) => (p === 'intro' ? 'setup' : p)), INTRO_MS);
    return () => (clearTimeout(id), stop());
  }, []);

  // Connected: connect sound, hold on the lit device, then dissolve into the app.
  useEffect(() => {
    if (!telemetry || (phaseRef.current !== 'setup' && phaseRef.current !== 'intro')) return;
    setPhase('connected');
    play(connectedUrl);
    const a = setTimeout(() => {
      setPhase('leaving');
      onLeave();
    }, CONNECTED_HOLD_MS);
    const b = setTimeout(() => setPhase('gone'), CONNECTED_HOLD_MS + LEAVE_MS);
    return () => (clearTimeout(a), clearTimeout(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telemetry !== null]);

  const skip = () => {
    if (phaseRef.current === 'leaving' || phaseRef.current === 'gone') return;
    setPhase('leaving');
    onLeave();
    setTimeout(() => setPhase('gone'), LEAVE_MS);
  };
  const connect = () => {
    usePuffcoStore.getState().dismissError();
    void usePuffcoStore.getState().connect();
  };

  // Capture every key so app shortcuts (Space heats the Peak) can't fire behind the splash.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Once the splash is going or gone, let keys through: the Live pad and shortcuts need them.
      if (phaseRef.current === 'leaving' || phaseRef.current === 'gone') return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') return void (e.preventDefault(), skip());
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (phaseRef.current === 'intro') setPhase('setup');
      else if (phaseRef.current === 'setup' && usePuffcoStore.getState().connection === 'DISCONNECTED') connect();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const allowNotifications = async () => {
    setNotify('busy');
    const r = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
    setNotify(r === 'granted' ? 'done' : 'failed');
  };
  const allowMusic = async () => {
    setMusic('busy');
    try {
      await audioReactive.start('system');
      audioReactive.stop();
      useSettings.getState().set('musicAllowed', true);
      setMusic('done');
    } catch {
      setMusic('failed');
      setMusicHint('macOS said no. Allow greyWIRE under Privacy & Security → Screen & System Audio Recording.');
    }
  };
  const allowAlbum = async () => {
    setAlbum('busy');
    await desktop.nowPlaying();
    useSettings.getState().set('albumAllowed', true);
    setAlbum('done');
  };

  if (phase === 'gone') return null;
  const pending = connection === 'SCANNING' || connection === 'CONNECTING';
  const lit = phase === 'connected' || phase === 'leaving';

  return (
    <div
      className={`splash fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#030305]/55 transition-[opacity,transform,filter] ease-[cubic-bezier(0.4,0,0.2,1)] ${phase === 'leaving' ? 'pointer-events-none scale-[1.04] opacity-0 blur-md' : ''}`}
      style={{ transitionDuration: `${LEAVE_MS}ms` }}
      role="dialog"
      aria-label="Welcome to greyWIRE"
      onClick={() => phase === 'intro' && setPhase('setup')}
    >
      <div className={`splash-glow pointer-events-none absolute inset-0 transition-opacity duration-1000 ${lit ? 'opacity-100' : ''}`} aria-hidden />
      {lit && <div className="splash-bloom pointer-events-none absolute inset-0" aria-hidden />}

      <div className={`flex flex-col items-center transition-transform duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${phase === 'intro' ? '' : '-translate-y-[2vh]'}`}>
        <img
          src={device}
          alt=""
          draggable={false}
          className={`splash-device pointer-events-none select-none transition-[height,filter] duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${phase === 'intro' ? 'h-[30vh] max-h-[280px]' : 'h-[19vh] max-h-[180px]'} ${lit ? 'splash-device-lit' : 'splash-silhouette'}`}
        />
        <div className="splash-line mt-6 h-px w-[280px] bg-gradient-to-r from-transparent via-white/60 to-transparent" aria-hidden />
        <h1 className="sr-only">greyWIRE</h1>
        {/* The grey.wire wordmark, dithered live and swept by the same drifting light as the background. */}
        <DitherField
          src={wordmarkUrl}
          shimmer
          dotSize={0.5}
          intensity={1.15}
          color={['#3a3f4a', '#b4bac4', '#ffffff']}
          className="splash-letter mt-5 transition-[width,height] duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)]"
          style={{ width: phase === 'intro' ? 520 : 340, height: (phase === 'intro' ? 520 : 340) * WORDMARK_RATIO, animationDelay: '450ms' }}
          aria-hidden
        />
        <p className="splash-sub mt-3 font-mono text-[11px] tracking-[0.42em] text-ink-faint uppercase">
          {lit ? `Connected · ${telemetry?.deviceName ?? 'Peak Pro'}` : 'Peak Pro control'}
        </p>
      </div>

      {phase === 'setup' && (
        <div className="splash-panel mt-7 w-[440px]">
          <ol className="divide-y divide-line">
            <Step
              icon={<Bluetooth size={14} />}
              title="Bluetooth"
              hint={bt ? 'macOS asks once when you connect.' : 'Turn Bluetooth on in Control Centre, then connect.'}
              state={bt ? 'done' : 'failed'}
              delay={0}
            />
            <Step icon={<Bell size={14} />} title="Notifications" hint="Ready to dab, session done, unplug reminders." state={notify} action="Allow" onAction={() => void allowNotifications()} delay={80} />
            <Step icon={<AudioLines size={14} />} title="Music sync" hint={musicHint} state={music} action="Allow" onAction={() => void allowMusic()} delay={160} />
            <Step icon={<Disc3 size={14} />} title="Album colours" hint="Lets the lights read Spotify or Apple Music covers." state={album} action="Allow" onAction={() => void allowAlbum()} delay={240} />
          </ol>
          <div className="splash-step mt-6 flex flex-col items-center gap-3" style={{ animationDelay: '320ms' }}>
            <p className="text-[12.5px] text-ink-dim">Wake your Peak Pro with one press of its button, then connect.</p>
            <LiquidMetalButton label={pending ? 'Connecting' : 'Connect your Peak Pro'} icon={pending ? <Loader2 size={15} className="animate-spin" /> : <Bluetooth size={15} />} size="lg" disabled={pending} onClick={connect} aria-label="Connect your Peak Pro" />
            {error && <p className="max-w-[420px] text-center text-[12px] text-ember">{error}</p>}
            <button type="button" onClick={skip} className="no-drag mt-1 text-[11.5px] text-ink-faint underline-offset-4 hover:text-ink-dim hover:underline">
              Skip for now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
