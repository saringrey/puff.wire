import { ArrowRight, Check, Minus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { enableNotifications, playChime } from '../services/alerts';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { isReducedMotion, useSettings } from '../store/useSettings';
import { PeakStage } from './PeakStage';
import { sfx } from './sfx';
import { COLORWAYS, useIntro } from './useIntro';

type Phase = 'loading' | 'gate' | 'hold' | 'tiers' | 'exit';
type Choice = 'allow' | 'decline';
type PermId = 'bluetooth' | 'alerts' | 'sound' | 'atmosphere';

interface PermTier {
  kind: 'perm';
  id: PermId;
  word: string;
  rail: string;
  color: string;
  title: string[];
  body: string;
  allow: string;
  decline: string;
  allowNote: string;
  declineNote: string;
  side: 'left' | 'right';
}
interface StaticTier {
  kind: 'hero' | 'ready';
  word: string;
  rail: string;
}
type Tier = PermTier | StaticTier;

const TIERS: Tier[] = [
  { kind: 'hero', word: 'puff.wire', rail: 'START' },
  {
    kind: 'perm',
    id: 'bluetooth',
    word: 'BLUETOOTH',
    rail: 'BT',
    color: '#8fb8c8',
    title: ['Let puff.wire', 'reach your', 'Peak Pro'],
    body: 'Bluetooth LE is used only to find your Peak Pro and send it heat and light commands. macOS asks once, the first time you connect.',
    allow: 'Allow Bluetooth',
    decline: 'Use the simulator',
    allowNote: 'Bluetooth on. Connect from the main screen when your Peak Pro is nearby.',
    declineNote: 'Simulator on. A virtual Peak Pro heats like the real one. Switch any time from the title bar.',
    side: 'left',
  },
  {
    kind: 'perm',
    id: 'alerts',
    word: 'ALERTS',
    rail: 'ALERT',
    color: '#d8b46a',
    title: ['Tell me when', 'the chamber', 'is ready'],
    body: 'A macOS notification when your Peak Pro reaches temperature while this window is in the background.',
    allow: 'Allow notifications',
    decline: 'Not now',
    allowNote: 'Notifications on. You will hear from us only when the chamber is ready.',
    declineNote: 'No notifications. Turn them on later in Settings.',
    side: 'right',
  },
  {
    kind: 'perm',
    id: 'sound',
    word: 'SOUND',
    rail: 'SOUND',
    color: '#f59e0b',
    title: ['A soft chime', 'at temperature'],
    body: 'Two quiet notes when a session is ready to use. Nothing else in the app makes a sound.',
    allow: 'Turn on the chime',
    decline: 'Keep it silent',
    allowNote: 'Chime on. That was it.',
    declineNote: 'Silent. You can turn the chime on in Settings.',
    side: 'left',
  },
  {
    kind: 'perm',
    id: 'atmosphere',
    word: 'ATMOS',
    rail: 'ATMOS',
    color: '#e5533d',
    title: ['Keep the', 'atmosphere', 'alive'],
    body: 'A live dot field behind the controls that follows your cursor and warms up while you heat. A still frame uses less battery.',
    allow: 'Keep it live',
    decline: 'Still frame',
    allowNote: 'Live background on.',
    declineNote: 'Still background. Change it in Settings → Appearance.',
    side: 'right',
  },
  { kind: 'ready', word: 'READY', rail: 'GO' },
];

const PERMS = TIERS.filter((t): t is PermTier => t.kind === 'perm');
const HOLD_SECONDS = 1.6;
const IDLE_RING = '#d8b46a';
const OFF_RING = '#6b6860';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Index of the first tier the user may not scroll past yet (an undecided permission). */
function reachable(choices: Partial<Record<PermId, Choice>>): number {
  const i = TIERS.findIndex((t) => t.kind === 'perm' && !choices[t.id]);
  return i === -1 ? TIERS.length - 1 : i;
}

function SoundPill({ on, onToggle }: { on: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? 'Mute sound effects' : 'Turn on sound effects'}
      className="no-drag flex h-11 items-center gap-2.5 rounded-full border border-hair-strong bg-glass pr-4 pl-3 font-mono text-[11px] tracking-[0.12em] text-ink uppercase backdrop-blur-md hover:border-brass/50"
    >
      <svg width="54" height="18" viewBox="0 0 54 18" aria-hidden="true" className="overflow-visible">
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse
            key={i}
            cx={6 + i * 7}
            cy={9}
            rx={4.2}
            ry={8}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.25 + (i % 3) * 0.25}
            strokeWidth={1}
            className={on ? 'sound-wave' : ''}
            style={{ animationDelay: `${i * -0.14}s`, transform: on ? undefined : 'scaleY(0.08)', transformOrigin: 'center' }}
          />
        ))}
      </svg>
      <span className="w-6 text-left">{on ? 'On' : 'Off'}</span>
    </button>
  );
}

/** The circular bracketed button from the reference: used for START and ENTER. */
function OrbButton({ label, onClick, size = 132, className = '' }: { label: string; onClick(): void; size?: number; className?: string }) {
  return (
    <span className={`relative inline-grid place-items-center ${className}`} style={{ width: size + 22, height: size + 22 }}>
      {(['top-0 left-0', 'top-0 right-0', 'bottom-0 left-0', 'bottom-0 right-0'] as const).map((p, i) => (
        <span key={p} aria-hidden="true" className={`absolute ${p} font-mono text-[13px] text-brass/70`}>
          {i % 2 === 0 ? '[' : ']'}
        </span>
      ))}
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={() => sfx.tick()}
        data-cursor="grow"
        className="no-drag orb grid place-items-center rounded-full border border-brass/50 bg-[#2a2418] font-mono text-[12px] tracking-[0.14em] text-brass uppercase shadow-[0_0_0_6px_rgb(216_180_106/0.08),0_20px_60px_-16px_rgb(216_180_106/0.45)] hover:scale-[1.04] hover:bg-[#352d1d]"
        style={{ width: size, height: size }}
      >
        <span className="rounded-full border border-brass/25" style={{ width: size - 12, height: size - 12, display: 'grid', placeItems: 'center' }}>
          {label}
        </span>
      </button>
    </span>
  );
}

export function StartupSequence() {
  const mode = useIntro((s) => s.mode) ?? 'setup';
  const colorwayId = useIntro((s) => s.colorway);
  const reduced = isReducedMotion(useSettings((s) => s.motion));
  const mockMode = usePuffcoStore((s) => s.mockMode);

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadPct, setLoadPct] = useState(0);
  const [tier, setTier] = useState(0);
  const [choices, setChoices] = useState<Partial<Record<PermId, Choice>>>({});
  const [notes, setNotes] = useState<Partial<Record<PermId, string>>>({});
  const [soundOn, setSoundOn] = useState(true);
  const [nudge, setNudge] = useState(0);
  const [stageFailed, setStageFailed] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<PeakStage | null>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const wordRefs = useRef<Array<HTMLElement | null>>([]);
  const markerRef = useRef<HTMLDivElement>(null);
  const markerNumRef = useRef<HTMLSpanElement>(null);
  const holdBarRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const choicesRef = useRef(choices);
  const target = useRef(0);
  const current = useRef(0);
  const hold = useRef(0);
  const holding = useRef(false);
  const holdSound = useRef<ReturnType<typeof sfx.hold> | null>(null);
  const ready = useRef({ stage: false, fonts: false });
  const pointer = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2, cx: window.innerWidth / 2, cy: window.innerHeight / 2 });
  const snapTimer = useRef(0);
  const lastNudge = useRef(0);
  const tierRef = useRef(0);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  // --- Stage ---------------------------------------------------------------------------------
  useEffect(() => {
    let stage: PeakStage | null = null;
    try {
      stage = new PeakStage(canvasRef.current!);
    } catch {
      setStageFailed(true);
      ready.current.stage = true;
      return;
    }
    stageRef.current = stage;
    stage.onReady = () => {
      ready.current.stage = true;
    };
    stage.start();
    const onResize = (): void => stage!.resize();
    window.addEventListener('resize', onResize);
    void document.fonts.ready.then(() => {
      ready.current.fonts = true;
    });
    return () => {
      window.removeEventListener('resize', onResize);
      stage!.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const c = COLORWAYS.find((x) => x.id === colorwayId) ?? COLORWAYS[0]!;
    stageRef.current?.setColorway(c);
  }, [colorwayId]);

  useEffect(() => {
    if (stageRef.current) stageRef.current.input.reduced = reduced;
  }, [reduced]);

  // --- Loading counter ---------------------------------------------------------------------
  useEffect(() => {
    if (phase !== 'loading') return;
    const t0 = performance.now();
    let raf = 0;
    let pct = 0;
    const step = (now: number): void => {
      const ok = ready.current.stage && (ready.current.fonts || now - t0 > 2500);
      const cap = ok ? 100 : 86;
      const minMs = mode === 'splash' ? 450 : 1100;
      pct = Math.min(cap, Math.max(pct, ((now - t0) / minMs) * 100));
      setLoadPct(Math.floor(pct));
      if (pct >= 100) {
        setPhase(mode === 'splash' ? 'hold' : 'gate');
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, mode]);

  // --- Transitions ---------------------------------------------------------------------------
  const exit = useCallback(() => {
    if (phaseRef.current === 'exit') return;
    setPhase('exit');
    holdSound.current?.stop();
    holdSound.current = null;
    sfx.whoosh();
    sfx.stopAmbient();
    if (stageRef.current) stageRef.current.input.exitAt = performance.now();
    const intro = useIntro.getState();
    intro.beginReveal();
    window.setTimeout(() => useIntro.getState().finish(), reducedRef.current ? 400 : 1500);
  }, []);

  const shatter = useCallback(() => {
    holdSound.current?.stop();
    holdSound.current = null;
    hold.current = 1;
    if (stageRef.current) stageRef.current.input.shatterAt = performance.now();
    sfx.shatter();
    flashRef.current?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 700, easing: 'cubic-bezier(0.22,1,0.36,1)' });
    setPhase('tiers');
    if (mode === 'splash') {
      window.setTimeout(exit, reducedRef.current ? 300 : 1400);
    } else {
      window.setTimeout(() => sfx.startAmbient(), 600);
    }
  }, [mode, exit]);

  const go = useCallback((to: number) => {
    const max = reachable(choicesRef.current);
    if (to > max) {
      const now = performance.now();
      if (now - lastNudge.current > 600) {
        lastNudge.current = now;
        setNudge((n) => n + 1);
        sfx.tick();
      }
    }
    target.current = clamp(Math.round(to), 0, Math.min(max, TIERS.length - 1));
  }, []);

  const decide = useCallback(
    (perm: PermTier, choice: Choice) => {
      const next = { ...choicesRef.current, [perm.id]: choice };
      choicesRef.current = next;
      setChoices(next);
      if (choice === 'allow') sfx.accept();
      else sfx.decline();
      const note = (n: string): void => setNotes((x) => ({ ...x, [perm.id]: n }));
      note(choice === 'allow' ? perm.allowNote : perm.declineNote);

      const settings = useSettings.getState();
      const puffco = usePuffcoStore.getState();
      switch (perm.id) {
        case 'bluetooth':
          if (choice === 'allow') {
            if ('bluetooth' in navigator) {
              if (puffco.mockMode) void puffco.setMockMode(false);
            } else {
              note('Bluetooth isn’t available in this window, so the simulator stays on.');
            }
          } else if (!puffco.mockMode) {
            void puffco.setMockMode(true);
          }
          break;
        case 'alerts':
          if (choice === 'allow') {
            void enableNotifications().then((ok) => {
              settings.set('notify', ok);
              if (!ok) note('macOS blocked notifications. Allow puff.wire in System Settings → Notifications.');
            });
          } else {
            settings.set('notify', false);
          }
          break;
        case 'sound':
          settings.set('chime', choice === 'allow');
          if (choice === 'allow' && sfx.enabled) window.setTimeout(playChime, 380);
          break;
        case 'atmosphere':
          settings.set('background', choice === 'allow' ? 'live' : 'still');
          break;
      }

      const idx = TIERS.indexOf(perm);
      window.setTimeout(() => {
        if (Math.round(target.current) === idx) go(idx + 1);
      }, 900);
    },
    [go],
  );

  // --- Input -------------------------------------------------------------------------------
  useEffect(() => {
    const root = rootRef.current!;
    const onWheel = (e: WheelEvent): void => {
      if (phaseRef.current !== 'tiers' || mode === 'splash') return;
      e.preventDefault();
      const max = reachable(choicesRef.current);
      const raw = target.current + clamp(e.deltaY, -120, 120) / 650;
      if (raw > max + 0.04) go(max + 1);
      target.current = clamp(raw, 0, max);
      window.clearTimeout(snapTimer.current);
      snapTimer.current = window.setTimeout(() => {
        target.current = Math.round(target.current);
      }, 160);
    };
    const onDown = (e: PointerEvent): void => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (phaseRef.current === 'hold' && mode === 'setup') {
        holding.current = true;
        holdSound.current ??= sfx.hold();
      }
      if (phaseRef.current === 'tiers' && mode === 'splash') exit();
    };
    const onUp = (): void => {
      holding.current = false;
    };
    const onMove = (e: PointerEvent): void => {
      pointer.current.x = e.clientX;
      pointer.current.y = e.clientY;
      const grow = (e.target as HTMLElement).closest('button,[data-cursor="grow"]');
      cursorRef.current?.toggleAttribute('data-grow', Boolean(grow));
    };
    const onKey = (e: KeyboardEvent): void => {
      const p = phaseRef.current;
      if (mode === 'splash' && p !== 'exit' && p !== 'loading') {
        exit();
        return;
      }
      if (p === 'hold' && (e.key === ' ' || e.key === 'Enter') && !(e.target as HTMLElement).closest('button')) {
        e.preventDefault();
        holding.current = true;
        holdSound.current ??= sfx.hold();
        return;
      }
      if (p !== 'tiers') return;
      const now = Math.round(target.current);
      if (['ArrowDown', 'PageDown', 'j'].includes(e.key)) {
        e.preventDefault();
        go(now + 1);
      } else if (['ArrowUp', 'PageUp', 'k'].includes(e.key)) {
        e.preventDefault();
        go(now - 1);
      } else if (e.key === 'Home') {
        go(0);
      }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.key === ' ' || e.key === 'Enter') holding.current = false;
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [mode, go, exit]);

  // --- Frame loop: scroll easing, section choreography, hold, cursor, light ring ----------
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let splashHoldFrom = 0;
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const stage = stageRef.current;
      const p = phaseRef.current;
      const red = reducedRef.current;

      // Hold to shatter. The splash fills itself.
      if (p === 'hold') {
        if (mode === 'splash') {
          splashHoldFrom ||= now;
          hold.current = clamp((now - splashHoldFrom) / (red ? 200 : 900), 0, 1);
        } else if (holding.current) {
          hold.current = clamp(hold.current + dt / HOLD_SECONDS, 0, 1);
        } else {
          hold.current = clamp(hold.current - dt * 1.6, 0, 1);
          if (hold.current === 0 && holdSound.current) {
            holdSound.current.stop();
            holdSound.current = null;
          }
        }
        holdSound.current?.set(hold.current);
        if (holdBarRef.current) holdBarRef.current.style.transform = `scaleX(${hold.current})`;
        if (hold.current >= 1) shatter();
      }

      // Lenis-style eased virtual scroll.
      const k = red ? 1 : 1 - Math.pow(1 - 0.08, dt * 60);
      current.current += (target.current - current.current) * k;
      if (Math.abs(target.current - current.current) < 0.0005) current.current = target.current;
      const c = current.current;

      if (stage) {
        stage.input.progress = c;
        stage.input.hold = p === 'hold' ? hold.current : stage.input.shatterAt ? 0 : hold.current;
        stage.input.px = (pointer.current.x / window.innerWidth) * 2 - 1;
        stage.input.py = (pointer.current.y / window.innerHeight) * 2 - 1;
      }

      // Sections: fade and slide by distance, lines rise in with a stagger.
      sectionRefs.current.forEach((el, i) => {
        if (!el) return;
        const d = c - i;
        const ad = Math.abs(d);
        const vis = p === 'tiers' || p === 'exit' ? clamp(1 - ad * 1.9, 0, 1) : 0;
        el.style.opacity = String(vis);
        el.style.visibility = vis < 0.01 ? 'hidden' : 'visible';
        el.style.transform = `translate3d(0, ${-d * 70}px, 0)`;
        el.querySelectorAll<HTMLElement>('[data-line]').forEach((line, j) => {
          const lt = clamp((ad - j * 0.06) * 2.6, 0, 1);
          line.style.transform = `translate3d(0, ${(d < 0 ? 1 : -1) * lt * 105}%, 0)`;
        });
      });
      wordRefs.current.forEach((el, i) => {
        if (!el) return;
        const d = c - i;
        const shown = p === 'loading' || p === 'gate' ? 0 : 1;
        el.style.opacity = String(clamp(1 - Math.abs(d) * 1.5, 0, 1) * shown);
        el.style.transform = `translate3d(${-d * 22}vw, -50%, 0)`;
      });

      // Progress rail.
      const frac = c / (TIERS.length - 1);
      if (markerRef.current) markerRef.current.style.top = `${frac * 100}%`;
      if (markerNumRef.current) markerNumRef.current.textContent = String(Math.round(frac * 100)).padStart(2, '0');

      // Tier change.
      const ti = Math.round(c);
      if (ti !== tierRef.current) {
        tierRef.current = ti;
        setTier(ti);
        if (p === 'tiers') sfx.whoosh();
      }

      // Light ring follows the current tier's decision.
      if (stage) {
        const t = TIERS[ti]!;
        const ch = choicesRef.current;
        if (t.kind === 'perm') {
          const choice = ch[t.id];
          stage.setRing(choice === 'decline' ? OFF_RING : t.color, choice === 'allow' ? 1 : choice === 'decline' ? 0.12 : 0.55);
        } else if (t.kind === 'ready') {
          const on = PERMS.filter((x) => ch[x.id] === 'allow');
          const pick = on.length ? on[Math.floor(now / 900) % on.length]!.color : IDLE_RING;
          stage.setRing(pick, 1);
        } else {
          stage.setRing(IDLE_RING, p === 'hold' ? 0.4 + hold.current * 0.6 : 0.6);
        }
      }

      // Cursor follower.
      const pc = pointer.current;
      pc.cx += (pc.x - pc.cx) * (red ? 1 : 0.2);
      pc.cy += (pc.y - pc.cy) * (red ? 1 : 0.2);
      if (cursorRef.current) cursorRef.current.style.transform = `translate3d(${pc.cx}px, ${pc.cy}px, 0)`;

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, shatter]);

  // Only the current tier is focusable.
  useEffect(() => {
    sectionRefs.current.forEach((el, i) => el?.toggleAttribute('inert', i !== tier || phase !== 'tiers'));
  }, [tier, phase]);

  useEffect(() => () => {
    holdSound.current?.stop();
    sfx.stopAmbient();
  }, []);

  const start = (): void => {
    sfx.unlock();
    sfx.setEnabled(soundOn);
    sfx.tick();
    setPhase('hold');
  };

  const toggleSound = (): void => {
    const on = !soundOn;
    setSoundOn(on);
    sfx.unlock();
    sfx.setEnabled(on);
    if (on && phase === 'tiers') sfx.startAmbient();
  };

  const max = reachable(choices);
  const sceneVisible = phase === 'hold' || phase === 'tiers' || phase === 'exit';
  const currentTier = TIERS[tier]!;
  const colorway = COLORWAYS.find((c) => c.id === colorwayId) ?? COLORWAYS[0]!;
  const permIndex = currentTier.kind === 'perm' ? PERMS.indexOf(currentTier) + 1 : 0;
  const splash = mode === 'splash';

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={splash ? 'puff.wire is starting' : 'Set up puff.wire'}
      data-phase={phase}
      className={`intro fixed inset-0 z-[100] overflow-hidden select-none ${phase === 'hold' && !splash ? 'cursor-none' : ''}`}
      style={{
        opacity: phase === 'exit' ? 0 : 1,
        transform: phase === 'exit' && !reduced ? 'scale(1.04)' : undefined,
        transition: phase === 'exit' ? `opacity ${reduced ? 300 : 900}ms var(--ease-in-out) ${reduced ? 0 : 450}ms, transform 1200ms var(--ease-in-out) 300ms` : undefined,
      }}
    >
      {/* Giant type behind the device. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        {TIERS.map((t, i) => (
          <span
            key={t.word}
            ref={(el) => {
              wordRefs.current[i] = el;
            }}
            className={`absolute top-[50%] left-0 w-full text-center font-mega leading-[0.8] whitespace-nowrap ${t.kind === 'hero' ? '' : 'uppercase'} opacity-0 ${t.kind === 'hero' ? 'text-ink' : 'text-outline-soft'}`}
            style={{ fontSize: `min(24vw, ${172 / t.word.length}vw)` }}
          >
            {t.word}
          </span>
        ))}
      </div>

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        style={{ opacity: sceneVisible && !stageFailed ? 1 : 0, transition: 'opacity 900ms var(--ease-out)' }}
      />
      <div aria-hidden="true" className="halftone pointer-events-none absolute inset-0 z-20" />
      <div ref={flashRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-40 bg-[#fff4dc] opacity-0" />

      {/* Top bar: wordmark, step, skip. */}
      <header className="drag absolute inset-x-0 top-0 z-30 flex h-16 items-center justify-between pr-6 pl-[96px]">
        <span className="flex items-baseline gap-1.5 text-ink">
          <span className="font-mega text-[26px] leading-none tracking-[0.01em]">PEAK</span>
          <span className="font-script text-[21px] italic leading-none">desktop</span>
        </span>
        <nav className="flex items-center gap-6 font-mono text-[12px] tracking-[0.08em] text-ink uppercase">
          {phase === 'tiers' && !splash && permIndex > 0 && (
            <span className="animate-fade-in tabular-nums">[Setup {String(permIndex).padStart(2, '0')}/04]</span>
          )}
          {phase === 'tiers' && !splash && currentTier.kind === 'ready' && <span className="animate-fade-in">[Setup complete]</span>}
          {!splash && phase !== 'exit' && currentTier.kind !== 'ready' && (
            <button type="button" onClick={exit} className="no-drag hover:text-brass">
              [Skip setup]
            </button>
          )}
          {splash && <span className="animate-fade-in">[Welcome back]</span>}
        </nav>
      </header>

      {/* Loading. */}
      {phase === 'loading' && (
        <div className="absolute inset-0 z-30 grid place-items-center">
          <div className="flex flex-col items-center gap-4">
            <span className="font-mega text-[120px] leading-none text-ink tabular-nums">{String(loadPct).padStart(2, '0')}</span>
            <span className="font-mono text-[12px] tracking-[0.16em] text-ink uppercase">Loading {loadPct}%</span>
          </div>
        </div>
      )}

      {/* Gate: IGNITE [START] THE PEAK → */}
      {phase === 'gate' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center">
          <div className="flex animate-fade-up items-center gap-6">
            <span className="font-mega text-[min(11vw,150px)] leading-none text-ink">IGNITE</span>
            <OrbButton label="Start" onClick={start} />
            <span className="font-mega text-[min(11vw,150px)] leading-none text-ink">THE PEAK</span>
            <ArrowRight aria-hidden="true" strokeWidth={2.6} className="h-[min(7vw,96px)] w-[min(7vw,96px)] text-ink" />
          </div>
          <div className="absolute bottom-10 flex flex-col items-center gap-5">
            <SoundPill on={soundOn} onToggle={toggleSound} />
            <p className="max-w-[560px] text-center font-mono text-[13px] leading-snug tracking-[0.08em] text-ink uppercase">
              To make this setup more immersive we use sound effects
            </p>
          </div>
        </div>
      )}

      {/* Click and hold. */}
      {phase === 'hold' && !splash && (
        <div className="absolute inset-x-[10%] bottom-12 z-30 animate-fade-up">
          <div className="mb-2 flex items-end justify-between font-mega text-[clamp(22px,2.6vw,40px)] leading-none text-ink uppercase">
            <span>Ready to heat things up?</span>
            <span>Click and hold</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full border-2 border-ink/80">
            <div ref={holdBarRef} className="h-full origin-left bg-[linear-gradient(90deg,#d8b46a,#f59e0b)]" style={{ transform: 'scaleX(0)' }} />
          </div>
          <p className="sr-only">Press and hold the mouse, Space or Enter to begin.</p>
        </div>
      )}

      {/* Tiers. */}
      <div className={`absolute inset-0 z-30 ${phase === 'tiers' || phase === 'exit' ? '' : 'pointer-events-none'}`}>
        {TIERS.map((t, i) => (
          <section
            key={t.word}
            ref={(el) => {
              sectionRefs.current[i] = el;
            }}
            aria-hidden={tier !== i}
            className="absolute inset-0 opacity-0"
          >
            {t.kind === 'hero' && (
              <div className="absolute inset-x-0 bottom-9 flex flex-col items-center gap-3 text-center">
                <div className="overflow-hidden">
                  <p data-line className="font-mega text-[clamp(22px,2.4vw,34px)] leading-[1.02] text-ink uppercase">
                    {splash ? 'Welcome back to the control room' : 'A control room for your Peak Pro.'}
                  </p>
                </div>
                {!splash && (
                  <div className="overflow-hidden">
                    <p data-line className="font-mega text-[clamp(22px,2.4vw,34px)] leading-[1.02] text-ink uppercase">
                      Four quick choices and you’re in.
                    </p>
                  </div>
                )}
                {!splash && (
                  <button
                    type="button"
                    onClick={() => go(1)}
                    className="no-drag mt-2 flex items-center gap-2 font-mono text-[12px] tracking-[0.14em] text-ink uppercase"
                  >
                    <span className="scroll-cue" aria-hidden="true" /> Scroll to begin
                  </button>
                )}
              </div>
            )}

            {t.kind === 'perm' && (
              <PermissionCard
                tier={t}
                index={PERMS.indexOf(t) + 1}
                choice={choices[t.id]}
                note={notes[t.id]}
                nudge={tier === i && max === i ? nudge : 0}
                mockMode={mockMode}
                onDecide={(c) => decide(t, c)}
              />
            )}

            {t.kind === 'ready' && (
              <>
                <div className="absolute top-[22%] left-[7vw] max-w-[360px]">
                  <div className="overflow-hidden">
                    <p data-line className="font-mono text-[11px] tracking-[0.16em] text-ink-dim uppercase">
                      [Setup complete]
                    </p>
                  </div>
                  <div className="overflow-hidden">
                    <h2 data-line className="mt-2 font-mega text-[clamp(40px,4.6vw,72px)] leading-[0.92] text-ink uppercase">
                      Ready when
                    </h2>
                  </div>
                  <div className="overflow-hidden">
                    <h2 data-line className="font-mega text-[clamp(40px,4.6vw,72px)] leading-[0.92] text-ink uppercase">
                      you are
                    </h2>
                  </div>
                  <ul className="mt-6 flex flex-col gap-2 font-mono text-[12px] tracking-[0.06em] text-ink uppercase">
                    {PERMS.map((perm) => {
                      const ok = choices[perm.id] === 'allow';
                      return (
                        <li key={perm.id} className="flex items-center gap-2.5">
                          <span
                            className="grid h-5 w-5 place-items-center rounded-full"
                            style={{ background: ok ? perm.color : 'transparent', border: ok ? 'none' : '1px solid rgb(236 230 216 / 0.3)' }}
                          >
                            {ok ? <Check size={12} strokeWidth={3} className="text-void" /> : <Minus size={11} className="text-ink-dim" />}
                          </span>
                          <span className={ok ? '' : 'text-ink-dim'}>
                            {perm.word} · {ok ? 'On' : 'Off'}
                          </span>
                          <button
                            type="button"
                            onClick={() => go(TIERS.indexOf(perm))}
                            className="no-drag ml-1 text-ink-faint hover:text-brass"
                            aria-label={`Change ${perm.word.toLowerCase()}`}
                          >
                            [Change]
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="absolute top-1/2 right-[8vw] -translate-y-1/2">
                  <OrbButton label="Enter" onClick={exit} size={150} />
                </div>
                <div aria-hidden="true" className="absolute inset-x-6 bottom-8 flex items-end justify-between gap-6">
                  {PERMS.map((perm) => (
                    <span
                      key={perm.id}
                      className={`font-mega text-[clamp(36px,6.6vw,110px)] leading-[0.8] uppercase ${choices[perm.id] === 'allow' ? 'text-ink' : 'text-outline'}`}
                    >
                      {perm.word}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>
        ))}
      </div>

      {/* Side rails. */}
      {(phase === 'tiers' || phase === 'exit') && !splash && (
        <>
          <nav aria-label="Setup steps" className="absolute top-1/2 left-4 z-30 flex -translate-y-1/2 animate-fade-in flex-col gap-1 font-mono text-[10px] text-ink">
            {TIERS.map((t, i) => (
              <div key={t.rail} className="flex flex-col items-start gap-1">
                {i > 0 &&
                  Array.from({ length: 3 }, (_, k) => (
                    <span key={k} aria-hidden="true" className="leading-[8px] text-ink-faint">
                      +
                    </span>
                  ))}
                <button
                  type="button"
                  onClick={() => go(i)}
                  disabled={i > max}
                  aria-current={tier === i ? 'step' : undefined}
                  className={`no-drag rounded-[3px] px-1 py-0.5 tracking-[0.08em] uppercase disabled:opacity-35 ${tier === i ? 'bg-brass text-void' : 'hover:bg-white/10'}`}
                >
                  {t.rail}
                </button>
              </div>
            ))}
          </nav>
          <div aria-hidden="true" className="absolute top-1/2 right-5 z-30 h-[min(46vh,360px)] w-3 -translate-y-1/2 animate-fade-in">
            <div className="flex h-full flex-col justify-between">
              {Array.from({ length: 48 }, (_, k) => (
                <span key={k} className="block h-px bg-ink" style={{ width: k % 8 === 0 ? 12 : 7, opacity: k % 8 === 0 ? 0.9 : 0.4 }} />
              ))}
            </div>
            <div ref={markerRef} className="absolute -left-5 -translate-y-1/2">
              <span ref={markerNumRef} className="block rotate-90 font-mono text-[10px] text-ink">
                00
              </span>
            </div>
          </div>
        </>
      )}

      {/* Bottom-left sound, bottom-right colourway. */}
      {(phase === 'hold' || phase === 'tiers') && !splash && (
        <div className="absolute bottom-6 left-6 z-30 animate-fade-in">{currentTier.kind !== 'ready' && <SoundPill on={soundOn} onToggle={toggleSound} />}</div>
      )}
      {phase === 'tiers' && !splash && currentTier.kind !== 'ready' && (
        <div className="glass absolute right-6 bottom-6 z-30 w-[232px] animate-fade-up rounded-[18px]! p-2.5 text-ink">
          <div role="radiogroup" aria-label="Preview colourway" className="grid grid-cols-4 gap-1.5">
            {COLORWAYS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === colorwayId}
                aria-label={c.name}
                onClick={() => {
                  sfx.tick();
                  useIntro.getState().setColorway(c.id);
                }}
                className={`no-drag h-7 rounded-full ${c.id === colorwayId ? 'ring-2 ring-brass ring-offset-2 ring-offset-void' : 'opacity-80 hover:opacity-100'}`}
                style={{ background: c.swatch, boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.25)' }}
              />
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between px-1 font-mono text-[10.5px] tracking-[0.12em] uppercase">
            <button
              type="button"
              aria-label="Reset colourway"
              onClick={() => useIntro.getState().setColorway('onyx')}
              className="no-drag text-ink-dim hover:text-ink"
            >
              <RotateCcw size={13} />
            </button>
            <span className="text-ink-dim">Customise me</span>
            <span>{colorway.name}</span>
          </div>
        </div>
      )}

      {/* Cursor follower: becomes the "click and hold" orb in the hold phase. */}
      <div ref={cursorRef} aria-hidden="true" className="intro-cursor pointer-events-none fixed top-0 left-0 z-50" data-mode={phase === 'hold' && !splash ? 'hold' : 'dot'}>
        <span>{phase === 'hold' && !splash ? 'Click\nand hold' : ''}</span>
      </div>
    </div>
  );
}

function PermissionCard({
  tier,
  index,
  choice,
  note,
  nudge,
  mockMode,
  onDecide,
}: {
  tier: PermTier;
  index: number;
  choice: Choice | undefined;
  note: string | undefined;
  nudge: number;
  mockMode: boolean;
  onDecide(c: Choice): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (nudge) ref.current?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
  }, [nudge]);
  const place: CSSProperties = tier.side === 'left' ? { left: '7vw' } : { right: '7vw' };
  const current = tier.id === 'bluetooth' && !choice ? (mockMode ? 'Currently: simulator' : 'Currently: Bluetooth') : null;

  return (
    <div ref={ref} className="absolute top-1/2 w-[min(480px,40vw)] -translate-y-1/2" style={place}>
      <div className="overflow-hidden">
        <p data-line className="font-mono text-[11px] tracking-[0.16em] text-ink-dim uppercase">
          [Permission {String(index).padStart(2, '0')}] — {tier.word}
        </p>
      </div>
      <h2 className="mt-3">
        {tier.title.map((line) => (
          <span key={line} className="block overflow-hidden">
            <span data-line className="block font-mega text-[clamp(40px,5vw,78px)] leading-[0.92] text-ink uppercase">
              {line}
            </span>
          </span>
        ))}
      </h2>
      <div className="overflow-hidden">
        <p data-line className="mt-5 max-w-[420px] font-mono text-[12.5px] leading-relaxed text-ink-dim">
          {tier.body}
        </p>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onDecide('allow')}
          onMouseEnter={() => sfx.tick()}
          aria-pressed={choice === 'allow'}
          className="no-drag flex h-12 items-center gap-2.5 rounded-full border border-brass/50 bg-[#2a2418] pr-6 pl-2 font-mono text-[12px] tracking-[0.12em] text-brass uppercase hover:bg-[#352d1d] hover:shadow-[0_6px_24px_-8px_rgb(216_180_106/0.55)]"
        >
          <span
            className="grid h-8 w-8 place-items-center rounded-full transition-colors duration-300"
            style={{ background: choice === 'allow' ? tier.color : 'rgb(216 180 106 / 0.12)', color: '#05060a' }}
          >
            {choice === 'allow' ? <Check size={15} strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full" style={{ background: tier.color }} />}
          </span>
          {tier.allow}
        </button>
        <button
          type="button"
          onClick={() => onDecide('decline')}
          onMouseEnter={() => sfx.tick()}
          aria-pressed={choice === 'decline'}
          className={`no-drag h-12 rounded-full px-4 font-mono text-[12px] tracking-[0.12em] uppercase ${
            choice === 'decline' ? 'bg-white/10 text-ink' : 'text-ink hover:bg-white/5'
          }`}
        >
          [ {tier.decline} ]
        </button>
      </div>
      <p aria-live="polite" className="mt-4 flex min-h-[20px] items-start gap-2 font-mono text-[11.5px] leading-snug text-ink">
        {note ? (
          <>
            <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: choice === 'allow' ? tier.color : '#6b6860' }} />
            <span key={note} className="animate-fade-in">
              {note}
            </span>
          </>
        ) : (
          <span className="text-ink-faint">{current ?? 'Choose to continue. You can change this later in Settings.'}</span>
        )}
      </p>
    </div>
  );
}
