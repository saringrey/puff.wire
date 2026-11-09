import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Eases a number toward its latest value (ease-out cubic) so readings glide between telemetry
 * updates instead of jumping. Snaps immediately with reduced motion or from/to null.
 */
export function useTweened(target: number | null, ms = 320): number | null {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (target === null || from === null || document.documentElement.dataset.motion === 'reduced') {
      current.current = target;
      setValue(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number): void => {
      const k = Math.min(1, (now - t0) / ms);
      const v = from + (target - from) * (1 - (1 - k) ** 3);
      current.current = v;
      setValue(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

/**
 * Animated expand/collapse. Content stays mounted so it can animate out; while closed it is
 * `inert`, so it can't be focused or read by assistive tech.
 */
export function Reveal({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.toggleAttribute('inert', !open);
  }, [open]);
  return (
    <div ref={ref} id={id} className="reveal" data-open={open}>
      <div>{children}</div>
    </div>
  );
}

/**
 * Sliding highlight behind the selected option of an equal-width segmented control.
 * The parent must be `relative` with 2px padding (`p-0.5`) and no gap between segments.
 */
export function SegmentPill({ index, count, className }: { index: number; count: number; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`segment-pill ${className}`}
      style={{
        width: `calc((100% - 4px) / ${count})`,
        transform: `translateX(${Math.max(0, index) * 100}%)`,
        opacity: index < 0 ? 0 : 1,
      }}
    />
  );
}
