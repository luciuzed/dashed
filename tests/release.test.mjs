import assert from 'node:assert/strict';
import test from 'node:test';
import { nextVersion } from '../.github/release.mjs';

test('start at v1.0.0 without any tags', () => {
  assert.equal(nextVersion([]), '1.0.0');
});

test('ignore other major versions and prereleases', () => {
  const tags = ['v0.4.2', 'v2.0.0', 'v1.2.3-beta', 'v1.4.0+build'];
  assert.equal(nextVersion(tags), '1.0.0');
});

test('malformed tags neither bump the version nor block a release', () => {
  const invalid = ['v1.02.3', 'v1.2.03', 'v1..3', 'v1.2.', 'v1.2', 'v1.2.3.4', 'v1.-2.3', 'v1.2.1e3'];
  assert.equal(nextVersion(['v1.0.0', ...invalid], invalid), '1.0.1');
});

test('compare minor and patch numbers numerically across all tags', () => {
  const tags = ['v1.10.9', 'v1.10.11', 'v1.9.32'];
  assert.equal(nextVersion(tags), '1.10.12');
});

test('skip an already tagged push', () => {
  assert.equal(nextVersion(['v1.0.0'], ['v1.0.0']), null);
  assert.equal(nextVersion(['v1.0.0'], ['v1.0.1-rc']), '1.0.1');
});

test('use the last MSI patch number before starting a new minor version', () => {
  assert.equal(nextVersion(['v1.0.65534']), '1.0.65535');
  assert.equal(nextVersion(['v1.0.65535']), '1.1.0');
});

test('stop after the last available v1 installer version', () => {
  assert.equal(nextVersion(['v1.255.65534']), '1.255.65535');
  assert.throws(() => nextVersion(['v1.255.65535']), /No more Windows installer versions/);
});
