// Minimal ZIP writer and reader. Entries are stored, not compressed: the contents are already photos.
import { crc32 } from "./meta.js";

const enc = new TextEncoder(), dec = new TextDecoder();
const record = (size, fields) => {
  const b = new Uint8Array(size), v = new DataView(b.buffer);
  let at = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 2) v.setUint16(at, value, true);
    else v.setUint32(at, value, true);
    at += bytes;
  }
  return b;
};

export function zip(files, when = new Date()) {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    parts.push(record(30, [[4, 0x04034b50], ...common]), name, data);
    central.push(record(46, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = record(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]]);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) out.set(p, at), (at += p.length);
  return out;
}

export function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("That is not a ZIP file.");
  const files = new Map();
  let at = v.getUint32(end + 16, true);
  for (let i = 0, n = v.getUint16(end + 10, true); i < n; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error("The ZIP file is damaged.");
    if (v.getUint16(at + 10, true) !== 0) throw new Error("This ZIP was re-compressed. Restore the file exactly as it was downloaded.");
    const size = v.getUint32(at + 24, true), nameLength = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (data.length !== size || crc32(data) !== v.getUint32(at + 16, true)) throw new Error(`"${name}" in the ZIP is damaged.`);
    files.set(name, data);
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return files;
}
