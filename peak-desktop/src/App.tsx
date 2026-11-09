import * as Tooltip from '@radix-ui/react-tooltip';
import { Bluetooth, FlaskConical } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { ChamberDial } from './components/ChamberDial';
import { DevicePanel } from './components/DevicePanel';
import { DitherBackground } from './components/DitherBackground';
import { HeatCurve } from './components/HeatCurve';
import { ProfileList } from './components/ProfileList';
import { SettingsView } from './components/settings/SettingsView';
import { SessionBar } from './components/SessionBar';
import { TitleBar } from './components/TitleBar';
import { usePuffcoStore } from './store/usePuffcoStore';
import { useSettings } from './store/useSettings';
import { StartupSequence } from './intro/StartupSequence';
import { useIntro } from './intro/useIntro';

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`glass flex min-h-0 animate-fade-up flex-col ${className}`} aria-label={title}>
      <h2 className="px-4 pt-3 pb-2 font-display text-[11px] font-medium tracking-[0.14em] text-ink-dim uppercase">
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{children}</div>
    </section>
  );
}

function ConnectPrompt() {
  const mockMode = usePuffcoStore((s) => s.mockMode);
  const connection = usePuffcoStore((s) => s.connection);
  const { connect, setMockMode } = usePuffcoStore.getState();
  const pending = connection !== 'DISCONNECTED';
  return (
    <div className="flex animate-fade-up flex-col items-center gap-2 [animation-delay:200ms]">
      <button
        type="button"
        onClick={() => void connect()}
        disabled={pending}
        className="no-drag flex h-10 items-center gap-2 rounded-[10px] border border-brass/50 bg-[#2a2418] px-5 text-[13px] font-medium text-brass enabled:hover:-translate-y-px enabled:hover:bg-[#352d1d] enabled:hover:shadow-[0_6px_24px_-8px_rgb(216_180_106/0.55)] disabled:opacity-60"
      >
        {pending ? (
          <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-brass/30 border-t-brass" />
        ) : mockMode ? (
          <FlaskConical size={14} />
        ) : (
          <Bluetooth size={14} />
        )}
        {pending ? 'Connecting' : mockMode ? 'Start the simulator' : 'Connect your Peak Pro'}
      </button>
      {!mockMode && (
        <button
          type="button"
          onClick={() => void setMockMode(true)}
          className="no-drag rounded-md px-2 py-0.5 text-[12px] text-ink-dim underline-offset-2 hover:text-ink hover:underline"
        >
          No device nearby? Use the simulator
        </button>
      )}
    </div>
  );
}

export function App() {
  const connection = usePuffcoStore((s) => s.connection);
  const t = usePuffcoStore((s) => s.telemetry);
  const unit = usePuffcoStore((s) => s.unit);
  const history = usePuffcoStore((s) => s.history);
  const heat = connection === 'HEATING' ? 1 : connection === 'READY' ? 0.45 : 0;
  const settingsOpen = useSettings((s) => s.open);
  const curveWindowS = useSettings((s) => s.curveWindowS);
  const introMode = useIntro((s) => s.mode);
  const revealing = useIntro((s) => s.revealing);
  const appMounted = introMode === null || revealing;

  // ⌘, toggles Settings (the macOS convention); Esc returns to the controls.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const { open, setOpen } = useSettings.getState();
      if (e.key === ',' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {/* Kept at one tree position so it never remounts while the app mounts underneath it. */}
      {introMode && <StartupSequence />}
      {appMounted && (
    <Tooltip.Provider delayDuration={250}>
      <DitherBackground heat={heat} />
      {/* The field recedes behind Settings so the controls read clearly. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[1] bg-void/65 transition-opacity duration-500 ease-(--ease-out) ${
          settingsOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div className="relative z-10 grid h-full grid-rows-[48px_minmax(0,1fr)_60px] gap-3 px-3 pb-3">
        <div className="animate-fade-in">
          <TitleBar />
        </div>

        {settingsOpen ? (
          <SettingsView key="settings" />
        ) : (
          <main key="main" className="grid min-h-0 grid-cols-[280px_minmax(0,1fr)_300px] gap-3">
            <Panel title="Profiles" className="[animation-delay:60ms]">
              <ProfileList />
            </Panel>

            <section className="flex min-h-0 animate-fade-up flex-col items-center gap-3 [animation-delay:120ms]" aria-label="Chamber">
              <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-5">
                <ChamberDial
                  tempF={t?.tempF ?? null}
                  targetF={t?.targetF ?? null}
                  phase={t?.phase ?? null}
                  connection={connection}
                  unit={unit}
                  timeRemainingS={t?.timeRemainingS ?? null}
                  totalTimeS={t?.totalTimeS ?? null}
                />
                {!t && <ConnectPrompt />}
              </div>
              {t && (
                <div className="w-full animate-fade-up border-t border-hair pt-2">
                  <div className="mb-1 flex items-center justify-between gap-3 px-1">
                    <h2 className="font-display text-[11px] font-medium tracking-[0.14em] text-ink-dim uppercase">Heat curve</h2>
                    <span className="flex items-center gap-3 text-[10.5px] text-ink-dim">
                      <span className="flex items-center gap-1.5">
                        <span className="h-[2px] w-3 bg-heat" /> Chamber
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-0 w-3 border-t border-dashed border-brass" /> Target
                      </span>
                    </span>
                  </div>
                  <HeatCurve history={history} unit={unit} windowS={curveWindowS} />
                </div>
            )}
          </section>

          <div className="flex min-h-0 animate-fade-up flex-col [animation-delay:180ms]">
            <DevicePanel />
          </div>
        </main>
        )}

        <SessionBar />
      </div>
    </Tooltip.Provider>
      )}
    </>
  );
}
