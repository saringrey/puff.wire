/**
 * Keyboard routing. The intro installs one capturing listener on window before the app's script runs,
 * hands keys to the intro, then stops them so app shortcuts (Space heats the device) never fire
 * while the intro is on screen.
 */
type Handler = (e: KeyboardEvent) => void;
const handlers = { down: new Set<Handler>(), up: new Set<Handler>() };

export function onIntroKey(down: Handler, up: Handler): () => void {
  handlers.down.add(down);
  handlers.up.add(up);
  return () => {
    handlers.down.delete(down);
    handlers.up.delete(up);
  };
}

export function guardKeys(isActive: () => boolean): () => void {
  const route = (set: Set<Handler>) => (e: KeyboardEvent) => {
    if (!isActive()) return;
    set.forEach((h) => h(e));
    e.stopImmediatePropagation();
  };
  const down = route(handlers.down);
  const up = route(handlers.up);
  window.addEventListener('keydown', down, true);
  window.addEventListener('keyup', up, true);
  return () => {
    window.removeEventListener('keydown', down, true);
    window.removeEventListener('keyup', up, true);
  };
}
