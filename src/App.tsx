import * as Tabs from '@radix-ui/react-tabs';
import * as Tooltip from '@radix-ui/react-tooltip';
import { CheckCircle2, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DitherCanvas } from './components/background/DitherCanvas';
import { DitherField } from './components/background/DitherField';
import { usePowerSaver } from './services/extras';
import { CommandPalette } from './components/shell/CommandPalette';
import { Splash } from './components/shell/Splash';
import { Header, TabBar, type TabId } from './components/shell/Header';
import { DeviceTab } from './components/tabs/DeviceTab';
import { LightingTab } from './components/tabs/LightingTab';
import { SessionTab } from './components/tabs/SessionTab';
import { SettingsTab } from './components/tabs/SettingsTab';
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
  const heat = usePalette();
  const saver = usePowerSaver((st) => st.active);

  useEffect(() => {
    const stops = [startLightEngine(), startNowPlaying(), startLivePad(), startSoundManager(), startDesktopSync(), startExtras()];
    return () => stops.forEach((s) => s());
  }, []);

  return (
    <Tooltip.Provider delayDuration={250}>
      <DitherCanvas />
      {/* Scrim: the photo leads on Device; work tabs dim it so text stays readable. */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-[#050609] transition-opacity duration-700"
        style={{ opacity: tab === 'device' ? 0.38 : 0.62 }}
        aria-hidden
      />
      {/* Horizon: a second, finer ordered-dither field rising off the bottom edge, screen-blended over the photo. */}
      <DitherField
        pattern="horizon"
        color={['#2e1065', '#8b5cf6', '#ede9fe']}
        intensity={heat ? 0.8 : 0.55}
        fps={saver ? 15 : 30}
        className="pointer-events-none fixed inset-0 z-0 mix-blend-screen"
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[45%] bg-gradient-to-t from-[#050609]/75 to-transparent" aria-hidden />
      {/* Heat glow: the profile colour washes over the window while heating. */}
      <div
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-1000"
        style={{ opacity: heat ? 1 : 0, background: heat ? `radial-gradient(ellipse at 50% 110%, ${heat}55 0%, ${heat}1f 40%, transparent 75%), linear-gradient(${heat}14, ${heat}14)` : undefined }}
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(5,6,9,0.6)_100%)]" aria-hidden />
      <Tabs.Root
        value={tab}
        onValueChange={(v) => setTab(v as TabId)}
        className={`relative z-10 flex h-full flex-col transition-[opacity,transform,filter] duration-[1100ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] ${splash ? 'scale-[0.97] opacity-0 blur-sm' : 'opacity-100'}`}
        aria-hidden={splash || undefined}
      >
        <Header />
        <main className="min-h-0 flex-1 overflow-hidden">
          {(['device', 'session', 'lighting', 'settings'] as const).map((id) => (
            <Tabs.Content key={id} value={id} className="tab-in h-full outline-none data-[state=inactive]:hidden">
              {id === 'device' ? <DeviceTab /> : id === 'session' ? <SessionTab /> : id === 'lighting' ? <LightingTab /> : <SettingsTab />}
            </Tabs.Content>
          ))}
        </main>
        <TabBar />
      </Tabs.Root>
      <CommandPalette setTab={setTab} />
      <Toasts />
      <Splash onLeave={() => setSplash(false)} />
    </Tooltip.Provider>
  );
}
