import { useEffect, useState } from 'preact/hooks';
import { Icon } from './icons';
import { durations, minute, ready, restoreTimer, timeLeft, timerDigits, timerStatus, type TimerState } from './timer';

const storageKey = 'dashed.focus-timer.v1';
const labels = { ready: 'Ready', running: 'Focusing', paused: 'Paused', complete: 'Time’s up' };
const buttons = { ready: 'Start', running: 'Pause', paused: 'Resume', complete: 'Start' };

function readTimer() {
  try {
    return restoreTimer(localStorage.getItem(storageKey));
  } catch {
    return ready(25);
  }
}

export function FocusTimer() {
  const [timer, setTimer] = useState(readTimer);
  const [now, setNow] = useState(Date.now);
  const duration = timer.minutes * minute;
  const remaining = timeLeft(timer, now);
  const status = timerStatus(timer, remaining);
  const running = status === 'running';
  const paused = status === 'paused';
  const digits = timerDigits(remaining);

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
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // A session can run even if this WebView has no free storage.
    }
  }

  function toggle() {
    const instant = Date.now();
    setNow(instant);

    if (running) {
      const left = timeLeft(timer, instant);
      if (left > 0) update({ ...timer, remainingMs: left, deadline: null });
      return;
    }

    const remainingMs = status === 'complete' ? duration : timer.remainingMs;
    update({ ...timer, remainingMs, deadline: instant + remainingMs });
  }

  return <div class="focus-body">
    <div class="focus-readout">
      <span class="focus-digits numeric" role="timer" aria-label="Time remaining">{digits}</span>
      <span class="focus-status" role="status">{labels[status]}</span>
    </div>
    <progress class="focus-progress" aria-label="Focus session progress" value={duration - remaining} max={duration} />
    <div class="focus-controls">
      <select aria-label="Focus duration" disabled={running || paused} value={timer.minutes}
        onChange={event => update(ready(Number(event.currentTarget.value)))}>
        {durations.map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
      </select>
      <button class="button primary" onClick={toggle}>{buttons[status]}</button>
      <button class="icon-button secondary" title="Reset timer" aria-label="Reset timer" disabled={status === 'ready'}
        onClick={() => update(ready(timer.minutes))}><Icon name="reset" size={16} /></button>
    </div>
  </div>;
}
