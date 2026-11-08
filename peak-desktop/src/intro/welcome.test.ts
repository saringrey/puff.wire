import { describe, expect, it } from 'vitest';
import { agoShort, agoWords, buildWelcome, greetingFor, taglineFor, type WelcomeInput } from './welcome';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// Friday 6 November 2026, 21:30 local time.
const NOW = new Date(2026, 10, 6, 21, 30).getTime();

const base: WelcomeInput = {
  now: NOW,
  name: null,
  lastOpenAt: null,
  battery: null,
  dabs: null,
  cleanedAtDabs: null,
  cleanEvery: 40,
  log: [],
  unit: 'F',
};

describe('welcome', () => {
  it('greets by the time of day', () => {
    expect(greetingFor(7)).toBe('Good morning');
    expect(greetingFor(13)).toBe('Good afternoon');
    expect(greetingFor(19)).toBe('Good evening');
    expect(greetingFor(23)).toBe('Up late');
    expect(greetingFor(3)).toBe('Up late');
  });

  it('notices how long you were away', () => {
    expect(taglineFor(NOW, null)).toBe('Welcome back');
    expect(taglineFor(NOW, NOW - 5 * MIN)).toBe('Back already');
    expect(taglineFor(NOW, NOW - 2 * DAY)).toBe('Welcome back');
    expect(taglineFor(NOW, NOW - 9 * DAY)).toBe('Long time no see');
  });

  it('says how long ago in words and in the pixel face', () => {
    expect(agoWords(20_000)).toBe('just now');
    expect(agoWords(12 * MIN)).toBe('12 min ago');
    expect(agoWords(HOUR)).toBe('1 hour ago');
    expect(agoWords(30 * HOUR)).toBe('yesterday');
    expect(agoWords(4 * DAY)).toBe('4 days ago');
    expect(agoShort(20_000)).toBe('NOW');
    expect(agoShort(3 * HOUR + 5 * MIN)).toBe('3H');
  });

  it('with nothing remembered, greets and points at connecting', () => {
    const w = buildWelcome(base);
    expect(w.greeting).toBe('Good evening.');
    expect(w.stats).toEqual([]);
    expect(w.line).toMatch(/connect/i);
    expect(w.stamp).toBe('Fri 06 Nov 21:30');
  });

  it('uses the Peak, the log and the clean count', () => {
    const w = buildWelcome({
      ...base,
      name: 'Peak Pro 00808',
      battery: { pct: 78, charging: false, at: NOW - 2 * HOUR },
      dabs: 512,
      cleanedAtDabs: 500,
      log: [
        { startedAt: NOW - 2 * HOUR, durationS: 48, name: 'Flavor', targetF: 520 },
        { startedAt: NOW - 3 * DAY, durationS: 60, name: 'Clouds', targetF: 560 },
        { startedAt: NOW - 10 * DAY, durationS: 60, name: 'Clouds', targetF: 560 },
      ],
    });
    expect(w.greeting).toBe('Good evening, Peak Pro 00808.');
    expect(w.stats.map((s) => [s.id, s.value, s.note])).toEqual([
      ['battery', '78%', 'Seen 2 hours ago'],
      ['last', '2H', 'Flavor · 520°F'],
      ['week', '02', 'sessions'],
      ['clean', '12', 'dabs'],
    ]);
    expect(w.line).toBe('Last session 2 hours ago: Flavor at 520°F for 0:48.');
  });

  it('flags a due clean and a low battery', () => {
    const w = buildWelcome({ ...base, battery: { pct: 12, charging: false, at: null }, dabs: 545, cleanedAtDabs: 500, unit: 'C' });
    expect(w.stats.find((s) => s.id === 'battery')).toMatchObject({ note: 'Live', warn: true });
    expect(w.stats.find((s) => s.id === 'clean')).toMatchObject({ value: '45', note: 'Swab it', warn: true });
    expect(w.line).toBe('45 dabs since the last clean. Time to swab the chamber.');
  });

  it('skips false starts (heats stopped within seconds)', () => {
    const w = buildWelcome({
      ...base,
      log: [
        { startedAt: NOW - 10 * MIN, durationS: 1, name: 'High Flavor', targetF: 490 },
        { startedAt: NOW - 5 * HOUR, durationS: 55, name: 'Clouds', targetF: 560 },
      ],
    });
    expect(w.stats.find((s) => s.id === 'last')).toMatchObject({ value: '5H', note: 'Clouds · 560°F' });
    expect(w.stats.find((s) => s.id === 'week')).toMatchObject({ value: '01', note: 'session' });
  });

  it('falls back to lifetime dabs before the first clean', () => {
    const w = buildWelcome({ ...base, dabs: 7 });
    expect(w.stats).toEqual([{ id: 'clean', label: 'Lifetime', value: '07', note: 'dabs' }]);
  });
});
