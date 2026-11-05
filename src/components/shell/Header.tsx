import * as Tabs from '@radix-ui/react-tabs';
import { Bluetooth, Flame, Gauge, Power, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import wordmarkUrl from '../../assets/wordmark.png';
import { desktop } from '../../services/desktop';
import type { ConnectionState } from '../../services/types';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { DitherField } from '../background/DitherField';
import { NameplateBadge } from '../telemetry/NameplateBadge';
import { Button } from '../ui/controls';

export const TABS = [
  { id: 'device', label: 'Device', icon: Gauge },
  { id: 'session', label: 'Session', icon: Flame },
  { id: 'lighting', label: 'Lighting Studio', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
] as const;
export type TabId = (typeof TABS)[number]['id'];

/** height / width of src/assets/wordmark.png */
const WORDMARK_RATIO = 278 / 1220;
const WORDMARK_W = 150;

const STATE: Record<ConnectionState, { label: string; dot: string }> = {
  DISCONNECTED: { label: 'Offline', dot: 'bg-ink-faint' },
  SCANNING: { label: 'Searching', dot: 'bg-ice animate-pulse' },
  CONNECTING: { label: 'Connecting', dot: 'bg-ice animate-pulse' },
  CONNECTED: { label: 'Connected', dot: 'bg-ok' },
  HEATING: { label: 'Heating', dot: 'bg-heat animate-pulse' },
  READY: { label: 'Ready', dot: 'bg-accent' },
};

/** Draggable title bar: nameplate, the four tabs, and the connection control. */
export function Header() {
  const connection = usePuffcoStore((s) => s.connection);
  const battery = usePuffcoStore((s) => s.telemetry?.batteryPct ?? null);
  const { connect, disconnect } = usePuffcoStore.getState();
  const linked = connection !== 'DISCONNECTED';
  const pending = connection === 'SCANNING' || connection === 'CONNECTING';
  const st = STATE[connection];

  return (
    <header className={`drag relative z-20 flex h-16 shrink-0 items-center gap-4 pr-5 ${desktop.isMac ? 'pl-[92px]' : 'pl-6'}`}>
      <NameplateBadge />

      {/* The splash's grey.wire wordmark, dithered and shimmering the same way, small. */}
      <DitherField
        src={wordmarkUrl}
        shimmer
        dotSize={0.5}
        intensity={1.7}
        fps={20}
        interactive={false}
        color={['#3a3f4a', '#b4bac4', '#ffffff']}
        className="pointer-events-none absolute left-1/2 -translate-x-1/2"
        style={{ width: WORDMARK_W, height: WORDMARK_W * WORDMARK_RATIO }}
        aria-hidden
      />

      <div className="flex-1" />

      <div className="flex items-center gap-2.5 rounded-full border border-line bg-black/60 px-3.5 py-1.5 text-[12.5px]">
        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
        <span className="text-ink">{st.label}</span>
        {battery !== null && <span className="num text-ink-dim">{battery}%</span>}
      </div>
      <Button
        variant={linked ? 'secondary' : 'primary'}
        size="sm"
        onClick={() => void (linked ? disconnect() : connect())}
        disabled={pending}
        aria-label={linked ? 'Disconnect' : 'Connect'}
        icon={linked && !pending ? <Power size={13} /> : <Bluetooth size={13} />}
      >
        {pending ? 'Connecting' : linked ? 'Disconnect' : 'Connect'}
      </Button>
    </header>
  );
}

/** The four tabs, docked at the bottom of the window. A chrome pill glides to the active one. */
export function TabBar({ tab }: { tab: TabId }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
      if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    // The labels change width once the web font lands.
    void document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [tab]);

  return (
    <nav className="relative z-20 flex h-[60px] shrink-0 items-center justify-center pb-3">
      <Tabs.List ref={listRef} aria-label="Sections" className="no-drag relative flex gap-1 rounded-full border border-line bg-black/70 p-1 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
        {pill && <span className="gw-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} aria-hidden />}
        {TABS.map((t, i) => (
          <Tabs.Trigger
            key={t.id}
            value={t.id}
            data-tab={t.id}
            title={`${t.label} (${i + 1})`}
            className="gw-chrome gw-hover-only flex items-center gap-2 rounded-full px-4.5 py-2 text-[13px] text-ink-dim hover:text-ink data-[state=active]:text-ink [&[data-state=active]>svg]:text-accent [&[data-state=active]>svg]:transition-colors"
          >
            <t.icon size={14} />
            {t.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </nav>
  );
}
