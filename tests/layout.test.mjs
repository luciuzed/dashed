import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialLayout, moveRect, toFront, withAvailableWidgets } from '../src/layout.ts';

const ids = ['clock', 'tasks', 'note', 'media', 'stats', 'calendar', 'focus'];

test('narrow windows stack every widget at full width', () => {
  const layout = initialLayout(380, ids);

  assert.equal(layout.length, ids.length);
  assert.ok(layout.every(rect => rect.x === 0 && rect.width === 380));
});

test('the focus timer sits below the calendar on wide screens', () => {
  const layout = initialLayout(1100, ids);
  const calendar = layout.find(rect => rect.widgetId === 'calendar');
  const focus = layout.find(rect => rect.widgetId === 'focus');

  assert.equal(focus.x, calendar.x);
  assert.ok(focus.y >= calendar.y + calendar.height);
});

test('an existing layout gains missing widgets without moving the others', () => {
  const saved = initialLayout(1100, ids.filter(id => id !== 'focus'));

  const updated = withAvailableWidgets(saved, 380, ids);

  assert.deepEqual(updated.slice(0, saved.length), saved);
  assert.equal(updated.at(-1).widgetId, 'focus');
  assert.equal(updated.at(-1).z, ids.length);
});

test('a move can overlap another widget and keep fractional coordinates', () => {
  const [clock] = initialLayout(1100, ids);

  const moved = moveRect(clock, 'move', 246.25, 29.625);

  assert.equal(moved.x, 246.25);
  assert.equal(moved.y, 29.625);
  assert.equal(moved.width, clock.width);
});

test('bringing a widget forward keeps distinct layers', () => {
  const layout = initialLayout(1100, ids);

  const raised = toFront(layout, 'clock');
  const layers = raised.map(rect => rect.z);

  assert.equal(raised[0].z, ids.length);
  assert.equal(new Set(layers).size, ids.length);
});

test('the opposite corner stays fixed at the minimum notepad size', () => {
  const rect = { widgetId: 'note', x: 204.5, y: 140, width: 350, height: 250, z: 1 };

  const resized = moveRect(rect, 'nw', 300, 300);

  assert.equal(resized.x + resized.width, 554.5);
  assert.equal(resized.y + resized.height, 390);
  assert.equal(resized.width, 280);
  assert.equal(resized.height, 215);
});
