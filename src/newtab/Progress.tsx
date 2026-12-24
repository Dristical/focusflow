import { formatDuration, recentDays } from '../core/dates';
import type { State } from '../core/schema';
import { useNow } from '../ui/useApp';
import { goalStreak, statsByDay, todayStats } from '../core/stats';

function Goal({ name, value, goal, text }: { name: string; value: number; goal: number; text: string }) {
  return (
    <div className="goal">
      <div className="row"><span className="grow">{name}</span><span className="muted small">{text}</span></div>
      <progress max={goal} value={Math.min(value, goal)} aria-label={name} />
    </div>
  );
}

export function Goals({ state }: { state: State }) {
  const today = todayStats(state, useNow(30_000));
  const { goalFocusMinutes, goalTasks } = state.settings;
  return (
    <>
      <Goal name="Focus time" value={today.focusMs} goal={goalFocusMinutes * 60_000} text={`${formatDuration(today.focusMs)} of ${formatDuration(goalFocusMinutes * 60_000)}`} />
      <Goal name="Tasks finished" value={today.tasksDone} goal={goalTasks} text={`${today.tasksDone} of ${goalTasks}`} />
    </>
  );
}

export function FocusChart({ state, days: count }: { state: State; days: number }) {
  const days = statsByDay(state.history, state.tasks, recentDays(useNow(30_000), count));
  const total = days.reduce((sum, d) => sum + d.focusMs, 0);
  const goal = state.settings.goalFocusMinutes * 60_000;
  const top = Math.max(goal, ...days.map((d) => d.focusMs)) * 1.08;
  const streak = goalStreak(days, state.settings);
  const date = (day: string) => new Date(`${day}T12:00`);
  if (total === 0) return <p className="muted small">Finish a focus session and it will show up here.</p>;
  return (
    <>
      <p>{formatDuration(total)} in the last {count} days.{streak > 1 && ` You have met your goal ${streak} days in a row.`}</p>
      <ul className="chart" data-dense={count > 7}>
        <li className="chart-goal" aria-hidden="true" style={{ bottom: `calc(20px + (100% - 20px) * ${goal / top})` }} />
        {days.map((d, i) => (
          <li key={d.day} title={`${date(d.day).toLocaleDateString()}: ${formatDuration(d.focusMs)}`}>
            <span className="sr">{date(d.day).toLocaleDateString()}: {formatDuration(d.focusMs)}</span>
            <i style={{ height: `${(d.focusMs / top) * 100}%` }} data-met={d.focusMs >= goal} />
            <small aria-hidden="true">{count <= 7 ? date(d.day).toLocaleDateString([], { weekday: 'short' }) : i % 5 === 4 ? date(d.day).getDate() : ''}</small>
          </li>
        ))}
      </ul>
      <p className="muted small">The dashed line is your daily goal.</p>
    </>
  );
}
