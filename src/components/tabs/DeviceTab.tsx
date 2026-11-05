import { Bluetooth, Droplets, Flame, Sparkles, Square, Zap } from 'lucide-react';
import { useMemo } from 'react';
import { BOOST, SWAB, toUnit, usePuffcoStore } from '../../store/usePuffcoStore';
import { useProfileColor, useSessionPlan } from '../../store/useSessionPlan';
import { useSettings } from '../../store/useSettings';
import { RigPreview } from '../lighting/RigPreview';
import { BatteryHud } from '../telemetry/BatteryHud';
import { ChamberHealthCard } from '../telemetry/ChamberHealthCard';
import { Button } from '../ui/controls';

const PHASE_LINE = {
  IDLE: 'Standing by',
  PREHEAT: 'Heating up',
  ACTIVE: 'At temperature',
  FADE: 'Winding down',
} as const;

const DAY = 86_400_000;

/** Sessions per day for the last 14 days, oldest first. */
function useDailyCounts(): number[] {
  const log = useSessionPlan((s) => s.log);
  return useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = today.getTime() - 13 * DAY;
    const days = Array.from({ length: 14 }, () => 0);
    for (const r of log) {
      const i = Math.floor((r.startedAt - start) / DAY);
      if (i >= 0 && i < 14) days[i]! += 1;
    }
    return days;
  }, [log]);
}

function Usage() {
  const t = usePuffcoStore((s) => s.telemetry);
  const cleanEvery = useSettings((s) => s.cleanEvery);
  const cleanedAt = useSettings((s) => s.cleanedAtDabs);
  const set = useSettings((s) => s.set);
  const days = useDailyCounts();
  const max = Math.max(1, ...days);
  const total = days.reduce((a, b) => a + b, 0);
  const sinceClean = t?.dabs != null && cleanedAt !== null ? t.dabs - cleanedAt : null;
  const due = sinceClean !== null && cleanEvery > 0 && sinceClean >= cleanEvery;

  return (
    <div>
      <div className="text-[12px] text-ink-dim">Usage</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num font-display text-[28px] leading-none">{t?.dabs?.toLocaleString() ?? '--'}</span>
        <span className="text-[12px] text-ink-dim">lifetime dabs</span>
      </div>
      <div className="mt-3 flex h-8 items-end gap-[3px]" aria-label={`${total} sessions in the last 14 days`} role="img">
        {days.map((n, i) => (
          <span key={i} className={`flex-1 rounded-[2px] ${i === 13 ? 'bg-accent' : 'bg-white/25'}`} style={{ height: `${Math.max(6, (n / max) * 100)}%`, opacity: n ? 1 : 0.35 }} />
        ))}
      </div>
      <div className="mt-1.5 text-[11.5px] text-ink-dim">{total} sessions in 14 days</div>
      {sinceClean !== null && cleanEvery > 0 && (
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
          <span className={due ? 'text-heat' : 'text-ink-dim'}>
            {due ? 'Time to clean' : 'Clean in'} <span className="num text-ink">{due ? `${sinceClean}` : `${cleanEvery - sinceClean}`}</span> {due ? 'dabs since' : 'dabs'}
          </span>
          <Button size="sm" variant="ghost" icon={<Sparkles size={12} />} onClick={() => t?.dabs != null && set('cleanedAtDabs', t.dabs)}>
            Cleaned
          </Button>
        </div>
      )}
    </div>
  );
}

/** Device home: live chamber reading, one-tap actions, battery, chamber and usage. */
export function DeviceTab() {
  const t = usePuffcoStore((s) => s.telemetry);
  const connection = usePuffcoStore((s) => s.connection);
  const session = usePuffcoStore((s) => s.session);
  const busy = usePuffcoStore((s) => s.busy);
  const unit = useSettings((s) => s.unit);
  const favorite = useSessionPlan((s) => s.favoriteSlot);
  const store = usePuffcoStore.getState();

  const profile = t ? (t.profiles[favorite] ?? t.profiles[t.activeSlot]) : null;
  const favColor = useProfileColor(profile?.slot ?? null);
  const reading = t?.tempF != null ? Math.round(toUnit(t.tempF, unit)) : null;
  const live = !!session && t?.phase !== 'IDLE';
  const heatTone = connection === 'HEATING' || connection === 'READY' ? 'text-accent' : 'text-ink';
  const deg = (f: number) => `${Math.round(toUnit(f, unit))}°${unit}`;

  return (
    <div className="mx-auto grid h-full max-w-[1320px] grid-cols-[minmax(0,1fr)_minmax(320px,420px)] grid-rows-[minmax(0,1fr)_auto] gap-x-10 px-10 pt-2 pb-6">
      <div className="gw-col flex min-h-0 flex-col justify-center">
        <p className="text-[13px] text-ink-dim">
          {t ? (session?.kind === 'swab' ? 'Warming for a swab' : PHASE_LINE[t.phase]) : connection === 'DISCONNECTED' ? 'Not connected' : 'Connecting'}
        </p>
        <div className="mt-1 flex items-start">
          <span data-shine={reading ?? '00'} className={`gw-shine num font-display text-[clamp(84px,11vw,132px)] leading-[0.9] font-medium tracking-[-0.04em] transition-colors duration-700 ${heatTone}`}>{reading ?? '00'}</span>
          <span className="mt-3 ml-2 font-display text-[24px] text-ink-dim">°{unit}</span>
        </div>
        <p className="mt-4 max-w-[46ch] text-[14px] leading-relaxed text-ink-dim">
          {!t
            ? 'Wake your Peak Pro (press the button once) and connect over Bluetooth.'
            : live && t.targetF !== null
              ? `${session!.name}, heading for ${deg(t.targetF)}.`
              : profile
                ? `${profile.name} is ready at ${deg(profile.tempF)} for ${profile.durationS} seconds.`
                : ''}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          {!t ? (
            <Button variant="primary" size="lg" icon={<Bluetooth size={16} />} onClick={() => void store.connect()} disabled={connection !== 'DISCONNECTED'}>
              Connect your Peak Pro
            </Button>
          ) : live ? (
            <>
              <Button variant="primary" size="lg" icon={<Square size={14} fill="currentColor" />} onClick={() => void store.stopSession()} disabled={busy}>
                Stop
              </Button>
              {session?.kind !== 'swab' && (
                <Button size="lg" icon={<Zap size={16} />} onClick={() => void store.boost()} disabled={busy || t.phase === 'FADE'}>
                  Boost +{unit === 'F' ? BOOST.tempF : Math.round((BOOST.tempF * 5) / 9)}° +{BOOST.durationS}s
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                variant="primary"
                size="lg"
                icon={<Flame size={16} />}
                onClick={() => profile && void store.runProfile(profile.slot)}
                disabled={busy || !profile}
                style={favColor ? { background: favColor, boxShadow: `0 0 32px -6px ${favColor}` } : undefined}
              >
                Heat {profile?.name}
              </Button>
              <Button size="lg" icon={<Droplets size={16} />} onClick={() => void store.warmSwab()} disabled={busy}>
                Warm swab
              </Button>
            </>
          )}
        </div>
        {t && !live && (
          <p className="mt-3 text-[11.5px] text-ink-faint">
            Warm swab holds {deg(SWAB.tempF)} for {SWAB.durationS}s. Space heats, B boosts, W swabs, ⌘K for everything.
          </p>
        )}
      </div>

      <RigPreview className="row-span-1 min-h-0" />

      <div className="gw-rule col-span-2 grid grid-cols-3 divide-x divide-line pt-5 [&>*]:px-7 [&>*:first-child]:pl-0 [&>*:last-child]:pr-0">
        <BatteryHud />
        <ChamberHealthCard />
        <Usage />
      </div>
    </div>
  );
}
