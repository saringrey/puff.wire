import * as Tabs from '@radix-ui/react-tabs';
import * as Tooltip from '@radix-ui/react-tooltip';
import { CheckCircle2, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DitherCanvas } from './components/background/DitherCanvas';
import { DitherField } from './components/background/DitherField';
import { usePowerSaver } from './services/extras';
import { CommandPalette } from './components/shell/CommandPalette';
import { CursorDot } from './components/shell/CursorDot';
import { Header, TabBar, TABS, type TabId } from './components/shell/Header';
import { DeviceTab } from './components/tabs/DeviceTab';
import { LightingTab } from './components/tabs/LightingTab';
import { SessionTab } from './components/tabs/SessionTab';
import { SettingsTab } from './components/tabs/SettingsTab';
import { Mega } from './components/ui/ascii';
import { Intro } from './intro/Intro';
import { sfx } from './intro/sfx';
import { useIntro } from './intro/useIntro';
import { BRAND } from './lib/brand';
import { startLightEngine } from './lighting/lightEngine';
import { startNowPlaying } from './lighting/nowPlaying';
import { startLivePad } from './lighting/livePad';
import { startDesktopSync } from './services/desktopSync';
import { startExtras } from './services/extras';
import { startSoundManager } from './services/soundManager';
import { applyPalette, morphFor } from './services/themeEngine';
import { useHeatTheme, usePuffcoStore } from './store/usePuffcoStore';
import { useSettings } from './store/useSettings';

const NOTICE_MS = 6000;

/**
 * Click ripples for chrome buttons and controls: the same ripple the liquid-metal button makes,
 * so every press in the app answers the same way.
 */
function useRipples(): void {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const host = (e.target as Element | null)?.closest?.('.btn-metal, .gw-chrome, .gw-press');
      if (!(host instanceof HTMLElement) || (host as HTMLButtonElement).disabled) return;
      const r = host.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 2.2;
      const dot = document.createElement('span');
      dot.className = 'gw-ripple';
      dot.setAttribute('aria-hidden', 'true');
      dot.style.cssText = `left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px;width:${size}px;height:${size}px`;
      host.appendChild(dot);
      const done = () => dot.remove();
      dot.addEventListener('animationend', done, { once: true });
      setTimeout(done, 1000);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, []);
}

/**
 * The intro's giant word for each section, outlined, behind the content. Switching tabs slides the
 * words sideways exactly as the setup's steps do.
 */
/** Lighting Studio and Settings move through chapters with their own giant words. */
const OWN_WORDS = new Set<TabId>(['lighting', 'settings']);

function TabWords({ tab }: { tab: TabId }) {
  const at = TABS.findIndex((t) => t.id === tab);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {TABS.map((t, i) => (
        <span
          key={t.id}
          className="gw-word text-outline-soft font-mega"
          // The name keeps its lowercase; the other words are set in caps.
          style={{ fontSize: `min(24vw, ${172 / t.word.length}vw)`, transform: `translate3d(${(i - at) * 22}vw, -50%, 0)`, opacity: i === at && !OWN_WORDS.has(t.id) ? 1 : 0, textTransform: t.word === BRAND ? 'none' : undefined }}
        >
          <Mega text={t.word} />
        </span>
      ))}
    </div>
  );
}

/** Error and notice toasts, bottom centre. */
function Toasts() {
  const error = usePuffcoStore((s) => s.error);
  const notice = usePuffcoStore((s) => s.notice);
  const { dismissError, dismissNotice } = usePuffcoStore.getState();

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(dismissNotice, NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice, dismissNotice]);

  const toast = (tone: 'bad' | 'ok', text: string, onClose: () => void) => (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={`glass no-drag flex max-w-[560px] items-start gap-3 rounded-2xl px-4 py-3 text-[13px] shadow-2xl ${tone === 'bad' ? 'text-ink' : 'text-ink'}`}
    >
      {tone === 'bad' ? <TriangleAlert size={16} className="mt-px shrink-0 text-ember" /> : <CheckCircle2 size={16} className="mt-px shrink-0 text-ok" />}
      <span className="flex-1 leading-relaxed">{text}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="text-ink-dim hover:text-ink">
        <X size={14} />
      </button>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
      {notice && toast('ok', notice, dismissNotice)}
      {error && toast('bad', error, dismissError)}
    </div>
  );
}

/** Keeps the accent colour in step with the theme and, optionally, the profile temperature. */
function usePalette(): string | null {
  const heat = useHeatTheme();
  const palette = useSettings((s) => s.palette);
  const tint = useSettings((s) => s.dither.tint);
  const morph = useSettings((s) => s.profileMorph);
  const targetF = usePuffcoStore((s) => {
    const t = s.telemetry;
    return t ? (t.phase !== 'IDLE' ? t.targetF : (t.profiles[t.activeSlot]?.tempF ?? null)) : null;
  });
  useEffect(() => {
    // While a profile is heating, the whole UI takes on that profile's colour.
    const accent = heat ?? (morph ? morphFor(targetF, { tint, accent: palette.accent }).accent : palette.accent);
    applyPalette(palette, accent);
  }, [palette, tint, morph, targetF, heat]);
  return heat;
}

export function App() {
  const [tab, setTab] = useState<TabId>('device');
  const [splash, setSplash] = useState(true);
  const revealApp = useCallback(() => setSplash(false), []);
  // Settings can replay the intro: the app steps back behind it again until it leaves.
  const introMode = useIntro((s) => s.mode);
  useEffect(() => {
    if (introMode) setSplash(true);
  }, [introMode]);
  const heat = usePalette();
  const saver = usePowerSaver((st) => st.active);
  useRipples();

  // The intro's sounds (hover ticks) need one user gesture before the browser lets audio play.
  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
    };
  }, []);

  useEffect(() => {
    const stops = [startLightEngine(), startNowPlaying(), startLivePad(), startSoundManager(), startDesktopSync(), startExtras()];
    return () => stops.forEach((s) => s());
  }, []);

  return (
    <Tooltip.Provider delayDuration={250}>
      <DitherCanvas />
      {/* Scrim, dark mode: the splash sits on the same background at near black; the app lifts it a little. The photo leads on Device; work tabs dim it more so text stays readable. */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-[#030305] transition-opacity duration-700"
        style={{ opacity: tab === 'device' ? 0.62 : 0.78 }}
        aria-hidden
      />
      {/* Horizon: a second, finer ordered-dither field rising off the bottom edge, screen-blended over the photo. */}
      <DitherField
        pattern="horizon"
        color={['#2e1065', '#8b5cf6', '#ede9fe']}
        intensity={heat ? 0.7 : 0.38}
        fps={saver ? 15 : 30}
        className="pointer-events-none fixed inset-0 z-0 mix-blend-screen"
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[45%] bg-gradient-to-t from-[#030305]/80 to-transparent" aria-hidden />
      {/* Heat glow: the profile colour washes over the window while heating. */}
      <div
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-1000"
        style={{ opacity: heat ? 1 : 0, background: heat ? `radial-gradient(ellipse at 50% 110%, ${heat}55 0%, ${heat}1f 40%, transparent 75%), linear-gradient(${heat}14, ${heat}14)` : undefined }}
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(3,3,5,0.7)_100%)]" aria-hidden />
      <Tabs.Root
        value={tab}
        onValueChange={(v) => setTab(v as TabId)}
        className={`relative z-10 flex h-full flex-col transition-[opacity,transform,filter] duration-[1100ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${splash ? 'gw-hold scale-[0.97] opacity-0 blur-sm' : 'opacity-100'}`}
        aria-hidden={splash || undefined}
      >
        <TabWords tab={tab} />
        <Header />
        <main className="min-h-0 flex-1 overflow-hidden">
          {(['device', 'session', 'lighting', 'settings'] as const).map((id) => (
            <Tabs.Content key={id} value={id} className="gw-stage h-full outline-none data-[state=inactive]:hidden">
              {id === 'device' ? <DeviceTab /> : id === 'session' ? <SessionTab /> : id === 'lighting' ? <LightingTab /> : <SettingsTab />}
            </Tabs.Content>
          ))}
        </main>
        <TabBar />
      </Tabs.Root>
      <CommandPalette setTab={setTab} />
      <Toasts />
      <CursorDot />
      <Intro onLeave={revealApp} />
    </Tooltip.Provider>
  );
}
