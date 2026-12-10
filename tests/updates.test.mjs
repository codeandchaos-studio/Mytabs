import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, isTrustedReleaseUrl, pickReleaseZip, REPO } from '../js/updates.js';

test('REPO points to official codeandchaos-studio/Mytabs repository', () => {
  assert.equal(REPO, 'codeandchaos-studio/Mytabs');
});

test('compareVersions handles semantic and short tags consistently', () => {
  assert.equal(compareVersions('v1', '1.0.0'), 0);
  assert.ok(compareVersions('1.0.1', '1.0.0') > 0);
  assert.ok(compareVersions('1.2.0', '1.1.9') > 0);
  assert.ok(compareVersions('1.0.0', '1.0.1') < 0);
});

test('pickReleaseZip selects Chrome unpacked MyTabs.zip over Edge Store archive', () => {
  const chosen = pickReleaseZip([
    { name: 'MyTabs-Edge-v1.0.1.zip', browser_download_url: 'https://github.com/codeandchaos-studio/Mytabs/releases/download/v1.0.1/MyTabs-Edge-v1.0.1.zip' },
    { name: 'MyTabs-Chrome-v1.0.1.zip', browser_download_url: 'https://github.com/codeandchaos-studio/Mytabs/releases/download/v1.0.1/MyTabs-Chrome-v1.0.1.zip' },
    { name: 'MyTabs.zip', browser_download_url: 'https://github.com/codeandchaos-studio/Mytabs/releases/download/v1.0.1/MyTabs.zip' },
  ]);
  assert.match(chosen, /\/MyTabs\.zip$/);
});

test('isTrustedReleaseUrl permits official repository and GitHub release asset CDN only', () => {
  assert.equal(isTrustedReleaseUrl(`https://github.com/${REPO}/releases/latest/download/MyTabs.zip`), true);
  assert.equal(isTrustedReleaseUrl('https://objects.githubusercontent.com/github-production-release-asset-123/MyTabs.zip'), true);
  assert.equal(isTrustedReleaseUrl('https://release-assets.githubusercontent.com/123/MyTabs.zip'), true);

  assert.equal(isTrustedReleaseUrl(`http://github.com/${REPO}/releases/latest/download/MyTabs.zip`), false);
  assert.equal(isTrustedReleaseUrl('https://github.com/other-owner/other-repo/releases/download/v1/MyTabs.zip'), false);
  assert.equal(isTrustedReleaseUrl('https://example.com/MyTabs.zip'), false);
  assert.equal(isTrustedReleaseUrl('javascript:alert(1)'), false);
});
