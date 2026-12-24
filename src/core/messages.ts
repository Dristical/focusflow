import type { Command } from './commands';

export type Reply = { ok: true } | { ok: false; error: string };

export async function send(command: Command): Promise<Reply> {
  try {
    return await chrome.runtime.sendMessage<Command, Reply>(command);
  } catch {
    return { ok: false, error: 'FocusFlow is restarting. Try that again.' };
  }
}
