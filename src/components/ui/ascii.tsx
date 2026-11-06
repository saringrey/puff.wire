/**
 * The terminal side of grey.wire's display face ("Code", a pixel-grid ASCII font): headings that
 * decode into place through random ASCII, and a helper for the few symbols the font lacks.
 * Used by the main UI and by the startup intro (inside its shadow root), so no app stores here.
 */
import { Fragment, useEffect, useState, type ReactNode } from 'react';

/** What a heading cycles through before it settles. All of it is in the Code font. */
const NOISE = '#%&*+=<>/\\|[]{}?!$@01';

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Text that decodes left to right through ASCII noise, like a terminal printing it. It plays on mount,
 * whenever `text` changes, and each time `play` turns true. The font is monospaced, so nothing shifts
 * while it runs. Screen readers get the final text only.
 */
export function Scramble({ text, play = true, duration = 560 }: { text: string; play?: boolean; duration?: number }) {
  const [shown, setShown] = useState(() => (play && !reducedMotion() ? noise(text, 0) : text));

  useEffect(() => {
    if (!play || reducedMotion()) {
      setShown(text);
      return;
    }
    const t0 = performance.now();
    let last = 0;
    let raf = 0;
    const step = (now: number): void => {
      const p = Math.min(1, (now - t0) / duration);
      // Change the noise at ~25 fps: fast enough to read as churn, slow enough to see the glyphs.
      if (now - last > 40 || p === 1) {
        last = now;
        setShown(noise(text, p));
      }
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, play, duration]);

  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{text}</span>
    </>
  );
}

/** `text` with everything after the settled share `p` (0..1) replaced by noise; spaces stay spaces. */
function noise(text: string, p: number): string {
  const settled = Math.floor(p * text.length);
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    out += i < settled || c === ' ' ? c : NOISE[(Math.random() * NOISE.length) | 0];
  }
  return out;
}

/** Symbols the ASCII-only Code font lacks; they fall back to the mono and must not take the tight tracking. */
const FALLBACK = /([°—→])/;

/** Display-face text with its fallback symbols (°, —, →) spaced normally, so "520°F" doesn't collide. */
export function megaText(text: string): ReactNode {
  if (!FALLBACK.test(text)) return text;
  return text.split(FALLBACK).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="gw-glyph">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
