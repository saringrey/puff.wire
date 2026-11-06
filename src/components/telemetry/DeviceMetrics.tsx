import { BatteryCharging, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sessionsLeft } from '../../services/extras';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { useSessionPlan, type SessionRecord } from '../../store/useSessionPlan';
import { useSettings } from '../../store/useSettings';
import { formatClock } from '../../lib/format';
import { Switch } from '../ui/controls';
import { megaText } from '../ui/ascii';
import { BracketButton, tick } from '../ui/motion';
import { resistanceStatus } from './ChamberHealthCard';
import { ATOMIZER_LABEL, GLASS_LABEL } from './NameplateBadge';

type MetricId = 'battery' | 'chamber' | 'usage';

const DAY = 86_400_000;
const CHAMBER: Record<string, string> = { '3DXL': '3DXL', '3D': 'Standard 3D', STANDARD: 'Standard', NONE: 'No chamber' };
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function eta(s: number): string {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Sessions per day for the last 14 days, oldest first, with each day's weekday letter. */
function useDays(): Array<{ n: number; day: string }> {
  const log = useSessionPlan((s) => s.log);
  return useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = today.getTime() - 13 * DAY;
    const days = Array.from({ length: 14 }, (_, i) => ({ n: 0, day: WEEKDAY[new Date(start + i * DAY).getDay()]! }));
    for (const r of log) {
      const i = Math.floor((r.startedAt - start) / DAY);
      if (i >= 0 && i < 14) days[i]!.n += 1;
    }
    return days;
  }, [log]);
}

/** The name that comes up most among recent sessions. */
function favourite(log: SessionRecord[]): string | null {
  const counts = new Map<string, number>();
  for (const r of log.slice(0, 40)) counts.set(r.name, (counts.get(r.name) ?? 0) + 1);
  let best: string | null = null;
  let most = 0;
  for (const [name, n] of counts) if (n > most) [best, most] = [name, n];
  return best;
}

/** One line of a detail panel: label left, value right. Rises in after the panel opens. */
function Line({ i, label, children }: { i: number; label: ReactNode; children: ReactNode }) {
  return (
    <div className="metric-line" style={{ '--i': i } as CSSProperties}>
      <span className="gw-label">{label}</span>
      <span className="metric-line-value">{children}</span>
    </div>
  );
}

function BatteryDetail() {
  const t = usePuffcoStore((s) => s.telemetry);
  const etaS = usePuffcoStore((s) => s.chargeEtaS);
  const dockMode = useSettings((s) => s.dockMode);
  const threshold = useSettings((s) => s.dockThreshold);
  const set = useSettings((s) => s.set);
  const last = useSessionPlan((s) => s.log.find((r) => typeof r.batteryUsed === 'number' && r.batteryUsed > 0) ?? null);
  const pct = t?.batteryPct ?? null;
  const left = sessionsLeft(pct);
  return (
    <>
      <div className="metric-pop-hero metric-line" style={{ '--i': 0 } as CSSProperties}>
        <span className="num font-mega">{megaText(pct === null ? '--' : String(pct))}</span>
        <span className="metric-pop-unit">%</span>
        {t?.charging && <BatteryCharging size={18} className="text-ok" aria-label="Charging" />}
      </div>
      <div className="metric-bar metric-line" style={{ '--i': 1 } as CSSProperties}>
        <span className={pct !== null && pct < 15 ? 'bg-ember' : ''} style={{ transform: `scaleX(${(pct ?? 0) / 100})` }} />
        {dockMode && <i style={{ left: `${threshold}%` }} title={`Dock mode alert at ${threshold}%`} />}
      </div>
      <Line i={2} label="Status">
        {!t ? 'Not connected' : t.charging ? (etaS !== null ? `Full in about ${eta(etaS)}` : 'Charging') : 'On battery'}
      </Line>
      <Line i={3} label="Cell voltage">
        {t?.voltageV != null ? `${t.voltageIsEstimate ? '≈ ' : ''}${t.voltageV.toFixed(2)} V` : '--'}
      </Line>
      <Line i={4} label="Sessions left">
        {left !== null ? `About ${left}` : 'Learning from your sessions'}
      </Line>
      <Line i={5} label="Last session used">
        {last ? `${last.batteryUsed}%` : '--'}
      </Line>
      <label className="metric-line metric-toggle" style={{ '--i': 6 } as CSSProperties}>
        <span>
          <span className="block text-ink">Dock mode</span>
          <span className="block text-ink-dim">Alert me to unplug at {threshold}%</span>
        </span>
        <Switch checked={dockMode} onChange={(v) => set('dockMode', v)} label="Dock mode" />
      </label>
    </>
  );
}

function ChamberDetail() {
  const t = usePuffcoStore((s) => s.telemetry);
  const latest = useSettings((s) => s.chamberLatest);
  const hours = useSettings((s) => s.thermalSeconds) / 3600;
  const glass = useSettings((s) => s.glassware);
  const atomizer = useSettings((s) => s.atomizerBadge);
  const cleanEvery = useSettings((s) => s.cleanEvery);
  const cleanedAt = useSettings((s) => s.cleanedAtDabs);
  const set = useSettings((s) => s.set);
  const st = latest ? resistanceStatus(latest.ohm) : null;
  const since = t?.dabs != null && cleanedAt !== null ? t.dabs - cleanedAt : null;
  return (
    <>
      <div className="metric-pop-hero metric-line" style={{ '--i': 0 } as CSSProperties}>
        <span className="font-mega uppercase">{megaText((t?.chamber && CHAMBER[t.chamber]) || '--')}</span>
      </div>
      <Line i={1} label="Contacts">
        {st && latest ? <span className={st.tone}>{`${latest.ohm.toFixed(3)} Ω · ${st.label}`}</span> : 'Not reported by Puffco firmware'}
      </Line>
      <Line i={2} label="Heating tracked">
        {`${hours.toFixed(1)} h`}
      </Line>
      <Line i={3} label="Glass">
        {GLASS_LABEL[glass]}
      </Line>
      <Line i={4} label="Atomizer">
        {ATOMIZER_LABEL[atomizer]}
      </Line>
      <Line i={5} label="Since last clean">
        {since !== null ? `${since} dabs${cleanEvery ? ` of ${cleanEvery}` : ''}` : 'Not marked yet'}
      </Line>
      <div className="metric-line metric-actions" style={{ '--i': 6 } as CSSProperties}>
        <BracketButton disabled={t?.dabs == null} onClick={() => t?.dabs != null && set('cleanedAtDabs', t.dabs)}>
          <Sparkles size={12} aria-hidden /> Mark cleaned
        </BracketButton>
      </div>
    </>
  );
}

function UsageDetail() {
  const t = usePuffcoStore((s) => s.telemetry);
  const log = useSessionPlan((s) => s.log);
  const days = useDays();
  const max = Math.max(1, ...days.map((d) => d.n));
  const week = days.slice(7).reduce((a, d) => a + d.n, 0);
  const done = log.slice(0, 40).filter((r) => r.durationS > 5);
  const avg = done.length ? done.reduce((a, r) => a + r.durationS, 0) / done.length : null;
  const fav = favourite(log);
  return (
    <>
      <div className="metric-pop-hero metric-line" style={{ '--i': 0 } as CSSProperties}>
        <span className="num font-mega">{megaText(t?.dabs?.toLocaleString() ?? '--')}</span>
        <span className="metric-pop-unit">lifetime dabs</span>
      </div>
      <div className="metric-days metric-line" style={{ '--i': 1 } as CSSProperties} role="img" aria-label={`${days.reduce((a, d) => a + d.n, 0)} sessions in the last 14 days`}>
        {days.map((d, i) => (
          <span key={i} data-today={i === 13 || undefined}>
            <b style={{ height: `${Math.max(6, (d.n / max) * 100)}%`, opacity: d.n ? 1 : 0.3, '--d': `${i * 22}ms` } as CSSProperties} />
            <em>{d.day}</em>
          </span>
        ))}
      </div>
      <Line i={2} label="Last 7 days">{`${week} session${week === 1 ? '' : 's'}`}</Line>
      <Line i={3} label="Today">{`${days[13]!.n}`}</Line>
      <Line i={4} label="Average session">{avg !== null ? formatClock(avg) : '--'}</Line>
      <Line i={5} label="Most used">{fav ?? '--'}</Line>
    </>
  );
}

/** What each card shows before it is opened: the label, the number, one line. */
function Summary({ id }: { id: MetricId }) {
  const t = usePuffcoStore((s) => s.telemetry);
  const etaS = usePuffcoStore((s) => s.chargeEtaS);
  const hours = useSettings((s) => s.thermalSeconds) / 3600;
  const days = useDays();
  const cleanEvery = useSettings((s) => s.cleanEvery);
  const cleanedAt = useSettings((s) => s.cleanedAtDabs);
  if (id === 'battery') {
    const pct = t?.batteryPct ?? null;
    return (
      <>
        <span className="metric-value">
          <span className="num font-mega">{megaText(pct === null ? '--' : String(pct))}</span>
          <small>%</small>
          {t?.charging && <BatteryCharging size={15} className="text-ok" aria-label="Charging" />}
        </span>
        <span className="metric-mini-bar">
          <span style={{ transform: `scaleX(${(pct ?? 0) / 100})` }} />
        </span>
        <span className="metric-sub">{!t ? 'Charge level appears when connected.' : t.charging ? (etaS !== null ? `Full in about ${eta(etaS)}` : 'Charging') : t.voltageV != null ? `${t.voltageIsEstimate ? 'About ' : ''}${t.voltageV.toFixed(2)} V per cell` : 'On battery'}</span>
      </>
    );
  }
  if (id === 'chamber') {
    return (
      <>
        <span className="metric-value">
          <span className="font-mega uppercase">{megaText((t?.chamber && CHAMBER[t.chamber]) || '--')}</span>
        </span>
        <span className="metric-sub">{t ? `${hours.toFixed(1)} h of heating tracked` : 'Your chamber is detected automatically.'}</span>
      </>
    );
  }
  const total = days.reduce((a, d) => a + d.n, 0);
  const max = Math.max(1, ...days.map((d) => d.n));
  const since = t?.dabs != null && cleanedAt !== null ? t.dabs - cleanedAt : null;
  return (
    <>
      <span className="metric-value">
        <span className="num font-mega">{megaText(t?.dabs?.toLocaleString() ?? '--')}</span>
        <small>{t ? 'lifetime dabs' : ''}</small>
      </span>
      {t && (
        <span className="metric-mini-days" aria-hidden="true">
          {days.map((d, i) => (
            <span key={i} style={{ height: `${Math.max(14, (d.n / max) * 100)}%`, opacity: d.n ? 1 : 0.35 }} data-today={i === 13 || undefined} />
          ))}
        </span>
      )}
      <span className="metric-sub">
        {!t ? 'Device stats appear when connected.' : since !== null && cleanEvery > 0 ? `${total} sessions in 14 days · clean in ${Math.max(0, cleanEvery - since)}` : `${total} sessions in 14 days`}
      </span>
    </>
  );
}

const CARDS: Array<{ id: MetricId; label: string }> = [
  { id: 'battery', label: 'Battery' },
  { id: 'chamber', label: 'Chamber' },
  { id: 'usage', label: 'Usage' },
];

/**
 * Battery, chamber and usage along the bottom of the Device tab. Each card opens a panel above it
 * with more detail, which unfolds out of the card and closes on Escape, a click outside, or the card.
 */
export function DeviceMetrics() {
  const connected = usePuffcoStore((s) => s.telemetry !== null);
  const [open, setOpen] = useState<MetricId | null>(null);
  const [closing, setClosing] = useState<MetricId | null>(null);
  const ref = useRef<HTMLElement>(null);

  const close = (): void => {
    if (!open) return;
    setClosing(open);
    setOpen(null);
  };

  useEffect(() => {
    if (!connected) setOpen(null);
  }, [connected]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  });

  const shown = open ?? closing;

  return (
    <section ref={ref} className="menu-metrics gw-stagger" aria-label="Device details" data-open={open ?? undefined}>
      {CARDS.map((c) => (
        <button
          key={c.id}
          type="button"
          className="no-drag metric-card"
          aria-expanded={open === c.id}
          aria-controls={`metric-${c.id}`}
          disabled={!connected}
          onMouseEnter={tick}
          onClick={() => (open === c.id ? close() : (setClosing(null), setOpen(c.id)))}
        >
          <span className="metric-head">
            <span className="gw-label">{c.label}</span>
            {connected && <span className="gw-plus" data-open={open === c.id} aria-hidden="true" />}
          </span>
          <Summary id={c.id} />
        </button>
      ))}
      {shown && (
        <div
          key={shown}
          id={`metric-${shown}`}
          role="region"
          aria-label={`${CARDS.find((c) => c.id === shown)!.label} details`}
          className="metric-pop"
          data-at={shown}
          data-closing={!open || undefined}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && !open) setClosing(null);
          }}
        >
          {shown === 'battery' ? <BatteryDetail /> : shown === 'chamber' ? <ChamberDetail /> : <UsageDetail />}
        </div>
      )}
    </section>
  );
}
