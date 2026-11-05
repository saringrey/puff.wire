import { DRAW_THRESHOLD } from '../../lib/draw';
import { usePuffcoStore } from '../../store/usePuffcoStore';

const SEGMENTS = 24;

/** Live inferred draw strength: segments light up as you inhale. */
export function DrawMeter() {
  const v = usePuffcoStore((s) => s.drawIndex);
  const draws = usePuffcoStore((s) => s.session?.draws ?? 0);
  const active = usePuffcoStore((s) => s.telemetry?.phase === 'ACTIVE');
  const drawing = v > DRAW_THRESHOLD;
  const lit = Math.round((v / 100) * SEGMENTS);

  return (
    <div aria-label={`Draw strength ${Math.round(v)} of 100`} role="meter" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-ink-dim">Draw</span>
        <span className={drawing ? 'text-accent' : 'text-ink-dim'}>
          {!active ? 'Measured at temperature' : drawing ? 'Drawing' : 'Hold'}
          <span className="num ml-2 text-ink">{Math.round(v)}</span>
        </span>
      </div>
      <div className={`mt-2 flex h-5 gap-[3px] transition-[filter] ${drawing ? 'drop-shadow-[0_0_10px_var(--color-accent)]' : ''}`}>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            className={`flex-1 rounded-[2px] transition-colors duration-100 ${i < lit ? (i > SEGMENTS * 0.75 ? 'bg-heat' : 'bg-accent') : 'bg-white/[0.07]'}`}
          />
        ))}
      </div>
      <div className="mt-1.5 text-[12px] text-ink-faint">
        Inferred from how hard the heater works to hold temperature. <span className="num text-ink-dim">{draws}</span> draws this session.
      </div>
    </div>
  );
}
