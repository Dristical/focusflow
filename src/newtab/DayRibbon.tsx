import { dayKey, formatDuration, startOfDay } from '../core/dates';
import { nextOccurrence } from '../core/schedule';
import type { State } from '../core/schema';
import { useNow } from '../ui/useApp';

/** The whole day as one strip: what you focused on, what is scheduled, and where you are now. */
export function DayRibbon({ state }: { state: State }) {
  const now = useNow(30_000);
  const start = startOfDay(now);
  const length = startOfDay(now, 1) - start;
  const pos = (t: number) => `${(Math.min(1, Math.max(0, (t - start) / length)) * 100).toFixed(3)}%`;
  const width = (from: number, to: number) => `${((Math.min(to, start + length) - Math.max(from, start)) / length) * 100}%`;
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const sessions = state.history.filter((s) => dayKey(s.startedAt) === dayKey(now) || dayKey(s.endedAt) === dayKey(now));
  const planned = state.schedules.flatMap((s) => {
    const next = nextOccurrence(s, now);
    return next && next.day === dayKey(now) ? [{ ...next, id: s.id, name: s.name }] : [];
  });
  const { timer } = state;
  const live = timer.phase === 'focus' && timer.status !== 'idle' ? timer.startedAt : null;
  const total = sessions.reduce((sum, s) => sum + s.focusedMs, 0);
  const summary = sessions.length ? `${sessions.length} focus ${sessions.length === 1 ? 'session' : 'sessions'} today, ${formatDuration(total)} in total` : 'No focus sessions yet today';

  return (
    <figure className="ribbon">
      <div className="ribbon-strip" role="img" aria-label={summary}>
        {[6, 12, 18].map((h) => <i key={h} className="ribbon-hour" style={{ left: `${(h / 24) * 100}%` }} />)}
        {planned.map((p) => <span key={p.id} className="planned" title={`${p.name}, ${time(p.start)}`} style={{ left: pos(p.start), width: width(p.start, p.end) }} />)}
        {sessions.map((s) => (
          <span key={s.id} className={s.completed ? 'session' : 'session partial'} title={`${s.label || 'Focus'}, ${time(s.startedAt)}, ${formatDuration(s.focusedMs)}`}
            style={{ left: pos(s.startedAt), width: width(s.startedAt, s.endedAt) }} />
        ))}
        {live !== null && <span className="session live" style={{ left: pos(live), width: width(live, now) }} />}
        <b className="ribbon-now" style={{ left: pos(now) }} />
      </div>
      <div className="ribbon-scale muted small" aria-hidden="true">
        {['Midnight', '6 am', 'Noon', '6 pm', 'Midnight'].map((label, i) => <span key={i} style={{ left: `${i * 25}%` }}>{label}</span>)}
      </div>
    </figure>
  );
}
