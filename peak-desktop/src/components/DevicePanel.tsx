import { useState } from 'react';
import { MoodLight } from './MoodLight';
import { TelemetryPanel } from './TelemetryPanel';
import { SegmentPill } from './ui/motion';

type Tab = 'telemetry' | 'light';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'telemetry', label: 'Telemetry' },
  { id: 'light', label: 'Mood light' },
];

/** Right rail: device diagnostics and lighting behind one panel instead of two permanent stacks. */
export function DevicePanel() {
  const [tab, setTab] = useState<Tab>('telemetry');

  return (
    <section className="glass flex min-h-0 flex-1 flex-col" aria-label="Device">
      <div className="border-b border-hair px-3 py-2">
        <div role="tablist" aria-label="Device sections" className="relative grid w-[200px] grid-cols-2 rounded-[8px] bg-black/20 p-0.5">
          <SegmentPill index={TABS.findIndex((t) => t.id === tab)} count={TABS.length} className="rounded-[6px] bg-white/[0.09]" />
          {TABS.map(({ id, label }) => {
            const on = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={`device-panel-${id}`}
                id={`device-tab-${id}`}
                onClick={() => setTab(id)}
                className={`no-drag relative rounded-[6px] px-2.5 py-1 text-[12px] ${on ? 'text-ink' : 'text-ink-dim hover:text-ink'}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div
        role="tabpanel"
        id={`device-panel-${tab}`}
        aria-labelledby={`device-tab-${tab}`}
        key={tab}
        className="min-h-0 flex-1 animate-fade-up overflow-y-auto px-4 py-3 [animation-duration:280ms]"
      >
        {tab === 'telemetry' ? <TelemetryPanel /> : <MoodLight />}
      </div>
    </section>
  );
}
