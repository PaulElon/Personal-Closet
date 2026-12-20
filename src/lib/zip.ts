import { inflateSync } from 'fflate';

// Minimal, memory-friendly ZIP writer/reader.
// Writer: STORE (no compression — photos and 3D files are already compressed). The archive is assembled
// as a Blob whose parts reference the original Blobs, so a backup with a 300 MB 3D scan never has to sit
// in JavaScript memory at once (important on iPhone). Only CRC-32 is computed by streaming each file.
// Reader: parses the central directory and returns lazy Blob slices; supports STORE and DEFLATE entries.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32Update(crc: number, bytes: Uint8Array): number {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = (CRC_TABLE[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const CHUNK = 4 * 1024 * 1024;

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

export async function crc32OfBlob(blob: Blob): Promise<number> {
  let crc = 0;
  for (let off = 0; off < blob.size; off += CHUNK) {
    crc = crc32Update(crc, await blobBytes(blob.slice(off, off + CHUNK)));
  }
  return crc;
}

export interface ZipInput {
  name: string;
  data: Blob | string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function dosDateTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}

export async function createZip(files: ZipInput[], onProgress?: (fraction: number) => void): Promise<Blob> {
  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const { time, date } = dosDateTime(new Date());
  const total = files.reduce((n, f) => n + (typeof f.data === 'string' ? f.data.length : f.data.size), 0) || 1;
  let done = 0;

  for (const f of files) {
    const data = typeof f.data === 'string' ? new Blob([enc.encode(f.data)]) : f.data;
    const name = enc.encode(f.name);
    const crc = await crc32OfBlob(data);
    const size = data.size;
    if (size >= 0xffffffff || offset >= 0xffffffff) throw new Error('Backup is too large (over 4 GB).');

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);

    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cd.set(name, 46);
    central.push(cd);

    parts.push(local as Uint8Array<ArrayBuffer>, data);
    offset += local.length + size;
    done += size;
    onProgress?.(done / total);
  }

  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...parts, ...(central as Uint8Array<ArrayBuffer>[]), eocd], { type: 'application/zip' });
}

export interface ZipEntry {
  name: string;
  size: number;
  /** CRC-32 of the uncompressed data, from the central directory. */
  crc: number;
  /** Lazily reads (and inflates if needed) the entry. */
  blob(): Promise<Blob>;
  text(): Promise<string>;
}

/** Reads an entry and checks its size and CRC-32, so a damaged backup fails before anything is changed. */
export async function readVerified(entry: ZipEntry): Promise<Blob> {
  const blob = await entry.blob();
  if (blob.size !== entry.size || (await crc32OfBlob(blob)) !== entry.crc) {
    throw new ZipFormatError(`“${entry.name}” in this backup is damaged.`);
  }
  return blob;
}

export class ZipFormatError extends Error {}

export async function readZip(file: Blob): Promise<Map<string, ZipEntry>> {
  const tailLen = Math.min(file.size, 65536 + 22);
  const tail = await blobBytes(file.slice(file.size - tailLen));
  let eocdPos = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new ZipFormatError('This file is not a Personal Closet backup (not a ZIP archive).');
  const ev = new DataView(tail.buffer, tail.byteOffset + eocdPos, 22);
  const count = ev.getUint16(10, true);
  const cdSize = ev.getUint32(12, true);
  const cdOffset = ev.getUint32(16, true);
  if (cdOffset + cdSize > file.size) throw new ZipFormatError('This backup file is incomplete or damaged.');
  const cd = await blobBytes(file.slice(cdOffset, cdOffset + cdSize));
  const cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);

  const entries = new Map<string, ZipEntry>();
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (cv.getUint32(p, true) !== 0x02014b50) throw new ZipFormatError('This backup file is damaged.');
    const method = cv.getUint16(p + 10, true);
    const crc = cv.getUint32(p + 16, true);
    const compSize = cv.getUint32(p + 20, true);
    const size = cv.getUint32(p + 24, true);
    const nameLen = cv.getUint16(p + 28, true);
    const extraLen = cv.getUint16(p + 30, true);
    const commentLen = cv.getUint16(p + 32, true);
    const localOffset = cv.getUint32(p + 42, true);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (method !== 0 && method !== 8) throw new ZipFormatError(`Unsupported compression in “${name}”.`);

    const read = async (): Promise<Blob> => {
      const lh = await blobBytes(file.slice(localOffset, localOffset + 30));
      const lv = new DataView(lh.buffer, lh.byteOffset, 30);
      if (lv.getUint32(0, true) !== 0x04034b50) throw new ZipFormatError('This backup file is damaged.');
      const start = localOffset + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
      const raw = file.slice(start, start + compSize);
      if (method === 0) return raw;
      return new Blob([inflateSync(await blobBytes(raw)) as Uint8Array<ArrayBuffer>]);
    };
    entries.set(name, { name, size, crc, blob: read, text: async () => dec.decode(await blobBytes(await read())) });
  }
  return entries;
}
