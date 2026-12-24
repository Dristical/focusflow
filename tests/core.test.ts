import { describe, expect, test } from 'vitest';
import { advance, apply, commandSchema, initialState, makeBackup, readBackup, type Command, type Context } from '../src/core/commands';
import { dayKey, formatClock, recentDays, timeToMinute } from '../src/core/dates';
import { currentOccurrence, nextOccurrence } from '../src/core/schedule';
import type { Schedule, State } from '../src/core/schema';
import { activeSites, buildRules, normalizeSite } from '../src/core/sites';
import { goalStreak, statsByDay, tasksForToday } from '../src/core/stats';
import { parseStored } from '../src/core/storage';
import { accrue, pruneUsage, topSites, trackableHost } from '../src/core/usage';

const MIN = 60_000;
/** Thursday 24 December 2026, 10:00 local time. */
const T0 = new Date(2026, 11, 24, 10).getTime();
let n = 0;
const newId = () => `id${++n}`;
const at = (now: number): Context => ({ now, newId });

function run(state: State, command: Command, now = T0): State {
  return apply(advance(state, at(now)).state, commandSchema.parse(command), at(now));
}
const fresh = () => initialState(newId);

describe('sites', () => {
  test.each([
    ['youtube.com', 'youtube.com'], ['  HTTPS://www.YouTube.com/watch?v=1 ', 'youtube.com'], ['news.bbc.co.uk:8080/x', 'news.bbc.co.uk'],
    ['münchen.de', 'xn--mnchen-3ya.de'], ['example.com.', 'example.com'],
  ])('reads %s', (input, host) => expect(normalizeSite(input)).toBe(host));
  test.each(['', 'localhost', 'two words.com', 'javascript:alert(1)', 'chrome://settings', 'ftp://a.com', 'http://'])('refuses %j', (input) => expect(normalizeSite(input)).toBeNull());

  test('uses block rules without access and the friendly page with it', () => {
    const rules = buildRules(['a.com', 'b.com', 'c.com'], (s) => s === 'b.com');
    expect(rules.map((r) => [r.id, r.action.type, r.condition.requestDomains])).toEqual([[1, 'block', ['a.com', 'c.com']], [2, 'redirect', ['b.com']]]);
    expect(buildRules([], () => true)).toEqual([]);
  });
  test('list modes decide what is blocked', () => {
    const lists = [{ id: '1', name: 'f', sites: ['f.com', 'x.com'], mode: 'focus' as const }, { id: '2', name: 'a', sites: ['a.com', 'x.com'], mode: 'always' as const }, { id: '3', name: 'o', sites: ['o.com'], mode: 'off' as const }];
    expect(activeSites(lists, false)).toEqual(['a.com', 'x.com']);
    expect(activeSites(lists, true)).toEqual(['a.com', 'f.com', 'x.com']);
  });
});

describe('timer', () => {
  test('a finished session is recorded at the time it ended, not when it was noticed', () => {
    const s = run(fresh(), { type: 'timer.start', minutes: 25, label: 'Essay' });
    const later = advance(s, at(T0 + 3 * 60 * MIN)).state;
    expect(later.history).toEqual([expect.objectContaining({ startedAt: T0, endedAt: T0 + 25 * MIN, focusedMs: 25 * MIN, completed: true, label: 'Essay' })]);
    expect(later.timer).toMatchObject({ phase: 'shortBreak', status: 'idle' });
  });
  test('breaks start on their own when the end was noticed right away', () => {
    const s = run(fresh(), { type: 'timer.start', minutes: 25 });
    expect(advance(s, at(T0 + 25 * MIN + 500)).state.timer).toMatchObject({ phase: 'shortBreak', status: 'running', endsAt: T0 + 30 * MIN });
  });
  test('fully automatic mode does not invent sessions overnight', () => {
    let s = run(fresh(), { type: 'settings.update', patch: { autoStartFocus: true } });
    s = run(s, { type: 'timer.start' });
    expect(advance(s, at(T0 + 12 * 60 * MIN)).state.history).toHaveLength(1);
  });
  test('time spent paused is not counted as focus', () => {
    let s = run(fresh(), { type: 'timer.start', minutes: 30 });
    s = run(s, { type: 'timer.pause' }, T0 + 10 * MIN);
    s = run(s, { type: 'timer.start' }, T0 + 60 * MIN);
    s = run(s, { type: 'timer.stop' }, T0 + 65 * MIN);
    expect(s.history[0]).toMatchObject({ focusedMs: 15 * MIN, completed: false });
  });
  test('stopping within a minute leaves no history', () => {
    const s = run(fresh(), { type: 'timer.start' });
    expect(run(s, { type: 'timer.stop' }, T0 + 30_000).history).toEqual([]);
  });
  test('the fourth session earns a long break, then the cycle restarts', () => {
    let s = run(fresh(), { type: 'settings.update', patch: { autoStartBreaks: false } });
    let now = T0;
    const phases: string[] = [];
    for (let i = 0; i < 4; i++) {
      s = run(s, { type: 'timer.start' }, now);
      now += 25 * MIN;
      s = advance(s, at(now)).state;
      phases.push(s.timer.phase);
      s = run(s, { type: 'timer.skip' }, now);
    }
    expect(phases).toEqual(['shortBreak', 'shortBreak', 'shortBreak', 'longBreak']);
    expect(s.timer.completedInCycle).toBe(0);
  });
  test('changing the length does not touch a session under way', () => {
    const s = run(run(fresh(), { type: 'timer.start' }), { type: 'settings.update', patch: { focusMinutes: 60 } }, T0 + MIN);
    expect(s.timer.endsAt).toBe(T0 + 25 * MIN);
    expect(s.settings.focusMinutes).toBe(60);
  });
  test('one setting can change without resetting the others', () => {
    let s = run(fresh(), { type: 'settings.update', patch: { focusMinutes: 40 } });
    s = run(s, { type: 'settings.update', patch: { theme: 'dark' } });
    expect(s.settings).toMatchObject({ focusMinutes: 40, theme: 'dark' });
  });
});

describe('schedules', () => {
  const base: Schedule = { id: 's', name: 'Homework', days: [4], startMinute: 11 * 60, durationMinutes: 60, enabled: true, lastHandled: null };
  test('starts on time, once', () => {
    const s = { ...fresh(), schedules: [base] };
    expect(advance(s, at(T0)).state.timer.status).toBe('idle');
    const started = advance(s, at(T0 + 60 * MIN)).state;
    expect(started.timer).toMatchObject({ status: 'running', phase: 'focus', endsAt: T0 + 120 * MIN, label: 'Homework' });
    const stopped = run(started, { type: 'timer.stop' }, T0 + 70 * MIN);
    expect(advance(stopped, at(T0 + 71 * MIN)).state.timer.status).toBe('idle');
  });
  test('starting late uses the time that is left', () => {
    expect(advance({ ...fresh(), schedules: [base] }, at(T0 + 100 * MIN)).state.timer.durationMs).toBe(20 * MIN);
  });
  test('never interrupts a session already running', () => {
    const s = run({ ...fresh(), schedules: [base] }, { type: 'timer.start', minutes: 90, label: 'Mine' });
    expect(advance(s, at(T0 + 61 * MIN)).state.timer.label).toBe('Mine');
  });
  test('covers midnight and finds the next week', () => {
    const late = { ...base, startMinute: 23 * 60 + 30 };
    expect(currentOccurrence(late, new Date(2026, 11, 25, 0, 10).getTime())?.day).toBe('2026-12-24');
    expect(nextOccurrence(base, T0 + 120 * MIN)?.day).toBe('2026-12-31');
    expect(nextOccurrence({ ...base, enabled: false }, T0)).toBeNull();
  });
  test('saving during its own slot does not start it', () => {
    const { id: _i, lastHandled: _l, ...schedule } = { ...base, startMinute: 9 * 60 + 45 };
    expect(advance(run(fresh(), { type: 'schedule.save', schedule }), at(T0 + MIN)).state.timer.status).toBe('idle');
  });
});

describe('lists, tasks and stats', () => {
  test('several websites can be pasted at once, and mistakes are named', () => {
    const s = fresh();
    const listId = s.blocklists[0]!.id;
    expect(run(s, { type: 'site.add', listId, input: 'b.com, https://a.com/x\nb.com' }).blocklists[0]!.sites).toEqual(['a.com', 'b.com']);
    expect(() => run(s, { type: 'site.add', listId, input: 'a.com nope' })).toThrow('"nope" is not a website');
    expect(() => run(s, { type: 'site.add', listId: 'gone', input: 'a.com' })).toThrow('no longer exists');
  });
  test('unfinished tasks carry over and finished ones do not', () => {
    let s = run(fresh(), { type: 'task.add', title: ' Read ' });
    s = run(s, { type: 'task.add', title: 'Write' });
    s = run(s, { type: 'task.toggle', id: s.tasks[0]!.id });
    expect(tasksForToday(s.tasks, '2026-12-24').map((t) => t.title)).toEqual(['Write', 'Read']);
    expect(tasksForToday(s.tasks, '2026-12-25').map((t) => t.title)).toEqual(['Write']);
  });
  test('streaks survive a day that is not over yet', () => {
    const { settings } = fresh();
    const day = (focusMs: number) => ({ day: '', focusMs, sessions: 0, tasksDone: 0 });
    expect(goalStreak([day(0), day(120 * MIN), day(130 * MIN), day(5 * MIN)], settings)).toBe(2);
    expect(goalStreak([day(120 * MIN), day(0), day(120 * MIN)], settings)).toBe(1);
  });
  test('stats land on the day the session started', () => {
    const history = [{ id: 'a', startedAt: T0, endedAt: T0 + 25 * MIN, plannedMs: 25 * MIN, focusedMs: 25 * MIN, completed: true, label: '' }];
    expect(statsByDay(history, [], recentDays(T0, 2))).toEqual([{ day: '2026-12-23', focusMs: 0, sessions: 0, tasksDone: 0 }, { day: '2026-12-24', focusMs: 25 * MIN, sessions: 1, tasksDone: 0 }]);
  });
});

describe('usage', () => {
  test('counts by host, and caps time across a sleep', () => {
    let u = accrue({}, { host: 'a.com', since: T0 }, T0 + 30_000);
    u = accrue(u, { host: 'a.com', since: T0 + MIN }, T0 + 5 * 60 * MIN);
    expect(u['2026-12-24']).toEqual({ 'a.com': 120 });
    expect(topSites(u, ['2026-12-24'])).toEqual([{ host: 'a.com', seconds: 120 }]);
    expect(accrue(u, null, T0)).toBe(u);
  });
  test('keeps 90 days and only web pages', () => {
    expect(Object.keys(pruneUsage({ '2026-01-01': {}, '2026-12-24': {} }, T0))).toEqual(['2026-12-24']);
    expect(trackableHost('https://www.a.com/private?q=1')).toBe('a.com');
    expect(trackableHost('chrome://history')).toBeNull();
    expect(trackableHost(undefined)).toBeNull();
  });
});

describe('storage and backups', () => {
  test('a damaged slice is reported and the rest is kept', () => {
    const s = run(fresh(), { type: 'task.add', title: 'Keep me' });
    const r = parseStored({ ...s, settings: { focusMinutes: 'x' } }, newId);
    expect(r.damaged).toEqual(['settings']);
    expect(r.state.tasks[0]!.title).toBe('Keep me');
    expect(r.state.settings.focusMinutes).toBe(25);
  });
  test('a backup survives a round trip and permissions are not carried over', () => {
    let s = run(fresh(), { type: 'task.add', title: 'Task' });
    s = run(s, { type: 'settings.update', patch: { trackUsage: true, focusMinutes: 45 } });
    const back = readBackup(JSON.parse(JSON.stringify(makeBackup(s, T0))));
    expect(back.tasks).toEqual(s.tasks);
    expect(back.settings).toMatchObject({ focusMinutes: 45, trackUsage: false });
  });
  test('bad backups are refused', () => {
    for (const bad of [null, {}, { app: 'other' }, { ...makeBackup(fresh(), T0), version: 2 }]) expect(() => readBackup(bad)).toThrow('not a FocusFlow backup');
  });
  test('commands are validated', () => {
    for (const bad of [{ type: 'nope' }, { type: 'timer.start', minutes: 0 }, { type: 'task.add', title: '  ' }, { type: 'settings.update', patch: { focusMinutes: 2.5 } }]) expect(commandSchema.safeParse(bad).success).toBe(false);
  });
});

test('date helpers', () => {
  expect(formatClock(61_001)).toBe('01:02');
  expect(timeToMinute('16:30')).toBe(990);
  expect(timeToMinute('25:00')).toBeNull();
  // A 25-hour day must not repeat or skip a date, whichever time zone this runs in.
  const days = recentDays(new Date(2026, 10, 3, 0, 30).getTime(), 40);
  expect(new Set(days).size).toBe(40);
  expect(dayKey(T0)).toBe('2026-12-24');
});
