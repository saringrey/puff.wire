import { BatteryCharging } from 'lucide-react';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { sessionsLeft } from '../../services/extras';
import { useSessionPlan } from '../../store/useSessionPlan';
import { useSettings } from '../../store/useSettings';
import { Switch } from '../ui/controls';

function eta(s: number): string {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Battery level, charge countdown and the 80% dock-mode guard. */
export function BatteryHud() {
  const t = usePuffcoStore((s) => s.telemetry);
  const etaS = usePuffcoStore((s) => s.chargeEtaS);
  const dockMode = useSettings((s) => s.dockMode);
  const threshold = useSettings((s) => s.dockThreshold);
  const set = useSettings((s) => s.set);
  const pct = t?.batteryPct ?? null;
  useSessionPlan((s) => s.log.length); // re-estimate when a session is logged
  const left = sessionsLeft(pct);

  return (
    <div>
      <div className="text-[12px] text-ink-dim">Battery</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num font-display text-[28px] leading-none">{pct ?? '--'}</span>
        <span className="text-ink-dim">%</span>
        {t?.charging && <BatteryCharging size={16} className="ml-1 text-ok" aria-label="Charging" />}
      </div>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
        <div className={`h-full rounded-full ${pct !== null && pct < 15 ? 'bg-ember' : 'bg-ink/80'}`} style={{ width: `${pct ?? 0}%`, transition: 'width .3s' }} />
        {dockMode && <div className="absolute top-0 h-full w-px bg-accent" style={{ left: `${threshold}%` }} title={`Dock mode alert at ${threshold}%`} />}
      </div>
      <div className="mt-2 text-[12px] text-ink-dim">
        {!t
          ? 'Not connected'
          : t.charging
            ? etaS !== null
              ? `Full in about ${eta(etaS)}, estimated from the charge rate`
              : 'Charging. Measuring the rate'
            : t.voltageV !== null
              ? `${t.voltageIsEstimate ? 'About ' : ''}${t.voltageV.toFixed(2)} V per cell`
              : 'On battery'}
        {left !== null && !t?.charging && <span className="text-ink"> · about {left} sessions left</span>}
      </div>
      <label className="mt-3 flex items-center justify-between gap-3 text-[12px]">
        <span>
          <span className="text-ink">Dock mode</span>
          <span className="block text-ink-dim">Alert me to unplug at {threshold}%</span>
        </span>
        <Switch checked={dockMode} onChange={(v) => set('dockMode', v)} label="Dock mode" />
      </label>
    </div>
  );
}
