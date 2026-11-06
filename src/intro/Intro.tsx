/**
 * The startup intro: the 3D click-and-hold shell around your Peak, then the scroll-through setup on
 * first launch, or a short "welcome back" on later launches.
 *
 * It renders into a shadow root so its own Tailwind build (tokens, preflight) and the app's never
 * touch, and it holds every key until it has gone so app shortcuts (Space heats) can't fire behind it.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import introCss from './intro.css?inline';
import { palette, setLeave } from './host';
import { guardKeys } from './keys';
import { StartupSequence } from './StartupSequence';
import { useIntro } from './useIntro';

// Installed when this module loads, before the app registers its own shortcuts, so it runs first.
// A replay from Settings puts it back; it is a capturing listener on window, so it still goes first.
const introOn = (): boolean => useIntro.getState().mode !== null;
let releaseKeys: (() => void) | null = guardKeys(introOn);
useIntro.subscribe((s) => {
  if (s.mode !== null) {
    releaseKeys ??= guardKeys(introOn);
    return;
  }
  releaseKeys?.();
  releaseKeys = null;
});

export function Intro({ onLeave }: { onLeave(): void }) {
  const mode = useIntro((s) => s.mode);
  const [mount, setMount] = useState<HTMLElement | null>(null);

  useEffect(() => setLeave(onLeave), [onLeave]);

  useLayoutEffect(() => {
    if (!mode) return;
    const host = document.createElement('div');
    host.id = 'greywire-intro';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;';
    // On the host so :host-level tokens in the shadow stylesheet can see it.
    host.style.setProperty('--gw-accent', palette().accent);
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = introCss;
    shadow.appendChild(style);
    const inner = document.createElement('div');
    shadow.appendChild(inner);
    document.body.appendChild(host);
    setMount(inner);
    return () => {
      setMount(null);
      host.remove();
    };
  }, [mode !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mount || !mode) return null;
  // Remount when the splash switches to the full setup so no splash timers carry over.
  return createPortal(<StartupSequence key={mode} />, mount);
}
