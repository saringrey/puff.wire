/** Schemes safe to hand to the OS browser. Everything else is dropped. */
const EXTERNAL_SCHEMES = new Set(['https:', 'mailto:']);

/** True for links the app may open outside the window (never file:, javascript: or data:). */
export function isSafeExternalUrl(value: string): boolean {
  try {
    return EXTERNAL_SCHEMES.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * Navigation may only stay on the app document: the dev server origin, or the packaged
 * file:// index.html. Anything else is an unexpected navigation and is prevented.
 */
export function isAllowedAppNavigation(target: string, appUrl: string): boolean {
  try {
    const t = new URL(target);
    const a = new URL(appUrl);
    if (t.protocol !== a.protocol) return false;
    if (a.protocol === 'file:') {
      // file://other-host/path is a UNC share on Windows, not our packaged document.
      const localHost = (host: string) => host === '' || host.toLowerCase() === 'localhost';
      return localHost(t.host) && localHost(a.host) && t.pathname === a.pathname;
    }
    return t.origin === a.origin;
  } catch {
    return false;
  }
}
