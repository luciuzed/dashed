import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeText } from '../src/draft.ts';

test('opening UTF-8 removes the marker and normalizes line endings', () => {
  const bytes = new TextEncoder().encode('\ufefffirst\r\nsecond\rthird');

  assert.equal(decodeText(bytes), 'first\nsecond\nthird');
});

test('both marked UTF-16 byte orders are supported', () => {
  const little = Uint8Array.of(0xff, 0xfe, 0xe9, 0);
  const big = Uint8Array.of(0xfe, 0xff, 0, 0xe9);

  assert.equal(decodeText(little), 'é');
  assert.equal(decodeText(big), 'é');
});

test('invalid byte sequences and binary files are rejected', () => {
  const incomplete = Uint8Array.of(0xff, 0xfe, 42);
  const binary = Uint8Array.of(65, 0, 66);

  assert.throws(() => decodeText(incomplete), { code: 'unsupported_text' });
  assert.throws(() => decodeText(binary), { code: 'unsupported_text' });
});
