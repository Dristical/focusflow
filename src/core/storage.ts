import { initialState } from './commands';
import { sliceSchemas, type State } from './schema';

const KEYS = Object.keys(sliceSchemas) as (keyof State)[];

/** Reads one slice. Unreadable data is reported so the caller can keep a copy before replacing it. */
function readSlice<K extends keyof State>(key: K, raw: unknown, fallback: State[K]): { value: State[K]; damaged: boolean } {
  if (raw === undefined) return { value: fallback, damaged: false };
  const parsed = sliceSchemas[key].safeParse(raw);
  return parsed.success ? { value: parsed.data as State[K], damaged: false } : { value: fallback, damaged: true };
}

export function parseStored(stored: Record<string, unknown>, newId: () => string): { state: State; damaged: (keyof State)[]; missing: boolean } {
  const state = initialState(newId);
  const damaged: (keyof State)[] = [];
  const fill = <K extends keyof State>(key: K) => {
    const slice = readSlice(key, stored[key], state[key]);
    state[key] = slice.value;
    if (slice.damaged) damaged.push(key);
  };
  KEYS.forEach(fill);
  return { state, damaged, missing: KEYS.some((k) => stored[k] === undefined) };
}

export async function loadState(): Promise<State> {
  const stored = await chrome.storage.local.get(KEYS);
  const { state, damaged, missing } = parseStored(stored, () => crypto.randomUUID());
  if (damaged.length) {
    // Never throw away something the person made: keep the unreadable original next to the reset slice.
    const copies = Object.fromEntries(damaged.map((k) => [`damaged.${k}.${Date.now()}`, stored[k]]));
    await chrome.storage.local.set({ ...copies, ...Object.fromEntries(damaged.map((k) => [k, state[k]])) });
  }
  if (missing) await chrome.storage.local.set(state);
  return state;
}

/** Writes only the slices that changed. */
export async function saveState(before: State, after: State): Promise<void> {
  const changed = Object.fromEntries(KEYS.filter((k) => before[k] !== after[k]).map((k) => [k, after[k]]));
  if (Object.keys(changed).length) await chrome.storage.local.set(changed);
}
