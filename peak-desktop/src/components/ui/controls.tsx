import { Children, isValidElement, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Mega, Scramble } from './ascii';
import { LiquidMetalButton } from './liquid-metal-button';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-accent text-[#120d04] font-semibold shadow-[0_0_32px_-6px_var(--color-accent)] hover:brightness-110 disabled:shadow-none',
  secondary: 'btn-metal',
  ghost: 'text-ink-dim hover:text-ink hover:bg-white/[0.05]',
  danger: 'border border-ember/50 text-ember hover:bg-ember/10',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
}

/** Plain text of a label, for the accessible name of the shader button. */
function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : ''))
    .join('');
}

/** Primary actions are liquid metal (WebGL shader); the rest share its chrome look in CSS. */
export function Button({ variant = 'secondary', size = 'md', icon, className = '', children, ...rest }: ButtonProps) {
  if (variant === 'primary') {
    return (
      <LiquidMetalButton
        label={children}
        icon={icon}
        size={size}
        disabled={rest.disabled}
        title={rest.title}
        className={className}
        aria-label={rest['aria-label'] ?? textOf(children)}
        onClick={rest.onClick ? () => rest.onClick!({} as never) : undefined}
      />
    );
  }
  const sz = size === 'lg' ? 'h-12 px-6 text-[14.5px]' : size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-10 px-4.5 text-[13.5px]';
  return (
    <button
      type="button"
      {...rest}
      className={`no-drag inline-flex items-center justify-center gap-2 rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${sz} ${VARIANT[variant]} ${className}`}
    >
      {icon}
      {children}
    </button>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`gw-press no-drag relative h-6 w-10 shrink-0 rounded-full transition-[background-color,transform] duration-300 ${checked ? 'bg-accent' : 'bg-white/12'}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${checked ? 'translate-x-4' : ''}`} />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode; disabled?: boolean }>;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="radiogroup" aria-label={label} className="no-drag inline-flex flex-wrap gap-1 rounded-full border border-line bg-black/55 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`gw-chrome flex items-center gap-1.5 rounded-full disabled:opacity-35 ${size === 'sm' ? 'px-3 py-1 text-[12px]' : 'px-4 py-1.5 text-[13px]'} ${
            value === o.value ? 'bg-white/[0.09] text-ink' : 'text-ink-dim hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A page section: title and one-line explanation on the left, content on the right. */
export function Section({ title, description, children, aside }: { title: string; description?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="grid grid-cols-[260px_minmax(0,1fr)] gap-10 border-t border-line py-9">
      <div>
        <h2 className="font-mega text-[26px] leading-[0.95] text-ink uppercase">
          <Scramble text={title} />
        </h2>
        {description && <p className="mt-2 text-[12.5px] leading-relaxed text-ink-dim">{description}</p>}
        {aside}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** One settings row: label and hint left, control right. */
export function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="gw-row flex min-h-[44px] items-center justify-between gap-4 border-b border-line py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[13px] text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] leading-snug text-ink-dim">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Stat({ label, value, sub, tone = 'text-ink' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="gw-label">{label}</div>
      <div className={`num mt-1.5 font-mega text-[26px] leading-none ${tone}`}>{typeof value === 'string' ? <Mega text={value} /> : value}</div>
      {sub && <div className="mt-1 text-[12px] text-ink-dim">{sub}</div>}
    </div>
  );
}

export const inputClass =
  'no-drag rounded-[10px] border border-line bg-black/60 px-3 py-2 text-[13px] text-ink outline-none placeholder:text-ink-faint focus:border-accent/60';

/** A titled block inside a column. Lighter than Section: no side title, no big padding. */
export function Group({ title, action, children, className = '' }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        {/* Section titles in the pixel face, decoding in like the screen titles. */}
        <h2 className="font-mega text-[15px] leading-none text-ink-dim uppercase">{typeof title === 'string' ? <Scramble text={title} /> : title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A full-height column in a tab, separated from its neighbour by a hairline. Its blocks rise in turn (gw-col). */
export function Column({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`gw-col flex min-h-0 min-w-0 flex-col gap-5 ${className}`}>{children}</div>;
}
