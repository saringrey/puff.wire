/**
 * The terminal side of grey.wire's display face ("Code", a pixel-grid ASCII font): headings that
 * decode into place through random ASCII, and the per-letter spacing the font needs.
 * Used by the main UI and by the startup intro (inside its shadow root), so no app stores here.
 */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

/** What a heading cycles through before it settles. All of it is in the Code font. */
const NOISE = '#%&*+=<>/\\|[]{}?!$@01';

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/*
 * Code puts every glyph at the left of the same 12-cell slot (16 cells = 1em), however wide it is
 * drawn, so plain tracking leaves a hole after a narrow letter ("DEVI CE"). The font ships
 * unmodified (CC BY-ND), so the spacing is set here instead: each glyph advances by its own ink
 * width plus one cell. Ink widths in cells, measured from Code.ttf; anything not listed is 7, the
 * width the default tracking (--mega-track, -0.25em) is set for.
 */
const INK: Record<number, string> = {
  2: '|‘’',
  3: "'.:;[]`",
  4: '!,IÍ',
  5: '()zÌ',
  6: '"$%+<=>?AHKSTUVXYcefijlnosvy{}±ÀÁÙÚÜÝèéìíòó÷“”',
  8: '*_~¤§',
  10: 'Æ',
  11: '…',
};
const CELLS = new Map<string, number>();
for (const [cells, chars] of Object.entries(INK)) for (const c of chars) CELLS.set(c, Number(cells));

/** Symbols the font lacks; they fall back to the mono at its own spacing. */
const FALLBACK = new Set(['°', '—', '→']);
const DEFAULT = 7;
/** A word space: four cells, after the cell the previous letter already leaves. */
const SPACE = 4;

/** Ink width of `c` in cells. Digits keep one width so changing numbers don't shift. */
const inkCells = (c: string): number => (c >= '0' && c <= '9' ? DEFAULT : (CELLS.get(c) ?? DEFAULT));

/** The letter-spacing that gives `c` its own advance; null for the default tracking. */
function spacingFor(c: string): string | null {
  if (FALLBACK.has(c)) return '0';
  if (c === ' ') return `${SPACE / 16 - 0.75}em`;
  const cells = inkCells(c);
  return cells === DEFAULT ? null : `${(cells + 1) / 16 - 0.75}em`;
}

/**
 * `shown` laid out with the spacing of `final`, position by position, so a heading that is still
 * decoding takes exactly the room its final text will. Runs of equal spacing share one span.
 */
function spaced(shown: string, final: string): ReactNode[] {
  const out: ReactNode[] = [];
  let run = '';
  let runSpacing: string | null = null;
  const flush = (): void => {
    if (!run) return;
    out.push(
      runSpacing === null ? (
        <Fragment key={out.length}>{run}</Fragment>
      ) : (
        <span key={out.length} className={runSpacing === '0' ? 'gw-glyph' : undefined} style={{ letterSpacing: runSpacing }}>
          {run}
        </span>
      ),
    );
    run = '';
  };
  for (let i = 0; i < final.length; i++) {
    const s = spacingFor(final[i]!);
    if (s !== runSpacing) {
      flush();
      runSpacing = s;
    }
    run += shown[i] ?? final[i];
  }
  flush();
  return out;
}

/** Display-face text with each glyph spaced to its own width (and °, —, → at the mono's). */
export function megaText(text: string): ReactNode {
  return spaced(text, text);
}

/** Whether the element renders through `text-transform: uppercase`, since spacing follows the drawn letter. */
function useUppercase(ref: RefObject<HTMLElement | null>): boolean {
  const [upper, setUpper] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && typeof getComputedStyle === 'function') setUpper(getComputedStyle(el).textTransform === 'uppercase');
  }, [ref]);
  return upper;
}

/** Static display-face text, spaced per glyph. Use it for anything set in `font-mega`. */
export function Mega({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const t = useUppercase(ref) ? text.toUpperCase() : text;
  return <span ref={ref}>{megaText(t)}</span>;
}

/**
 * Text that decodes left to right through ASCII noise, like a terminal printing it. It plays on mount,
 * whenever `text` changes, and each time `play` turns true. Every position keeps the width of its final
 * letter, so nothing shifts while it runs. Screen readers get the final text only.
 */
export function Scramble({ text, play = true, duration = 560 }: { text: string; play?: boolean; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const final = useUppercase(ref) ? text.toUpperCase() : text;
  const [shown, setShown] = useState(() => (play && !reducedMotion() ? noise(final, 0) : final));

  useEffect(() => {
    if (!play || reducedMotion()) {
      setShown(final);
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
        setShown(noise(final, p));
      }
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [final, play, duration]);

  return (
    <>
      <span ref={ref} aria-hidden="true">
        {spaced(shown.length === final.length ? shown : final, final)}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}

/** Noise glyphs by ink width, so each one fits the slot of the letter it stands in for. */
const NOISE_BY_WIDTH = new Map<number, string>();
for (let w = 2; w <= 12; w++) NOISE_BY_WIDTH.set(w, [...NOISE].filter((c) => inkCells(c) <= w).join(''));

/**
 * `text` with everything after the settled share `p` (0..1) replaced by noise no wider than the
 * letter it replaces. Spaces and the fallback symbols stay as they are.
 */
export function noise(text: string, p: number): string {
  const settled = Math.floor(p * text.length);
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (i < settled || c === ' ' || FALLBACK.has(c)) {
      out += c;
      continue;
    }
    const pool = NOISE_BY_WIDTH.get(Math.min(12, inkCells(c))) || '|';
    out += pool[(Math.random() * pool.length) | 0];
  }
  return out;
}
