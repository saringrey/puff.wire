import { useEffect, useRef } from 'react';
import { useIntro } from '../../intro/useIntro';
import { gwReducedMotion } from '../ui/motion';

const GROW =
  'button:not(:disabled), [role="tab"], [role="switch"], [role="radio"], [role="checkbox"], [role="slider"], [role="option"], [role="menuitem"], a[href], select, summary, [data-cursor="grow"]';
/** Where you type: the dot becomes a bar so you can see where the caret will land. */
const TEXT = 'textarea, [contenteditable="true"], input:not([type="range"], [type="checkbox"], [type="radio"], [type="color"], [type="button"], [type="submit"], [type="file"])';

/**
 * grey.wire's own pointer, replacing the system one everywhere in the window: a small dot that
 * trails the pointer and opens into a solid disc over anything you can press. It is drawn with
 * `mix-blend-mode: difference` in pure white, so it shows the negative of whatever is under it.
 *
 * It sits in the top layer (a manual popover) so it stays above the firmware dialog too, and the
 * system cursor is hidden through the `gw-own-cursor` class on <html>, set only once this runs, so a
 * failure never leaves the window without a pointer. The intro draws its own (same look) while it is up.
 */
export function CursorDot() {
  const introOn = useIntro((s) => s.mode !== null);
  const ref = useRef<HTMLDivElement>(null);

  // Hide the system pointer for the whole document (the intro hides it inside its shadow root).
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return;
    const root = document.documentElement;
    root.classList.add('gw-own-cursor');
    return () => root.classList.remove('gw-own-cursor');
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || introOn || !matchMedia('(pointer: fine)').matches) return;
    // Reduced motion: no trail, the dot sits exactly on the pointer.
    const k = gwReducedMotion() ? 1 : 0.24;
    const topLayer = typeof el.showPopover === 'function';
    if (topLayer) {
      el.setAttribute('popover', 'manual');
      el.showPopover();
    }
    let x = 0;
    let y = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    let seen = false;
    let modal: Element | null = null;
    const step = (): void => {
      cx += (x - cx) * k;
      cy += (y - cy) * k;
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
      // A modal dialog opened after us sits above us in the top layer: step back on top of it.
      const open = document.querySelector('dialog:modal');
      if (open !== modal) {
        modal = open;
        if (open && topLayer && el.matches(':popover-open')) {
          el.hidePopover();
          el.showPopover();
        }
      }
      const target = e.target as Element | null;
      const text = !!target?.closest?.(TEXT);
      el.setAttribute('data-on', '');
      el.toggleAttribute('data-text', text);
      el.toggleAttribute('data-grow', !text && !!target?.closest?.(GROW));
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
      if (topLayer && el.matches(':popover-open')) el.hidePopover();
    };
  }, [introOn]);

  return (
    <div ref={ref} className="gw-cursor" aria-hidden="true">
      <span />
    </div>
  );
}
