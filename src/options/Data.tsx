import { useRef, useState } from 'react';
import { makeBackup } from '../core/commands';
import { dayKey } from '../core/dates';
import type { Settings, State } from '../core/schema';
import type { Run } from '../ui/useApp';

function download(state: State) {
  const now = Date.now();
  const url = URL.createObjectURL(new Blob([JSON.stringify(makeBackup(state, now), null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `focusflow-${dayKey(now)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Data({ state, run }: { state: State; run: Run }) {
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const restore = async (f: File) => {
    let data: unknown = null;
    try {
      data = JSON.parse(await f.text());
    } catch {
      // Not JSON. The restore command explains the problem in one place.
    }
    if (!confirm('Replace everything in FocusFlow with this backup?')) return;
    setNote((await run({ type: 'backup.restore', data })) ? 'Backup restored.' : '');
  };
  return (
    <>
      <label className="field setting panel">Theme
        <select value={state.settings.theme} onChange={(e) => void run({ type: 'settings.update', patch: { theme: e.target.value as Settings['theme'] } })}>
          <option value="system">Match my computer</option><option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </label>
      <div className="panel stack">
        <p>FocusFlow has no account and no server. Your data lives in this browser, so save a backup before you switch computers.</p>
        <div className="row wrap">
          <button className="btn" onClick={() => download(state)}>Save a backup</button>
          <button className="btn" onClick={() => file.current?.click()}>Restore a backup</button>
          <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f); }} />
          {state.history.length > 0 && <button className="btn danger" onClick={() => { if (confirm('Delete your focus history? This cannot be undone.')) void run({ type: 'history.clear' }); }}>Delete focus history</button>}
        </div>
        {note && <p role="status">{note}</p>}
      </div>
    </>
  );
}
