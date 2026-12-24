import { LayoutDashboard, Settings, ShieldBan } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { State } from '../core/schema';
import { matchesSite, normalizeSite } from '../core/sites';
import { mount } from '../ui/mount';
import { TaskList } from '../ui/TaskList';
import { TimerPanel } from '../ui/TimerPanel';
import { useApp, type Run } from '../ui/useApp';
import './popup.css';

/** Opening the popup grants one-time access to the current tab's address (`activeTab`). */
function BlockThisSite({ state, run }: { state: State; run: Run }) {
  const [host, setHost] = useState<string | null>(null);
  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab?.url && /^https?:/.test(tab.url)) setHost(normalizeSite(tab.url));
    });
  }, []);
  const list = state.blocklists[0];
  if (!host || !list) return null;
  const on = state.blocklists.find((l) => l.sites.some((s) => matchesSite(host, s)));
  if (on) return <p className="muted small">{host} is on your list “{on.name}”.</p>;
  return (
    <button className="btn" onClick={() => void run({ type: 'site.add', listId: list.id, input: host })}>
      <ShieldBan size={16} aria-hidden /><span className="clip">Block {host}</span>
    </button>
  );
}

function Popup() {
  const { state, error, run } = useApp();
  if (!state) return <div className="skeleton">Loading</div>;
  return (
    <main className="popup">
      <h1 className="sr">FocusFlow</h1>
      <TimerPanel state={state} run={run} />
      <BlockThisSite state={state} run={run} />
      {error && <p className="error" role="alert">{error}</p>}
      <section className="stack" aria-label="Today's tasks"><TaskList state={state} run={run} /></section>
      <nav className="row">
        <a className="btn quiet" href="newtab.html" target="_blank"><LayoutDashboard size={16} aria-hidden />Dashboard</a>
        <button className="btn quiet" onClick={() => void chrome.runtime.openOptionsPage()}><Settings size={16} aria-hidden />Settings</button>
      </nav>
    </main>
  );
}

mount(<Popup />);
