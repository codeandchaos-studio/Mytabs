import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { unzip } from '../js/unzip.js';

function makeSingleEntryZip({ name = 'hello.txt', content = Buffer.from('MyTabs'), method = 0, overrideCompSize = null, overrideUncompSize = null, overrideCount = null }) {
  const nameBuf = Buffer.from(name, 'utf8');
  const payload = method === 8 ? zlib.deflateRawSync(content) : content;
  const compSize = overrideCompSize ?? payload.length;
  const uncompSize = overrideUncompSize ?? content.length;

  const lfh = Buffer.alloc(30);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt16LE(method, 8);
  lfh.writeUInt32LE(compSize, 18);
  lfh.writeUInt32LE(uncompSize, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);

  const cdOff = lfh.length + nameBuf.length + payload.length;
  const cdh = Buffer.alloc(46);
  cdh.writeUInt32LE(0x02014b50, 0);
  cdh.writeUInt16LE(20, 4);
  cdh.writeUInt16LE(20, 6);
  cdh.writeUInt16LE(method, 10);
  cdh.writeUInt32LE(compSize, 20);
  cdh.writeUInt32LE(uncompSize, 24);
  cdh.writeUInt16LE(nameBuf.length, 28);
  cdh.writeUInt32LE(0, 42);

  const cdSize = cdh.length + nameBuf.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(overrideCount ?? 1, 8);
  eocd.writeUInt16LE(overrideCount ?? 1, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOff, 16);

  const buf = Buffer.concat([lfh, nameBuf, payload, cdh, nameBuf, eocd]);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

test('unpacks stored and deflated entries cleanly', async () => {
  for (const method of [0, 8]) {
    const ab = makeSingleEntryZip({ name: 'MyTabs/test.txt', content: Buffer.from('tabs refined'), method });
    const files = await unzip(ab);
    assert.equal(new TextDecoder().decode(files.get('MyTabs/test.txt')), 'tabs refined');
  }
});

test('rejects non-zip buffers', async () => {
  await assert.rejects(() => unzip(new ArrayBuffer(10)), /Not a zip file/);
  await assert.rejects(() => unzip(new Uint8Array(64).buffer), /Not a zip file/);
});

test('rejects archives claiming more than 2000 entries', async () => {
  const ab = makeSingleEntryZip({ overrideCount: 2500 });
  await assert.rejects(() => unzip(ab), /too many entries/i);
});

test('rejects stored entries with mismatched sizes', async () => {
  const ab = makeSingleEntryZip({ method: 0, overrideUncompSize: 999 });
  await assert.rejects(() => unzip(ab), /size mismatch/i);
});

test('rejects deflated entries expanding past declared uncompressed size', async () => {
  const ab = makeSingleEntryZip({
    method: 8,
    content: Buffer.alloc(4096, 65),
    overrideUncompSize: 16,
  });
  await assert.rejects(() => unzip(ab), /exceeded declared size/i);
});

test('rejects archives exceeding 200 MB total declared size', async () => {
  const ab = makeSingleEntryZip({ method: 8, overrideUncompSize: 250 * 1024 * 1024 });
  await assert.rejects(() => unzip(ab), /exceeds size limit/i);
});

test('unpacks Chrome and Edge release archives cleanly when present in release/', async () => {
  const chromeZip = path.resolve('release/Chrome/MyTabs.zip');
  if (fs.existsSync(chromeZip)) {
    const buf = fs.readFileSync(chromeZip);
    const files = await unzip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    assert.ok(files.has('MyTabs/manifest.json'));
    const m = JSON.parse(new TextDecoder().decode(files.get('MyTabs/manifest.json')));
    assert.equal(m.name, 'MyTabs');
  }

  const edgeDir = path.resolve('release/Edge');
  if (fs.existsSync(edgeDir)) {
    const edgeZipName = fs.readdirSync(edgeDir).find((f) => /^MyTabs-Edge-v.*\.zip$/i.test(f));
    assert.ok(edgeZipName, 'Expected Edge release zip in release/Edge/');
    const buf = fs.readFileSync(path.join(edgeDir, edgeZipName));
    const files = await unzip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    assert.ok(files.has('manifest.json'), 'Edge store zip must keep manifest.json at root');
    assert.equal(files.has('js/unzip.js'), false, 'Edge store zip must omit unzip.js');
    const updText = new TextDecoder().decode(files.get('js/updates.js'));
    assert.ok(updText.includes('STORE_BUILD = true'));
  }
});
