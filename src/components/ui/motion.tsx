/**
 * The startup intro's interaction vocabulary, for the main UI: sliding indicators, easing numbers,
 * the ink pill with a coloured dot (the intro's "Allow" buttons), bracketed text buttons (its
 * "[ Not now ]"), line reveals and the hover tick.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { sfx } from '../../intro/sfx';

export function gwReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Slides one indicator element under whichever child matches `selector`. Placement is synchronous
 * on attribute change, so it starts moving in the same frame as the click.
 */
export function useGwIndicator<L extends HTMLElement = HTMLDivElement>(selector: string): [RefObject<L>, RefObject<HTMLSpanElement>] {
  const listRef = useRef<L>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return;
    let frame = 0;
    const place = (): void => {
      const active = list.querySelector<HTMLElement>(selector);
      if (!active || active.offsetWidth === 0) {
        indicator.removeAttribute('data-ready');
        indicator.style.opacity = '0';
        return;
      }
      indicator.style.setProperty('--gw-x', `${active.offsetLeft}px`);
      indicator.style.setProperty('--gw-y', `${active.offsetTop}px`);
      indicator.style.setProperty('--gw-w', `${active.offsetWidth}px`);
      indicator.style.setProperty('--gw-h', `${active.offsetHeight}px`);
      indicator.style.opacity = '1';
      // First placement (or after being hidden) snaps; later moves animate.
      if (!indicator.hasAttribute('data-ready')) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => requestAnimationFrame(() => indicator.setAttribute('data-ready', '')));
      }
    };
    place();
    const mutations = new MutationObserver(place);
    mutations.observe(list, { subtree: true, attributes: true, attributeFilter: ['data-state', 'aria-checked'] });
    const sizes = new ResizeObserver(place);
    sizes.observe(list);
    void document.fonts?.ready.then(place);
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      sizes.disconnect();
    };
  }, [selector]);
  return [listRef, indicatorRef];
}

/** Eases a number toward its latest value so ~120 ms telemetry steps read as continuous motion. */
export function GwNumber({ value, duration = 420 }: { value: number | null; duration?: number }) {
  const [shown, setShown] = useState(value == null ? null : Math.round(value));
  const state = useRef({ current: value, frame: 0 });
  useEffect(() => {
    const s = state.current;
    cancelAnimationFrame(s.frame);
    if (value == null || s.current == null || gwReducedMotion()) {
      s.current = value;
      setShown(value == null ? null : Math.round(value));
      return;
    }
    const from = s.current;
    const start = performance.now();
    const step = (now: number): void => {
      const p = Math.min(1, (now - start) / duration);
      s.current = from + (value - from) * (1 - Math.pow(1 - p, 3));
      setShown(Math.round(s.current));
      if (p < 1) s.frame = requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(s.frame);
  }, [value, duration]);
  return <>{shown ?? '--'}</>;
}

/** When a state change swaps out the button the user just pressed, keep keyboard focus in the group. */
export function useGwFocusKeeper(ref: RefObject<HTMLElement>, key: unknown): void {
  // Read during render, before commit removes the old buttons.
  const before = !!ref.current && ref.current.contains(document.activeElement);
  useLayoutEffect(() => {
    if (!before || !ref.current || ref.current.contains(document.activeElement)) return;
    ref.current.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Ticks while a session runs so elapsed time advances once a second, not only when telemetry lands. */
export function useGwNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function GwSpinner() {
  return <span className="gw-spinner" aria-hidden="true" />;
}

/** The intro's hover tick, at grey.wire's own volume (silent when sounds are off). */
export const tick = (): void => sfx.uiTick();

interface CtaProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> {
  /** The dot's colour: the profile colour, or the accent. */
  color?: string | null;
  icon?: ReactNode;
  busy?: boolean;
}

/** The intro's ink pill: a coloured dot in a well on the left, mono caps. The one main action on a screen. */
export function CtaButton({ color, icon, busy, className = '', children, style, ...rest }: CtaProps) {
  return (
    <button
      type="button"
      onMouseEnter={tick}
      aria-busy={busy || undefined}
      {...rest}
      className={`no-drag gw-cta ${className}`}
      style={{ ...style, '--cta-color': color ?? 'var(--color-accent)' } as CSSProperties}
    >
      <span className="gw-cta-well" aria-hidden="true">
        {busy ? <GwSpinner /> : (icon ?? <span className="gw-cta-dot" />)}
      </span>
      {children}
    </button>
  );
}

/** The intro's bracketed text button: "[ Not now ]". For the quieter second action. */
export function BracketButton({ className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" onMouseEnter={tick} {...rest} className={`no-drag gw-bracket ${className}`}>
      <span aria-hidden="true">[</span>
      {children}
      <span aria-hidden="true">]</span>
    </button>
  );
}

/** Lines that rise out of a mask, as the intro's headings do. Remount (change `key`) to replay. */
export function RevealLines({ lines, className = '', lineClassName = '', delay = 0 }: { lines: ReactNode[]; className?: string; lineClassName?: string; delay?: number }) {
  return (
    <span className={`block ${className}`}>
      {lines.map((line, i) => (
        <span key={i} className="gw-reveal">
          <span className={lineClassName} style={{ '--gw-delay': `${delay + i * 70}ms` } as CSSProperties}>
            {line}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Segmented control with a sliding thumb and arrow-key roving focus (radio group pattern). */
export function GwSegmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: ReactNode; disabled?: boolean }>;
  onChange(v: T): void;
}) {
  const [listRef, thumbRef] = useGwIndicator<HTMLDivElement>('[role="radio"][aria-checked="true"]');
  const enabled = options.filter((o) => !o.disabled);
  const onKeyDown = (e: KeyboardEvent): void => {
    const i = enabled.findIndex((o) => o.value === value);
    const next = ({ ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: enabled.length - 1 } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const option = enabled[(next + enabled.length) % enabled.length]!;
    onChange(option.value);
    listRef.current?.querySelector<HTMLElement>(`[data-value="${option.value}"]`)?.focus();
  };
  return (
    <div ref={listRef} role="radiogroup" aria-label={label} className="no-drag gw-segmented" onKeyDown={onKeyDown}>
      <span ref={thumbRef} className="gw-segmented-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          data-value={o.value}
          aria-checked={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          disabled={o.disabled}
          onMouseEnter={tick}
          onClick={() => onChange(o.value)}
          className="gw-segmented-option"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
