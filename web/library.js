// Library rules: adding photos, review status, projects, backup and restore.
import * as db from "./db.js";
import { checkAlt, DEFAULT_RULES } from "./check.js";
import { readAlt } from "./meta.js";
import { zip, unzip } from "./zip.js";

export const STATUS = [["draft", "Draft"], ["review", "Needs review"], ["approved", "Approved"]];
export const statusName = (s) => STATUS.find((x) => x[0] === s)?.[1] || "Draft";
export const MAX_BYTES = 25 * 1024 * 1024;
export const DEFAULT_PROJECT = "General";

let styles = {};
export async function loadStyles() {
  styles = (await db.getMeta("rules")) || {};
}
export const rulesFor = (project) => ({ ...DEFAULT_RULES, ...styles[project] });
export async function saveRules(project, rules) {
  styles = { ...styles, [project]: rules };
  await db.setMeta("rules", styles);
}
export const projectsOf = (items) => [...new Set([DEFAULT_PROJECT, ...Object.keys(styles), ...items.map((x) => x.project)])].sort();
export const checkItem = (x) => checkAlt(x.text, { purpose: x.purpose, rules: rulesFor(x.project), filename: x.name });

// Changing the words of an approved item sends it back to draft.
export function edit(item, changes) {
  const next = { ...item, ...changes, updated: new Date().toISOString() };
  const words = ["text", "long", "purpose"].some((k) => k in changes && changes[k] !== item[k]);
  if (words && item.status === "approved" && !("status" in changes)) next.status = "draft";
  return next;
}
export const canApprove = (item) => item.gen !== "queued" && checkItem(item).errors === 0;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function picture(blob) {
  const bitmap = await createImageBitmap(blob);
  const k = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(bitmap.width * k)), height: Math.max(1, Math.round(bitmap.height * k)) });
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; // transparent images would otherwise turn black as JPEG
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bitmap, 0, 0, c.width, c.height);
  const out = { thumb: c.toDataURL("image/jpeg", 0.82), width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return out;
}

// Returns what was added and why anything was skipped.
export async function addFiles(files, { project = DEFAULT_PROJECT, purpose = "informative" } = {}) {
  const known = new Set((await db.allItems()).map((x) => x.hash + "|" + x.project));
  const added = [], skipped = [];
  for (const file of files) {
    const skip = (why) => skipped.push(`${file.name}: ${why}`);
    if (!/^image\//.test(file.type)) { skip("not an image"); continue; }
    if (file.size > MAX_BYTES) { skip("larger than 25 MB"); continue; }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hash = hex(await crypto.subtle.digest("SHA-256", bytes));
      if (known.has(hash + "|" + project)) { skip("already in this project"); continue; }
      const blob = new Blob([bytes], { type: file.type });
      const view = await picture(blob);
      const found = readAlt(bytes);
      const item = {
        id: db.newId(), name: file.name || "pasted-image.png", type: file.type, blob, hash, ...view,
        text: found.alt, long: found.long, purpose, project, tags: [], status: "draft", note: "",
        source: found.alt ? "file" : "none", gen: found.alt || purpose === "decorative" ? "done" : "queued",
        added: new Date().toISOString(),
      };
      await db.putItem(item);
      known.add(hash + "|" + project);
      added.push(item);
    } catch (e) {
      skip(e?.name === "QuotaExceededError" ? "browser storage is full" : "could not be read as a picture");
    }
  }
  return { added, skipped };
}

// Earlier versions kept a small list in localStorage. Move it across once.
export async function migrate() {
  let old;
  try {
    old = JSON.parse(localStorage.getItem("viewfinder.library"));
  } catch {
    return 0;
  }
  if (!Array.isArray(old)) return 0;
  const items = old.filter((x) => x && typeof x.thumb === "string" && x.thumb.startsWith("data:image/")).map((x) => ({
    id: "old-" + x.id, name: String(x.name || "photo.jpg"), type: "image/jpeg", blob: null, hash: "old-" + x.id, thumb: x.thumb,
    text: String(x.text || ""), long: "", purpose: "informative", project: DEFAULT_PROJECT, tags: [], status: "draft", note: "",
    source: "earlier", gen: "done", added: /^\d{4}-\d\d-\d\d/.test(x.added) ? x.added : new Date().toISOString(),
  }));
  await db.putItems(items);
  localStorage.removeItem("viewfinder.library");
  return items.length;
}

export async function backup() {
  const items = await db.allItems();
  const files = [], rows = [];
  for (const { blob, ...x } of items) {
    if (blob) files.push({ name: "photos/" + x.id, data: new Uint8Array(await blob.arrayBuffer()) });
    rows.push({ ...x, hasPhoto: !!blob });
  }
  files.unshift({ name: "workspace.json", data: JSON.stringify({ app: "viewfinder", version: 1, rules: styles, items: rows }) });
  return zip(files);
}

const str = (v, max) => String(v ?? "").slice(0, max);
export async function restore(bytes) {
  const files = unzip(bytes), manifest = files.get("workspace.json");
  if (!manifest) throw new Error("This ZIP is not a Viewfinder backup.");
  const data = JSON.parse(new TextDecoder().decode(manifest));
  if (data.app !== "viewfinder" || !Array.isArray(data.items)) throw new Error("This ZIP is not a Viewfinder backup.");
  const items = data.items.map((x) => {
    const photo = files.get("photos/" + x.id);
    const type = /^image\/[\w.+-]+$/.test(x.type) ? x.type : "image/jpeg";
    return {
      id: str(x.id, 40) || db.newId(), name: str(x.name, 200), type, blob: photo ? new Blob([photo], { type }) : null, hash: str(x.hash, 80),
      thumb: /^data:image\/jpeg;base64,/.test(x.thumb) ? x.thumb : "", width: +x.width || 0, height: +x.height || 0,
      text: str(x.text, 2000), long: str(x.long, 5000), note: str(x.note, 1000),
      purpose: ["informative", "functional", "complex", "decorative"].includes(x.purpose) ? x.purpose : "informative",
      project: str(x.project, 60) || DEFAULT_PROJECT, tags: Array.isArray(x.tags) ? x.tags.slice(0, 20).map((t) => str(t, 40)) : [],
      status: STATUS.some((s) => s[0] === x.status) ? x.status : "draft", source: str(x.source, 20),
      gen: x.gen === "queued" ? "queued" : "done", added: str(x.added, 30) || new Date().toISOString(), ...(x.updated ? { updated: str(x.updated, 30) } : {}),
    };
  });
  await db.putItems(items);
  for (const [project, rules] of Object.entries(data.rules || {})) await saveRules(str(project, 60), cleanRules(rules));
  return items.length;
}

export const cleanRules = (r = {}) => ({
  maxLength: Math.min(500, Math.max(20, Math.round(+r.maxLength) || DEFAULT_RULES.maxLength)),
  terms: (Array.isArray(r.terms) ? r.terms : []).filter((t) => t?.[0] && t?.[1]).slice(0, 100).map((t) => [str(t[0], 60).trim(), str(t[1], 60).trim()]),
  banned: (Array.isArray(r.banned) ? r.banned : []).map((w) => str(w, 60).trim()).filter(Boolean).slice(0, 100),
  ending: ["any", "period", "none"].includes(r.ending) ? r.ending : "any",
});
