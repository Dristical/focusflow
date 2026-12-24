import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { dayKey } from '../core/dates';
import type { State } from '../core/schema';
import { tasksForToday } from '../core/stats';
import { useNow, type Run } from './useApp';

export function TaskList({ state, run }: { state: State; run: Run }) {
  const [title, setTitle] = useState('');
  const today = dayKey(useNow(30_000));
  const tasks = tasksForToday(state.tasks, today);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await run({ type: 'task.add', title })) setTitle('');
  };
  return (
    <>
      <form className="row" onSubmit={(e) => void add(e)}>
        <input aria-label="New task" placeholder="Add a task for today" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn" disabled={!title.trim()}><Plus size={16} aria-hidden />Add</button>
      </form>
      {tasks.length === 0 ? (
        <p className="muted small">Nothing planned yet. Add the one thing that matters most today.</p>
      ) : (
        <ul className="tasks">
          {tasks.map((t) => (
            <li key={t.id}>
              <label>
                <input type="checkbox" checked={t.doneAt !== null} onChange={() => void run({ type: 'task.toggle', id: t.id })} />
                <span className={t.doneAt !== null ? 'done' : ''}>{t.title}</span>
              </label>
              {t.day < today && t.doneAt === null && <span className="muted small">carried over</span>}
              <button className="btn quiet icon" aria-label={`Delete ${t.title}`} onClick={() => void run({ type: 'task.remove', id: t.id })}><X size={15} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
