/**
 * Entry point loaded by greyWIRE's index.html as a classic script, before the app's module.
 * Mounts the startup sequence in a shadow root so its styles and the app's never touch.
 */
import { createRoot } from 'react-dom/client';
import fontCss from './fonts.css?inline';
import introCss from './intro.css?inline';
import { install, palette } from './host';
import { guardKeys } from './keys';
import { StartupSequence } from './StartupSequence';
import { useIntro } from './useIntro';

const isActive = (): boolean => useIntro.getState().mode !== null;
install(isActive);

let releaseKeys: (() => void) | null = guardKeys(isActive);

// Font faces must live in the document; shadow roots can't declare them.
const fonts = document.createElement('style');
fonts.dataset.greywireIntro = 'fonts';
fonts.textContent = fontCss;
document.head.appendChild(fonts);

const host = document.createElement('div');
host.id = 'greywire-intro';
host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;';
// On the host so :host-level tokens in the shadow stylesheet can see it.
host.style.setProperty('--gw-accent', palette().accent);
const shadow = host.attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = introCss;
shadow.appendChild(style);
const mount = document.createElement('div');
shadow.appendChild(mount);
document.documentElement.appendChild(host);

const root = createRoot(mount);
function Root() {
  // Remount when the splash switches to the full setup so no splash timers carry over.
  const mode = useIntro((s) => s.mode);
  return mode ? <StartupSequence key={mode} /> : null;
}
root.render(<Root />);

// Tear down once the intro has played.
useIntro.subscribe((s) => {
  if (s.mode !== null) return;
  releaseKeys?.();
  releaseKeys = null;
  window.setTimeout(() => {
    root.unmount();
    host.remove();
  }, 0);
});
