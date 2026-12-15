import { useEffect, useState } from 'preact/hooks';
import { Icon } from './icons';

const durations = [5, 15, 25, 45, 60];
const storageKey = 'dashed.focus-timer.v1';
const minute = 60_000;

interface TimerState {
  minutes: number;
  remainingMs: number;
  deadline: number | null;
}

const ready = (minutes: number): TimerState => ({ minutes, remainingMs: minutes * minute, deadline: null });

function readTimer(): TimerState {
  try {
    const saved: Partial<TimerState> | null = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (saved?.minutes !== undefined && durations.includes(saved.minutes) &&
        typeof saved.remainingMs === 'number' && saved.remainingMs > 0 && saved.remainingMs <= saved.minutes * minute &&
        (saved.deadline === null || (Number.isSafeInteger(saved.deadline) && Number(saved.deadline) > 0))) {
      return { minutes: saved.minutes, remainingMs: saved.remainingMs, deadline: saved.deadline ?? null };
    }
  } catch {
    // The timer can run without browser storage.
  }
  return ready(25);
}

export function FocusTimer() {
  const [timer, setTimer] = useState(readTimer);
  const [now, setNow] = useState(Date.now);
  const duration = timer.minutes * minute;
  const remaining = timer.deadline === null ? timer.remainingMs : Math.max(0, Math.min(duration, timer.deadline - now));
  const complete = timer.deadline !== null && remaining === 0;
  const running = timer.deadline !== null && !complete;
  const paused = timer.deadline === null && remaining < duration;
  const seconds = Math.ceil(remaining / 1000);
  const digits = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  useEffect(() => {
    const deadline = timer.deadline;
    if (deadline === null) return;
    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timeout);
      const instant = Date.now();
      setNow(instant);
      const left = deadline - instant;
      if (left > 0 && !document.hidden) timeout = setTimeout(tick, left % 1000 || 1000);
    };
    tick();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [timer.deadline]);

  function update(next: TimerState) {
    setTimer(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { /* The current session still works. */ }
  }

  function toggle() {
    const instant = Date.now();
    setNow(instant);
    if (running && timer.deadline !== null) {
      const left = Math.min(duration, timer.deadline - instant);
      if (left > 0) update({ ...timer, remainingMs: left, deadline: null });
    } else {
      const remainingMs = complete ? duration : timer.remainingMs;
      update({ ...timer, remainingMs, deadline: instant + remainingMs });
    }
  }

  return <div class="focus-body">
    <div class="focus-readout">
      <span class="focus-digits numeric" role="timer" aria-label="Time remaining">{digits}</span>
      <span class="focus-status" role="status">{complete ? 'Time’s up' : running ? 'Focusing' : paused ? 'Paused' : 'Ready'}</span>
    </div>
    <progress class="focus-progress" aria-label="Focus session progress" value={duration - remaining} max={duration} />
    <div class="focus-controls">
      <select aria-label="Focus duration" disabled={running || paused} value={timer.minutes}
        onChange={event => update(ready(Number(event.currentTarget.value)))}>
        {durations.map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
      </select>
      <button class="button primary" onClick={toggle}>{running ? 'Pause' : paused ? 'Resume' : 'Start'}</button>
      <button class="icon-button secondary" title="Reset timer" aria-label="Reset timer" disabled={!running && !paused && !complete}
        onClick={() => update(ready(timer.minutes))}><Icon name="reset" size={16} /></button>
    </div>
  </div>;
}
