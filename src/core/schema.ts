import { z } from 'zod';

// Zod speeds itself up with generated code. The content security policy forbids that, so it should not try.
z.config({ jitless: true });

/** Stored data, message payloads and backups are all validated against these schemas. */

const id = z.string().min(1).max(64);
const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timestamp = z.number().int().nonnegative();
export const minutesSchema = z.number().int().min(1).max(240);

export const settingsSchema = z.object({
  focusMinutes: minutesSchema.default(25),
  shortBreakMinutes: z.number().int().min(1).max(60).default(5),
  longBreakMinutes: z.number().int().min(1).max(120).default(15),
  sessionsBeforeLongBreak: z.number().int().min(1).max(12).default(4),
  autoStartBreaks: z.boolean().default(true),
  autoStartFocus: z.boolean().default(false),
  notifyOnPhaseEnd: z.boolean().default(false),
  goalFocusMinutes: z.number().int().min(5).max(960).default(120),
  goalTasks: z.number().int().min(1).max(50).default(3),
  trackUsage: z.boolean().default(false),
  theme: z.enum(['system', 'light', 'dark']).default('system'),
});

export const timerSchema = z.object({
  phase: z.enum(['focus', 'shortBreak', 'longBreak']),
  status: z.enum(['idle', 'running', 'paused']),
  /** Planned length of the current phase. */
  durationMs: z.number().positive(),
  /** Time left while idle or paused. While running, `endsAt` is the truth. */
  remainingMs: z.number().nonnegative(),
  endsAt: timestamp.nullable(),
  startedAt: timestamp.nullable(),
  completedInCycle: z.number().int().nonnegative(),
  label: z.string().max(200),
});

export const blocklistSchema = z.object({
  id,
  name: z.string().trim().min(1, 'Give the list a name').max(60),
  sites: z.array(z.string().max(253)).max(1000),
  mode: z.enum(['focus', 'always', 'off']),
});

export const taskSchema = z.object({
  id,
  title: z.string().trim().min(1, 'Type a task first').max(200),
  day: dayKey,
  createdAt: timestamp,
  doneAt: timestamp.nullable(),
});

export const sessionSchema = z.object({
  id,
  startedAt: timestamp,
  endedAt: timestamp,
  plannedMs: z.number().positive(),
  focusedMs: z.number().nonnegative(),
  completed: z.boolean(),
  label: z.string().max(200),
});

export const scheduleSchema = z.object({
  id,
  name: z.string().trim().min(1, 'Give the schedule a name').max(60),
  /** 0 is Sunday, matching Date.getDay(). */
  days: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one day').max(7),
  startMinute: z.number().int().min(0).max(1439),
  durationMinutes: minutesSchema,
  enabled: z.boolean(),
  /** Day key of the last occurrence handled, so one occurrence never starts twice. */
  lastHandled: dayKey.nullable(),
});

/** day -> host -> seconds */
export const usageSchema = z.record(dayKey, z.record(z.string().max(253), z.number().nonnegative()));

export const sliceSchemas = {
  settings: settingsSchema,
  timer: timerSchema,
  blocklists: z.array(blocklistSchema).max(50),
  tasks: z.array(taskSchema).max(5000),
  history: z.array(sessionSchema).max(10000),
  schedules: z.array(scheduleSchema).max(100),
  usage: usageSchema,
} as const;

export const stateSchema = z.object(sliceSchemas);

export type State = z.infer<typeof stateSchema>;
export type Settings = State['settings'];
export type Timer = State['timer'];
export type Phase = Timer['phase'];
export type Blocklist = z.infer<typeof blocklistSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type Usage = z.infer<typeof usageSchema>;

/** A problem the user can fix. Its message is shown as is. */
export class UserError extends Error {}
