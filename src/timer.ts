export const durations = [5, 15, 25, 45, 60];
export const minute = 60_000;

export interface TimerState {
  minutes: number;
  remainingMs: number;
  deadline: number | null;
}

export function ready(minutes: number): TimerState {
  return { minutes, remainingMs: minutes * minute, deadline: null };
}

export function restoreTimer(text: string | null): TimerState {
  const fallback = ready(25);
  if (!text) return fallback;

  try {
    const saved: TimerState = JSON.parse(text);
    if (!saved || !durations.includes(saved.minutes)) return fallback;
    const { minutes, remainingMs, deadline } = saved;
    if (!Number.isFinite(remainingMs) || remainingMs <= 0 || remainingMs > minutes * minute) return fallback;
    if (deadline !== null && (!Number.isSafeInteger(deadline) || deadline <= 0)) return fallback;

    return { minutes, remainingMs, deadline };
  } catch {
    return fallback;
  }
}

export function timeLeft(timer: TimerState, now: number) {
  if (timer.deadline === null) return timer.remainingMs;
  return Math.max(0, Math.min(timer.minutes * minute, timer.deadline - now));
}

export function timerStatus(timer: TimerState, remaining: number) {
  if (timer.deadline !== null) return remaining === 0 ? 'complete' : 'running';
  return remaining < timer.minutes * minute ? 'paused' : 'ready';
}

export function timerDigits(remaining: number) {
  const seconds = Math.ceil(remaining / 1000);
  const minutesPart = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secondsPart = String(seconds % 60).padStart(2, '0');
  return `${minutesPart}:${secondsPart}`;
}
