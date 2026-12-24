import type { State } from '../core/schema';
import { accrue, pruneUsage, trackableHost, type UsageCursor } from '../core/usage';

const IDLE_SECONDS = 120;
const CURSOR = 'usageCursor';

/** The host being looked at right now, or null if the person is away or on a page that is not counted. */
async function hostInView(): Promise<string | null> {
  const window = await chrome.windows.getLastFocused().catch(() => null);
  if (!window?.focused || window.id === undefined || window.incognito) return null;
  const [tab] = await chrome.tabs.query({ active: true, windowId: window.id });
  if (!tab) return null;
  const present = tab.audible === true || (await chrome.idle.queryState(IDLE_SECONDS)) === 'active';
  return present ? trackableHost(tab.url) : null;
}

/** Closes the previous stretch of time and opens the next one. Does nothing unless the person opted in. */
export async function trackUsage(state: State, now: number): Promise<State> {
  // Session storage empties when the browser closes, so time spent closed is never counted.
  const stored = await chrome.storage.session.get(CURSOR);
  const cursor = (stored[CURSOR] as UsageCursor | null | undefined) ?? null;
  if (!state.settings.trackUsage) {
    if (cursor) await chrome.storage.session.remove(CURSOR);
    return state;
  }
  const host = await hostInView();
  await chrome.storage.session.set({ [CURSOR]: host ? { host, since: now } : null });
  const usage = accrue(state.usage, cursor, now);
  return usage === state.usage ? state : { ...state, usage: pruneUsage(usage, now) };
}
