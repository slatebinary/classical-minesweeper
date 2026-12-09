import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, isNewerVersion, shouldShowUpdate } from '../src/version.js';

test('compares semantic-version components numerically', () => {
  assert.equal(compareVersions('1.2.10', '1.2.9'), 1);
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.equal(compareVersions('1.2.2', '1.2.3'), -1);
});

test('rejects malformed or unsafe semantic versions', () => {
  for (const invalid of ['', 'v1.2.3', '1.2', '1.2.3-beta', '01.2.3', '1.2.03', '9007199254740992.0.0', null]) {
    assert.equal(compareVersions(invalid, '1.2.3'), null, `Expected ${String(invalid)} to be rejected`);
  }
  assert.equal(compareVersions('1.2.3', '1.2.3.0'), null);
});

test('only a strictly newer worker version qualifies as an update', () => {
  assert.equal(isNewerVersion('1.2.4', '1.2.3'), true);
  assert.equal(isNewerVersion('1.2.3', '1.2.3'), false);
  assert.equal(isNewerVersion('1.2.2', '1.2.3'), false);
  assert.equal(isNewerVersion('unknown', '1.2.3'), false);
});

test('a dismissed version stays hidden until a newer release is available', () => {
  assert.equal(shouldShowUpdate('1.2.4', '1.2.3', '1.2.4'), false);
  assert.equal(shouldShowUpdate('1.2.3', '1.2.3', '1.2.4'), false);
  assert.equal(shouldShowUpdate('1.2.5', '1.2.3', '1.2.4'), true);
  assert.equal(shouldShowUpdate('1.2.4', '1.2.3', null), true);
  assert.equal(shouldShowUpdate('1.2.5', '1.2.3', 'invalid'), true);
  assert.equal(shouldShowUpdate('1.2.4', '1.2.3', '1.2.4', true), true);
  assert.equal(shouldShowUpdate('1.2.3', '1.2.3', null, true), false);
});
