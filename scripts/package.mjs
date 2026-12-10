import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const version = manifest.version;

const releaseDir = path.join(ROOT, 'release');
const chromeDir = path.join(releaseDir, 'Chrome');
const edgeDir = path.join(releaseDir, 'Edge');
const chromeUnpackedDir = path.join(chromeDir, 'MyTabs');

// Remove stale dist/ from earlier structure and reset release/ cleanly
fs.rmSync(path.join(ROOT, 'dist'), { recursive: true, force: true });
fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(chromeUnpackedDir, { recursive: true });
fs.mkdirSync(edgeDir, { recursive: true });

const INCLUDE_TOP = [
  'manifest.json',
  'newtab.html',
  'engine.html',
  'styles.css',
  'engine.css',
  'LICENSE',
  'js',
  'assets',
  'vendor',
];

function collectFiles(relPath, out = []) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return out;
  const st = fs.statSync(full);
  if (st.isDirectory()) {
    for (const entry of fs.readdirSync(full).sort()) {
      collectFiles(path.posix.join(relPath.replace(/\\/g, '/'), entry), out);
    }
  } else {
    out.push({ rel: relPath.replace(/\\/g, '/'), full });
  }
  return out;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const { zipPath, data } of entries) {
    const nameBuf = Buffer.from(zipPath, 'utf8');
    const crc = crc32(data);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = compressed.length < data.length;
    const payload = useDeflate ? compressed : data;
    const method = useDeflate ? 8 : 0;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0x5421, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(data.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);

    localParts.push(lfh, nameBuf, payload);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(data.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);

    cdParts.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function writeChecksums(dir, outName, fileNames) {
  const lines = fileNames.map((name) => {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, name))).digest('hex');
    return `${hash}  ${name}`;
  });
  fs.writeFileSync(path.join(dir, outName), lines.join('\n') + '\n', 'utf8');
}

const files = INCLUDE_TOP.flatMap((p) => collectFiles(p));

// 1. Chrome Unpacked Release (release/Chrome/)
// Includes MyTabs/ folder + MyTabs-Chrome-v[version].zip + MyTabs.zip (for one-click Update now)
const chromeEntries = [];
for (const f of files) {
  const data = fs.readFileSync(f.full);
  const unpackedTarget = path.join(chromeUnpackedDir, f.rel);
  fs.mkdirSync(path.dirname(unpackedTarget), { recursive: true });
  fs.writeFileSync(unpackedTarget, data);
  chromeEntries.push({ zipPath: `MyTabs/${f.rel}`, data });
}

const chromeZipBuf = buildZip(chromeEntries);
const chromeVersioned = `MyTabs-Chrome-v${version}.zip`;
const chromeCanonical = 'MyTabs.zip';
fs.writeFileSync(path.join(chromeDir, chromeVersioned), chromeZipBuf);
fs.writeFileSync(path.join(chromeDir, chromeCanonical), chromeZipBuf);
writeChecksums(chromeDir, 'MyTabs-Chrome-SHA256SUMS.txt', [chromeVersioned, chromeCanonical]);

// 2. Microsoft Edge Add-ons Store Release (release/Edge/)
// Flat ZIP root (manifest.json at root) with self-updater disabled for Edge Store compliance.
const EDGE_UPDATER_STUB = `// Store build stub: browser store manages extension updates automatically.
export const JUST_UPDATED = 'upd:just';
export const canUpdateInPlace = () => false;
export const forgetFolder = async () => {};
export const folderName = async () => '';
export async function installUpdate() {
  throw new Error('Updates for this build are managed automatically by Microsoft Edge.');
}
`;

const edgeEntries = [];
for (const f of files) {
  if (f.rel === 'js/unzip.js') continue;
  let data = fs.readFileSync(f.full);
  if (f.rel === 'js/updater.js') {
    data = Buffer.from(EDGE_UPDATER_STUB, 'utf8');
  } else if (f.rel === 'js/updates.js') {
    const patched = data.toString('utf8').replace('export const STORE_BUILD = false;', 'export const STORE_BUILD = true;');
    data = Buffer.from(patched, 'utf8');
  }
  edgeEntries.push({ zipPath: f.rel, data });
}

const edgeZipBuf = buildZip(edgeEntries);
const edgeVersioned = `MyTabs-Edge-v${version}.zip`;
fs.writeFileSync(path.join(edgeDir, edgeVersioned), edgeZipBuf);
writeChecksums(edgeDir, 'MyTabs-Edge-SHA256SUMS.txt', [edgeVersioned]);

console.log(`[Chrome] ${files.length} files -> release/Chrome/${chromeVersioned} (${(chromeZipBuf.length / (1024 * 1024)).toFixed(2)} MB) + release/Chrome/MyTabs/`);
console.log(`[Edge]   ${edgeEntries.length} files -> release/Edge/${edgeVersioned} (${(edgeZipBuf.length / (1024 * 1024)).toFixed(2)} MB)`);
