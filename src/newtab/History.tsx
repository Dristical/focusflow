import { useState } from 'react';
import { dayKey, formatDuration, recentDays } from '../core/dates';
import type { Session, State } from '../core/schema';
import { topSites } from '../core/usage';
import { useNow } from '../ui/useApp';
import { FocusChart } from './Progress';

export function History({ state }: { state: State }) {
  const [shown, setShown] = useState(30);
  const recent = [...state.history].reverse();
  const groups = new Map<string, Session[]>();
  for (const s of recent.slice(0, shown)) groups.set(dayKey(s.startedAt), [...(groups.get(dayKey(s.startedAt)) ?? []), s]);
  const days = recentDays(useNow(30_000), 7);
  const sites = topSites(state.usage, days);
  const max = sites[0]?.seconds ?? 1;

  return (
    <div className="columns">
      <section className="panel stack">
        <h2>Focus history</h2>
        {recent.length === 0 && <p className="muted">Sessions of a minute or more are listed here once you stop or finish them.</p>}
        {[...groups].map(([day, sessions]) => (
          <div key={day}>
            <h3 className="muted small">{new Date(`${day}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
            <ul className="history">
              {sessions.map((s) => (
                <li key={s.id} className="row">
                  <time className="muted">{new Date(s.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
                  <span className="grow">{s.label || 'Focus'}</span>
                  <span>{formatDuration(s.focusedMs)}{!s.completed && <span className="muted"> of {formatDuration(s.plannedMs)}</span>}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {recent.length > shown && <button className="btn" onClick={() => setShown(shown + 50)}>Show older sessions</button>}
      </section>
      <div className="stack">
        <section className="panel stack"><h2>Last 30 days</h2><FocusChart state={state} days={30} /></section>
        <section className="panel stack">
          <h2>Time on websites</h2>
          {!state.settings.trackUsage && sites.length === 0 ? (
            <p className="muted">This is off. If you turn it on, FocusFlow counts minutes per website and keeps them on this computer. <a href="options.html#usage">Open usage settings</a></p>
          ) : sites.length === 0 ? (
            <p className="muted">Nothing counted yet. Browse for a minute or two and check back.</p>
          ) : (
            <ul className="usage">
              {sites.map((s) => (
                <li key={s.host}><span className="grow">{s.host}</span><span className="muted">{s.seconds < 60 ? 'under 1 min' : formatDuration(s.seconds * 1000)}</span><i style={{ width: `${(s.seconds / max) * 100}%` }} /></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
