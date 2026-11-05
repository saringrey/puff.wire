import { onTick } from '../../lib/ticker';
import { useEffect, useState } from 'react';
import { toUnit, usePuffcoStore } from '../../store/usePuffcoStore';
import { useSettings } from '../../store/useSettings';
import { liveFrame, type LiveFrame } from './live';

const TAG: Record<string, string> = { IDLE: 'STANDBY', PREHEAT: 'HEATING', ACTIVE: 'AT TEMP', FADE: 'FADING' };

function clock(s: number | null): string {
  if (s === null) return '--:--.---';
  const ms = Math.max(0, Math.round(s * 1000));
  const m = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

/** Oversized technical countdown with status tags. */
export function MonospaceClock() {
  const [f, setF] = useState<LiveFrame>(liveFrame());
  const unit = useSettings((s) => s.unit);
  const elapsedFrom = usePuffcoStore((s) => s.session?.startedAt ?? null);
  useEffect(() => {
    return onTick(() => setF(liveFrame()));
  }, []);
  const elapsed = elapsedFrom ? (Date.now() - elapsedFrom) / 1000 : null;
  const tags = [
    f.phase ? TAG[f.phase] : 'OFFLINE',
    f.tempF !== null ? `T ${Math.round(toUnit(f.tempF, unit))}°${unit}` : null,
    f.targetF !== null && f.phase !== 'IDLE' ? `TGT ${Math.round(toUnit(f.targetF, unit))}°${unit}` : null,
    f.phase === 'ACTIVE' ? `DRAW ${Math.round(f.draw).toString().padStart(2, '0')}` : null,
  ].filter(Boolean);

  return (
    <div className="flex h-full flex-col items-center justify-center font-mono" role="timer" aria-live="off">
      <div className="text-[12px] tracking-[0.2em] text-ink-dim">REMAINING</div>
      <div className="num mt-2 text-[76px] leading-none text-ink">{clock(f.remainingS)}</div>
      <div className="num mt-3 text-[15px] text-ink-dim">elapsed {clock(elapsed)}</div>
      <div className="mt-6 flex gap-2">
        {tags.map((tag) => (
          <span key={tag} className="rounded-sm border border-line-strong px-2 py-0.5 text-[11px] text-accent">
            [{tag}]
          </span>
        ))}
      </div>
    </div>
  );
}
