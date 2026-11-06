import { usePuffcoStore } from '../../store/usePuffcoStore';
import { useSettings } from '../../store/useSettings';
import { Tip } from '../ui/Tip';
import { Mega } from '../ui/ascii';

/** Contact resistance bands, in ohms. */
export const RESISTANCE = { cleanSoon: 1.25, critical: 1.45 } as const;

export function resistanceStatus(ohm: number): { label: string; tone: string; advice: string } {
  if (ohm > RESISTANCE.critical) return { label: 'Critical', tone: 'text-ember', advice: 'Soak the chamber and clean the contact pins before the next session.' };
  if (ohm > RESISTANCE.cleanSoon) return { label: 'Clean contacts soon', tone: 'text-heat', advice: 'Wipe the contact pins with isopropyl on your next clean.' };
  return { label: 'Optimal', tone: 'text-ok', advice: 'Contacts are clean.' };
}

const TYPE: Record<string, string> = { '3DXL': '3DXL', '3D': 'Standard 3D', STANDARD: 'Standard', NONE: 'No chamber seated' };

/** Atomizer type, cold contact resistance with drift, and heater hours. */
export function ChamberHealthCard() {
  const chamber = usePuffcoStore((s) => s.telemetry?.chamber ?? null);
  const hasResistance = usePuffcoStore((s) => s.telemetry?.resistanceOhm != null);
  const latest = useSettings((s) => s.chamberLatest);
  const baseline = useSettings((s) => s.chamberBaseline);
  const hours = useSettings((s) => s.thermalSeconds) / 3600;

  const ohm = latest?.ohm ?? null;
  const st = ohm !== null ? resistanceStatus(ohm) : null;
  const drift = ohm !== null && baseline ? ((ohm - baseline.ohm) / baseline.ohm) * 100 : null;
  // Meter spans 0.9–1.6 Ω.
  const pos = (v: number) => `${Math.max(0, Math.min(100, ((v - 0.9) / 0.7) * 100))}%`;

  return (
    <div>
      <div className="gw-label">Chamber</div>
      <div className="mt-1.5 font-mega text-[30px] leading-none uppercase"><Mega text={(chamber && TYPE[chamber]) || '--'} /></div>
      {ohm !== null && st ? (
        <>
          <div className="mt-3 flex items-baseline justify-between text-[12.5px]">
            <span className="num text-ink">{ohm.toFixed(3)} Ω cold</span>
            <span className={st.tone}>{st.label}</span>
          </div>
          <div className="relative mt-2 h-1.5 rounded-full bg-[linear-gradient(90deg,var(--color-ok)_0%,var(--color-ok)_50%,var(--color-heat)_50%,var(--color-heat)_78%,var(--color-ember)_78%)] opacity-70">
            <span className="absolute -top-1 h-3.5 w-0.5 rounded bg-white" style={{ left: pos(ohm) }} />
          </div>
          <div className="mt-2 text-[12px] text-ink-dim">
            {st.advice}
            {drift !== null && Math.abs(drift) >= 0.5 && ` Up ${drift.toFixed(1)}% since first reading.`}
          </div>
        </>
      ) : (
        <Tip content="Puffco firmware does not report chamber resistance over Bluetooth, so contact health can't be measured on real hardware.">
          <div className="mt-3 text-[12.5px] text-ink-dim">{hasResistance ? 'Waiting for a cold reading' : 'Resistance not reported by the device'}</div>
        </Tip>
      )}
      <div className="mt-3 text-[12px] text-ink-dim">
        <span className="num text-ink">{hours.toFixed(1)} h</span> of heating tracked
      </div>
    </div>
  );
}
