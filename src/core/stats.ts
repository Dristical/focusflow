import { dayKey } from './dates';
import type { Session, Settings, State, Task } from './schema';

export interface DayStats {
  day: string;
  focusMs: number;
  sessions: number;
  tasksDone: number;
}

export function statsByDay(history: Session[], tasks: Task[], days: string[]): DayStats[] {
  const map = new Map(days.map((day) => [day, { day, focusMs: 0, sessions: 0, tasksDone: 0 }]));
  for (const s of history) {
    const d = map.get(dayKey(s.startedAt));
    if (!d) continue;
    d.focusMs += s.focusedMs;
    if (s.completed) d.sessions += 1;
  }
  for (const t of tasks) {
    const d = t.doneAt === null ? undefined : map.get(dayKey(t.doneAt));
    if (d) d.tasksDone += 1;
  }
  return [...map.values()];
}

/** Today's list: everything planned for today, unfinished work from before, and anything finished today. */
export function tasksForToday(tasks: Task[], today: string): Task[] {
  return tasks
    .filter((t) => (t.doneAt === null ? t.day <= today : dayKey(t.doneAt) === today))
    .sort((a, b) => Number(a.doneAt !== null) - Number(b.doneAt !== null) || a.createdAt - b.createdAt);
}

/** Days in a row that met the focus goal. Today only counts once it is met, and never breaks the run. */
export function goalStreak(days: DayStats[], settings: Settings): number {
  const goal = settings.goalFocusMinutes * 60_000;
  const met = days.map((d) => d.focusMs >= goal);
  if (!met.at(-1)) met.pop();
  let streak = 0;
  while (met.length && met.pop()) streak++;
  return streak;
}

export function todayStats(state: Pick<State, 'history' | 'tasks'>, now: number): DayStats {
  return statsByDay(state.history, state.tasks, [dayKey(now)])[0]!;
}
