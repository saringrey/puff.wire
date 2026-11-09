import { EyeOff, Lamp, Sparkles, Waves } from 'lucide-react';
import type { LightMode } from '../services/types';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { SegmentPill } from './ui/motion';

const MODES: Array<{ id: LightMode; label: string; icon: typeof Lamp; usesColor: boolean }> = [
  { id: 'lantern', label: 'Lantern', icon: Lamp, usesColor: true },
  { id: 'pulse', label: 'Pulse', icon: Waves, usesColor: true },
  { id: 'stealth', label: 'Stealth', icon: EyeOff, usesColor: false },
  { id: 'disco', label: 'Disco', icon: Sparkles, usesColor: false },
];

const SWATCHES = ['#d8b46a', '#f59e0b', '#e5533d', '#c04bd8', '#4b7bd8', '#5fc9a8', '#f2efe6'];

/** Mood lighting: pick a mode and a colour; changes are sent to the device LEDs as you go. */
export function MoodLight() {
  const light = usePuffcoStore((s) => s.light);
  const connected = usePuffcoStore((s) => s.connection !== 'DISCONNECTED' && s.connection !== 'SCANNING' && s.connection !== 'CONNECTING');
  const setLight = usePuffcoStore.getState().setLight;
  const mode = MODES.find((m) => m.id === light.mode)!;

  return (
    <div className={`transition-opacity duration-300 ${connected ? '' : 'opacity-50'}`} aria-disabled={!connected}>
      <div role="radiogroup" aria-label="Light mode" className="relative grid grid-cols-4 rounded-[8px] border border-hair bg-black/25 p-0.5">
        <SegmentPill
          index={MODES.findIndex((m) => m.id === light.mode)}
          count={MODES.length}
          className="rounded-[6px] border border-brass/40 bg-brass/10"
        />
        {MODES.map(({ id, label, icon: Icon }) => {
          const on = light.mode === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!connected}
              onClick={() => setLight(id)}
              className={`group no-drag relative flex flex-col items-center gap-1 rounded-[6px] py-1.5 text-[11px] ${
                on ? 'text-brass' : 'text-ink-dim hover:text-ink'
              }`}
            >
              <Icon
                size={14}
                strokeWidth={1.75}
                className={`transition-transform duration-300 ease-(--ease-spring) ${on ? 'scale-110' : 'group-hover:-translate-y-px'}`}
              />
              {label}
            </button>
          );
        })}
      </div>

      <div className={`mt-2.5 transition-opacity duration-300 ${mode.usesColor ? '' : 'pointer-events-none opacity-35'}`}>
        <div className="flex items-center gap-2">
          <label
            className="no-drag relative h-7 w-7 shrink-0 overflow-hidden rounded-full border border-hair-strong transition-[background-color,box-shadow,transform] duration-300 ease-(--ease-out) hover:scale-105"
            style={{ background: light.hex, boxShadow: mode.usesColor && connected ? `0 0 14px -2px ${light.hex}99` : undefined }}
          >
            <span className="sr-only">Light colour</span>
            <input
              type="color"
              value={light.hex}
              disabled={!connected || !mode.usesColor}
              onChange={(e) => setLight(light.mode, e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
          <input
            aria-label="Hex colour"
            defaultValue={light.hex}
            key={light.hex}
            disabled={!connected || !mode.usesColor}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (/^#?[0-9a-f]{6}$/i.test(v)) setLight(light.mode, (v.startsWith('#') ? v : `#${v}`).toLowerCase());
              else e.target.value = light.hex;
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="no-drag num w-[78px] rounded-[7px] border border-hair bg-black/30 px-2 py-1 text-[12px] text-ink uppercase outline-none focus:border-brass/60"
          />
          <div className="flex flex-1 justify-end gap-1">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                disabled={!connected || !mode.usesColor}
                onClick={() => setLight(light.mode, c)}
                aria-label={`Use ${c}`}
                className={`no-drag h-4 w-4 rounded-full border-2 border-void enabled:hover:scale-125 ${
                  light.hex === c ? 'scale-110 shadow-[0_0_0_1.5px_var(--color-ink)]' : 'shadow-[0_0_0_1px_rgb(255_255_255/0.08)]'
                }`}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        {!connected && <p className="mt-2 animate-fade-in text-[11px] text-ink-faint">Connect a device to change lighting.</p>}
      </div>
    </div>
  );
}
