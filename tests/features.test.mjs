import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialLayout, moveRect, placeImage, resetWidgetPositions, toFront, withAvailableWidgets } from '../src/layout.ts';
import { dayId, monthWeeks } from '../src/calendar.ts';

const ids = ['clock', 'media', 'stats', 'tasks', 'note', 'calendar'];

test('image tiles use dashboard dimensions and crop only after a resize', () => {
  const layout = initialLayout(1180, ids);
  const image = { name: 'Photo', source: 'data:image/webp;base64,fixture', cropped: false };
  const small = placeImage(layout, 1180, 'image-small', image, 16, 9);
  const large = placeImage(layout, 1180, 'image-large', image, 8000, 4500);
  assert.equal(small.width, large.width);
  assert.equal(small.height, large.height);
  assert.ok(Math.abs(large.height - large.width * 9 / 16) <= 1);
  assert.ok(large.width <= 360);
  assert.equal(large.y, Math.max(...layout.map(rect => rect.y + rect.height)) + 16);

  assert.equal(moveRect(large, 'move', 20, 10).image.cropped, false);
  const resized = moveRect(large, 's', 0, 100);
  assert.equal(resized.height, large.height + 100);
  assert.equal(resized.image.cropped, true);
  const reset = resetWidgetPositions([...layout, resized], 1180, ids);
  assert.deepEqual(reset.find(rect => rect.widgetId === large.widgetId), resized);
});

test('layout allows fractional placement and intentional overlap', () => {
  const layout = initialLayout(1100, ids);
  assert.equal(layout.length, 6);
  const clock = layout[0];
  const moved = moveRect(clock, 'move', 246.25, 29.625);
  assert.equal(moved.x, 246.25);
  assert.equal(moved.y, 29.625);
  assert.equal(moved.width, clock.width);
  assert.equal(toFront(layout, 'clock')[0].z, 6);
  assert.equal(new Set(toFront(layout, 'clock').map(rect => rect.z)).size, 6);
});

test('edge resizing preserves the opposite edge and respects minimums', () => {
  const rect = { widgetId: 'note', x: 204.5, y: 140, width: 350, height: 250, z: 1 };
  const resized = moveRect(rect, 'nw', 300, 300);
  assert.equal(resized.x + resized.width, 554.5);
  assert.equal(resized.y + resized.height, 390);
  assert.equal(resized.width, 280);
  assert.equal(resized.height, 215);
});

test('saved widget coordinates survive changes in available widgets', () => {
  const layout = initialLayout(1100, ids);
  assert.deepEqual(withAvailableWidgets(layout, 380, ids.filter(id => id !== 'calendar')), layout);
  const phone = initialLayout(380, ids);
  assert.ok(phone.every(rect => rect.x === 0 && rect.width === 380));
});

test('the focus timer fits the default rail and joins existing arrangements without moving widgets', () => {
  const saved = initialLayout(1100, ids);
  const available = [...ids, 'focus'];
  const updated = withAvailableWidgets(saved, 1100, available);
  assert.deepEqual(updated.slice(0, saved.length), saved);
  assert.equal(updated.at(-1).widgetId, 'focus');
  assert.equal(updated.at(-1).z, 7);

  const defaults = initialLayout(1100, available);
  const calendar = defaults.find(rect => rect.widgetId === 'calendar');
  const focus = defaults.find(rect => rect.widgetId === 'focus');
  assert.equal(focus.x, calendar.x);
  assert.ok(focus.y >= calendar.y + calendar.height);
});

test('month grid aligns a six-week month and includes leap day in February', () => {
  const august = monthWeeks(new Date(2026, 7, 31));
  assert.equal(august.length, 6);
  assert.deepEqual(august[0].map(date => date && dayId(date)), [
    null, null, null, null, null, null, '2026-08-01',
  ]);
  assert.deepEqual(august[5].map(date => date && dayId(date)), [
    '2026-08-30', '2026-08-31', null, null, null, null, null,
  ]);
  const february = monthWeeks(new Date(2028, 1, 1)).flat().filter(Boolean);
  assert.equal(february.length, 29);
  assert.equal(dayId(february.at(-1)), '2028-02-29');
});

