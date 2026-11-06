import { Bluetooth, Droplets, Flame, Sparkles, Square, Zap } from 'lucide-react';
import { useMemo, useRef, type CSSProperties } from 'react';
import type { Telemetry } from '../../services/types';
import { BOOST, toUnit, usePuffcoStore, type LiveSession } from '../../store/usePuffcoStore';
import { useProfileColor, useSessionPlan } from '../../store/useSessionPlan';
import { useSettings } from '../../store/useSettings';
import { RigPreview } from '../lighting/RigPreview';
import { BatteryHud } from '../telemetry/BatteryHud';
import { ChamberHealthCard } from '../telemetry/ChamberHealthCard';
import { Button } from '../ui/controls';
import { megaText, Scramble } from '../ui/ascii';
import { BracketButton, CtaButton, GwNumber, RevealLines, useGwFocusKeeper } from '../ui/motion';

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
      <div className="gw-label">Usage</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num font-mega text-[34px] leading-none">{megaText(t?.dabs?.toLocaleString() ?? '--')}</span>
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

/** Live session progress: heating toward target, then time at temperature. Laid out whenever connected so starting a session never shifts the hero. */
function SessionProgress({ t, live }: { t: Telemetry; live: boolean }) {
  const heating = t.phase === 'PREHEAT';
  let value: number | null = null;
  if (live && heating && t.targetF && t.tempF != null) value = t.tempF / t.targetF;
  else if (live && !heating && t.totalTimeS && t.timeRemainingS != null) value = 1 - t.timeRemainingS / t.totalTimeS;
  const shown = value != null;
  const v = shown ? Math.max(0, Math.min(1, value!)) : 0;
  return (
    <div
      className={`menu-progress ${heating ? 'menu-progress-heat' : ''}`}
      data-shown={shown}
      {...(shown
        ? { role: 'progressbar', 'aria-label': heating ? 'Heating progress' : 'Session progress', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(v * 100) }
        : { 'aria-hidden': true })}
    >
      <span style={{ transform: `scaleX(${v})` }} />
    </div>
  );
}

function describe(t: Telemetry | null, live: boolean, session: LiveSession | null, profile: { name: string; tempF: number; durationS: number } | null, deg: (f: number) => string): string {
  if (!t) return 'Wake your Peak Pro with one press of its button. Connect to bring your sessions and lights together.';
  if (live && session && t.targetF !== null) return `${session.name}, heading for ${deg(t.targetF)}.`;
  if (profile) return `${profile.name}. ${deg(profile.tempF)} for ${profile.durationS} seconds.`;
  return 'Your Peak Pro is ready.';
}

/**
 * Device home. It picks up where the startup intro leaves off: the same giant type, the ink pill and
 * bracketed buttons, your Peak's real photo, and "Ready when you are" until it connects.
 */
export function DeviceTab() {
  const t = usePuffcoStore((s) => s.telemetry);
  const connection = usePuffcoStore((s) => s.connection);
  const session = usePuffcoStore((s) => s.session);
  const busy = usePuffcoStore((s) => s.busy);
  const unit = useSettings((s) => s.unit);
  const favorite = useSessionPlan((s) => s.favoriteSlot);
  const actionsRef = useRef<HTMLDivElement>(null);
  const store = usePuffcoStore.getState();

  const profile = t ? (t.profiles[favorite] ?? t.profiles[t.activeSlot] ?? null) : null;
  const color = useProfileColor(profile?.slot ?? null);
  const live = !!session && !!t && t.phase !== 'IDLE';
  const pending = connection === 'SCANNING' || connection === 'CONNECTING';
  const temp = t?.tempF != null ? toUnit(t.tempF, unit) : null;
  const deg = (f: number) => `${Math.round(toUnit(f, unit))}°${unit}`;
  const mode = t ? (live ? 'live' : 'ready') : 'offline';
  const eyebrow = t ? (session?.kind === 'swab' ? 'Warming for a swab' : PHASE_LINE[t.phase]) : pending ? 'Finding your Peak Pro' : 'Peak Pro control';
  const boostDeg = unit === 'F' ? BOOST.tempF : Math.round((BOOST.tempF * 5) / 9);
  useGwFocusKeeper(actionsRef, mode);

  return (
    <div className={`main-menu ${t ? 'main-menu-connected' : 'main-menu-offline'}`}>
      <section className="menu-hero" aria-label="Device overview">
        <div className="menu-hero-copy">
          <p key={eyebrow} className="menu-eyebrow gw-swap">
            [{eyebrow}]
          </p>
          <div key={t ? 't' : 'w'}>
            {t ? (
              <h1 className={`menu-temperature num gw-rise ${live ? 'menu-temperature-active' : ''}`}>
                <GwNumber key={unit} value={temp} />
                <span>°{unit}</span>
              </h1>
            ) : (
              <h1 className="menu-welcome">
                <RevealLines lines={[<Scramble key="a" text="Ready when" />, <span key="b" className="gw-caret"><Scramble text="you are" /></span>]} />
              </h1>
            )}
          </div>
          {t && <SessionProgress t={t} live={live} />}
          <p key={mode} className="menu-description gw-rise" style={{ '--gw-delay': '120ms' } as CSSProperties}>
            {describe(t, live, session, profile, deg)}
          </p>
          <div ref={actionsRef} key={`a-${mode}`} className="menu-actions gw-rise" style={{ '--gw-delay': '180ms' } as CSSProperties}>
            {t ? (
              live ? (
                <>
                  <CtaButton icon={<Square size={12} fill="currentColor" />} onClick={() => void store.stopSession()} disabled={busy} busy={busy}>
                    Stop session
                  </CtaButton>
                  {session?.kind !== 'swab' && (
                    <BracketButton onClick={() => void store.boost()} disabled={busy || t.phase === 'FADE' || !!session?.curve}>
                      <Zap size={13} aria-hidden /> Boost +{boostDeg}° +{BOOST.durationS}s
                    </BracketButton>
                  )}
                </>
              ) : (
                <>
                  <CtaButton color={color} icon={<Flame size={14} />} onClick={() => profile && void store.runProfile(profile.slot)} disabled={busy || !profile} busy={busy}>
                    Heat {profile?.name ?? 'profile'}
                  </CtaButton>
                  <BracketButton onClick={() => void store.warmSwab()} disabled={busy}>
                    <Droplets size={13} aria-hidden /> Warm swab
                  </BracketButton>
                </>
              )
            ) : (
              <CtaButton icon={<Bluetooth size={14} />} onClick={() => void store.connect()} disabled={pending} busy={pending}>
                {pending ? 'Connecting' : 'Connect your Peak Pro'}
              </CtaButton>
            )}
          </div>
          <p key={`h-${mode}`} className="menu-hint gw-swap">
            {t ? (live ? 'Space stops. B boosts.' : 'Space heats. W warms a swab. ⌘K for everything.') : 'Bluetooth. No cable needed.'}
          </p>
        </div>
        <div className={`menu-rig-stage ${live ? 'menu-rig-stage-live' : ''} ${pending ? 'menu-rig-stage-pending' : ''}`}>
          <RigPreview className="menu-rig" />
          <span className="menu-rig-caption">[{t?.deviceName ?? 'Peak Pro'}]</span>
        </div>
      </section>
      <section key={t ? 'on' : 'off'} className="menu-metrics gw-stagger" aria-label="Device details">
        {t ? (
          <>
            <BatteryHud />
            <ChamberHealthCard />
            <Usage />
          </>
        ) : (
          <>
            <div className="menu-offline-metric">
              <span className="gw-label">Battery</span>
              <strong>
                --<small>%</small>
              </strong>
              <p>Charge level appears when connected.</p>
            </div>
            <div className="menu-offline-metric">
              <span className="gw-label">Chamber</span>
              <strong>--</strong>
              <p>Your chamber is detected automatically.</p>
            </div>
            <div className="menu-offline-metric">
              <span className="gw-label">Usage</span>
              <strong>--</strong>
              <p>Device stats appear when connected.</p>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
