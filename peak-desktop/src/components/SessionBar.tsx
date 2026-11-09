import { AlertTriangle, Flame, Square, X, Zap } from 'lucide-react';
import { formatClock } from '../lib/format';
import { toUnit, usePuffcoStore } from '../store/usePuffcoStore';
import { useSettings } from '../store/useSettings';

/** Bottom bar: start or stop the active profile, boost a running session, and surface errors. */
export function SessionBar() {
  const t = usePuffcoStore((s) => s.telemetry);
  const unit = usePuffcoStore((s) => s.unit);
  const busy = usePuffcoStore((s) => s.busy);
  const error = usePuffcoStore((s) => s.error);
  const boosts = usePuffcoStore((s) => s.boostsThisSession);
  const sessionStartedAt = usePuffcoStore((s) => s.sessionStartedAt);
  const { runProfile, stopSession, boost, dismissError } = usePuffcoStore.getState();

  const live = !!t && t.phase !== 'IDLE';
  const canBoost = !!t && (t.phase === 'PREHEAT' || t.phase === 'ACTIVE');
  const active = t?.profiles[t.activeSlot];
  const boostF = useSettings((s) => s.boostF);
  const boostS = useSettings((s) => s.boostS);
  const boostDeg = unit === 'F' ? boostF : Math.round((boostF * 5) / 9);

  return (
    <footer className="glass flex h-[60px] animate-fade-up items-center gap-3 px-4 [animation-delay:240ms]">
      <div className="min-w-0 w-[220px] shrink-0">
        <div className="text-[11px] text-ink-dim">Profile</div>
        <div key={active ? `${active.slot}-${active.name}` : 'none'} className="animate-fade-in truncate text-[13px] text-ink">
          {active ? (
            <>
              {active.name}
              <span className="num text-ink-dim">
                {' '}
                {Math.round(toUnit(active.tempF, unit))}°{unit} · {active.durationS}s
              </span>
            </>
          ) : (
            '—'
          )}
        </div>
      </div>

      {live ? (
        <button
          key="stop"
          type="button"
          onClick={() => void stopSession()}
          disabled={!t}
          className="no-drag flex h-9 animate-pop-in items-center gap-2 rounded-[9px] border border-hair-strong bg-white/[0.06] px-5 text-[13px] font-medium text-ink hover:bg-white/10 disabled:opacity-50"
        >
          <Square size={13} fill="currentColor" />
          Stop
        </button>
      ) : (
        <button
          key="start"
          type="button"
          onClick={() => t && void runProfile(t.activeSlot)}
          disabled={!t || busy}
          className="no-drag flex h-9 animate-pop-in items-center gap-2 rounded-[9px] border border-brass/50 bg-brass/20 px-5 text-[13px] font-medium text-brass enabled:hover:bg-brass/30 enabled:hover:shadow-[0_0_20px_-6px_rgb(216_180_106/0.6)] disabled:opacity-40"
        >
          <Flame size={14} />
          Start
        </button>
      )}

      <button
        type="button"
        onClick={() => void boost()}
        disabled={!canBoost || busy}
        aria-label={`Boost by ${boostDeg} degrees and ${boostS} seconds`}
        className="group no-drag flex h-9 items-center gap-2 rounded-[9px] border border-heat/40 px-3.5 text-[13px] text-heat enabled:hover:bg-heat/10 enabled:hover:shadow-[0_0_18px_-6px_rgb(245_158_11/0.6)] disabled:border-hair disabled:text-ink-faint"
      >
        <Zap size={14} className="transition-transform duration-300 ease-(--ease-spring) group-enabled:group-hover:scale-125 group-enabled:group-hover:-rotate-12" />
        Boost
        <span className="num text-[11.5px] opacity-80">
          +{boostDeg}° +{boostS}s
        </span>
        {boosts > 0 && (
          <span key={boosts} className="num animate-pop-in rounded-full bg-heat/20 px-1.5 text-[11px]">
            ×{boosts}
          </span>
        )}
      </button>

      <div className="ml-1 flex gap-4 text-[12px]">
        <div>
          <div className="text-[10.5px] text-ink-dim">Elapsed</div>
          <div className="num text-[13px] text-ink">{sessionStartedAt === null ? '—' : formatClock((Date.now() - sessionStartedAt) / 1000)}</div>
        </div>
        <div className="h-full w-px bg-hair" aria-hidden="true" />
        <div>
          <div className="text-[10.5px] text-ink-dim">Remaining</div>
          <div className="num text-[13px] text-ink">{live ? formatClock(t.timeRemainingS) : '—'}</div>
        </div>
      </div>

      <div className="flex-1" />

      {error && (
        <div role="alert" key={error} className="flex max-w-[420px] animate-slide-in items-center gap-2 rounded-[8px] border border-ember/40 bg-ember/10 px-3 py-1.5 text-[12.5px] text-ink">
          <AlertTriangle size={14} className="shrink-0 text-ember" />
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={dismissError} aria-label="Dismiss" className="no-drag text-ink-dim hover:text-ink">
            <X size={14} />
          </button>
        </div>
      )}
    </footer>
  );
}
