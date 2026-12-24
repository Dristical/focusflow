import { Pause, Play, SkipForward, Square } from 'lucide-react';
import { useState } from 'react';
import { formatClock } from '../core/dates';
import type { Phase, State } from '../core/schema';
import { remaining } from '../core/timer';
import { useNow, type Run } from './useApp';

export const PHASE_NAMES: Record<Phase, string> = { focus: 'Focus', shortBreak: 'Short break', longBreak: 'Long break' };

export function TimerPanel({ state, run, askLabel = false }: { state: State; run: Run; askLabel?: boolean }) {
  const now = useNow();
  const { timer, settings } = state;
  const [minutes, setMinutes] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [label, setLabel] = useState('');

  const running = timer.status === 'running';
  const choosing = timer.status === 'idle' && timer.phase === 'focus';
  const customValue = custom === '' ? null : Number(custom);
  const customBad = customValue !== null && (!Number.isInteger(customValue) || customValue < 1 || customValue > 240);
  const chosen = customValue ?? minutes ?? settings.focusMinutes;
  const left = choosing ? (customBad ? 0 : chosen * 60_000) : remaining(timer, now);
  const progress = choosing ? 0 : 1 - left / timer.durationMs;
  const [minutesLeft, secondsLeft] = formatClock(left).split(':');
  const presets = [...new Set([15, settings.focusMinutes, 50])].sort((a, b) => a - b);

  const start = () => void run(choosing ? { type: 'timer.start', minutes: chosen, label } : { type: 'timer.start' });

  return (
    <section className="timer" data-running={running} data-phase={timer.phase} aria-label="Timer">
      <p className="muted">
        {PHASE_NAMES[timer.phase]}
        {timer.status === 'paused' && ', paused'}
        {timer.label && !choosing && `: ${timer.label}`}
      </p>
      <div className="timer-clock" role="timer" data-testid="clock">{minutesLeft}<span className="colon">:</span>{secondsLeft}</div>
      <div className="timer-track" aria-hidden="true"><div style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress))})` }} /></div>
      {choosing && (
        <div className="row wrap">
          <div className="lengths" role="group" aria-label="Session length">
            {presets.map((m) => (
              <button key={m} className="btn" aria-pressed={!custom && chosen === m} onClick={() => { setMinutes(m); setCustom(''); }}>{m} min</button>
            ))}
          </div>
          <input
            aria-label="Custom length in minutes" placeholder="Other" inputMode="numeric" value={custom} aria-invalid={customBad}
            onChange={(e) => setCustom(e.target.value.trim())} style={{ width: 72, minHeight: 30 }}
          />
        </div>
      )}
      {choosing && customBad && <p className="error" role="alert">Use a whole number from 1 to 240</p>}
      {choosing && askLabel && (
        <input aria-label="What are you working on?" placeholder="What are you working on?" maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !customBad) start(); }} />
      )}
      <div className="row">
        {running ? (
          <button className="btn primary" onClick={() => void run({ type: 'timer.pause' })}><Pause size={16} aria-hidden />Pause</button>
        ) : (
          <button className="btn primary" disabled={choosing && customBad} onClick={start}>
            <Play size={16} aria-hidden />
            {timer.status === 'paused' ? 'Resume' : timer.phase === 'focus' ? 'Start focus' : 'Start break'}
          </button>
        )}
        {timer.status !== 'idle' && <button className="btn" onClick={() => void run({ type: 'timer.stop' })}><Square size={14} aria-hidden />Stop</button>}
        {(timer.phase !== 'focus' || timer.status !== 'idle') && (
          <button className="btn quiet" onClick={() => void run({ type: 'timer.skip' })}><SkipForward size={16} aria-hidden />Skip</button>
        )}
      </div>
    </section>
  );
}
