import { nextScheduled } from '../core/schedule';
import type { State } from '../core/schema';
import { activeSites, BLOCKED_PAGE, buildRules, matchesSite, originPattern } from '../core/sites';
import { isFocusing, remaining, type PhaseEnd } from '../core/timer';

const DEADLINE = 'deadline';
const HEARTBEAT = 'heartbeat';

async function siteAccess(): Promise<(site: string) => boolean> {
  const { origins = [] } = await chrome.permissions.getAll();
  const hosts = origins.map((o) => /^\*:\/\/\*\.([^/]+)\/\*$/.exec(o)?.[1]).filter((h): h is string => h !== undefined);
  return (site) => hosts.some((h) => matchesSite(site, h));
}

export async function applyBlocking(state: State): Promise<void> {
  const sites = activeSites(state.blocklists, isFocusing(state.timer));
  const hasAccess = await siteAccess();
  const rules = buildRules(sites, hasAccess);
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const key = (list: chrome.declarativeNetRequest.Rule[]) =>
    JSON.stringify(list.map((r) => [r.id, r.action.type, r.condition.requestDomains]).sort());
  if (key(current) === key(rules)) return;
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: current.map((r) => r.id), addRules: rules });

  // Rules only catch new page loads. Where access was granted, tabs that are already open move too.
  const already = new Set(current.flatMap((r) => r.condition.requestDomains ?? []));
  for (const site of sites.filter((s) => hasAccess(s) && !already.has(s))) {
    for (const tab of await chrome.tabs.query({ url: originPattern(site) })) {
      if (tab.id !== undefined) {
        await chrome.tabs.update(tab.id, { url: chrome.runtime.getURL(`${BLOCKED_PAGE}?site=${encodeURIComponent(site)}`) }).catch(() => undefined);
      }
    }
  }
}

export async function armAlarms(state: State, now: number): Promise<void> {
  const times = [state.timer.endsAt, nextScheduled(state.schedules, now)?.at.start].filter((t): t is number => typeof t === 'number');
  if (times.length) await chrome.alarms.create(DEADLINE, { when: Math.min(...times) });
  else await chrome.alarms.clear(DEADLINE);

  const needed = state.timer.status === 'running' || state.settings.trackUsage;
  const running = await chrome.alarms.get(HEARTBEAT);
  if (needed && !running) await chrome.alarms.create(HEARTBEAT, { periodInMinutes: 1 });
  if (!needed && running) await chrome.alarms.clear(HEARTBEAT);
}

export async function updateBadge(state: State, now: number): Promise<void> {
  const { timer } = state;
  const text = timer.status === 'running' ? String(Math.ceil(remaining(timer, now) / 60_000)) : timer.status === 'paused' ? 'II' : '';
  await chrome.action.setBadgeText({ text });
  if (text) {
    await chrome.action.setBadgeBackgroundColor({ color: timer.phase === 'focus' ? '#1f6b4f' : '#8a6100' });
    await chrome.action.setBadgeTextColor({ color: '#ffffff' });
  }
}

export function announce(state: State, ended: PhaseEnd[]): void {
  const last = ended.at(-1);
  // `chrome.notifications` only exists once the optional permission is granted.
  if (!last || !state.settings.notifyOnPhaseEnd || !(chrome.notifications as unknown)) return;
  void chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/128.png'),
    title: last.phase === 'focus' ? 'Focus session finished' : 'Break finished',
    message: last.phase === 'focus' ? 'Time for a break.' : 'Ready for the next focus session.',
  });
}
