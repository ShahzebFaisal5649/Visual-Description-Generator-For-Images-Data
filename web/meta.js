// Reads and writes the IPTC accessibility fields (XMP) inside JPEG and PNG files. Pure byte work.
const enc = new TextEncoder(), dec = new TextDecoder();
const XMP_JPEG = "http://ns.adobe.com/xap/1.0/\0";
const XMP_PNG = "XML:com.adobe.xmp";
const NS = "http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/";

export const kindOf = (b) =>
  b[0] === 0xff && b[1] === 0xd8 ? "jpeg" : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? "png" : null;

const xml = (s) =>
  String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unxml = (s) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

const OURS = /<(\w+):(AltTextAccessibility|ExtDescrAccessibility)\b[\s\S]*?<\/\1:\2>|<\w+:(?:AltTextAccessibility|ExtDescrAccessibility)\b[^>]*\/>/g;
const lang = (tag, value) => `<Iptc4xmpCore:${tag}><rdf:Alt><rdf:li xml:lang="x-default">${xml(value)}</rdf:li></rdf:Alt></Iptc4xmpCore:${tag}>`;

// Keeps whatever else is in an existing packet and replaces only the two accessibility fields.
export function buildXmp({ alt = "", long = "" }, existing = "") {
  const block = `<rdf:Description rdf:about="" xmlns:Iptc4xmpCore="${NS}">${lang("AltTextAccessibility", alt)}${long ? lang("ExtDescrAccessibility", long) : ""}</rdf:Description>`;
  if (existing.includes("</rdf:RDF>")) return existing.replace(OURS, "").replace("</rdf:RDF>", () => block + "</rdf:RDF>");
  return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${block}</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
}

function parseXmp(packet) {
  const field = (tag) => {
    const m = packet.match(new RegExp(`<\\w+:${tag}\\b[^>]*>[\\s\\S]*?<rdf:li[^>]*>([\\s\\S]*?)</rdf:li>`));
    return m ? unxml(m[1]).trim() : "";
  };
  return { alt: field("AltTextAccessibility"), long: field("ExtDescrAccessibility") };
}

const join = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out;
};
const startsWith = (b, at, text) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0));

function jpegSegments(b) {
  const segments = [];
  let at = 2;
  while (at + 4 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1];
    if (marker === 0xff) { at++; continue; }
    if (marker === 0xda || marker === 0xd9) break;
    const length = (b[at + 2] << 8) | b[at + 3];
    if (length < 2 || at + 2 + length > b.length) break;
    segments.push({ marker, start: at, end: at + 2 + length, xmp: marker === 0xe1 && startsWith(b, at + 4, XMP_JPEG) });
    at += 2 + length;
  }
  return { segments, rest: at };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunks(b) {
  const chunks = [], view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let at = 8;
  while (at + 12 <= b.length) {
    const length = view.getUint32(at), end = at + 12 + length;
    if (end > b.length) break;
    const type = String.fromCharCode(...b.subarray(at + 4, at + 8));
    const xmp = type === "iTXt" && startsWith(b, at + 8, XMP_PNG + "\0");
    chunks.push({ type, start: at, end, xmp });
    at = end;
  }
  return chunks;
}
function pngXmpText(b, c) {
  let at = c.start + 8 + XMP_PNG.length + 1;
  if (b[at] !== 0) return ""; // compressed packets are replaced rather than read
  at += 2;
  for (let zeros = 0; zeros < 2 && at < c.end - 4; at++) if (b[at] === 0) zeros++;
  return dec.decode(b.subarray(at, c.end - 4));
}

export function readAlt(bytes) {
  const kind = kindOf(bytes);
  if (kind === "jpeg") {
    const s = jpegSegments(bytes).segments.find((x) => x.xmp);
    return s ? parseXmp(dec.decode(bytes.subarray(s.start + 4 + XMP_JPEG.length, s.end))) : { alt: "", long: "" };
  }
  if (kind === "png") {
    const c = pngChunks(bytes).find((x) => x.xmp);
    return c ? parseXmp(pngXmpText(bytes, c)) : { alt: "", long: "" };
  }
  return { alt: "", long: "" };
}

// Returns new bytes, or null when the format cannot carry the fields here.
export function writeAlt(bytes, fields) {
  const kind = kindOf(bytes);
  if (kind === "jpeg") {
    const { segments, rest } = jpegSegments(bytes);
    const old = segments.find((s) => s.xmp);
    const packet = enc.encode(buildXmp(fields, old ? dec.decode(bytes.subarray(old.start + 4 + XMP_JPEG.length, old.end)) : ""));
    const length = 2 + XMP_JPEG.length + packet.length;
    if (length > 0xffff) return null;
    const app1 = join([new Uint8Array([0xff, 0xe1, length >> 8, length & 255]), enc.encode(XMP_JPEG), packet]);
    const kept = segments.filter((s) => !s.xmp);
    // JFIF and Exif headers must stay first
    let lead = 0;
    while (lead < kept.length && (kept[lead].marker === 0xe0 || (kept[lead].marker === 0xe1 && startsWith(bytes, kept[lead].start + 4, "Exif")))) lead++;
    const part = (s) => bytes.subarray(s.start, s.end);
    return join([bytes.subarray(0, 2), ...kept.slice(0, lead).map(part), app1, ...kept.slice(lead).map(part), bytes.subarray(rest)]);
  }
  if (kind === "png") {
    const chunks = pngChunks(bytes);
    const old = chunks.find((c) => c.xmp);
    const data = join([enc.encode("iTXt" + XMP_PNG), new Uint8Array(5), enc.encode(buildXmp(fields, old ? pngXmpText(bytes, old) : ""))]);
    const chunk = new Uint8Array(data.length + 8), view = new DataView(chunk.buffer);
    view.setUint32(0, data.length - 4);
    chunk.set(data, 4);
    view.setUint32(data.length + 4, crc32(data));
    const parts = [bytes.subarray(0, 8)];
    for (const c of chunks) {
      if (c.xmp) continue;
      parts.push(bytes.subarray(c.start, c.end));
      if (c.type === "IHDR") parts.push(chunk);
    }
    return join(parts);
  }
  return null;
}
