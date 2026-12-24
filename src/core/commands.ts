import { z } from 'zod';
import { dayKey } from './dates';
import {
  blocklistSchema, minutesSchema, scheduleSchema, settingsSchema, stateSchema, taskSchema, UserError, type Blocklist, type State,
} from './schema';
import { currentOccurrence } from './schedule';
import { normalizeSite } from './sites';
import { advanceTimer, idleTimer, nextPhase, pauseTimer, sessionFrom, startFocus, startTimer, type PhaseEnd } from './timer';

/** Every change to stored state is one of these commands. */
const id = z.string().min(1).max(64);
// `.partial()` keeps defaults, which would reset untouched settings, so each default is unwrapped first.
const s = settingsSchema.shape;
const settingsPatch = z.object({
  focusMinutes: s.focusMinutes.unwrap(),
  shortBreakMinutes: s.shortBreakMinutes.unwrap(),
  longBreakMinutes: s.longBreakMinutes.unwrap(),
  sessionsBeforeLongBreak: s.sessionsBeforeLongBreak.unwrap(),
  autoStartBreaks: s.autoStartBreaks.unwrap(),
  autoStartFocus: s.autoStartFocus.unwrap(),
  notifyOnPhaseEnd: s.notifyOnPhaseEnd.unwrap(),
  goalFocusMinutes: s.goalFocusMinutes.unwrap(),
  goalTasks: s.goalTasks.unwrap(),
  trackUsage: s.trackUsage.unwrap(),
  theme: s.theme.unwrap(),
}).partial();

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sync') }),
  z.object({ type: z.literal('timer.start'), minutes: minutesSchema.optional(), label: z.string().trim().max(200).optional() }),
  z.object({ type: z.literal('timer.pause') }),
  z.object({ type: z.literal('timer.stop') }),
  z.object({ type: z.literal('timer.skip') }),
  z.object({ type: z.literal('task.add'), title: taskSchema.shape.title }),
  z.object({ type: z.literal('task.toggle'), id }),
  z.object({ type: z.literal('task.rename'), id, title: taskSchema.shape.title }),
  z.object({ type: z.literal('task.remove'), id }),
  z.object({ type: z.literal('list.add'), name: blocklistSchema.shape.name }),
  z.object({ type: z.literal('list.update'), id, name: blocklistSchema.shape.name.optional(), mode: blocklistSchema.shape.mode.optional() }),
  z.object({ type: z.literal('list.remove'), id }),
  z.object({ type: z.literal('site.add'), listId: id, input: z.string().max(5000) }),
  z.object({ type: z.literal('site.remove'), listId: id, site: z.string() }),
  z.object({ type: z.literal('schedule.save'), schedule: scheduleSchema.omit({ id: true, lastHandled: true }).extend({ id: id.optional() }) }),
  z.object({ type: z.literal('schedule.remove'), id }),
  z.object({ type: z.literal('settings.update'), patch: settingsPatch }),
  z.object({ type: z.literal('history.clear') }),
  z.object({ type: z.literal('usage.clear') }),
  z.object({ type: z.literal('backup.restore'), data: z.unknown() }),
]);
export type Command = z.input<typeof commandSchema>;

export interface Context {
  now: number;
  newId: () => string;
}

export function initialState(newId: () => string): State {
  const settings = settingsSchema.parse({});
  return {
    settings,
    timer: idleTimer(settings),
    blocklists: [{ id: newId(), name: 'Distractions', sites: [], mode: 'focus' }],
    tasks: [],
    history: [],
    schedules: [],
    usage: {},
  };
}

/** Brings state up to date with the clock: finished phases, then schedules that are due. */
export function advance(state: State, { now, newId }: Context): { state: State; ended: PhaseEnd[] } {
  const { timer, sessions, ended } = advanceTimer(state.timer, state.settings, now, newId);
  let next: State = timer === state.timer ? state : { ...state, timer, history: [...state.history, ...sessions].slice(-10000) };
  for (const schedule of state.schedules) {
    const due = schedule.enabled ? currentOccurrence(schedule, now) : null;
    if (!due || schedule.lastHandled === due.day) continue;
    const left = due.end - now;
    // A session the person is already in wins over the schedule.
    const free = next.timer.phase !== 'focus' || next.timer.status === 'idle';
    next = {
      ...next,
      schedules: next.schedules.map((x) => (x.id === schedule.id ? { ...x, lastHandled: due.day } : x)),
      timer: free && left >= 60_000 ? startFocus(next.settings, now, left, next.timer.completedInCycle, schedule.name) : next.timer,
    };
  }
  return { state: next, ended };
}

function endFocusEarly(state: State, { now, newId }: Context): State['history'] {
  const session = sessionFrom(state.timer, now, false, newId());
  return session ? [...state.history, session].slice(-10000) : state.history;
}

function editList(state: State, listId: string, edit: (list: Blocklist) => Blocklist): State {
  if (!state.blocklists.some((l) => l.id === listId)) throw new UserError('That list no longer exists');
  return { ...state, blocklists: state.blocklists.map((l) => (l.id === listId ? edit(l) : l)) };
}

export function apply(state: State, command: z.output<typeof commandSchema>, ctx: Context): State {
  const { now, newId } = ctx;
  const { timer, settings } = state;
  switch (command.type) {
    case 'sync':
      return state;
    case 'timer.start': {
      if (timer.status === 'running') return state;
      if (command.minutes === undefined || timer.status === 'paused') {
        return { ...state, timer: startTimer({ ...timer, label: command.label ?? timer.label }, now) };
      }
      return { ...state, timer: startFocus(settings, now, command.minutes * 60_000, timer.completedInCycle, command.label) };
    }
    case 'timer.pause':
      return { ...state, timer: pauseTimer(timer, now) };
    case 'timer.stop':
      return { ...state, history: endFocusEarly(state, ctx), timer: idleTimer(settings, 'focus', timer.completedInCycle) };
    case 'timer.skip':
      return { ...state, history: endFocusEarly(state, ctx), timer: nextPhase(timer, settings, false) };
    case 'task.add':
      return { ...state, tasks: [...state.tasks, { id: newId(), title: command.title, day: dayKey(now), createdAt: now, doneAt: null }] };
    case 'task.toggle':
      return { ...state, tasks: state.tasks.map((t) => (t.id === command.id ? { ...t, doneAt: t.doneAt === null ? now : null } : t)) };
    case 'task.rename':
      return { ...state, tasks: state.tasks.map((t) => (t.id === command.id ? { ...t, title: command.title } : t)) };
    case 'task.remove':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== command.id) };
    case 'list.add':
      return { ...state, blocklists: [...state.blocklists, { id: newId(), name: command.name, sites: [], mode: 'focus' }] };
    case 'list.update':
      return editList(state, command.id, (l) => ({ ...l, name: command.name ?? l.name, mode: command.mode ?? l.mode }));
    case 'list.remove':
      return { ...state, blocklists: state.blocklists.filter((l) => l.id !== command.id) };
    case 'site.add': {
      const words = command.input.split(/[\s,]+/).filter(Boolean);
      if (!words.length) throw new UserError('Type a website, like youtube.com');
      const bad = words.find((w) => !normalizeSite(w));
      if (bad) throw new UserError(`"${bad.slice(0, 60)}" is not a website. Try something like youtube.com`);
      return editList(state, command.listId, (l) => {
        const sites = [...new Set([...l.sites, ...words.map((w) => normalizeSite(w)!)])].sort();
        if (sites.length === l.sites.length) throw new UserError('Already on this list');
        if (sites.length > 1000) throw new UserError('A list can hold up to 1000 websites');
        return { ...l, sites };
      });
    }
    case 'site.remove':
      return editList(state, command.listId, (l) => ({ ...l, sites: l.sites.filter((x) => x !== command.site) }));
    case 'schedule.save': {
      const saved = { ...command.schedule, id: command.schedule.id ?? newId(), lastHandled: null };
      // Saving in the middle of a slot should not start a session on the spot.
      const schedule = { ...saved, lastHandled: currentOccurrence(saved, now)?.day ?? null };
      const exists = state.schedules.some((x) => x.id === schedule.id);
      return { ...state, schedules: exists ? state.schedules.map((x) => (x.id === schedule.id ? schedule : x)) : [...state.schedules, schedule] };
    }
    case 'schedule.remove':
      return { ...state, schedules: state.schedules.filter((x) => x.id !== command.id) };
    case 'settings.update': {
      const next = { ...settings, ...command.patch };
      // New lengths apply to the next phase. One already under way keeps the length it started with.
      return { ...state, settings: next, timer: timer.status === 'idle' ? idleTimer(next, timer.phase, timer.completedInCycle) : timer };
    }
    case 'history.clear':
      return { ...state, history: [] };
    case 'usage.clear':
      return { ...state, usage: {} };
    case 'backup.restore':
      return readBackup(command.data);
  }
}

const backupSchema = z.object({
  app: z.literal('focusflow'),
  version: z.literal(1),
  exportedAt: z.string(),
  data: stateSchema.omit({ timer: true }),
});

export function makeBackup({ timer: _timer, ...data }: State, now: number): z.infer<typeof backupSchema> {
  return { app: 'focusflow', version: 1, exportedAt: new Date(now).toISOString(), data };
}

export function readBackup(raw: unknown): State {
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) throw new UserError('This file is not a FocusFlow backup, or it is damaged. Nothing was changed.');
  const { data } = parsed.data;
  const blocklists = data.blocklists.map((l) => ({
    ...l,
    sites: [...new Set(l.sites.map(normalizeSite).filter((x): x is string => x !== null))],
  }));
  // Permissions do not travel with a file, so features that need one start switched off.
  const settings = { ...data.settings, trackUsage: false, notifyOnPhaseEnd: false };
  return { ...data, settings, blocklists, timer: idleTimer(settings) };
}
