import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { SegmentPill } from './motion';
import { Tip } from './Tip';

/** Glass panel with the same small-caps heading as the main screen's panels. */
export function Panel({
  title,
  icon: Icon,
  children,
  className = '',
  delayMs = 0,
}: {
  title: string;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  return (
    <section
      className={`glass flex max-h-full min-h-0 animate-fade-up flex-col ${className}`}
      style={{ animationDelay: `${delayMs}ms` }}
      aria-label={title}
    >
      <h2 className="flex items-center gap-2 px-4 pt-3 pb-2 font-display text-[11px] font-medium tracking-[0.14em] text-ink-dim uppercase">
        {Icon && <Icon size={12} strokeWidth={2} className="text-brass/80" />}
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
    </section>
  );
}

/** Small rounded icon tile that leads each setting. */
export function IconTile({ icon: Icon, active = false }: { icon: LucideIcon; active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border transition-colors duration-300 ${
        active ? 'border-brass/35 bg-brass/10 text-brass' : 'border-hair bg-white/[0.03] text-ink-dim'
      }`}
    >
      <Icon size={15} strokeWidth={1.75} />
    </span>
  );
}

/**
 * One setting: icon, a short label, and its control. `stacked` puts the control on its own line
 * underneath, for controls that need the full column width.
 */
export function SettingRow({
  icon,
  label,
  hint,
  active,
  stacked = false,
  children,
}: {
  icon: LucideIcon;
  label: string;
  hint?: ReactNode;
  active?: boolean;
  stacked?: boolean;
  children: ReactNode;
}) {
  const head = (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <IconTile icon={icon} active={active} />
      <div className="min-w-0">
        <div className="text-[13px] leading-tight text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-[11px] leading-snug text-ink-faint">{hint}</div>}
      </div>
    </div>
  );
  return (
    <div className="border-b border-hair py-3 first:pt-1 last:border-b-0">
      {stacked ? (
        <>
          {head}
          <div className="mt-2.5">{children}</div>
        </>
      ) : (
        <div className="flex items-center gap-3">
          {head}
          <div className="shrink-0">{children}</div>
        </div>
      )}
    </div>
  );
}

/** On/off switch with a springy knob. */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`no-drag relative h-[22px] w-[38px] rounded-full border disabled:opacity-40 ${
        checked ? 'border-brass/60 bg-brass/70 shadow-[0_0_14px_-3px_rgb(216_180_106/0.55)]' : 'border-hair-strong bg-white/[0.07] hover:bg-white/[0.11]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-[2px] left-[2px] h-4 w-4 rounded-full shadow-[0_1px_3px_rgb(0_0_0/0.5)] transition-[transform,background-color] duration-300 ease-(--ease-spring) ${
          checked ? 'translate-x-4 bg-void' : 'translate-x-0 bg-ink/80'
        }`}
      />
    </button>
  );
}

export interface Option<T extends string | number> {
  value: T;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  /** Tooltip, e.g. why an option is disabled. */
  tip?: string;
}

/** Equal-width segmented control with a sliding selection. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  numeric = false,
  className = '',
}: {
  label: string;
  value: T;
  options: Array<Option<T>>;
  onChange: (v: T) => void;
  numeric?: boolean;
  className?: string;
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`no-drag relative grid rounded-[8px] border border-hair bg-black/25 p-0.5 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <SegmentPill index={index} count={options.length} className="rounded-[6px] bg-brass/20" />
      {options.map(({ value: v, label: l, icon: Icon, disabled, tip }) => {
        const on = v === value;
        const btn = (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(v)}
            className={`relative flex w-full items-center justify-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[12px] whitespace-nowrap disabled:text-ink-faint ${
              numeric ? 'num' : ''
            } ${on ? 'text-brass' : 'text-ink-dim enabled:hover:text-ink'}`}
          >
            {Icon && <Icon size={13} strokeWidth={1.75} />}
            {l}
          </button>
        );
        return tip ? (
          <Tip key={String(v)} content={tip}>
            <span className="relative flex">{btn}</span>
          </Tip>
        ) : (
          btn
        );
      })}
    </div>
  );
}

/** Large selectable tiles with a visual preview, for choices that are easier seen than read. */
export function ChoiceCards<T extends string>({
  label,
  value,
  onChange,
  options,
  columns,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; preview: ReactNode; disabled?: boolean; badge?: ReactNode }>;
  columns: number;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`group no-drag relative flex flex-col overflow-hidden rounded-[10px] border text-left disabled:opacity-45 ${
              on
                ? 'border-brass/55 bg-brass/[0.07] shadow-[0_0_0_3px_rgb(216_180_106/0.08)]'
                : 'border-hair bg-white/[0.02] enabled:hover:-translate-y-px enabled:hover:border-hair-strong enabled:hover:bg-white/[0.04]'
            }`}
          >
            <span className="relative block overflow-hidden border-b border-hair">{o.preview}</span>
            <span className="flex items-center justify-between gap-1 px-2.5 py-1.5">
              <span className={`text-[12px] transition-colors duration-200 ${on ? 'text-brass' : 'text-ink-dim group-enabled:group-hover:text-ink'}`}>
                {o.label}
              </span>
              {o.badge}
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full bg-brass transition-[transform,opacity] duration-300 ease-(--ease-spring) ${
                  on ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                }`}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}
