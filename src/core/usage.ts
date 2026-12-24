import { dayKey, recentDays } from './dates';
import { normalizeSite } from './sites';
import type { Usage } from './schema';

export interface UsageCursor {
  host: string;
  since: number;
}

/** A heartbeat runs every minute, so a longer gap means the computer slept or the browser closed. */
export const MAX_GAP_MS = 90_000;
export const USAGE_RETENTION_DAYS = 90;

/** Only normal web pages are counted, by host name. Paths, titles and queries are never kept. */
export function trackableHost(url: string | undefined): string | null {
  return url && /^https?:/.test(url) ? normalizeSite(url) : null;
}

export function accrue(usage: Usage, cursor: UsageCursor | null, now: number): Usage {
  if (!cursor || now <= cursor.since) return usage;
  const seconds = Math.min(now - cursor.since, MAX_GAP_MS) / 1000;
  const day = dayKey(cursor.since);
  const today = usage[day] ?? {};
  return { ...usage, [day]: { ...today, [cursor.host]: (today[cursor.host] ?? 0) + seconds } };
}

export function pruneUsage(usage: Usage, now: number): Usage {
  const oldest = recentDays(now, USAGE_RETENTION_DAYS)[0]!;
  return Object.fromEntries(Object.entries(usage).filter(([day]) => day >= oldest));
}

export function topSites(usage: Usage, days: string[], limit = 8): { host: string; seconds: number }[] {
  const totals = new Map<string, number>();
  for (const day of days) {
    for (const [host, s] of Object.entries(usage[day] ?? {})) totals.set(host, (totals.get(host) ?? 0) + s);
  }
  return [...totals]
    .map(([host, seconds]) => ({ host, seconds }))
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, limit);
}
