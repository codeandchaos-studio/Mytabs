// Hardened zip reader for the in-browser updater (js/updater.js).
// Reads the zip's central directory and unpacks stored (0) and deflate (8) entries
// using DecompressionStream with strict bounds, entry count, and size limits.

const MAX_ENTRIES = 2000;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MB uncompressed ceiling

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

async function inflate(bytes, expectedSize) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > expectedSize) {
      await reader.cancel().catch(() => {});
      throw new Error('Zip entry exceeded declared size');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/** ArrayBuffer of a .zip -> Map of path -> Uint8Array (folders left out). */
export async function unzip(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 22) {
    throw new Error('Not a zip file');
  }
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const len = bytes.length;

  // End of central directory: signature 0x06054b50 within last 65557 bytes.
  let eocd = -1;
  const minOff = Math.max(0, len - 22 - 65535);
  for (let i = len - 22; i >= minOff; i--) {
    if (u32(v, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a zip file');

  const count = u16(v, eocd + 10);
  const cdSize = u32(v, eocd + 12);
  let p = u32(v, eocd + 16);

  if (count > MAX_ENTRIES) throw new Error('Zip has too many entries');
  if (p + cdSize > len || p > eocd) throw new Error('Damaged zip directory');

  const names = new TextDecoder();
  const files = new Map();
  let declaredTotal = 0;

  for (let n = 0; n < count; n++) {
    if (p + 46 > len || u32(v, p) !== 0x02014b50) throw new Error('Damaged zip file');
    const method = u16(v, p + 10);
    const compSize = u32(v, p + 20);
    const uncompSize = u32(v, p + 24);
    const nameLen = u16(v, p + 28);
    const extraLen = u16(v, p + 30);
    const commentLen = u16(v, p + 32);
    const local = u32(v, p + 42);

    const recordEnd = p + 46 + nameLen + extraLen + commentLen;
    if (recordEnd > len) throw new Error('Damaged zip entry header');
    const name = names.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p = recordEnd;

    if (name.endsWith('/')) continue;

    declaredTotal += uncompSize;
    if (declaredTotal > MAX_TOTAL_BYTES) throw new Error('Zip archive exceeds size limit');

    if (local + 30 > len || u32(v, local) !== 0x04034b50) throw new Error('Damaged zip file');
    const lNameLen = u16(v, local + 26);
    const lExtraLen = u16(v, local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    if (start + compSize > len || start < local + 30) throw new Error('Damaged zip entry bounds');

    const data = bytes.subarray(start, start + compSize);
    if (method === 0) {
      if (compSize !== uncompSize) throw new Error('Stored zip entry size mismatch');
      files.set(name, data.slice());
    } else if (method === 8) {
      files.set(name, await inflate(data, uncompSize));
    } else {
      throw new Error(`Unsupported zip compression (${method})`);
    }
  }
  return files;
}
