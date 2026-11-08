import { create } from 'zustand';
import { drawPixelRig } from '../lib/pixelRig';
import { useLighting, useLightRuntime } from '../store/useLighting';
import { toUnit, usePuffcoStore } from '../store/usePuffcoStore';
import { useSessionPlan } from '../store/useSessionPlan';
import { resolveColorway, useSettings } from '../store/useSettings';
import { desktop } from './desktop';
import { sessionEvents, type SessionEvent } from './events';

/**
 * Keeps the macOS surfaces in step with the app: menu bar item, global hotkeys,
 * live Dock icon, the LAN Watch bridge, and idle desk-art mode.
 */

const STATUS: Record<string, string> = {
  DISCONNECTED: '○ Not connected',
  SCANNING: '◌ Searching',
  CONNECTING: '◌ Connecting',
  CONNECTED: '● Standing by',
  HEATING: '▲ Heating',
  READY: '◆ At temperature',
};

/** Watch cues: what each event asks the wrist to do. */
const WATCH_CUES: Partial<Record<SessionEvent, string>> = {
  TEMP_REACHED: 'tap',
  TEN_SECOND_WARNING: 'double-tap',
  SESSION_COMPLETE: 'glide',
  SWAB_READY: 'tap',
};

function heatFavourite(): void {
  const s = usePuffcoStore.getState();
  const t = s.telemetry;
  if (!t) return;
  void s.runProfile(useSessionPlan.getState().favoriteSlot ?? t.activeSlot);
}

export function startDesktopSync(): () => void {
  const cleanups: Array<() => void> = [];

  // ------------------------------------------------ menu bar (1 Hz)
  const trayTick = setInterval(() => {
    const st = useSettings.getState();
    if (!desktop.available) return;
    if (!st.menuBar) return desktop.setTray(null);
    const p = usePuffcoStore.getState();
    const t = p.telemetry;
    const temp = t?.tempF != null ? `${Math.round(toUnit(t.tempF, st.unit))}°${st.unit}` : '--';
    desktop.setTray({
      title: t ? `${temp} ${t.batteryPct ?? '--'}%` : '',
      status: `${STATUS[p.connection]}${t ? `  ${st.nickname}` : ''}`,
      profiles: t ? t.profiles.map((x) => ({ slot: x.slot, name: x.name, active: x.slot === t.activeSlot })) : [],
      canStop: !!p.session,
    });
  }, 1000);
  cleanups.push(() => clearInterval(trayTick));

  cleanups.push(
    desktop.onTrayAction((a) => {
      const s = usePuffcoStore.getState();
      if (a.type === 'profile') void s.runProfile(a.slot);
      else if (a.type === 'stop') void s.stopSession();
    }),
  );

  // ------------------------------------------------ global hotkeys
  let hotkeysOn: boolean | null = null;
  const syncHotkeys = () => {
    const on = useSettings.getState().hotkeys;
    if (on === hotkeysOn) return;
    hotkeysOn = on;
    void desktop.setHotkeys(on);
  };
  syncHotkeys();
  cleanups.push(useSettings.subscribe(syncHotkeys));
  cleanups.push(
    desktop.onHotkey((a) => {
      const s = usePuffcoStore.getState();
      if (a === 'heat') heatFavourite();
      else if (a === 'boost') void s.boost();
      else void s.warmSwab();
    }),
  );

  // ------------------------------------------------ Dock icon (≤4 Hz, only on change)
  const iconCanvas = document.createElement('canvas');
  let lastIcon = '';
  const dockTick = setInterval(() => {
    const st = useSettings.getState();
    if (!desktop.isMac) return;
    if (!st.dockIcon) {
      if (lastIcon) desktop.setDockIcon(null);
      lastIcon = '';
      return;
    }
    const z = useLightRuntime.getState().zones;
    const key = `${st.dockFinish}|${Object.values(z).map((c) => c.map((v) => v >> 4).join(',')).join('|')}`;
    if (key === lastIcon) return;
    lastIcon = key;
    const t = usePuffcoStore.getState().telemetry;
    drawPixelRig(iconCanvas, 256, resolveColorway(st.dockFinish, t?.model, t?.deviceName, st.lastColorway), z);
    desktop.setDockIcon(iconCanvas.toDataURL('image/png'));
  }, 1000); // the Dock redraws the whole icon on every change; once a second is plenty
  cleanups.push(() => clearInterval(dockTick));

  // ------------------------------------------------ Watch bridge
  let bridgePort: number | null = null;
  const syncBridge = () => {
    const st = useSettings.getState();
    const want = st.watchBridge ? st.watchPort : null;
    if (want === bridgePort) return;
    bridgePort = want;
    void desktop.watchBridge(want).then((r) => useBridgeStatus.setState(r, true));
  };
  syncBridge();
  cleanups.push(useSettings.subscribe(syncBridge));
  cleanups.push(
    sessionEvents.on((e) => {
      const cue = WATCH_CUES[e];
      if (bridgePort !== null && cue) desktop.watchSend({ type: 'haptic', pattern: cue, event: e, at: Date.now() });
    }),
  );
  const watchTick = setInterval(() => {
    if (bridgePort === null) return;
    const p = usePuffcoStore.getState();
    const t = p.telemetry;
    desktop.watchSend({ type: 'telemetry', state: p.connection, tempF: t?.tempF ?? null, targetF: t?.targetF ?? null, remainingS: t?.timeRemainingS ?? null, battery: t?.batteryPct ?? null });
  }, 1000);
  cleanups.push(() => clearInterval(watchTick));

  // ------------------------------------------------ idle desk-art mode
  let lastInput = Date.now();
  const onInput = () => {
    lastInput = Date.now();
    if (useLightRuntime.getState().ambient) useLightRuntime.getState().set({ ambient: false });
  };
  for (const ev of ['mousemove', 'keydown', 'mousedown', 'wheel']) window.addEventListener(ev, onInput, { passive: true });
  cleanups.push(() => ['mousemove', 'keydown', 'mousedown', 'wheel'].forEach((ev) => window.removeEventListener(ev, onInput)));
  const idleTick = setInterval(() => {
    const st = useSettings.getState();
    const busy = !!usePuffcoStore.getState().session || useLighting.getState().source === 'audio';
    const idle = st.ambientArt && !busy && Date.now() - lastInput > st.ambientAfterMin * 60_000;
    if (idle !== useLightRuntime.getState().ambient) useLightRuntime.getState().set({ ambient: idle });
  }, 5000);
  cleanups.push(() => clearInterval(idleTick));

  return () => cleanups.forEach((c) => c());
}

/** Last known Watch bridge status, for Settings. */
export const useBridgeStatus = create<{ running: boolean; addresses: string[]; clients: number; error?: string }>(() => ({
  running: false,
  addresses: [],
  clients: 0,
}));
