/**
 * The returning welcome, after the shell breaks on later launches: readouts from your Peak and your
 * sessions above the device, the greeting below it, and a line that fills while it waits to enter.
 * It only mounts once the shell has broken, so the entrances play as it appears.
 */
import type { CSSProperties } from 'react';
import { Scramble } from '../components/ui/ascii';
import type { Welcome, WelcomeStat } from './welcome';

function Readout({ stat, n, right }: { stat: WelcomeStat; n: number; right: boolean }) {
  const delay = 160 + n * 90;
  return (
    <div className={`w-[clamp(118px,11vw,160px)] animate-fade-up ${right ? 'text-right' : ''}`} style={{ animationDelay: `${delay}ms` }}>
      <div className={`flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-ink-dim uppercase ${right ? 'justify-end' : ''}`}>
        <span className="text-ink-faint">[{String(n).padStart(2, '0')}]</span>
        {stat.label}
      </div>
      <span
        aria-hidden="true"
        className="welcome-rule mt-2 block h-px bg-hair-strong"
        style={{ animationDelay: `${delay + 80}ms`, transformOrigin: right ? 'right' : 'left' }}
      />
      <div className={`mt-2.5 font-mega text-[clamp(36px,3.8vw,56px)] leading-none ${stat.warn ? 'text-ember' : 'text-chrome'}`}>
        <Scramble text={stat.value} duration={720} />
      </div>
      {/* Two lines at most, breaking between parts ("HIGH FLAVOR · 490°F"), never cut mid-word. */}
      <div className={`mt-2 line-clamp-2 font-mono text-[11px] leading-snug tracking-[0.08em] uppercase ${stat.warn ? 'text-ember' : 'text-ink'}`} title={stat.note}>
        {stat.note.split(' · ').map((part, i) => (
          <span key={i} className="whitespace-nowrap">
            {i > 0 && ' · '}
            {part}
          </span>
        ))}
      </div>
    </div>
  );
}

export function WelcomeBack({ data, ms }: { data: Welcome; ms: number }) {
  const left = data.stats.slice(0, Math.ceil(data.stats.length / 2));
  const right = data.stats.slice(left.length);
  return (
    <>
      {left.length > 0 && (
        <div className="absolute top-[13%] left-[7vw] flex gap-[clamp(20px,3vw,44px)]">
          {left.map((s, i) => (
            <Readout key={s.id} stat={s} n={i + 1} right={false} />
          ))}
        </div>
      )}
      {right.length > 0 && (
        <div className="absolute top-[13%] right-[7vw] flex gap-[clamp(20px,3vw,44px)]">
          {right.map((s, i) => (
            <Readout key={s.id} stat={s} n={left.length + i + 1} right />
          ))}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-9 flex flex-col items-center gap-3 px-6 text-center">
        <p className="font-mega text-[clamp(22px,2.4vw,34px)] leading-[1.02] text-ink uppercase">
          <Scramble text={data.greeting} />
        </p>
        <p className="gw-caret font-mega text-[clamp(22px,2.4vw,34px)] leading-[1.02] text-ink uppercase">
          <Scramble text={data.tagline} duration={700} />
        </p>
        <p className="mt-1 max-w-[620px] animate-fade-in font-mono text-[12px] leading-snug text-ink-dim" style={{ animationDelay: '380ms' }}>
          {data.line}
        </p>
        <div className="mt-1 flex animate-fade-in items-center gap-3 font-mono text-[11px] tracking-[0.14em] text-ink-dim uppercase" style={{ animationDelay: '520ms' }}>
          <span aria-hidden="true" className="relative block h-px w-[160px] overflow-hidden bg-white/15">
            <span className="welcome-timer absolute inset-0 bg-ink" style={{ '--welcome-ms': `${ms}ms` } as CSSProperties} />
          </span>
          Click anywhere to enter
        </div>
      </div>
    </>
  );
}
