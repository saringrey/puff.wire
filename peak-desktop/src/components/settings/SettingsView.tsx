import {
  Activity,
  BatteryMedium,
  Bell,
  BellRing,
  Bluetooth,
  Cpu,
  FlaskConical,
  Gauge,
  Image,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Thermometer,
  Timer,
  Zap,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { enableNotifications, playChime } from '../../services/alerts';
import { isBluetoothAvailable } from '../../services/puffcoService';
import { toUnit, usePuffcoStore } from '../../store/usePuffcoStore';
import { useSettings, type BackgroundPref, type Preferences } from '../../store/useSettings';
import { ChoiceCards, Panel, Segmented, SettingRow, Switch } from '../ui/controls';
import { Tip } from '../ui/Tip';
import { useIntro } from '../../intro/useIntro';

/* ------------------------------------------------------------------ previews */

/** Tiny dither-field thumbnail for the Background choices. */
function FieldPreview({ mode }: { mode: BackgroundPref }) {
  return (
    <span className="relative block h-[54px] bg-void">
      {mode !== 'off' && (
        <span
          className={`absolute inset-0 bg-[radial-gradient(circle,rgb(216_180_106/0.75)_0.9px,transparent_1.4px)] bg-size-[6px_6px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)] ${
            mode === 'live' ? 'animate-drift' : ''
          }`}
        />
      )}
      {mode === 'off' && <span className="absolute inset-3 rounded-[4px] border border-dashed border-hair-strong" />}
    </span>
  );
}

/** Large icon thumbnail for the connection choices. */
function SourcePreview({ icon: Icon, tone }: { icon: typeof Bluetooth; tone: string }) {
  return (
    <span className="relative flex h-[58px] items-center justify-center bg-[radial-gradient(closest-side,rgb(255_255_255/0.05),transparent)]">
      <Icon size={22} strokeWidth={1.5} className={`transition-transform duration-300 ease-(--ease-spring) group-enabled:group-hover:scale-110 ${tone}`} />
    </span>
  );
}

/* ------------------------------------------------------------------ appearance */

function AppearancePanel() {
  const s = useSettings();
  const unit = usePuffcoStore((st) => st.unit);
  const toggleUnit = usePuffcoStore((st) => st.toggleUnit);

  return (
    <Panel title="Appearance" icon={Sliders} delayMs={40}>
      <SettingRow icon={Thermometer} label="Units">
        <Segmented
          label="Temperature unit"
          value={unit}
          onChange={(u) => u !== unit && toggleUnit()}
          options={[
            { value: 'F', label: '°F' },
            { value: 'C', label: '°C' },
          ]}
          numeric
          className="w-[104px]"
        />
      </SettingRow>

      <SettingRow icon={Sparkles} label="Motion" stacked>
        <Segmented
          label="Interface motion"
          value={s.motion}
          onChange={(v) => s.set('motion', v)}
          options={[
            { value: 'system', label: 'System', icon: Monitor },
            { value: 'full', label: 'Full', icon: Sparkles },
            { value: 'reduced', label: 'Reduced', icon: Pause },
          ]}
        />
      </SettingRow>

      <SettingRow icon={Image} label="Background" stacked>
        <ChoiceCards
          label="Background"
          value={s.background}
          onChange={(v) => s.set('background', v)}
          columns={3}
          options={[
            { value: 'live', label: 'Live', preview: <FieldPreview mode="live" /> },
            { value: 'still', label: 'Still', preview: <FieldPreview mode="still" /> },
            { value: 'off', label: 'Off', preview: <FieldPreview mode="off" /> },
          ]}
        />
      </SettingRow>

      <SettingRow icon={Activity} label="Heat curve" stacked>
        <Segmented<Preferences['curveWindowS']>
          label="Heat curve length"
          value={s.curveWindowS}
          onChange={(v) => s.set('curveWindowS', v)}
          options={[
            { value: 60, label: '1 min' },
            { value: 90, label: '90 s' },
            { value: 180, label: '3 min' },
          ]}
          numeric
        />
      </SettingRow>
    </Panel>
  );
}

/* ------------------------------------------------------------------ session */

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="flex flex-1 flex-col items-center rounded-[10px] border border-hair bg-black/20 py-3">
      <span key={value} className={`num animate-pop-in text-[30px] leading-none font-medium ${tone}`}>
        {value}
      </span>
      <span className="mt-1.5 text-[11px] text-ink-dim">{label}</span>
    </div>
  );
}

/** Before → after chip pair showing what a boost does to the current profile. */
function Change({ from, to }: { from: string; to: string }) {
  return (
    <span className="num flex items-center gap-1.5 text-[12px]">
      <span className="rounded-[6px] border border-hair bg-white/[0.03] px-1.5 py-0.5 text-ink-dim">{from}</span>
      <span aria-hidden="true" className="text-ink-faint">→</span>
      <span key={to} className="animate-pop-in rounded-[6px] border border-heat/40 bg-heat/10 px-1.5 py-0.5 text-heat">
        {to}
      </span>
    </span>
  );
}

function SessionPanels() {
  const s = useSettings();
  const unit = usePuffcoStore((st) => st.unit);
  const t = usePuffcoStore((st) => st.telemetry);
  const profile = t?.profiles[t.activeSlot] ?? null;
  const [blocked, setBlocked] = useState(false);

  const deltaDeg = unit === 'F' ? s.boostF : Math.round((s.boostF * 5) / 9);
  const deg = (f: number) => `${Math.round(toUnit(f, unit))}°${unit}`;
  const baseF = profile?.tempF ?? 500;
  const baseS = profile?.durationS ?? 45;

  const setNotify = async (on: boolean): Promise<void> => {
    if (!on) return s.set('notify', false);
    const ok = await enableNotifications();
    setBlocked(!ok);
    s.set('notify', ok);
  };

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <Panel title="Boost" icon={Zap} delayMs={100}>
        <div className="flex gap-2 pt-1">
          <Stat label="Hotter" value={`+${deltaDeg}°${unit}`} tone="text-heat" />
          <Stat label="Longer" value={`+${s.boostS}s`} tone="text-brass" />
        </div>

        <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
          <Thermometer size={14} className="text-ink-faint" aria-hidden="true" />
          <Segmented<Preferences['boostF']>
            label="Boost temperature"
            value={s.boostF}
            onChange={(v) => s.set('boostF', v)}
            numeric
            options={([5, 10, 15, 20] as const).map((f) => ({
              value: f,
              label: `+${unit === 'F' ? f : Math.round((f * 5) / 9)}°`,
            }))}
          />
          <Timer size={14} className="text-ink-faint" aria-hidden="true" />
          <Segmented<Preferences['boostS']>
            label="Boost time"
            value={s.boostS}
            onChange={(v) => s.set('boostS', v)}
            numeric
            options={([10, 15, 30] as const).map((sec) => ({ value: sec, label: `+${sec}s` }))}
          />
        </div>

        <div className="mt-3 flex items-center gap-3 rounded-[10px] border border-hair bg-black/25 px-3 py-2.5">
          <span className="min-w-0 flex-1 truncate text-[12px] text-ink-dim">{profile ? profile.name : 'Example'}</span>
          <Change from={deg(baseF)} to={deg(baseF + s.boostF)} />
          <Change from={`${baseS}s`} to={`${baseS + s.boostS}s`} />
        </div>
      </Panel>

      <Panel title="Alerts" icon={Bell} delayMs={150}>
        <SettingRow icon={Bell} label="Chime when ready" active={s.chime}>
          <div className="flex items-center gap-2">
            <Tip content="Play the chime">
              <button
                type="button"
                onClick={playChime}
                aria-label="Play the chime"
                className="no-drag flex h-[22px] w-[22px] items-center justify-center rounded-full border border-hair text-ink-dim hover:border-hair-strong hover:text-ink"
              >
                <Play size={10} fill="currentColor" />
              </button>
            </Tip>
            <Switch label="Chime when ready" checked={s.chime} onChange={(v) => s.set('chime', v)} />
          </div>
        </SettingRow>
        <SettingRow
          icon={BellRing}
          label="Notify when ready"
          active={s.notify}
          hint={blocked ? <span className="text-ember">Allow notifications in System Settings</span> : 'While the app is in the background'}
        >
          <Switch label="Notify when ready" checked={s.notify} onChange={(v) => void setNotify(v)} />
        </SettingRow>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ device */

const CHAMBER: Record<string, string> = { '3DXL': '3DXL', '3D': '3D', STANDARD: 'Standard', NONE: 'None' };

function BatteryRing({ pct }: { pct: number | null }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const v = pct ?? 0;
  return (
    <svg width={38} height={38} viewBox="0 0 38 38" aria-hidden="true" className="-rotate-90">
      <circle cx={19} cy={19} r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={3} />
      <circle
        cx={19}
        cy={19}
        r={r}
        fill="none"
        stroke={v < 15 ? 'var(--color-ember)' : 'var(--color-brass)'}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`}
        style={{ transition: 'stroke-dasharray 800ms var(--ease-out)' }}
      />
    </svg>
  );
}

function Fact({ icon: Icon, label, children }: { icon: typeof Cpu; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-[8px] border border-hair bg-white/[0.02] px-2.5 py-2">
      <Icon size={13} className="shrink-0 text-ink-faint" aria-hidden="true" />
      <div className="min-w-0">
        <div className="text-[10.5px] text-ink-faint">{label}</div>
        <div className="num truncate text-[12.5px] text-ink">{children}</div>
      </div>
    </div>
  );
}

function DevicePanel() {
  const mockMode = usePuffcoStore((st) => st.mockMode);
  const connection = usePuffcoStore((st) => st.connection);
  const t = usePuffcoStore((st) => st.telemetry);
  const { setMockMode, connect } = usePuffcoStore.getState();
  const resetAll = useSettings((s) => s.resetAll);
  const [confirming, setConfirming] = useState(false);
  const ble = isBluetoothAvailable();
  const pending = connection === 'SCANNING' || connection === 'CONNECTING';

  useEffect(() => {
    if (!confirming) return;
    const id = setTimeout(() => setConfirming(false), 3500);
    return () => clearTimeout(id);
  }, [confirming]);

  return (
    <Panel title="Device" icon={Cpu} delayMs={160}>
      <div className="pt-1">
        <ChoiceCards
          label="Connection"
          value={mockMode ? 'sim' : 'ble'}
          onChange={(v) => void setMockMode(v === 'sim')}
          columns={2}
          options={[
            {
              value: 'ble',
              label: 'Peak Pro',
              disabled: !ble,
              preview: <SourcePreview icon={Bluetooth} tone="text-signal" />,
            },
            { value: 'sim', label: 'Simulator', preview: <SourcePreview icon={FlaskConical} tone="text-brass" /> },
          ]}
        />
        {!ble && <p className="mt-1.5 text-[11px] text-ink-faint">Bluetooth isn't available here.</p>}
      </div>

      <div className="mt-4">
        {t ? (
          <div key="device" className="animate-fade-up rounded-[12px] border border-hair bg-black/20 p-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <BatteryRing pct={t.batteryPct} />
                <BatteryMedium size={12} className="absolute inset-0 m-auto text-ink-dim" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium text-ink">{t.deviceName}</div>
                <div className="num text-[11.5px] text-ink-dim">
                  {t.batteryPct === null ? 'Battery —' : `${t.batteryPct}% battery`}
                  {t.charging ? ' · charging' : ''}
                </div>
              </div>
              <span className="flex items-center gap-1.5 rounded-full border border-signal/30 bg-signal/10 px-2 py-0.5 text-[10.5px] text-signal">
                <span className="h-1.5 w-1.5 rounded-full bg-signal" />
                Live
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <Fact icon={Cpu} label="Firmware">{t.firmware ?? '—'}</Fact>
              <Fact icon={Gauge} label="Chamber">{t.chamber ? CHAMBER[t.chamber] : '—'}</Fact>
              <Fact icon={Activity} label="Dabs">{t.dabs === null ? '—' : t.dabs.toLocaleString()}</Fact>
              <Fact icon={Zap} label="Profiles">{t.profiles.length}</Fact>
            </div>
          </div>
        ) : (
          <div key="empty" className="flex animate-fade-up flex-col items-center gap-2.5 rounded-[12px] border border-dashed border-hair-strong px-3 py-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-hair bg-white/[0.03] text-ink-dim">
              {mockMode ? <FlaskConical size={17} strokeWidth={1.5} /> : <Bluetooth size={17} strokeWidth={1.5} />}
            </span>
            <span className="text-[12.5px] text-ink-dim">No device connected</span>
            <button
              type="button"
              onClick={() => void connect()}
              disabled={pending}
              className="no-drag rounded-[8px] border border-brass/50 bg-brass/15 px-3 py-1 text-[12px] font-medium text-brass enabled:hover:bg-brass/25 disabled:opacity-60"
            >
              {pending ? 'Connecting' : 'Connect'}
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-hair pt-3">
        <span className="num text-[11px] text-ink-faint">puff.wire {__APP_VERSION__}</span>
        <button
          type="button"
          onClick={() => {
            useSettings.getState().setOpen(false);
            useIntro.getState().replay();
          }}
          className="no-drag ml-auto flex items-center gap-1.5 rounded-[8px] border border-hair px-2.5 py-1 whitespace-nowrap text-[12px] text-ink-dim hover:border-hair-strong hover:text-ink"
        >
          <Sparkles size={12} />
          Replay setup
        </button>
        <button
          type="button"
          onClick={() => (confirming ? resetAll() : setConfirming(true))}
          className={`no-drag flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 whitespace-nowrap text-[12px] ${
            confirming ? 'border-ember/60 bg-ember/15 text-ember' : 'border-hair text-ink-dim hover:border-ember/40 hover:text-ink'
          }`}
        >
          <RotateCcw size={12} className={`transition-transform duration-500 ease-(--ease-out) ${confirming ? '-rotate-180' : ''}`} />
          <span key={String(confirming)} className="animate-fade-in">
            {confirming ? 'Click to confirm' : 'Reset all'}
          </span>
        </button>
      </div>
    </Panel>
  );
}

/** Settings, laid out like the main screen: three glass columns of visual controls. */
export function SettingsView() {
  return (
    <main className="mx-auto grid min-h-0 w-full max-w-[1140px] grid-cols-[300px_minmax(0,1fr)_300px] items-start gap-3" aria-label="Settings">
      <AppearancePanel />
      <SessionPanels />
      <DevicePanel />
    </main>
  );
}
