import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayId, monthWeeks } from '../src/calendar.ts';

test('a Saturday start and a Monday finish can span six rows', () => {
  const weeks = monthWeeks(new Date(2026, 7, 31));
  const first = weeks[0];
  const last = weeks.at(-1);

  assert.equal(weeks.length, 6);
  assert.equal(first[5], null);
  assert.equal(dayId(first[6]), '2026-08-01');
  assert.equal(dayId(last[1]), '2026-08-31');
  assert.equal(last[2], null);
});

test('February includes leap day in 2028', () => {
  const days = monthWeeks(new Date(2028, 1, 1)).flat().filter(Boolean);

  assert.equal(days.length, 29);
  assert.equal(dayId(days.at(-1)), '2028-02-29');
});

test('a month starting on Sunday needs no leading spaces', () => {
  const weeks = monthWeeks(new Date(2026, 1, 12));

  assert.equal(weeks.length, 4);
  assert.equal(dayId(weeks[0][0]), '2026-02-01');
});
