import type { ReactNode } from 'react';
import { mount } from '../ui/mount';
import { useApp } from '../ui/useApp';
import { Blocklists } from './Blocklists';
import { Data } from './Data';
import { GoalSettings, TimerSettings, UsageSettings } from './Preferences';
import { Schedules } from './Schedules';
import './options.css';

function Options() {
  const { state, error, run } = useApp();
  if (!state) return <div className="skeleton">Loading</div>;
  const p = { state, run };
  const sections: [string, string, ReactNode][] = [
    ['blocklists', 'Blocklists', <Blocklists {...p} />],
    ['timer', 'Timer', <TimerSettings {...p} />],
    ['goals', 'Daily goals', <GoalSettings {...p} />],
    ['schedule', 'Schedule', <Schedules {...p} />],
    ['usage', 'Website usage', <UsageSettings {...p} />],
    ['data', 'Theme and data', <Data {...p} />],
  ];
  return (
    <div className="options">
      <nav aria-label="Settings sections">
        <h1>Settings</h1>
        {sections.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}
        <a href="newtab.html">Back to dashboard</a>
      </nav>
      <main>
        {sections.map(([id, name, body]) => <section key={id} id={id} className="stack" aria-label={name}><h2>{name}</h2>{body}</section>)}
      </main>
      {error && <p className="toast" role="alert">{error}</p>}
    </div>
  );
}

mount(<Options />);
