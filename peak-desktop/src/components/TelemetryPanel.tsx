import { BatteryCharging } from 'lucide-react';
import type { ReactNode } from 'react';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { Tip } from './ui/Tip';

const NOT_EXPOSED = 'The Peak Pro does not report this over Bluetooth.';

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const value = <dd className="num text-right text-[13px] text-ink">{children}</dd>;
  return (
    <div className="-mx-1.5 flex items-baseline justify-between gap-3 rounded-[6px] border-b border-hair px-1.5 py-1.5 transition-colors duration-150 last:border-b-0 hover:bg-white/[0.025]">
      <dt className="text-[12px] text-ink-dim">{label}</dt>
      {hint ? <Tip content={hint}>{value}</Tip> : value}
    </div>
  );
}

function SignalMeter({ rssi }: { rssi: number | null }) {
  // −90 dBm → 0 bars, −50 dBm → 4 bars.
  const bars = rssi === null ? 0 : Math.max(0, Math.min(4, Math.round((rssi + 90) / 10)));
  const content = rssi === null ? 'Signal strength is not reported for this connection.' : `${rssi} dBm`;
  const value = (
    <span className="flex items-center gap-2">
      <span className="flex h-3 items-end gap-[2px]" aria-label={rssi === null ? 'Signal unknown' : `Signal ${rssi} dBm`}>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`w-[3px] rounded-[1px] transition-colors duration-300 ${i <= bars ? 'bg-ink/80' : 'bg-white/15'}`}
            style={{ height: `${i * 3}px` }}
          />
        ))}
      </span>
      <span className="num text-[13px] text-ink">{rssi === null ? '—' : `${rssi} dBm`}</span>
    </span>
  );
  return <Tip content={content}>{value}</Tip>;
}

function Bar({ value, tone }: { value: number; tone: string }) {
  return (
    <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.07]">
      <div
        className={`h-full rounded-full ${tone}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, transition: 'width 600ms var(--ease-out), background-color 400ms' }}
      />
    </div>
  );
}

const ATOMIZER: Record<string, string> = {
  '3DXL': '3DXL',
  '3D': '3D',
  STANDARD: 'Standard',
  NONE: 'None seated',
};

/** Live electrical and atomizer telemetry. Session timing lives in the session bar. */
export function TelemetryPanel() {
  const t = usePuffcoStore((s) => s.telemetry);
  const mock = usePuffcoStore((s) => s.mockMode);

  if (!t) {
    return <p className="animate-fade-in text-[12.5px] text-ink-faint">Telemetry appears here once a device connects.</p>;
  }

  const battery = t.batteryPct;

  return (
    <dl>
      <div className="border-b border-hair pb-2">
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <dt className="text-[12px] text-ink-dim">Battery</dt>
          <dd className="num flex items-center gap-1.5 text-[13px] text-ink">
            {t.charging && <BatteryCharging size={14} className="text-signal" aria-label="Charging" />}
            {battery === null ? '—' : `${battery}%`}
          </dd>
        </div>
        <Bar value={battery ?? 0} tone={battery !== null && battery < 15 ? 'bg-ember' : 'bg-ink/70'} />
      </div>

      <Row label="Cell voltage" hint={t.voltageIsEstimate ? 'Estimated from battery level.' : undefined}>
        {t.voltageV === null ? '—' : `${t.voltageIsEstimate ? '≈' : ''}${t.voltageV.toFixed(2)} V`}
      </Row>
      <Row label="Power draw" hint={t.powerW === null ? NOT_EXPOSED : undefined}>
        {t.powerW === null
          ? '—'
          : `${t.powerW.toFixed(1)} W · ${Math.round(t.dutyPct ?? 0)}% duty`}
      </Row>
      <Row label="Lifetime dabs">{t.dabs === null ? '—' : t.dabs.toLocaleString()}</Row>
      <Row label="Atomizer">{t.chamber ? ATOMIZER[t.chamber] : '—'}</Row>
      <Row label="Chamber resistance" hint={t.resistanceOhm === null ? NOT_EXPOSED : undefined}>
        {t.resistanceOhm === null ? '—' : `${t.resistanceOhm.toFixed(3)} Ω`}
      </Row>
      <Row label="Firmware">{t.firmware ?? '—'}</Row>
      <div className="flex items-baseline justify-between gap-3 py-1.5">
        <dt className="text-[12px] text-ink-dim">Signal</dt>
        <dd><SignalMeter rssi={t.rssi} /></dd>
      </div>

      {mock && <p className="pt-2 text-[11.5px] text-ink-faint">Values come from the simulator.</p>}
    </dl>
  );
}
