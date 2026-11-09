import { ChevronDown, Flame, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LIMITS } from '../services/types';
import { effectiveProfile, toUnit, usePuffcoStore, VAPOR_OFFSETS, type VaporLevel } from '../store/usePuffcoStore';
import { Reveal, SegmentPill } from './ui/motion';
import { Slider } from './ui/Slider';
import { Tip } from './ui/Tip';

const LEVELS: VaporLevel[] = ['standard', 'max', 'cloud'];

/** The four device heat profiles: edit, choose a vapor level, and heat in one click. */
export function ProfileList() {
  const telemetry = usePuffcoStore((s) => s.telemetry);
  const drafts = usePuffcoStore((s) => s.drafts);
  const vapor = usePuffcoStore((s) => s.vapor);
  const unit = usePuffcoStore((s) => s.unit);
  const busy = usePuffcoStore((s) => s.busy);
  const { editProfile, setVapor, runProfile } = usePuffcoStore.getState();

  const [open, setOpen] = useState<number | null>(null);
  const activeSlot = telemetry?.activeSlot ?? null;
  // Open the active profile once when the device first reports it; after that the user decides.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || activeSlot === null) return;
    autoOpened.current = true;
    setOpen(activeSlot);
  }, [activeSlot]);

  if (!telemetry) {
    return <p className="animate-fade-in px-1 text-[12.5px] text-ink-faint">Profiles load from the device once it connects.</p>;
  }

  const has3dxl = telemetry.chamber === '3DXL';
  const deg = (f: number) => `${Math.round(toUnit(f, unit))}°${unit}`;
  const offsetNote = (level: VaporLevel) => {
    const o = VAPOR_OFFSETS[level];
    const temp = unit === 'F' ? o.tempF : Math.round((o.tempF * 5) / 9);
    return `+${temp}°${unit}${o.durationS ? ` and +${o.durationS}s` : ''} when sent.`;
  };

  return (
    <ul className="-mx-1 flex flex-col">
      {telemetry.profiles.map((stored, i) => {
        const slot = stored.slot;
        const p = drafts[slot] ?? stored;
        const level = vapor[slot] ?? 'standard';
        const usable = level === 'cloud' && !has3dxl ? 'standard' : level;
        const pushed = effectiveProfile(p, usable);
        const expanded = open === slot;
        const isActive = activeSlot === slot;
        const running = isActive && telemetry.phase !== 'IDLE';

        return (
          <li
            key={slot}
            style={{ animationDelay: `${i * 45}ms` }}
            className={`relative animate-fade-up border-b border-hair transition-colors duration-300 last:border-b-0 ${
              isActive ? 'bg-brass/[0.05]' : ''
            }`}
          >
            <div className="relative flex items-center gap-3 px-1 py-2">
              {/* Active marker: grows in from the middle, glows amber while the profile runs. */}
              <span
                aria-hidden="true"
                className={`absolute top-3 bottom-3 -left-px w-[2px] rounded-full transition-all duration-300 ease-(--ease-out) ${
                  isActive ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'
                } ${running ? 'bg-heat shadow-[0_0_8px_rgb(245_158_11/0.7)]' : 'bg-brass'}`}
              />
              <button
                type="button"
                data-no-press
                onClick={() => setOpen(expanded ? null : slot)}
                aria-expanded={expanded}
                aria-controls={`profile-${slot}`}
                className="group no-drag flex min-w-0 flex-1 items-center gap-1.5 rounded-[6px] px-1 py-1 text-left hover:bg-white/[0.04]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-ink">{p.name}</span>
                  <span className="num mt-0.5 block text-[11.5px] text-ink-dim">
                    {deg(pushed.tempF)} · {pushed.durationS}s
                    {usable !== 'standard' && <span className="animate-fade-in text-brass"> · {VAPOR_OFFSETS[usable].label}</span>}
                  </span>
                </span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`shrink-0 text-ink-faint transition-[transform,color] duration-300 ease-(--ease-out) group-hover:text-ink-dim ${
                    expanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => void runProfile(slot)}
                disabled={busy}
                className={`no-drag flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] font-medium disabled:opacity-40 ${
                  running
                    ? 'border-heat/60 bg-heat/15 text-heat shadow-[0_0_14px_-4px_rgb(245_158_11/0.6)]'
                    : 'border-brass/40 text-brass hover:border-brass/60 hover:bg-brass/10'
                }`}
                aria-label={`Heat with ${p.name}`}
              >
                <Flame size={13} strokeWidth={2} className={running ? 'animate-pulse' : undefined} />
                {running ? 'Restart' : 'Heat'}
              </button>
            </div>

            <Reveal open={expanded} id={`profile-${slot}`}>
              <div className="flex flex-col gap-3 px-2 pt-1 pb-3">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] text-ink-dim">Name</span>
                  <input
                    value={p.name}
                    maxLength={16}
                    onChange={(e) => editProfile(slot, { name: e.target.value })}
                    className="no-drag w-full rounded-[7px] border border-hair bg-black/30 px-2 py-1.5 text-[13px] text-ink outline-none focus:border-brass/60"
                  />
                </label>
                <Slider
                  label="Temperature"
                  value={p.tempF}
                  min={LIMITS.tempMinF}
                  max={LIMITS.tempMaxF}
                  step={5}
                  display={deg(p.tempF)}
                  onChange={(v) => editProfile(slot, { tempF: v })}
                />
                <Slider
                  label="Duration"
                  value={p.durationS}
                  min={LIMITS.durationMinS}
                  max={LIMITS.durationMaxS}
                  step={5}
                  display={`${p.durationS}s`}
                  onChange={(v) => editProfile(slot, { durationS: v })}
                />
                <div>
                  <span className="mb-1.5 block text-[11.5px] text-ink-dim">Vapor</span>
                  <div role="radiogroup" aria-label="Vapor level" className="relative grid grid-cols-3 rounded-[8px] border border-hair bg-black/25 p-0.5">
                    <SegmentPill index={LEVELS.indexOf(level)} count={LEVELS.length} className="rounded-[6px] bg-brass/20" />
                    {LEVELS.map((l) => {
                      const locked = l === 'cloud' && !has3dxl;
                      const btn = (
                        <button
                          key={l}
                          type="button"
                          role="radio"
                          aria-checked={level === l}
                          disabled={locked}
                          onClick={() => setVapor(slot, l)}
                          className={`no-drag relative flex w-full items-center justify-center gap-1 rounded-[6px] px-1.5 py-1.5 text-[11px] ${
                            level === l ? 'text-brass' : 'text-ink-dim hover:text-ink'
                          } disabled:text-ink-faint`}
                        >
                          {locked && <Lock size={10} />}
                          {VAPOR_OFFSETS[l].label}
                        </button>
                      );
                      return locked ? (
                        <Tip key={l} content="Seat a 3DXL chamber to use 3DXL Cloud.">
                          <span className="relative flex">{btn}</span>
                        </Tip>
                      ) : (
                        btn
                      );
                    })}
                  </div>
                  <p key={usable} className="mt-1.5 animate-fade-in text-[11px] text-ink-faint">
                    {usable === 'standard' ? 'Heats at the profile settings.' : offsetNote(usable)}
                  </p>
                </div>
              </div>
            </Reveal>
          </li>
        );
      })}
    </ul>
  );
}
