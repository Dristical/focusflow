import { useCallback, useEffect, useState } from 'react';
import type { Command } from '../core/commands';
import { send } from '../core/messages';
import { sliceSchemas, type State } from '../core/schema';
import { parseStored } from '../core/storage';
import { applyTheme } from './theme';

const KEYS = Object.keys(sliceSchemas);

async function read(): Promise<State> {
  return parseStored(await chrome.storage.local.get(KEYS), () => crypto.randomUUID()).state;
}

/** Live view of stored state. Pages never write it; they send commands to the service worker. */
export function useApp() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () =>
      void read().then((next) => {
        if (!alive) return;
        // Before React draws anything, so no page flashes in the wrong colours.
        applyTheme(next.settings.theme);
        setState(next);
      });
    // Let the worker catch up with the clock first, so a finished phase never flashes on screen.
    void send({ type: 'sync' }).then(load);
    const onChange = (_changes: unknown, area: string) => {
      if (area === 'local') load();
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);

  const run = useCallback(async (command: Command): Promise<boolean> => {
    const reply = await send(command);
    setError(reply.ok ? '' : reply.error);
    return reply.ok;
  }, []);

  return { state, error, run };
}

export type Run = ReturnType<typeof useApp>['run'];

/** The current time, updated often enough for a seconds display. */
export function useNow(intervalMs = 500): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
