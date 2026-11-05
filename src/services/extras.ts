import { create } from 'zustand';
import { setTickerFps } from '../lib/ticker';
import { useLighting, type LightSource } from '../store/useLighting';
import { usePuffcoStore } from '../store/usePuffcoStore';
import { useSessionPlan } from '../store/useSessionPlan';
import { useSettings } from '../store/useSettings';
import { desktop } from './desktop';
import { sessionEvents, type SessionEvent } from './events';

/**
 * Background behaviours that are not tied to one screen: power saver,
 * system notifications, per-profile lighting scenes and the clean reminder.
 */

/** Whether power saver is in effect right now. */
export const usePowerSaver = create<{ onBattery: boolean; active: boolean }>(() => ({ onBattery: false, active: false }));

const NOTIFY: Partial<Record<SessionEvent, (name: string) => string>> = {
  TEMP_REACHED: (n) => `${n} is at temperature.`,
  SESSION_COMPLETE: (n) => `${n} finished.`,
  SWAB_READY: () => 'Chamber is warm. Ready to swab.',
};

function notify(title: string, body: string): void {
  if (!useSettings.getState().notify || document.hasFocus()) return;
  try {
    const n = new Notification(title, { body, silent: true });
    n.onclick = () => desktop.focusWindow();
  } catch {
    // Notifications unavailable; the in-app sound and toast still fire.
  }
}

export function startExtras(): () => void {
  const cleanups: Array<() => void> = [];

  // ------------------------------------------------ power saver
  const applyPower = () => {
    const mode = useSettings.getState().powerSaver;
    const { onBattery } = usePowerSaver.getState();
    const active = mode === 'always' || (mode === 'battery' && onBattery);
    if (active !== usePowerSaver.getState().active) usePowerSaver.setState({ active });
    setTickerFps(active ? 15 : 30);
  };
  void desktop.onBattery().then((b) => {
    usePowerSaver.setState({ onBattery: b });
    applyPower();
  });
  cleanups.push(
    desktop.onPowerChange((b) => {
      usePowerSaver.setState({ onBattery: b });
      applyPower();
    }),
  );
  cleanups.push(useSettings.subscribe(applyPower));
  applyPower();

  // ------------------------------------------------ notifications
  cleanups.push(
    sessionEvents.on((e) => {
      const msg = NOTIFY[e];
      const s = usePuffcoStore.getState().session;
      if (msg) notify(useSettings.getState().nickname || 'Peak Pro', msg(s?.name ?? 'Your session'));
    }),
  );

  // ------------------------------------------------ profile lighting scenes
  let saved: { source: LightSource; presetId: string } | null = null;
  let sceneFor: number | null = null;
  cleanups.push(
    usePuffcoStore.subscribe((st) => {
      const live = st.session && st.session.kind !== 'swab' ? st.session.slot : null;
      if (live === sceneFor) return;
      const L = useLighting.getState();
      if (live !== null) {
        const scene = useSessionPlan.getState().profileScenes[live];
        if (scene) {
          if (!saved) saved = { source: L.source, presetId: L.presetId };
          L.set('presetId', scene);
          L.set('source', 'preset');
        }
      } else if (saved) {
        L.set('source', saved.source);
        L.set('presetId', saved.presetId);
        saved = null;
      }
      sceneFor = live;
    }),
  );

  // ------------------------------------------------ chamber clean reminder
  let reminded = false;
  cleanups.push(
    usePuffcoStore.subscribe((st) => {
      const dabs = st.telemetry?.dabs;
      if (dabs == null) return;
      const set = useSettings.getState();
      if (set.cleanedAtDabs === null || set.cleanedAtDabs > dabs) {
        set.set('cleanedAtDabs', dabs); // first device seen, or a different device
        return;
      }
      const due = set.cleanEvery > 0 && dabs - set.cleanedAtDabs >= set.cleanEvery;
      if (due && !reminded) {
        reminded = true;
        const text = `${dabs - set.cleanedAtDabs} dabs since the last clean. Time to swab the chamber.`;
        usePuffcoStore.setState({ notice: text });
        notify('Clean your chamber', text);
      }
      if (!due) reminded = false;
    }),
  );

  return () => cleanups.forEach((c) => c());
}

/** Session log as CSV, for a spreadsheet. */
export function downloadLogCsv(): void {
  const rows = useSessionPlan.getState().log;
  const head = ['started', 'name', 'duration_s', 'target_f', 'peak_f', 'avg_at_temp_f', 'boosts', 'draws', 'avg_draw', 'stability_pct', 'battery_used_pct', 'completed'];
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) =>
    [
      new Date(r.startedAt).toISOString(),
      r.name,
      r.durationS,
      r.targetF,
      r.peakF && Math.round(r.peakF),
      r.avgAtTempF && Math.round(r.avgAtTempF),
      r.boosts,
      r.draws,
      r.avgDraw && Math.round(r.avgDraw),
      r.stability && Math.round(r.stability),
      r.batteryUsed ?? '',
      r.completed,
    ]
      .map(cell)
      .join(','),
  );
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `peak-sessions-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** How many sessions the current charge is good for, from recent sessions' battery use. */
export function sessionsLeft(batteryPct: number | null): number | null {
  if (batteryPct === null) return null;
  const used = useSessionPlan
    .getState()
    .log.map((r) => r.batteryUsed)
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .slice(0, 10);
  if (used.length < 2) return null;
  const avg = used.reduce((a, b) => a + b, 0) / used.length;
  return Math.floor(batteryPct / avg);
}
