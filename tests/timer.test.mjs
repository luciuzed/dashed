import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ready, restoreTimer, timeLeft, timerDigits, timerStatus } from '../src/timer.ts';

test('a paused timer keeps its time while the app is closed', () => {
  const saved = { ...ready(5), remainingMs: 42_010 };
  const timer = restoreTimer(JSON.stringify(saved));

  const remaining = timeLeft(timer, 500_000);

  assert.equal(remaining, 42_010);
  assert.equal(timerStatus(timer, remaining), 'paused');
  assert.equal(timerDigits(remaining), '00:43');
});

test('a missed deadline reads zero when the app reopens', () => {
  const timer = { ...ready(15), deadline: 900_000 };

  const remaining = timeLeft(timer, 910_000);

  assert.equal(timerDigits(remaining), '00:00');
  assert.equal(timerStatus(timer, remaining), 'complete');
});

test('moving the clock back cannot exceed the session duration', () => {
  const timer = { ...ready(60), deadline: 4_000_000 };

  const remaining = timeLeft(timer, 100);

  assert.equal(timerDigits(remaining), '60:00');
});

test('invalid saved timers fall back to 25 minutes', () => {
  const invalid = { ...ready(5), remainingMs: -1 };

  assert.deepEqual(restoreTimer(JSON.stringify(invalid)), ready(25));
  assert.deepEqual(restoreTimer('{'), ready(25));
});
