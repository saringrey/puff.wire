/**
 * Chapters: one topic on screen at a time, moved through like the setup's steps. Scroll, the
 * rail on the left, Page Up/Down or the arrow keys on the rail move between them; each one's giant
 * outlined word slides behind, its title decodes in and its lines rise out of a mask. Used by
 * Lighting Studio and Settings so they read like the rest of grey.wire.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type WheelEvent } from 'react';
import { Mega, Scramble } from './ascii';
import { tick } from './motion';

export interface Chapter {
  id: string;
  /** Short mono caps label for the rail. */
  rail: string;
  /** The giant outlined word behind the chapter. */
  word: string;
  /** Bracketed line above the title. */
  eyebrow: string;
  /** One to three title lines in the pixel face. */
  title: string[];
  hint?: ReactNode;
  body: ReactNode;
  /** Shown next to the eyebrow, e.g. "On your Peak now". */
  status?: ReactNode;
  /** A dot on the rail: this chapter is the live one. */
  live?: boolean;
}

/** True when `target` (or a parent up to `root`) can still scroll in the wheel's direction. */
function canScroll(target: EventTarget | null, dy: number, root: HTMLElement): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== root) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      if (dy < 0 && el.scrollTop > 0) return true;
    }
    el = el.parentElement;
  }
  return false;
}

function ChapterView({ chapter, index, count, entering }: { chapter: Chapter; index: number; count: number; entering: boolean }) {
  const n = chapter.title.length;
  return (
    <>
      <p className="chapter-eyebrow ch-line" style={{ '--i': 0 } as CSSProperties}>
        <span>
          [{String(index + 1).padStart(2, '0')}/{String(count).padStart(2, '0')}] — {chapter.eyebrow}
        </span>
        {chapter.status}
      </p>
      <h2 className="chapter-title">
        {chapter.title.map((line, i) => (
          <span key={line} className="ch-mask">
            <span className={`ch-line block ${i === n - 1 ? 'gw-caret' : ''}`} style={{ '--i': i + 1 } as CSSProperties}>
              <Scramble text={line} play={entering} />
            </span>
          </span>
        ))}
      </h2>
      {chapter.hint && (
        <p className="chapter-hint ch-line" style={{ '--i': n + 1 } as CSSProperties}>
          {chapter.hint}
        </p>
      )}
      <div className="chapter-body ch-line" style={{ '--i': n + 2 } as CSSProperties}>
        {chapter.body}
      </div>
    </>
  );
}

export function Chapters({
  label,
  chapters,
  value,
  onChange,
  aside,
  className = '',
}: {
  label: string;
  chapters: Chapter[];
  value: string;
  onChange(id: string): void;
  /** Stays put on the right while the chapters change (the rig, in Lighting Studio). */
  aside?: ReactNode;
  className?: string;
}) {
  const at = Math.max(0, chapters.findIndex((c) => c.id === value));
  const [leaving, setLeaving] = useState<{ index: number; dir: 1 | -1 } | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const prev = useRef(at);
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const gesture = useRef({ acc: 0, last: 0, stepped: false });

  // Keep the outgoing chapter for its exit, and note which way we travelled.
  useEffect(() => {
    if (prev.current === at) return;
    const d = at > prev.current ? 1 : -1;
    setDir(d);
    setLeaving({ index: prev.current, dir: d });
    prev.current = at;
    const id = window.setTimeout(() => setLeaving(null), 460);
    return () => window.clearTimeout(id);
  }, [at]);

  const go = (i: number): void => {
    const next = Math.max(0, Math.min(chapters.length - 1, i));
    if (next === at) return;
    tick();
    onChange(chapters[next]!.id);
  };

  // One step per wheel gesture (trackpad inertia included), unless something inside still scrolls.
  const onWheel = (e: WheelEvent): void => {
    const root = rootRef.current;
    if (!root || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    if (canScroll(e.target, e.deltaY, root)) return;
    const g = gesture.current;
    if (e.timeStamp - g.last > 220) {
      g.acc = 0;
      g.stepped = false;
    }
    g.last = e.timeStamp;
    if (g.stepped) return;
    g.acc += e.deltaY;
    if (Math.abs(g.acc) > 36) {
      g.stepped = true;
      go(at + Math.sign(g.acc));
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const onRail = railRef.current?.contains(e.target as Node);
    const step = e.key === 'PageDown' || (onRail && (e.key === 'ArrowDown' || e.key === 'ArrowRight')) ? 1 : e.key === 'PageUp' || (onRail && (e.key === 'ArrowUp' || e.key === 'ArrowLeft')) ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    go(at + step);
    if (onRail) requestAnimationFrame(() => railRef.current?.querySelector<HTMLButtonElement>('[aria-current="step"]')?.focus());
  };

  const current = chapters[at]!;
  const frac = chapters.length > 1 ? at / (chapters.length - 1) : 0;

  return (
    <div ref={rootRef} className={`chapters ${aside ? 'chapters-with-aside' : ''} ${className}`} onWheel={onWheel} onKeyDown={onKeyDown}>
      <div className="chapter-words" aria-hidden="true">
        {chapters.map((c, i) => (
          <span
            key={c.id}
            className="gw-word text-outline-soft font-mega"
            style={{ fontSize: `min(19vw, ${150 / c.word.length}vw)`, transform: `translate3d(${(i - at) * 22}vw, -50%, 0)`, opacity: i === at ? 1 : 0 }}
          >
            <Mega text={c.word} />
          </span>
        ))}
      </div>

      <nav ref={railRef} className="chapter-rail" aria-label={label}>
        {chapters.map((c, i) => (
          <div key={c.id} className="chapter-rail-item">
            {i > 0 && (
              <span aria-hidden="true" className="chapter-rail-plus">
                +
              </span>
            )}
            <button
              type="button"
              aria-current={i === at ? 'step' : undefined}
              tabIndex={i === at ? 0 : -1}
              onMouseEnter={tick}
              onClick={() => go(i)}
              className="no-drag"
            >
              {c.rail}
              {c.live && <i aria-label="live" />}
            </button>
          </div>
        ))}
      </nav>

      <div className="chapter-stage">
        {leaving && leaving.index !== at && chapters[leaving.index] && (
          <section key={`out-${chapters[leaving.index]!.id}`} className="chapter chapter-leave" data-dir={leaving.dir} aria-hidden="true" {...{ inert: '' }}>
            <ChapterView chapter={chapters[leaving.index]!} index={leaving.index} count={chapters.length} entering={false} />
          </section>
        )}
        <section key={current.id} className="chapter chapter-enter" data-dir={dir} aria-label={current.eyebrow}>
          <ChapterView chapter={current} index={at} count={chapters.length} entering />
        </section>
      </div>

      {aside && <div className="chapter-aside">{aside}</div>}

      <div className="chapter-progress" aria-hidden="true">
        <div className="chapter-progress-ticks">
          {Array.from({ length: 33 }, (_, k) => (
            <span key={k} style={{ width: k % 8 === 0 ? 12 : 7, opacity: k % 8 === 0 ? 0.9 : 0.4 }} />
          ))}
        </div>
        <span className="chapter-progress-marker" style={{ top: `${frac * 100}%` }}>
          {String(Math.round(frac * 100)).padStart(2, '0')}
        </span>
      </div>
    </div>
  );
}
