import { useState } from 'react';
import { formatClock } from '../core/dates';
import { activeSites, matchesSite, normalizeSite } from '../core/sites';
import { isFocusing, remaining } from '../core/timer';
import { mount } from '../ui/mount';
import { useApp, useNow } from '../ui/useApp';
import './blocked.css';

function Blocked() {
  const { state } = useApp();
  const now = useNow();
  // The address bar is untrusted input, so it goes through the same parser as anything typed.
  const [site] = useState(() => normalizeSite(new URLSearchParams(location.search).get('site') ?? ''));
  if (!state) return <div className="skeleton">Loading</div>;
  const focusing = isFocusing(state.timer);
  const blocked = site !== null && activeSites(state.blocklists, focusing).some((s) => matchesSite(site, s));
  const open = state.tasks.find((t) => t.doneAt === null);

  if (site && !blocked) {
    return (
      <main className="blocked">
        <h1>{site} is open again</h1>
        <a className="btn primary" href={`https://${site}/`}>Go to {site}</a>
      </main>
    );
  }
  return (
    <main className="blocked">
      <h1>{site ?? 'This site'} is on your blocklist</h1>
      {focusing ? (
        <>
          <p className="blocked-clock" role="timer">{formatClock(remaining(state.timer, now))}</p>
          <p className="muted">left in this focus session{state.timer.label && `: ${state.timer.label}`}</p>
        </>
      ) : (
        <p className="muted">It is blocked all the time. You can change that in settings.</p>
      )}
      {open && <p>Next on your list: <strong>{open.title}</strong></p>}
      <div className="row">
        <a className="btn primary" href="newtab.html">Open dashboard</a>
        <button className="btn" onClick={() => void chrome.runtime.openOptionsPage()}>Edit blocklists</button>
      </div>
    </main>
  );
}

mount(<Blocked />);
