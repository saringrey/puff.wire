/**
 * One shared animation clock for every small canvas in the UI (rig preview,
 * visualisers, playheads). Capped at 30 fps, slowed when the window is in the
 * background and stopped when hidden, so a 120 Hz ProMotion display does not
 * multiply the work by four and nothing renders that nobody can see.
 */

type Fn = (ms: number) => void;

const subs = new Set<Fn>();
let raf = 0;
let last = 0;
let cap = 30;

export function setTickerFps(fps: number): void {
  cap = Math.max(1, fps);
}

function frameMs(): number {
  return 1000 / (document.hasFocus() ? cap : Math.min(cap, 8));
}

function loop(ms: number): void {
  raf = 0;
  if (subs.size === 0 || document.hidden) return;
  if (ms - last >= frameMs() - 2) {
    last = ms;
    for (const fn of subs) fn(ms);
  }
  raf = requestAnimationFrame(loop);
}

function kick(): void {
  if (!raf && subs.size && !document.hidden) raf = requestAnimationFrame(loop);
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', kick);

/** Call `fn` on each tick until the returned function is called. */
export function onTick(fn: Fn): () => void {
  subs.add(fn);
  kick();
  return () => {
    subs.delete(fn);
  };
}
