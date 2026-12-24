import { Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Blocklist, State } from '../core/schema';
import type { Run } from '../ui/useApp';
import { askFor, siteRequest, useGranted } from './permissions';

function List({ list, run }: { list: Blocklist; run: Run }) {
  const [input, setInput] = useState('');
  const [name, setName] = useState(list.name);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await run({ type: 'site.add', listId: list.id, input })) setInput('');
  };
  const rename = async () => {
    if (name.trim() === list.name || !(await run({ type: 'list.update', id: list.id, name }))) setName(list.name);
  };
  return (
    <li className="panel stack">
      <div className="row wrap">
        <input className="grow list-name" aria-label="List name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void rename()} />
        <select aria-label={`When to block ${list.name}`} value={list.mode} onChange={(e) => void run({ type: 'list.update', id: list.id, mode: e.target.value as Blocklist['mode'] })}>
          <option value="focus">Block during focus</option>
          <option value="always">Always block</option>
          <option value="off">Off</option>
        </select>
        <button className="btn quiet icon" aria-label={`Delete list ${list.name}`}
          onClick={() => { if (!list.sites.length || confirm(`Delete “${list.name}” and its ${list.sites.length} websites?`)) void run({ type: 'list.remove', id: list.id }); }}>
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      <form className="row" onSubmit={(e) => void add(e)}>
        <input aria-label={`Add websites to ${list.name}`} placeholder="youtube.com, reddit.com" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className="btn" disabled={!input.trim()}>Add</button>
      </form>
      {list.sites.length === 0 ? <p className="muted small">No websites yet. Subdomains are included, so youtube.com also covers m.youtube.com.</p> : (
        <ul className="chips">
          {list.sites.map((site) => (
            <li key={site}>{site}<button aria-label={`Remove ${site}`} onClick={() => void run({ type: 'site.remove', listId: list.id, site })}><X size={13} aria-hidden /></button></li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function Blocklists({ state, run }: { state: State; run: Run }) {
  const [name, setName] = useState('');
  const sites = [...new Set(state.blocklists.flatMap((l) => l.sites))];
  const friendly = useGranted(siteRequest(sites));
  return (
    <>
      <ul className="stack">{state.blocklists.map((l) => <List key={l.id} list={l} run={run} />)}</ul>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void run({ type: 'list.add', name }).then((ok) => ok && setName('')); }}>
        <input aria-label="New list name" placeholder="New list, like Games" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={!name.trim()}>Create list</button>
      </form>
      {sites.length > 0 && (
        <div className="panel stack">
          <h3>Blocked page</h3>
          {friendly ? <p>Blocked websites open a FocusFlow page with your time left. Tabs that are already open switch to it too.</p> : (
            <>
              <p>Blocking works now, using Chrome’s own “blocked” screen. If you allow access to the {sites.length === 1 ? 'website' : `${sites.length} websites`} on your lists, you get a page with your time left instead, and tabs that are already open are blocked too.</p>
              <p className="muted small">Chrome will say FocusFlow can read those sites. It never reads page content.</p>
              <div><button className="btn" onClick={() => void askFor(siteRequest(sites))}>Allow access to these websites</button></div>
            </>
          )}
        </div>
      )}
    </>
  );
}
