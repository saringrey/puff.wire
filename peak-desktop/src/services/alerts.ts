import { toUnit, usePuffcoStore } from '../store/usePuffcoStore';
import { useSettings } from '../store/useSettings';

let audio: AudioContext | null = null;

/** A soft two-note chime (E5 → B5) with quick attack and long decay. */
export function playChime(): void {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume();
    const t0 = ctx.currentTime;
    [659.25, 987.77].forEach((freq, i) => {
      const start = t0 + i * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.2);
    });
  } catch {
    // No audio output available.
  }
}

/** Asks for notification permission. Resolves to whether notifications can be shown. */
export async function enableNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

/** Fires the chosen alerts when a session goes from preheat to at-temperature. Returns an unsubscribe. */
export function startReadyAlerts(): () => void {
  return usePuffcoStore.subscribe((s, prev) => {
    if (prev.telemetry?.phase !== 'PREHEAT' || s.telemetry?.phase !== 'ACTIVE') return;
    const { chime, notify } = useSettings.getState();
    if (chime) playChime();
    if (notify && !document.hasFocus() && 'Notification' in window && Notification.permission === 'granted') {
      const t = s.telemetry;
      const profile = t.profiles[t.activeSlot];
      const temp = t.targetF === null ? '' : ` at ${Math.round(toUnit(t.targetF, s.unit))}°${s.unit}`;
      new Notification('Your Peak Pro is ready', { body: `${profile?.name ?? 'Session'}${temp}`, silent: chime });
    }
  });
}
