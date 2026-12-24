import { z } from 'zod';
import { advance, apply, commandSchema, type Context } from '../core/commands';
import type { Reply } from '../core/messages';
import { UserError, type State } from '../core/schema';
import { loadState, saveState } from '../core/storage';
import { announce, applyBlocking, armAlarms, updateBadge } from './effects';
import { trackUsage } from './usageTracker';

/**
 * The service worker is the only writer of stored state. Chrome can stop it at any moment, so each
 * job loads state, brings it up to date, changes it, saves it, and re-applies the browser side effects.
 */
const context = (): Context => ({ now: Date.now(), newId: () => crypto.randomUUID() });

// Jobs run one at a time. Two at once could both read the same state and lose a change.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.catch((error: unknown) => console.error('FocusFlow:', error));
  return result;
}

async function update(change: (state: State, ctx: Context) => State | Promise<State>): Promise<void> {
  const ctx = context();
  const before = await loadState();
  const advanced = advance(before, ctx);
  let after = advanced.state;
  try {
    after = await change(after, ctx);
  } finally {
    // Time that passed is saved even when the change itself was refused.
    await saveState(before, after);
    await applyBlocking(after);
    await armAlarms(after, ctx.now);
    await updateBadge(after, ctx.now);
    announce(after, advanced.ended);
  }
}

const refresh = () => enqueue(() => update((state, ctx) => trackUsage(state, ctx.now)));

chrome.runtime.onMessage.addListener((message: unknown, sender, reply: (r: Reply) => void) => {
  if (sender.id !== chrome.runtime.id) return false;
  const command = commandSchema.safeParse(message);
  if (!command.success) {
    reply({ ok: false, error: command.error.issues[0]?.message ?? 'That is not valid' });
    return false;
  }
  enqueue(() => update((state, ctx) => apply(state, command.data, ctx))).then(
    () => reply({ ok: true }),
    (error: unknown) => reply({ ok: false, error: error instanceof UserError || error instanceof z.ZodError ? error.message : 'Something went wrong. Your data was not changed.' }),
  );
  return true;
});

chrome.runtime.onInstalled.addListener(() => void refresh());
chrome.runtime.onStartup.addListener(() => void refresh());
chrome.alarms.onAlarm.addListener(() => void refresh());
chrome.permissions.onAdded.addListener(() => void refresh());
chrome.permissions.onRemoved.addListener(() => void refresh());

// These only matter for usage tracking. Without the optional `tabs` permission they carry no addresses.
chrome.tabs.onActivated.addListener(() => void refresh());
chrome.tabs.onUpdated.addListener((_id, change) => {
  if (change.url !== undefined || change.audible !== undefined) void refresh();
});
chrome.windows.onFocusChanged.addListener(() => void refresh());
chrome.idle.onStateChanged.addListener(() => void refresh());
