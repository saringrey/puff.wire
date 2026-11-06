import * as Tabs from '@radix-ui/react-tabs';
import { Bluetooth, Flame, Gauge, Power, SlidersHorizontal, Sparkles } from 'lucide-react';
import { BRAND } from '../../lib/brand';
import { desktop } from '../../services/desktop';
import type { ConnectionState } from '../../services/types';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { NameplateBadge } from '../telemetry/NameplateBadge';
import { Mega } from '../ui/ascii';
import { GwNumber, GwSpinner, tick, useGwIndicator } from '../ui/motion';
import { FirmwareEntry } from './FirmwareEntry';

export const TABS = [
  { id: 'device', label: 'Device', icon: Gauge, word: BRAND },
  { id: 'session', label: 'Session', icon: Flame, word: 'Session' },
  { id: 'lighting', label: 'Lighting Studio', icon: Sparkles, word: 'Lights' },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal, word: 'Settings' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

/**
 * Same left inset as the startup intro's top bar, so the grey.wire wordmark stays exactly where it was
 * while the intro fades away.
 */
export const BAR_INSET = desktop.isMac ? 'pl-[96px]' : 'pl-6';

const STATE: Record<ConnectionState, { label: string; dot: string }> = {
  DISCONNECTED: { label: 'Offline', dot: 'bg-ink-faint' },
  SCANNING: { label: 'Searching', dot: 'bg-ice' },
  CONNECTING: { label: 'Connecting', dot: 'bg-ice' },
  CONNECTED: { label: 'Connected', dot: 'bg-ok' },
  HEATING: { label: 'Heating', dot: 'bg-heat' },
  READY: { label: 'Ready', dot: 'bg-accent' },
};

/** Draggable title bar: the wordmark, the nameplate, firmware, status and the connection control. */
export function Header() {
  const connection = usePuffcoStore((s) => s.connection);
  const battery = usePuffcoStore((s) => s.telemetry?.batteryPct ?? null);
  const pending = connection === 'SCANNING' || connection === 'CONNECTING';
  const linked = connection !== 'DISCONNECTED';
  const status = STATE[connection];
  const pulsing = pending || connection === 'HEATING';

  return (
    <header className={`drag menu-header ${BAR_INSET}`}>
      <span className="menu-brand">
        <Mega text={BRAND} />
      </span>
      <span className="menu-header-divider" aria-hidden="true" />
      <div className="menu-device-identity">
        <NameplateBadge />
      </div>
      <div className="flex-1" />
      <FirmwareEntry />
      <div className="menu-status" role="status" data-state={connection.toLowerCase()}>
        <span className={`menu-status-dot ${status.dot} ${pulsing ? 'menu-status-dot-live' : ''}`} aria-hidden="true" />
        <span key={status.label} className="gw-swap">
          {status.label}
        </span>
        {battery !== null && (
          <span className="menu-status-battery num">
            <GwNumber value={battery} />%
          </span>
        )}
      </div>
      <button
        type="button"
        className="no-drag menu-connect"
        disabled={pending}
        aria-busy={pending || undefined}
        onMouseEnter={tick}
        onClick={() => void (linked ? usePuffcoStore.getState().disconnect() : usePuffcoStore.getState().connect())}
      >
        {pending ? <GwSpinner /> : linked ? <Power size={13} aria-hidden /> : <Bluetooth size={13} aria-hidden />}
        <span key={pending ? 'p' : linked ? 'l' : 'u'} className="gw-swap">
          {pending ? 'Connecting' : linked ? 'Disconnect' : 'Connect'}
        </span>
      </button>
    </header>
  );
}

/**
 * The four sections, docked at the bottom. The active one is the intro's inverted chip (ink on the
 * dark, like its step rail), and it slides between tabs.
 */
export function TabBar() {
  const [listRef, indicatorRef] = useGwIndicator('[role="tab"][data-state="active"]');
  return (
    <nav className="menu-navigation" aria-label="Main navigation">
      <Tabs.List ref={listRef} aria-label="Sections" className="no-drag menu-tabs">
        <span ref={indicatorRef} className="menu-tab-indicator" aria-hidden="true" />
        {TABS.map((t, i) => (
          <Tabs.Trigger key={t.id} value={t.id} title={`${t.label} (${i + 1})`} className="menu-tab" onMouseEnter={tick}>
            <t.icon size={15} aria-hidden />
            <span>{t.label}</span>
            <kbd aria-hidden="true">{i + 1}</kbd>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </nav>
  );
}
