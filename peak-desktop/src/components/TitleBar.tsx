import { Bluetooth, BluetoothSearching, FlaskConical, Power, Settings2 } from 'lucide-react';
import type { ConnectionState } from '../services/types';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { useSettings } from '../store/useSettings';
import { SegmentPill } from './ui/motion';
import { Tip } from './ui/Tip';

const isMac = (window as unknown as { desktop?: { platform: string } }).desktop?.platform === 'darwin';

const STATE_LABEL: Record<ConnectionState, string> = {
  DISCONNECTED: 'Disconnected',
  SCANNING: 'Searching',
  CONNECTING: 'Connecting',
  CONNECTED: 'Connected',
  HEATING: 'Heating',
  READY: 'Ready',
};

const STATE_DOT: Record<ConnectionState, string> = {
  DISCONNECTED: 'bg-ink-faint',
  SCANNING: 'bg-signal',
  CONNECTING: 'bg-signal',
  CONNECTED: 'bg-signal',
  HEATING: 'bg-heat',
  READY: 'bg-brass',
};

/** States that are in motion get a soft ping ring around the dot. */
const STATE_PINGS: ReadonlySet<ConnectionState> = new Set(['SCANNING', 'CONNECTING', 'HEATING']);

/** Frameless window bar: drag region, connection status, and the only global controls. */
export function TitleBar() {
  const connection = usePuffcoStore((s) => s.connection);
  const deviceName = usePuffcoStore((s) => s.telemetry?.deviceName ?? null);
  const unit = usePuffcoStore((s) => s.unit);
  const mockMode = usePuffcoStore((s) => s.mockMode);
  const { connect, disconnect, toggleUnit, setMockMode } = usePuffcoStore.getState();
  const settingsOpen = useSettings((s) => s.open);
  const setSettingsOpen = useSettings((s) => s.setOpen);
  const linked = connection !== 'DISCONNECTED';
  const pending = connection === 'SCANNING' || connection === 'CONNECTING';

  return (
    <header className={`drag flex h-[48px] items-center gap-3 pr-3 ${isMac ? 'pl-[84px]' : 'pl-4'}`}>
      <span className="font-display text-[14px] font-semibold tracking-wide text-ink">puff.wire</span>

      <div
        className="flex items-center gap-2 rounded-full border border-hair bg-black/30 px-3 py-1 backdrop-blur-md transition-[border-color] duration-500"
        aria-live="polite"
      >
        <span className="relative flex h-1.5 w-1.5">
          {STATE_PINGS.has(connection) && (
            <span className={`absolute inset-0 animate-ping rounded-full opacity-60 ${STATE_DOT[connection]}`} />
          )}
          <span className={`relative h-1.5 w-1.5 rounded-full transition-colors duration-500 ${STATE_DOT[connection]}`} />
        </span>
        <span key={connection} className="animate-fade-in text-[12px] text-ink">
          {STATE_LABEL[connection]}
          {deviceName && <span className="text-ink-dim"> to {deviceName}</span>}
        </span>
      </div>

      <div className="flex-1" />

      <div role="radiogroup" aria-label="Temperature unit" className="no-drag relative grid grid-cols-2 rounded-[8px] border border-hair bg-black/30 p-0.5">
        <SegmentPill index={unit === 'F' ? 0 : 1} count={2} className="rounded-[6px] bg-white/10" />
        {(['F', 'C'] as const).map((u) => (
          <button
            key={u}
            type="button"
            role="radio"
            aria-checked={unit === u}
            onClick={() => unit !== u && toggleUnit()}
            className={`num relative rounded-[6px] px-2 py-0.5 text-[12px] ${unit === u ? 'text-ink' : 'text-ink-dim hover:text-ink'}`}
          >
            °{u}
          </button>
        ))}
      </div>

      <Tip content={settingsOpen ? 'Back to controls (Esc)' : 'Settings (⌘,)'}>
        <button
          type="button"
          aria-pressed={settingsOpen}
          aria-label="Settings"
          onClick={() => setSettingsOpen(!settingsOpen)}
          className={`no-drag flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[12px] ${
            settingsOpen
              ? 'border-brass/50 bg-brass/15 text-brass'
              : 'border-hair text-ink-dim hover:border-hair-strong hover:text-ink'
          }`}
        >
          <Settings2 size={13} className={`transition-transform duration-500 ease-(--ease-out) ${settingsOpen ? 'rotate-90' : ''}`} />
          <span key={String(settingsOpen)} className="animate-fade-in">
            {settingsOpen ? 'Done' : 'Settings'}
          </span>
        </button>
      </Tip>

      <Tip content="Use a simulated Peak Pro with realistic heating, so you can work without the device.">
        <button
          type="button"
          role="switch"
          aria-checked={mockMode}
          onClick={() => void setMockMode(!mockMode)}
          className={`no-drag flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[12px] ${
            mockMode ? 'border-signal/50 bg-signal/10 text-signal' : 'border-hair text-ink-dim hover:border-hair-strong hover:text-ink'
          }`}
        >
          <FlaskConical size={13} className={`transition-transform duration-300 ease-(--ease-spring) ${mockMode ? '-rotate-12' : ''}`} />
          Simulator
        </button>
      </Tip>

      <button
        type="button"
        onClick={() => void (linked ? disconnect() : connect())}
        disabled={pending}
        className={`no-drag flex items-center gap-1.5 rounded-[8px] border px-3 py-1 text-[12px] font-medium disabled:opacity-60 ${
          linked
            ? 'border-hair text-ink-dim hover:border-ember/40 hover:text-ink'
            : 'border-brass/50 bg-brass/15 text-brass hover:bg-brass/25 hover:shadow-[0_0_16px_-4px_rgb(216_180_106/0.5)]'
        }`}
      >
        {pending ? (
          <BluetoothSearching size={13} className="animate-pulse" />
        ) : linked ? (
          <Power size={13} />
        ) : (
          <Bluetooth size={13} />
        )}
        {linked && !pending ? 'Disconnect' : pending ? 'Connecting' : 'Connect'}
      </button>
    </header>
  );
}
