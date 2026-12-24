import { Settings } from 'lucide-react';
import { useState } from 'react';
import { minuteToTime } from '../core/dates';
import { nextScheduled } from '../core/schedule';
import { mount } from '../ui/mount';
import { TaskList } from '../ui/TaskList';
import { TimerPanel } from '../ui/TimerPanel';
import { useApp, useNow } from '../ui/useApp';
import { DayRibbon } from './DayRibbon';
import { History } from './History';
import { FocusChart, Goals } from './Progress';
import './newtab.css';

function Dashboard() {
  const { state, error, run } = useApp();
  const [view, setView] = useState<'today' | 'history'>('today');
  const now = useNow(30_000);
  if (!state) return <div className="skeleton">Loading</div>;
  const next = nextScheduled(state.schedules, now);
  
  return (
    <div className="dashboard">
      <header className="row wrap">
        <h1 className="grow">{new Date(now).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
        <nav className="row" aria-label="Views">
          <button className="btn quiet" aria-current={view === 'today'} onClick={() => setView('today')}>Today</button>
          <button className="btn quiet" aria-current={view === 'history'} onClick={() => setView('history')}>History</button>
          <a className="btn quiet" href="options.html"><Settings size={16} aria-hidden />Settings</a>
        </nav>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {view === 'history' ? <History state={state} /> : (
        <main className="stack today">
          <DayRibbon state={state} />
          <div className="columns">
            <div className="stack">
              <div className="panel focus-panel"><TimerPanel state={state} run={run} askLabel /></div>
              {next && <p className="muted">Next scheduled session: {next.schedule.name}, {new Date(next.at.start).toLocaleDateString([], { weekday: 'long' })} at {minuteToTime(next.schedule.startMinute)}</p>}
              <section className="panel stack"><h2>Tasks for today</h2><TaskList state={state} run={run} /></section>
            </div>
            <div className="stack">
              <section className="panel stack"><h2>Daily goals</h2><Goals state={state} /></section>
              <section className="panel stack"><h2>This week</h2><FocusChart state={state} days={7} /></section>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}

mount(<Dashboard />);
