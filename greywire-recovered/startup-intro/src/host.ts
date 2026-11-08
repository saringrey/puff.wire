/**
 * Bridge between the startup intro (its own React root, in a shadow DOM) and the puff.wire renderer.
 *
 * The recovered renderer's welcome component (`U5`) is replaced at build time by a stub that calls
 * `window.greywireIntro.attach(api)` with the app's real stores and helpers. Anything the intro asks
 * for before the app has mounted is queued until then.
 */

type Store<T> = { getState(): T };

export interface GreywireApi {
  /** Persisted settings store (`peak.settings`). */
  settings: Store<{ set(key: string, value: unknown): void; [key: string]: unknown }>;
  /** Live device store. */
  device: Store<{ connection: string; [key: string]: unknown }>;
  /** System audio analyser used by music sync. */
  music: { start(source: string): Promise<void>; stop(): void };
  /** Preload bridge (window.desktop wrapper). */
  bridge: { nowPlaying(): Promise<unknown> };
  bluetoothAvailable: boolean;
  /** Reveals the app shell (the original welcome's onLeave). */
  leave(): void;
}

export type PermId = 'bluetooth' | 'alerts' | 'music' | 'album';
export type Choice = 'allow' | 'decline';

let api: GreywireApi | null = null;
const queue: Array<(a: GreywireApi) => void> = [];
let leaveRequested = false;

function withApi(fn: (a: GreywireApi) => void): void {
  if (api) fn(api);
  else queue.push(fn);
}

/** Persisted puff.wire settings, read synchronously before the app mounts. */
function storedSettings(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem('peak.settings');
    const parsed = raw ? (JSON.parse(raw) as { state?: Record<string, unknown> }) : null;
    return parsed?.state ?? {};
  } catch {
    return {};
  }
}

const HEX = /^#[0-9a-f]{6}$/i;

/** The app's palette, so the intro matches whatever theme the user picked. */
export function palette(): { accent: string } {
  const s = storedSettings();
  const accent = (s.palette as { accent?: string } | undefined)?.accent;
  return { accent: accent && HEX.test(accent) ? accent : '#d8b46a' };
}

/** puff.wire's sound settings: the intro stays silent when the app is muted. */
export function soundPrefs(): { on: boolean; volume: number } {
  const s = storedSettings();
  const volume = typeof s.volume === 'number' ? s.volume : 0.6;
  return { on: s.soundPack !== 'off' && volume > 0, volume: Math.min(1, Math.max(0.15, volume)) };
}

/** What each permission is set to right now, for the "Currently" hints. */
export function current(): Partial<Record<PermId, string>> {
  const s = storedSettings();
  const out: Partial<Record<PermId, string>> = {};
  if (s.mockMode === true) out.bluetooth = 'Currently: simulator';
  else if (s.mockMode === false) out.bluetooth = 'Currently: Bluetooth';
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') out.alerts = 'Currently: allowed in macOS';
  if (s.musicAllowed === true) out.music = 'Currently: allowed';
  if (s.albumAllowed === true) out.album = 'Currently: allowed';
  return out;
}

/** Applies a decision to the real app. `note` replaces the card's message if something goes wrong. */
export function apply(id: PermId, choice: Choice, note: (text: string) => void): void {
  const allow = choice === 'allow';
  switch (id) {
    case 'bluetooth':
      withApi((a) => {
        if (allow && !a.bluetoothAvailable) note('Bluetooth is off. Turn it on in Control Centre; the simulator stays available.');
        a.settings.getState().set('mockMode', !allow);
      });
      break;
    case 'alerts':
      if (allow && typeof Notification !== 'undefined') {
        void Notification.requestPermission()
          .catch(() => 'denied' as NotificationPermission)
          .then((p) => {
            const ok = p === 'granted';
            if (!ok) note('macOS blocked notifications. Allow puff.wire in System Settings → Notifications.');
            withApi((a) => a.settings.getState().set('notify', ok));
          });
      } else {
        withApi((a) => a.settings.getState().set('notify', false));
      }
      break;
    case 'music':
      withApi((a) => {
        if (!allow) {
          a.settings.getState().set('musicAllowed', false);
          return;
        }
        void a.music
          .start('system')
          .then(() => {
            a.music.stop();
            a.settings.getState().set('musicAllowed', true);
          })
          .catch(() => {
            a.settings.getState().set('musicAllowed', false);
            note('macOS said no. Allow puff.wire under Privacy & Security → Screen & System Audio Recording.');
          });
      });
      break;
    case 'album':
      withApi((a) => {
        if (!allow) {
          a.settings.getState().set('albumAllowed', false);
          return;
        }
        void a.bridge.nowPlaying().finally(() => a.settings.getState().set('albumAllowed', true));
      });
      break;
  }
}

/** Reveal the app underneath the fading intro. */
export function leave(): void {
  leaveRequested = true;
  withApi((a) => a.leave());
}

declare global {
  interface Window {
    greywireIntro?: { attach(a: GreywireApi): void; active: boolean };
  }
}

export function install(isActive: () => boolean): void {
  window.greywireIntro = {
    get active() {
      return isActive();
    },
    attach(a) {
      const first = !api;
      api = a;
      if (!first) return;
      queue.splice(0).forEach((fn) => fn(a));
      // The intro was already gone (or failed) by the time the app mounted.
      if (!isActive() && !leaveRequested) a.leave();
    },
  };
}
