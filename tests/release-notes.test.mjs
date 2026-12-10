import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractChangelogBullets, buildReleaseBody } from '../scripts/release-notes.mjs';

test('extractChangelogBullets reads the requested version section only', () => {
  const sample = fs.readFileSync('CHANGELOG.md', 'utf8');
  const v110 = extractChangelogBullets(sample, 'v1.1.0');
  assert.ok(v110.length >= 6);
  assert.ok(v110.some((line) => line.includes('Bigger Browser Tab Icon')));
  assert.ok(v110.some((line) => line.includes('Real Google Profile Photos')));

  assert.equal(extractChangelogBullets(sample, 'v1.0.1').length, 0);

  const v100 = extractChangelogBullets(sample, 'v1.0.0');
  assert.ok(v100.length >= 6);
  assert.ok(v100.some((line) => line.includes('Brand New Look')));
});

test('buildReleaseBody falls back cleanly when CHANGELOG lacks a new tag', () => {
  const body = buildReleaseBody({
    tag: 'v1.2.0',
    version: '1.2.0',
    changelogText: '## v1.1.0\n- Older change.\n',
    fallbackBullets: ['- Faster startup when opening a new tab'],
  });
  assert.match(body, /## MyTabs v1\.2\.0 \(tabs refined\)/);
  assert.match(body, /What's New & Key Features/);
  assert.match(body, /Faster startup when opening a new tab/);
  assert.match(body, /MyTabs-Chrome-v1\.2\.0\.zip/);
});
