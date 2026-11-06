import { Bluetooth, Droplets, Flame, Square, Zap } from 'lucide-react';
import { useRef, type CSSProperties } from 'react';
import type { Telemetry } from '../../services/types';
import { BOOST, toUnit, usePuffcoStore, type LiveSession } from '../../store/usePuffcoStore';
import { useProfileColor, useSessionPlan } from '../../store/useSessionPlan';
import { useSettings } from '../../store/useSettings';
import { RigPreview } from '../lighting/RigPreview';
import { DeviceMetrics } from '../telemetry/DeviceMetrics';
import { Scramble } from '../ui/ascii';
import { BracketButton, CtaButton, GwNumber, RevealLines, useGwFocusKeeper } from '../ui/motion';

const PHASE_LINE = {
  IDLE: 'Standing by',
  PREHEAT: 'Heating up',
  ACTIVE: 'At temperature',
  FADE: 'Winding down',
} as const;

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
      <DeviceMetrics />
    </div>
  );
}
