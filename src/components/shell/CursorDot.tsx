import { useEffect, useRef } from 'react';
import { useIntro } from '../../intro/useIntro';
import { gwReducedMotion } from '../ui/motion';

const GROW = 'button:not(:disabled), [role="tab"], [role="switch"], [role="radio"], a[href], select, summary, [data-cursor="grow"]';

/**
 * The startup intro's cursor, carried into the app: a small dot that trails the pointer and opens
 * into a ring over anything you can press. It only animates while the pointer moves.
 */
export function CursorDot() {
  const introOn = useIntro((s) => s.mode !== null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || introOn || gwReducedMotion() || !matchMedia('(pointer: fine)').matches) return;
    let x = 0;
    let y = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    let seen = false;
    const step = (): void => {
      cx += (x - cx) * 0.24;
      cy += (y - cy) * 0.24;
      if (Math.abs(x - cx) < 0.2 && Math.abs(y - cy) < 0.2) {
        cx = x;
        cy = y;
        raf = 0;
      } else {
        raf = requestAnimationFrame(step);
      }
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    };
    const move = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      if (!seen) {
        cx = x;
        cy = y;
        seen = true;
      }
      el.setAttribute('data-on', '');
      el.toggleAttribute('data-grow', !!(e.target as Element | null)?.closest?.(GROW));
      if (!raf) raf = requestAnimationFrame(step);
    };
    const hide = (): void => el.removeAttribute('data-on');
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('blur', hide);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', hide);
      window.removeEventListener('blur', hide);
      hide();
    };
  }, [introOn]);

  return (
    <div ref={ref} className="gw-cursor" aria-hidden="true">
      <span />
    </div>
  );
}
