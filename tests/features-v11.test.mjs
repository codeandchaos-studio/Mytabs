import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { parseListAccountsPayload, normalizeGoogleAvatar } from '../js/google-widget.js';
import { extractGoogleSearchQuery, mergeRecentSearches } from '../js/search.js';
import { normalizeCapturedNotification } from '../js/background.js';

const ROOT = process.cwd();

test('normalizeGoogleAvatar cleans Google profile photo URLs and ignores defaults', () => {
  assert.equal(
    normalizeGoogleAvatar('//lh3.googleusercontent.com/a/ACg8ocTest=s48-c'),
    'https://lh3.googleusercontent.com/a/ACg8ocTest=s128-c'
  );
  assert.equal(normalizeGoogleAvatar('https://lh3.googleusercontent.com/a/default-user'), '');
  assert.equal(normalizeGoogleAvatar('http://insecure.example.com/a.png'), '');
});

test('parseListAccountsPayload extracts display names, emails, and avatars from ListAccounts', () => {
  const payload = `)]}'\n["gaia.l.a.r",[["gaia.l.a",1,"Dharshan V","dharshan@gmail.com","//lh3.googleusercontent.com/a/Photo1=s64-c",1,1],["gaia.l.a",1,"Studio Account","studio@codeandchaos.org","https://lh3.googleusercontent.com/a/default-user",0,1]]]`;
  const accounts = parseListAccountsPayload(payload);
  assert.equal(accounts.length, 2);
  assert.deepEqual(accounts[0], {
    email: 'dharshan@gmail.com',
    name: 'Dharshan V',
    avatar: 'https://lh3.googleusercontent.com/a/Photo1=s128-c',
    valid: true,
  });
  assert.deepEqual(accounts[1], {
    email: 'studio@codeandchaos.org',
    name: 'Studio Account',
    avatar: '',
    valid: true,
  });
});

test('extractGoogleSearchQuery extracts Google search queries cleanly', () => {
  assert.equal(extractGoogleSearchQuery('https://www.google.com/search?q=windows+11+shortcut&oq=win'), 'windows 11 shortcut');
  assert.equal(extractGoogleSearchQuery('https://www.google.co.in/search?q=steam+deck'), 'steam deck');
  assert.equal(extractGoogleSearchQuery('https://mail.google.com/mail/u/0/#inbox'), '');
  assert.equal(extractGoogleSearchQuery('https://github.com/search?q=mytabs'), '');
});

test('mergeRecentSearches deduplicates and excludes deleted searches', () => {
  const list = mergeRecentSearches({
    localTerms: ['Weather Today', 'weather today', 'Edge Extensions'],
    browserTerms: ['Edge Extensions', 'Removed Search', 'Chrome Flags'],
    removedTerms: ['removed search'],
    limit: 10,
  });
  assert.deepEqual(list, ['Weather Today', 'Edge Extensions', 'Chrome Flags']);
});

test('normalizeCapturedNotification formats Google and web browser notifications cleanly', async () => {
  const g = await normalizeCapturedNotification({
    title: 'Security Alert',
    body: 'New sign-in detected.',
    origin: 'https://mail.google.com',
    url: 'https://mail.google.com/mail/u/0/#inbox',
    tag: 'sec1',
    time: 1766200000000,
  }, 'Google Chrome');
  assert.equal(g.kind, 'google');
  assert.equal(g.source, 'mail.google.com');
  assert.equal(g.browser, 'Google Chrome');
  assert.equal(g.unread, true);
  assert.equal(await normalizeCapturedNotification({ title: '   ' }), null);
});

test('notifications replace clock toggle cleanly in manifest and HTML', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const html = fs.readFileSync(path.join(ROOT, 'newtab.html'), 'utf8');
  assert.ok(manifest.permissions.includes('history'));
  assert.ok(manifest.permissions.includes('notifications'));
  assert.ok(manifest.permissions.includes('alarms'));
  assert.equal(manifest.background?.service_worker, 'js/background.js');
  assert.ok(!html.includes('id="clockBtn"'));
  assert.ok(html.includes('id="notifBtn"'));
  assert.ok(html.includes('id="notifDot"'));
});

test('production UI omits preview, test-alert, and sample account buttons', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const topbarJs = fs.readFileSync(path.join(ROOT, 'js', 'enterprise-topbar.js'), 'utf8');
  const bgJs = fs.readFileSync(path.join(ROOT, 'js', 'background.js'), 'utf8');
  assert.equal(/Preview update card|previewDemo|Send test alert/i.test(appJs), false);
  assert.equal(/DEMO_ACCOUNTS|Preview sample/i.test(topbarJs), false);
  assert.equal(/testNotif/i.test(bgJs), false);
});

test('packages exclude updater.js and unzip.js across Chrome and Edge releases', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'js', 'updater.js')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'js', 'unzip.js')), false);

  const unpacked = path.resolve('release/Chrome/MyTabs');
  if (fs.existsSync(unpacked)) {
    assert.equal(fs.existsSync(path.join(unpacked, 'manifest.json')), true);
    assert.equal(fs.existsSync(path.join(unpacked, 'js', 'updater.js')), false);
    assert.equal(fs.existsSync(path.join(unpacked, 'js', 'unzip.js')), false);
  }

  const chromeZip = path.resolve('release/Chrome/MyTabs.zip');
  if (fs.existsSync(chromeZip)) {
    const raw = fs.readFileSync(chromeZip);
    assert.equal(raw.includes(Buffer.from('js/updater.js')), false);
    assert.equal(raw.includes(Buffer.from('js/unzip.js')), false);
    assert.equal(raw.includes(Buffer.from('MyTabs/manifest.json')), true);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const edgeZip = path.resolve(`release/Edge/MyTabs-Edge-v${pkg.version}.zip`);
  if (fs.existsSync(edgeZip)) {
    const raw = fs.readFileSync(edgeZip);
    assert.equal(raw.includes(Buffer.from('js/updater.js')), false);
    assert.equal(raw.includes(Buffer.from('js/unzip.js')), false);
    assert.equal(raw.includes(Buffer.from('manifest.json')), true);
  }
});
