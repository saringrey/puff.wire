import { toUnit, type TempUnit } from '../store/usePuffcoStore';

export function formatTemp(f: number | null | undefined, unit: TempUnit): string {
  return f === null || f === undefined ? '—' : Math.round(toUnit(f, unit)).toString();
}

export function formatClock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
