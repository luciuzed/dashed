import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareImage } from '../src/image.ts';
import { initialLayout, moveRect, placeImage, resetWidgetPositions } from '../src/layout.ts';

const ids = ['clock', 'tasks', 'note', 'calendar', 'focus'];
const layout = initialLayout(1180, ids);
const image = { name: 'Photo', source: 'data:image/webp;base64,fixture', cropped: false };

function photo(width = 800, height = 450) {
  return placeImage(layout, 1180, 'image-photo', image, width, height);
}

test('two photos with the same proportions get the same frame', () => {
  const small = photo(16, 9);
  const large = photo(8000, 4500);

  assert.equal(small.width, large.width);
  assert.equal(small.height, large.height);
  assert.ok(Math.abs(large.height - large.width * 9 / 16) <= 1);
  assert.ok(large.width <= 360);
});

test('a new photo sits below the existing widgets', () => {
  const bottom = Math.max(...layout.map(rect => rect.y + rect.height));

  assert.equal(photo().y, bottom + 16);
});

test('only resizing crops a photo', () => {
  const moved = moveRect(photo(), 'move', 20, 10);
  const resized = moveRect(moved, 's', 0, 100);

  assert.equal(moved.image.cropped, false);
  assert.equal(resized.image.cropped, true);
  assert.equal(resized.height, moved.height + 100);
});

test('reset keeps photos with their chosen size and position', () => {
  const moved = moveRect(photo(), 'move', 35, 75);

  const reset = resetWidgetPositions([...layout, moved], 1180, ids);

  assert.deepEqual(reset.at(-1), moved);
});

test('an oversized image is rejected before it is decoded', async () => {
  const file = { size: 64 * 1024 * 1024 + 1 };

  await assert.rejects(prepareImage(file), /64 MB/);
});
