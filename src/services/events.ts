/** Session events that drive sounds, Watch cues and notifications. */
export type SessionEvent =
  | 'HEATING_START'
  | 'TEMP_REACHED'
  | 'BOOST_APPLIED'
  | 'DRAW_DETECTED'
  | 'TEN_SECOND_WARNING'
  | 'SESSION_COMPLETE'
  | 'SWAB_READY';

export const SESSION_EVENTS: SessionEvent[] = [
  'HEATING_START',
  'TEMP_REACHED',
  'BOOST_APPLIED',
  'DRAW_DETECTED',
  'TEN_SECOND_WARNING',
  'SESSION_COMPLETE',
  'SWAB_READY',
];

export const EVENT_LABEL: Record<SessionEvent, string> = {
  HEATING_START: 'Heating starts',
  TEMP_REACHED: 'Temperature reached',
  BOOST_APPLIED: 'Boost applied',
  DRAW_DETECTED: 'Draw detected',
  TEN_SECOND_WARNING: '10 seconds left',
  SESSION_COMPLETE: 'Session complete',
  SWAB_READY: 'Ready to swab',
};

type Listener = (e: SessionEvent) => void;
const listeners = new Set<Listener>();

export const sessionEvents = {
  on(fn: Listener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(e: SessionEvent): void {
    for (const fn of listeners) fn(e);
  },
};
