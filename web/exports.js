// Turns library items into the files people hand over. Pure functions.
import { checkAlt } from "./check.js";

// Cells beginning with = + - @ or a tab are prefixed so a spreadsheet does not run them as formulas.
export const toCsv = (rows) =>
  rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`).join(",")).join("\r\n");

const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const altOf = (x) => (x.purpose === "decorative" ? "" : x.text.trim());

export const csv = (items) =>
  toCsv([["file", "alt_text", "long_description", "purpose", "status", "project", "tags", "characters", "added"],
    ...items.map((x) => [x.name, altOf(x), x.long || "", x.purpose, x.status, x.project, (x.tags || []).join("; "), altOf(x).length, x.added.slice(0, 10)])]);

export const json = (items) =>
  JSON.stringify(items.map((x) => ({ file: x.name, alt: altOf(x), longDescription: x.long || "", purpose: x.purpose, status: x.status, project: x.project, tags: x.tags || [] })), null, 2);

export const html = (items) =>
  items.map((x) => {
    const img = `<img src="${attr(x.name)}" alt="${attr(altOf(x))}"${x.width ? ` width="${x.width}" height="${x.height}"` : ""}>`;
    return x.long ? `<figure>\n  ${img}\n  <figcaption>${attr(x.long)}</figcaption>\n</figure>` : img;
  }).join("\n") + "\n";

const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ");
export const markdown = (items) =>
  "| File | Alt text | Status |\n|---|---|---|\n" + items.map((x) => `| ${cell(x.name)} | ${cell(altOf(x) || "(empty: decorative)")} | ${x.status} |`).join("\n") + "\n";

export const qualityReport = (items, rulesFor) =>
  toCsv([["file", "score", "level", "finding"], ...items.flatMap((x) => {
    const r = checkAlt(altOf(x), { purpose: x.purpose, rules: rulesFor(x.project), filename: x.name });
    return r.issues.length ? r.issues.map((i) => [x.name, r.score, i.level, i.message]) : [[x.name, r.score, "", "No findings"]];
  })]);

// File names that are safe inside a ZIP, with duplicates numbered.
export function safeNames(names) {
  const seen = new Set();
  return names.map((n) => {
    const clean = String(n).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/^\.+/, "").slice(-120) || "photo";
    const dot = clean.lastIndexOf("."), stem = dot > 0 ? clean.slice(0, dot) : clean, ext = dot > 0 ? clean.slice(dot) : "";
    let out = clean;
    for (let i = 2; seen.has(out.toLowerCase()); i++) out = `${stem}-${i}${ext}`;
    seen.add(out.toLowerCase());
    return out;
  });
}
