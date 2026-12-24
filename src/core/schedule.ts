import { dayKey, startOfDay } from './dates';
import type { Schedule } from './schema';

export interface Occurrence {
  day: string;
  start: number;
  end: number;
}

function occurrenceOn(schedule: Schedule, now: number, offsetDays: number): Occurrence | null {
  const midnight = new Date(startOfDay(now, offsetDays));
  if (!schedule.days.includes(midnight.getDay())) return null;
  const start = new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate(), 0, schedule.startMinute).getTime();
  return { day: dayKey(midnight.getTime()), start, end: start + schedule.durationMinutes * 60_000 };
}

/** The occurrence in progress, including one that began before midnight. */
export function currentOccurrence(schedule: Schedule, now: number): Occurrence | null {
  for (const offset of [0, -1]) {
    const o = occurrenceOn(schedule, now, offset);
    if (o && now >= o.start && now < o.end) return o;
  }
  return null;
}

export function nextOccurrence(schedule: Schedule, now: number): Occurrence | null {
  if (!schedule.enabled) return null;
  for (let offset = 0; offset <= 7; offset++) {
    const o = occurrenceOn(schedule, now, offset);
    if (o && o.start > now) return o;
  }
  return null;
}

export function nextScheduled(schedules: Schedule[], now: number): { schedule: Schedule; at: Occurrence } | null {
  return schedules
    .flatMap((schedule) => {
      const at = nextOccurrence(schedule, now);
      return at ? [{ schedule, at }] : [];
    })
    .reduce<{ schedule: Schedule; at: Occurrence } | null>((best, x) => (!best || x.at.start < best.at.start ? x : best), null);
}
