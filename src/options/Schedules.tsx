import { useState, type FormEvent } from 'react';
import { minuteToTime, timeToMinute } from '../core/dates';
import type { Schedule, State } from '../core/schema';
import type { Run } from '../ui/useApp';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];

function describeDays(days: number[]): string {
  const key = [...days].sort().join('');
  if (key === '0123456') return 'Every day';
  if (key === '12345') return 'Weekdays';
  if (key === '06') return 'Weekends';
  return WEEK.filter((d) => days.includes(d)).map((d) => DAYS[d]!.slice(0, 3)).join(', ');
}

function Editor({ schedule, run, close }: { schedule: Schedule | null; run: Run; close: () => void }) {
  const [name, setName] = useState(schedule?.name ?? '');
  const [time, setTime] = useState(minuteToTime(schedule?.startMinute ?? 16 * 60));
  const [length, setLength] = useState(String(schedule?.durationMinutes ?? 50));
  const [days, setDays] = useState(schedule?.days ?? [1, 2, 3, 4, 5]);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run({
      type: 'schedule.save',
      schedule: { ...(schedule ? { id: schedule.id } : {}), name, days, startMinute: timeToMinute(time) ?? -1, durationMinutes: Number(length), enabled: schedule?.enabled ?? true },
    });
    if (ok) close();
  };
  return (
    <form className="panel stack" onSubmit={(e) => void save(e)}>
      <label className="field">Name<input value={name} maxLength={60} placeholder="Homework" onChange={(e) => setName(e.target.value)} required /></label>
      <div className="row">
        <label className="field grow">Starts at<input type="time" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
        <label className="field grow">Minutes<input type="number" min={1} max={240} value={length} onChange={(e) => setLength(e.target.value)} required /></label>
      </div>
      <fieldset className="row wrap days">
        <legend>Days</legend>
        {WEEK.map((d) => (
          <label key={d}><input type="checkbox" checked={days.includes(d)} aria-label={DAYS[d]} onChange={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} />{DAYS[d]!.slice(0, 3)}</label>
        ))}
      </fieldset>
      <div className="row"><button className="btn primary">Save schedule</button><button type="button" className="btn quiet" onClick={close}>Cancel</button></div>
    </form>
  );
}

export function Schedules({ state, run }: { state: State; run: Run }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <>
      {state.schedules.length === 0 && editing === null && <p className="muted">Pick a time and FocusFlow starts a session for you. If Chrome opens late, it starts with the time that is left.</p>}
      <ul className="stack">
        {state.schedules.map((s) => editing === s.id ? <li key={s.id}><Editor schedule={s} run={run} close={() => setEditing(null)} /></li> : (
          <li key={s.id} className="panel row wrap">
            <input type="checkbox" checked={s.enabled} aria-label={`${s.name} is on`} onChange={() => { const { lastHandled: _, ...rest } = s; void run({ type: 'schedule.save', schedule: { ...rest, enabled: !s.enabled } }); }} />
            <div className="grow"><strong>{s.name}</strong><p className="muted small">{describeDays(s.days)} at {minuteToTime(s.startMinute)} for {s.durationMinutes} min</p></div>
            <button className="btn quiet" onClick={() => setEditing(s.id)}>Edit</button>
            <button className="btn quiet danger" onClick={() => void run({ type: 'schedule.remove', id: s.id })}>Delete</button>
          </li>
        ))}
      </ul>
      {editing === 'new' ? <Editor schedule={null} run={run} close={() => setEditing(null)} /> : <div><button className="btn" onClick={() => setEditing('new')}>Add a schedule</button></div>}
    </>
  );
}
