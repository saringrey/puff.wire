/**
 * What the returning welcome says. Pure: host.ts gathers the facts from grey.wire's stores, this
 * turns them into a greeting and up to four readouts, so it can be tested without the app.
 */

export interface WelcomeSession {
  startedAt: number;
  durationS: number;
  name: string;
  targetF: number | null;
}

export interface WelcomeInput {
  now: number;
  /** The user's nickname for the Peak, or the name the Peak reported last time. */
  name: string | null;
  /** When grey.wire was last opened before this launch. */
  lastOpenAt: number | null;
  /** Battery, live when connected (`at` null) or as last seen. */
  battery: { pct: number; charging: boolean | null; at: number | null } | null;
  /** Lifetime dab count, live or as last seen. */
  dabs: number | null;
  cleanedAtDabs: number | null;
  /** Clean reminder interval in dabs; 0 is off. */
  cleanEvery: number;
  /** Session log, newest first. */
  log: WelcomeSession[];
  unit: 'F' | 'C';
}

export interface WelcomeStat {
  id: 'battery' | 'last' | 'week' | 'clean';
  label: string;
  value: string;
  note: string;
  warn?: boolean;
}

export interface Welcome {
  /** "Good evening, Peak Pro." */
  greeting: string;
  /** "Welcome back", "Back already", "Long time no see". */
  tagline: string;
  /** "Fri 06 Nov 23:42", for the header. */
  stamp: string;
  stats: WelcomeStat[];
  /** One plain sentence under the bar: what to do next, or the last session in words. */
  line: string;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Up late';
}

export function taglineFor(now: number, lastOpenAt: number | null): string {
  if (lastOpenAt === null) return 'Welcome back';
  const away = now - lastOpenAt;
  if (away < 15 * MIN) return 'Back already';
  if (away > 7 * DAY) return 'Long time no see';
  return 'Welcome back';
}

/** "just now", "12 min ago", "3 hours ago", "yesterday", "4 days ago". */
export function agoWords(ms: number): string {
  if (ms < MIN) return 'just now';
  if (ms < HOUR) return `${Math.floor(ms / MIN)} min ago`;
  if (ms < DAY) {
    const h = Math.floor(ms / HOUR);
    return `${h} hour${h === 1 ? '' : 's'} ago`;
  }
  const d = Math.floor(ms / DAY);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** The big readout: "NOW", "12M", "3H", "4D". ASCII only, for the pixel face. */
export function agoShort(ms: number): string {
  if (ms < MIN) return 'NOW';
  if (ms < HOUR) return `${Math.floor(ms / MIN)}M`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}H`;
  return `${Math.floor(ms / DAY)}D`;
}

function stampFor(now: number): string {
  const d = new Date(now);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${DAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${hh}:${mm}`;
}

function temp(f: number | null, unit: 'F' | 'C'): string | null {
  if (f === null) return null;
  return `${Math.round(unit === 'F' ? f : ((f - 32) * 5) / 9)}°${unit}`;
}

const pad2 = (n: number): string => String(Math.max(0, n)).padStart(2, '0');

/** Heats stopped within a few seconds are false starts, not sessions worth greeting you with. */
export const MIN_SESSION_S = 10;

export function buildWelcome(input: WelcomeInput): Welcome {
  const { now, unit } = input;
  const log = input.log.filter((r) => r.durationS >= MIN_SESSION_S);
  const name = input.name?.trim() || null;
  const greeting = `${greetingFor(new Date(now).getHours())}${name ? `, ${name}` : ''}.`;
  const stats: WelcomeStat[] = [];

  const b = input.battery;
  if (b) {
    const note = b.at === null ? (b.charging ? 'Charging' : 'Live') : `Seen ${agoWords(now - b.at)}`;
    stats.push({ id: 'battery', label: 'Battery', value: `${Math.round(b.pct)}%`, note, warn: b.pct <= 20 && !b.charging });
  }

  const last = log[0];
  if (last) {
    const t = temp(last.targetF, unit);
    stats.push({ id: 'last', label: 'Last session', value: agoShort(now - last.startedAt), note: t ? `${last.name} · ${t}` : last.name });
    const week = log.filter((r) => now - r.startedAt < 7 * DAY).length;
    stats.push({ id: 'week', label: 'This week', value: pad2(week), note: week === 1 ? 'session' : 'sessions' });
  }

  let due = 0;
  if (input.dabs !== null && input.cleanedAtDabs !== null) {
    const since = input.dabs - input.cleanedAtDabs;
    const isDue = input.cleanEvery > 0 && since >= input.cleanEvery;
    if (isDue) due = since;
    stats.push({ id: 'clean', label: 'Since clean', value: pad2(since), note: isDue ? 'Swab it' : since === 1 ? 'dab' : 'dabs', warn: isDue });
  } else if (input.dabs !== null) {
    stats.push({ id: 'clean', label: 'Lifetime', value: pad2(input.dabs), note: 'dabs' });
  }

  let line: string;
  if (due) {
    line = `${due} dabs since the last clean. Time to swab the chamber.`;
  } else if (last) {
    const t = temp(last.targetF, unit);
    const m = Math.floor(last.durationS / 60);
    const s = String(Math.round(last.durationS % 60)).padStart(2, '0');
    line = `Last session ${agoWords(now - last.startedAt)}: ${last.name}${t ? ` at ${t}` : ''} for ${m}:${s}.`;
  } else if (b) {
    line = 'No sessions logged yet. Heat a profile from the Device tab.';
  } else {
    line = 'Wake your Peak Pro and connect from the top bar.';
  }

  return { greeting, tagline: taglineFor(now, input.lastOpenAt), stamp: stampFor(now), stats, line };
}
