import type { Phase, Session, Settings, Timer } from './schema';

/** The timer stores deadlines, never ticks, so it stays right while the service worker is asleep. */

const MINUTE = 60_000;
/** Focus shorter than this is not worth a history entry. */
export const MIN_RECORDED_MS = MINUTE;
/** An automatic next phase only starts if the last one ended this recently. */
const AUTO_START_WINDOW_MS = 2 * MINUTE;

export function phaseDuration(settings: Settings, phase: Phase): number {
  const minutes = { focus: settings.focusMinutes, shortBreak: settings.shortBreakMinutes, longBreak: settings.longBreakMinutes };
  return minutes[phase] * MINUTE;
}

export function idleTimer(settings: Settings, phase: Phase = 'focus', completedInCycle = 0): Timer {
  const durationMs = phaseDuration(settings, phase);
  return { phase, status: 'idle', durationMs, remainingMs: durationMs, endsAt: null, startedAt: null, completedInCycle, label: '' };
}

export function remaining(timer: Timer, now: number): number {
  return timer.status === 'running' && timer.endsAt !== null ? Math.max(0, timer.endsAt - now) : timer.remainingMs;
}

export const isFocusing = (timer: Timer) => timer.phase === 'focus' && timer.status === 'running';

export function startTimer(timer: Timer, now: number): Timer {
  if (timer.status === 'running') return timer;
  return { ...timer, status: 'running', endsAt: now + timer.remainingMs, startedAt: timer.startedAt ?? now };
}

export function startFocus(settings: Settings, now: number, durationMs: number, completedInCycle: number, label = ''): Timer {
  return startTimer({ ...idleTimer(settings, 'focus', completedInCycle), durationMs, remainingMs: durationMs, label }, now);
}

export function pauseTimer(timer: Timer, now: number): Timer {
  if (timer.status !== 'running') return timer;
  return { ...timer, status: 'paused', remainingMs: remaining(timer, now), endsAt: null };
}

/** The history entry for a focus phase that ends now, or null if there is nothing worth keeping. */
export function sessionFrom(timer: Timer, endedAt: number, completed: boolean, id: string): Session | null {
  if (timer.phase !== 'focus' || timer.startedAt === null) return null;
  const focusedMs = Math.round(completed ? timer.durationMs : timer.durationMs - remaining(timer, endedAt));
  if (focusedMs < MIN_RECORDED_MS) return null;
  return { id, startedAt: timer.startedAt, endedAt, plannedMs: timer.durationMs, focusedMs, completed, label: timer.label };
}

export function nextPhase(timer: Timer, settings: Settings, completed: boolean): Timer {
  if (timer.phase !== 'focus') {
    return idleTimer(settings, 'focus', timer.phase === 'longBreak' ? 0 : timer.completedInCycle);
  }
  const done = timer.completedInCycle + (completed ? 1 : 0);
  return idleTimer(settings, done >= settings.sessionsBeforeLongBreak ? 'longBreak' : 'shortBreak', done);
}

export interface PhaseEnd {
  phase: Phase;
  endedAt: number;
}

/** Moves past every phase whose deadline is behind us. */
export function advanceTimer(timer: Timer, settings: Settings, now: number, newId: () => string) {
  let current = timer;
  const sessions: Session[] = [];
  const ended: PhaseEnd[] = [];
  while (current.status === 'running' && current.endsAt !== null && now >= current.endsAt) {
    const endedAt = current.endsAt;
    const session = sessionFrom(current, endedAt, true, newId());
    if (session) sessions.push(session);
    ended.push({ phase: current.phase, endedAt });
    const next = nextPhase(current, settings, true);
    const auto = next.phase === 'focus' ? settings.autoStartFocus : settings.autoStartBreaks;
    // After a long sleep, wait for the person instead of inventing sessions nobody sat through.
    current = auto && now - endedAt < AUTO_START_WINDOW_MS ? startTimer(next, endedAt) : next;
  }
  return { timer: current, sessions, ended };
}
