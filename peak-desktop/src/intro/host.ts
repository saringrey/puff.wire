/**
 * What the startup intro needs from grey.wire: settings, permissions, sound preferences and the hand-off
 * to the app shell. The intro started life as a separate bundle bridged in at runtime; now it imports
 * the app's stores directly.
 */
import { audioReactive } from '../lighting/audioReactive';
import { desktop } from '../services/desktop';
import { isBluetoothAvailable } from '../services/puffcoService';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { useSessionPlan } from '../store/useSessionPlan';
import { useSettings } from '../store/useSettings';
import { buildWelcome, type Welcome } from './welcome';

export type PermId = 'bluetooth' | 'alerts' | 'music' | 'album';
export type Choice = 'allow' | 'decline';

const HEX = /^#[0-9a-f]{6}$/i;

/** The app's accent, so the intro matches whatever theme the user picked. */
export function palette(): { accent: string } {
  const accent = useSettings.getState().palette?.accent;
  return { accent: accent && HEX.test(accent) ? accent : '#d8b46a' };
}

/** grey.wire's sound settings: the intro stays silent when the app is muted. */
export function soundPrefs(): { on: boolean; volume: number } {
  const { soundPack, volume } = useSettings.getState();
  return { on: soundPack !== 'off' && volume > 0, volume: Math.min(1, Math.max(0.15, volume)) };
}

/** What each permission is set to right now, for the "Currently" hints. */
export function current(): Partial<Record<PermId, string>> {
  const s = useSettings.getState();
  const out: Partial<Record<PermId, string>> = {};
  out.bluetooth = isBluetoothAvailable() ? 'Currently: Bluetooth is on' : 'Currently: Bluetooth is off';
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') out.alerts = 'Currently: allowed in macOS';
  if (s.musicAllowed) out.music = 'Currently: allowed';
  if (s.albumAllowed) out.album = 'Currently: allowed';
  return out;
}

/** Applies a decision to the real app. `note` replaces the card's message if something goes wrong. */
export function apply(id: PermId, choice: Choice, note: (text: string) => void): void {
  const allow = choice === 'allow';
  const set = useSettings.getState().set;
  switch (id) {
    case 'bluetooth':
      // macOS asks for Bluetooth itself the first time grey.wire connects; nothing to store here.
      if (allow && !isBluetoothAvailable()) note('Bluetooth is off. Turn it on in Control Centre, then connect.');
      break;
    case 'alerts':
      if (allow && typeof Notification !== 'undefined') {
        void Notification.requestPermission()
          .catch(() => 'denied' as NotificationPermission)
          .then((p) => {
            const ok = p === 'granted';
            if (!ok) note('macOS blocked notifications. Allow grey.wire in System Settings → Notifications.');
            set('notify', ok);
          });
      } else {
        set('notify', false);
      }
      break;
    case 'music':
      if (!allow) {
        set('musicAllowed', false);
        return;
      }
      void audioReactive
        .start('system')
        .then(() => {
          audioReactive.stop();
          set('musicAllowed', true);
        })
        .catch(() => {
          set('musicAllowed', false);
          note('macOS said no. Allow grey.wire under Privacy & Security → Screen & System Audio Recording.');
        });
      break;
    case 'album':
      if (!allow) {
        set('albumAllowed', false);
        return;
      }
      void desktop.nowPlaying().finally(() => set('albumAllowed', true));
      break;
  }
}

/**
 * The returning welcome, from what grey.wire remembers: the Peak live if it is already connected
 * (a replay from Settings), otherwise as it was last seen, plus the session log.
 */
export function welcome(lastOpenAt: number | null, now = Date.now()): Welcome {
  const s = useSettings.getState();
  const t = usePuffcoStore.getState().telemetry;
  const seen = s.lastSeen;
  const battery =
    t?.batteryPct != null
      ? { pct: t.batteryPct, charging: t.charging, at: null }
      : seen?.batteryPct != null
        ? { pct: seen.batteryPct, charging: seen.charging, at: seen.at }
        : null;
  return buildWelcome({
    now,
    name: s.nickname || t?.deviceName || seen?.name || null,
    lastOpenAt,
    battery,
    dabs: t?.dabs ?? seen?.dabs ?? null,
    cleanedAtDabs: s.cleanedAtDabs,
    cleanEvery: s.cleanEvery,
    log: useSessionPlan.getState().log,
    unit: s.unit,
  });
}

let onLeave: (() => void) | null = null;
let leaveRequested = false;

/** Before the intro plays again (Settings → Replay): the app waits for the new intro to leave. */
export function resetLeave(): void {
  leaveRequested = false;
}

/** The app shell registers how to reveal itself. */
export function setLeave(fn: () => void): void {
  onLeave = fn;
  if (leaveRequested) fn();
}

/** Reveal the app underneath the fading intro. */
export function leave(): void {
  leaveRequested = true;
  onLeave?.();
}
