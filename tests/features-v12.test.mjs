import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import { BUILD_EDITION, resolveEdition, EDITION_META } from '../js/editions.js';

const ROOT = process.cwd();

function readZipEntry(zipPath, targetName) {
  const buf = fs.readFileSync(zipPath);
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'Valid EOCD required');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  for (let n = 0; n < count; n++) {
    const method = v.getUint16(p + 10, true);
    const compSize = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
    if (name !== targetName) continue;
    const lName = v.getUint16(local + 26, true);
    const lExtra = v.getUint16(local + 28, true);
    const raw = buf.subarray(local + 30 + lName + lExtra, local + 30 + lName + lExtra + compSize);
    return method === 8 ? zlib.inflateRawSync(raw).toString('utf8') : raw.toString('utf8');
  }
  return null;
}

test('editions module defaults cleanly to chrome and defines Edge metadata', () => {
  assert.equal(BUILD_EDITION, 'chrome');
  assert.equal(resolveEdition(), 'chrome');
  assert.equal(EDITION_META.chrome.defaultEngine, 'google');
  assert.equal(EDITION_META.edge.defaultEngine, 'bing');
});

test('v1.2.0 adds Top bar settings section and restore toast', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'newtab.html'), 'utf8');
  assert.ok(appJs.includes("id: 'topbar'"));
  assert.ok(appJs.includes('showTopbarToast'));
  assert.ok(html.includes('id="topbarToast"'));
  assert.ok(html.includes('id="edgeWeatherPill"'));
});

test('packaged Chrome and Edge builds target distinct editions properly', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const chromeUnpackedEd = path.resolve('release/Chrome/MyTabs/js/editions.js');
  if (fs.existsSync(chromeUnpackedEd)) {
    assert.match(fs.readFileSync(chromeUnpackedEd, 'utf8'), /BUILD_EDITION = 'chrome'/);
    const updChrome = fs.readFileSync(path.resolve('release/Chrome/MyTabs/js/updates.js'), 'utf8');
    assert.match(updChrome, /STORE_BUILD = false/);
  }

  const edgeZip = path.resolve(`release/Edge/MyTabs-Edge-v${pkg.version}.zip`);
  if (fs.existsSync(edgeZip)) {
    const edEdge = readZipEntry(edgeZip, 'js/editions.js');
    const updEdge = readZipEntry(edgeZip, 'js/updates.js');
    const manEdge = JSON.parse(readZipEntry(edgeZip, 'manifest.json'));
    assert.match(edEdge, /BUILD_EDITION = 'edge'/);
    assert.match(updEdge, /STORE_BUILD = true/);
    assert.ok(manEdge.description.length <= 132);
    assert.match(manEdge.description, /Edge/i);
  }
});

test('extension scripts never probe /feed/atom that triggers browser Basic Auth popups', () => {
  const gw = fs.readFileSync(path.join(ROOT, 'js', 'google-widget.js'), 'utf8');
  const bg = fs.readFileSync(path.join(ROOT, 'js', 'background.js'), 'utf8');
  assert.equal(/\/feed\/atom/i.test(gw), false);
  assert.equal(/\/feed\/atom/i.test(bg), false);
});

