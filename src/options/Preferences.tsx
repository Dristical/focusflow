import { useState } from 'react';
import type { Settings, State } from '../core/schema';
import type { Run } from '../ui/useApp';
import { askFor } from './permissions';

type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];

function NumberField({ state, run, name, label, min, max }: { state: State; run: Run; name: NumberKey; label: string; min: number; max: number }) {
  const saved = state.settings[name];
  const [text, setText] = useState<string | null>(null);
  const value = Number(text ?? saved);
  const bad = !Number.isInteger(value) || value < min || value > max || text === '';
  const commit = () => {
    if (text !== null && !bad && value !== saved) void run({ type: 'settings.update', patch: { [name]: value } });
    setText(null);
  };
  return (
    <label className="field setting">
      <span>{label}{bad && <span className="error"> Use {min} to {max}</span>}</span>
      <input type="number" min={min} max={max} value={text ?? saved} aria-invalid={bad} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />
    </label>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <span className="muted small">{hint}</span>}</span>
    </label>
  );
}

interface Props { state: State; run: Run }

export function TimerSettings({ state, run }: Props) {
  const { settings } = state;
  const p = { state, run };
  const notify = async (on: boolean) => {
    if (on && !(await askFor({ permissions: ['notifications'] }))) return;
    await run({ type: 'settings.update', patch: { notifyOnPhaseEnd: on } });
  };
  return (
    <>
      <div className="panel">
        <NumberField {...p} name="focusMinutes" label="Focus, in minutes" min={1} max={240} />
        <NumberField {...p} name="shortBreakMinutes" label="Short break, in minutes" min={1} max={60} />
        <NumberField {...p} name="longBreakMinutes" label="Long break, in minutes" min={1} max={120} />
        <NumberField {...p} name="sessionsBeforeLongBreak" label="Sessions before a long break" min={1} max={12} />
      </div>
      <div className="panel stack">
        <Toggle label="Start breaks automatically" checked={settings.autoStartBreaks} onChange={(on) => void run({ type: 'settings.update', patch: { autoStartBreaks: on } })} />
        <Toggle label="Start the next focus session automatically" checked={settings.autoStartFocus} onChange={(on) => void run({ type: 'settings.update', patch: { autoStartFocus: on } })} />
        <Toggle label="Notify me when a session or break ends" hint="Chrome asks for permission the first time." checked={settings.notifyOnPhaseEnd} onChange={(on) => void notify(on)} />
      </div>
    </>
  );
}

export function GoalSettings(p: Props) {
  return (
    <div className="panel">
      <NumberField {...p} name="goalFocusMinutes" label="Focus each day, in minutes" min={5} max={960} />
      <NumberField {...p} name="goalTasks" label="Tasks to finish each day" min={1} max={50} />
    </div>
  );
}

export function UsageSettings({ state, run }: Props) {
  const toggle = async (on: boolean) => {
    if (on && !(await askFor({ permissions: ['tabs'] }))) return;
    if (await run({ type: 'settings.update', patch: { trackUsage: on } }) && !on) await chrome.permissions.remove({ permissions: ['tabs'] });
  };
  const days = Object.keys(state.usage).length;
  return (
    <div className="panel stack">
      <Toggle label="Count time spent on each website" checked={state.settings.trackUsage} onChange={(on) => void toggle(on)} />
      <ul className="plain">
        <li>Only the site name and minutes are kept, like “wikipedia.org, 12 min”. Never pages, searches or titles.</li>
        <li>It stays on this computer and is deleted after 90 days.</li>
        <li>Incognito windows are never counted, and counting stops when you step away.</li>
        <li>Turning it off also gives the browsing permission back to Chrome.</li>
      </ul>
      {days > 0 && <div><button className="btn danger" onClick={() => { if (confirm('Delete all website times? This cannot be undone.')) void run({ type: 'usage.clear' }); }}>Delete website times ({days} {days === 1 ? 'day' : 'days'})</button></div>}
    </div>
  );
}
