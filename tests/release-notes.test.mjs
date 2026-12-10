import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractChangelogBullets, buildReleaseBody } from '../scripts/release-notes.mjs';

test('extractChangelogBullets reads the requested version section only', () => {
  const sample = fs.readFileSync('CHANGELOG.md', 'utf8');
  const v101 = extractChangelogBullets(sample, 'v1.0.1');
  assert.equal(v101.length, 1);
  assert.match(v101[0], /Bigger Browser Tab Icon/);

  const v100 = extractChangelogBullets(sample, 'v1.0.0');
  assert.ok(v100.length >= 6);
  assert.ok(v100.some((line) => line.includes('Brand New Look')));
});

test('buildReleaseBody falls back cleanly when CHANGELOG lacks a new tag', () => {
  const body = buildReleaseBody({
    tag: 'v1.0.2',
    version: '1.0.2',
    changelogText: '## v1.0.1\n- Older change.\n',
    fallbackBullets: ['- Faster startup when opening a new tab'],
  });
  assert.match(body, /## MyTabs v1\.0\.2 \(tabs refined\)/);
  assert.match(body, /What's New & Key Features/);
  assert.match(body, /Faster startup when opening a new tab/);
  assert.match(body, /MyTabs-Chrome-v1\.0\.2\.zip/);
});
