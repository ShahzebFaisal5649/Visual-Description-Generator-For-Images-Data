import { h, toast, stat, card, pageHead, empty, download, createApp, field, segmented, icon } from "./kit.js";
import { EXAMPLES, LAYERS, shapeOf } from "./data.js";
import { gallery, example, lab, network, training, method } from "./model-views.js";
import { PURPOSES, checkAlt, applyFixes, announce } from "./check.js";
import * as db from "./db.js";
import * as lib from "./library.js";
import * as out from "./exports.js";
import { writeAlt } from "./meta.js";
import { zip } from "./zip.js";
import { queue, onQueue, start, pause, pausing } from "./queue.js";
import { auditHtml, checkRow, serialise } from "./audit.js";
import { lightTable } from "./lighttable.js";

// replaceChildren would print "null" for a missing part
const fill = (node, ...kids) => node.replaceChildren(...kids.flat().filter(Boolean));
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const select = (label, options, value, onchange) => {
  const s = h("select", { "aria-label": label, onchange: () => onchange?.(s.value) }, options.map(([v, t]) => h("option", { value: v }, t)));
  s.value = value;
  return s;
};
const statusTag = (x) => h("span", { class: "tag " + x.status }, lib.statusName(x.status));
const score = (x) => {
  if (x.gen === "queued") return h("span", { class: "score wait" }, "Waiting");
  const r = lib.checkItem(x);
  return h("span", { class: "score " + (r.errors ? "bad" : r.warnings ? "warn" : "good"), title: r.issues.map((i) => i.message).join("\n") || "No findings" },
    r.errors ? plural(r.errors, "error") : r.warnings ? plural(r.warnings, "warning") : "Passes checks");
};
const thumb = (x, alt) => h("img", { src: x.thumb, alt: alt ?? x.name, loading: "lazy" });
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
const stamp = () => new Date().toISOString().slice(0, 10);
let selection = new Set();

async function addExamples() {
  const files = await Promise.all(EXAMPLES.map(async (e) => new File([await (await fetch(`img/${e.id}.jpg`)).blob()], `${e.id}.jpg`, { type: "image/jpeg" })));
  const { added } = await lib.addFiles(files, { project: "Examples" });
  await db.putItems(added.map((x) => {
    const e = EXAMPLES.find((y) => y.id + ".jpg" === x.name);
    return { ...x, gen: "done", source: "recorded", text: e.predicted.charAt(0).toUpperCase() + e.predicted.slice(1), tags: ["example"] };
  }));
  toast(added.length ? `Added ${plural(added.length, "example photo")} with the captions recorded in training` : "The example photos are already in your library");
}

// ---------- overview
async function overview(root) {
  const items = await db.allItems();
  const errors = items.filter((x) => x.gen !== "queued" && lib.checkItem(x).errors).length;
  const approved = items.filter((x) => x.status === "approved").length;
  root.append(pageHead("Overview", "Your photos, their alt text and what still needs attention.", h("a", { class: "btn primary", href: "#/write" }, icon("plus"), "Add photos")));
  if (!items.length) {
    root.append(card("Start here",
      h("ol", { class: "steps" },
        h("li", null, h("strong", null, "Add photos."), " Drop in one or a hundred. A model in your browser drafts each caption."),
        h("li", null, h("strong", null, "Check and approve."), " Fix what the checks find and set the purpose of each image."),
        h("li", null, h("strong", null, "Export."), " Download the photos with the alt text written inside, plus CSV and HTML.")),
      h("div", { class: "row" }, h("a", { class: "btn primary", href: "#/write" }, "Add photos"), h("button", { type: "button", onclick: async () => (await addExamples(), app.rerender()) }, "Add example photos"))));
    return;
  }
  const el = h("div", null);
  root.append(
    h("div", { class: "stats" }, stat("Photos", items.length), stat("Approved", approved), stat("Waiting for review", items.filter((x) => x.status === "review").length), stat("With errors", errors)),
    card("Light table", h("p", { class: "muted" }, "Your newest photos, laid out by review status. Choose a print to open it."), el,
      h("div", { class: "legend" }, lib.STATUS.map(([id, label]) => h("a", { href: "#/library/" + id }, h("i", { class: "dot " + id }), `${label}: ${items.filter((x) => x.status === id).length}`)))),
    card("Projects", h("div", { class: "scroll" }, h("table", null,
      h("thead", null, h("tr", null, ["Project", "Photos", "Approved", "With errors"].map((t, i) => h("th", { class: i ? "num" : null }, t)))),
      h("tbody", null, lib.projectsOf(items).map((p) => {
        const mine = items.filter((x) => x.project === p);
        return mine.length ? h("tr", null, h("td", null, p), h("td", { class: "num" }, mine.length), h("td", { class: "num" }, mine.filter((x) => x.status === "approved").length), h("td", { class: "num" }, mine.filter((x) => x.gen !== "queued" && lib.checkItem(x).errors).length)) : null;
      }))))));
  const table = lightTable(el, items, (id) => (location.hash = "#/photo/" + id));
  return () => table.dispose();
}

// ---------- add photos and batch captioning
async function write(root) {
  const projects = lib.projectsOf(await db.allItems());
  const project = h("input", { type: "text", maxlength: 60, list: "projects", value: localStorage.getItem("viewfinder.project") || lib.DEFAULT_PROJECT });
  const purpose = select("Purpose", PURPOSES.map(([v, t]) => [v, t]), "informative");
  const input = h("input", { type: "file", accept: "image/*", multiple: true, class: "sr", id: "pick", onchange: () => { take([...input.files]); input.value = ""; } });
  const drop = h("div", { class: "drop" },
    h("p", { class: "drop-title" }, "Drop photos here"),
    h("p", { class: "muted" }, "Or paste from the clipboard. Photos stay on this device."),
    h("div", { class: "row center" }, h("label", { for: "pick", class: "btn primary" }, "Choose photos"), h("button", { type: "button", onclick: async () => (await addExamples(), paint()) }, "Add example photos")),
    input,
    h("p", { class: "muted small" }, "The first caption downloads the open ViT-GPT2 model (about 250 MB). Your browser keeps it for next time."));
  const notice = h("div", { "aria-live": "polite" }), holder = h("div", null);
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add("over"));
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => (e.preventDefault(), drop.classList.remove("over"), take([...e.dataTransfer.files]));
  const session = new Set();

  async function take(files) {
    if (!files.length) return;
    const name = project.value.trim() || lib.DEFAULT_PROJECT;
    localStorage.setItem("viewfinder.project", name);
    notice.replaceChildren(h("p", { class: "muted" }, `Reading ${plural(files.length, "file")}…`));
    const { added, skipped } = await lib.addFiles(files.slice(0, 100), { project: name, purpose: purpose.value });
    if (files.length > 100) skipped.push(`${files.length - 100} more files: add at most 100 at a time`);
    added.forEach((x) => session.add(x.id));
    const kept = added.filter((x) => x.source === "file").length;
    fill(notice,
      h("p", null, `Added ${plural(added.length, "photo")}.`, kept ? ` ${plural(kept, "photo")} already had alt text inside the file, which was kept.` : ""),
      skipped.length ? h("ul", { class: "problems" }, skipped.map((s) => h("li", null, s))) : null);
    await paint();
    if (added.some((x) => x.gen === "queued")) start();
  }

  // The queue card is rebuilt only when its contents change, so buttons stay put while the model downloads.
  let painting = false, again = false, drawn = null;
  const statusText = (waiting) => queue.download ? `Downloading the model: ${Math.round(queue.download[0] / 1e6)} of ${Math.round(queue.download[1] / 1e6)} MB`
    : queue.running ? `${pausing() ? "Pausing after this photo. " : "Captioning. "}${waiting} left.`
    : waiting ? `${plural(waiting, "photo")} waiting.` : "All captions are ready. Check them before you publish.";
  async function paint() {
    if (painting) return (again = true);
    painting = true;
    const items = await db.allItems();
    const waiting = items.filter((x) => x.gen === "queued").length;
    const shown = items.filter((x) => x.gen === "queued" || session.has(x.id)).slice(0, 100);
    const key = JSON.stringify([queue.running, pausing(), queue.current, queue.error, !!queue.download, waiting, shown.map((x) => [x.id, x.gen, x.text])]);
    if (key !== drawn) {
      drawn = key;
      fill(holder, shown.length ? card("This batch",
        h("div", { class: "row between" },
          h("p", { role: "status", class: "queue-status" }, statusText(waiting)),
          h("div", { class: "row" },
            queue.running ? h("button", { type: "button", disabled: pausing(), onclick: pause }, "Pause") : waiting ? h("button", { type: "button", class: "primary", onclick: () => start() }, "Start captioning") : null,
            h("a", { class: "btn", href: "#/library" }, "Open library"))),
        queue.download && h("div", { class: "meter" }, h("i")), queue.error && h("p", { class: "error-text", role: "alert" }, queue.error),
        h("ul", { class: "queue" }, shown.map((x) => h("li", { class: x.id === queue.current ? "now" : null },
          thumb(x), h("div", null, h("strong", null, x.name), h("p", null, x.gen === "queued" ? (x.id === queue.current ? "Looking at the photo…" : "Waiting") : x.purpose === "decorative" ? "Decorative: empty alt text" : x.text || "No text yet")),
          x.gen === "queued" ? h("button", { type: "button", "aria-label": "Skip captioning " + x.name, onclick: async () => (await db.putItem({ ...(await db.getItem(x.id)), gen: "done" }), paint()) }, "Skip")
            : h("a", { class: "btn", href: "#/photo/" + x.id }, "Edit")))))
      : empty("Nothing in the queue", "Photos you add appear here while they are captioned."));
    }
    if (queue.download) {
      const status = holder.querySelector(".queue-status"), bar = holder.querySelector(".meter i");
      if (status) status.textContent = statusText(waiting);
      if (bar) bar.style.width = (100 * queue.download[0]) / queue.download[1] + "%";
    }
    painting = false;
    if (again) (again = false), paint();
  }

  root.append(pageHead("Add photos", "Draft alt text for a whole batch, then check each one."),
    h("div", { class: "g-side" }, card(null, drop, notice),
      card("Apply to these photos", field("Project", project), h("datalist", { id: "projects" }, projects.map((p) => h("option", { value: p }))), field("Purpose", purpose),
        h("p", { class: "muted small" }, "Decorative images get empty alt text and are not sent to the model."))),
    holder);
  await paint();
  const off = onQueue(paint);
  const paste = (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) (e.preventDefault(), take(files));
  };
  addEventListener("paste", paste);
  return () => (off(), removeEventListener("paste", paste));
}

// ---------- library
async function library(root, [preset]) {
  let items = await db.allItems();
  selection = new Set([...selection].filter((id) => items.some((x) => x.id === id)));
  const state = { q: "", project: "", status: lib.STATUS.some((s) => s[0] === preset) ? preset : "" };
  const holder = h("div", null), bulk = h("div", { class: "bulk", hidden: true });
  const search = h("input", { type: "search", placeholder: "Search names, captions, tags", "aria-label": "Search the library", oninput: () => ((state.q = search.value.toLowerCase()), draw()) });
  const visible = () => items.filter((x) =>
    (!state.project || x.project === state.project) &&
    (!state.status || (state.status === "attention" ? x.gen !== "queued" && lib.checkItem(x).issues.some((i) => i.level !== "tip") : x.status === state.status)) &&
    (!state.q || [x.name, x.text, x.project, ...(x.tags || [])].join(" ").toLowerCase().includes(state.q)));
  const chosen = () => items.filter((x) => selection.has(x.id));
  async function change(fn, message) {
    const next = chosen().map(fn).filter(Boolean);
    await db.putItems(next);
    items = await db.allItems();
    draw();
    toast(message(next.length, chosen().length));
  }
  function paintBulk() {
    const n = selection.size;
    bulk.hidden = !n;
    if (!n) return bulk.replaceChildren();
    const move = select("Move to project", [["", "Move to…"], ...lib.projectsOf(items).map((p) => [p, p])], "", (p) => p && change((x) => lib.edit(x, { project: p }), (k) => `Moved ${plural(k, "photo")}`));
    const tag = h("input", { type: "text", placeholder: "Add a tag, press Enter", "aria-label": "Add a tag to selected photos", maxlength: 40,
      onkeydown: (e) => e.key === "Enter" && tag.value.trim() && change((x) => ({ ...x, tags: [...new Set([...(x.tags || []), tag.value.trim()])] }), (k) => `Tagged ${plural(k, "photo")}`) });
    bulk.replaceChildren(h("strong", null, `${n} selected`),
      h("button", { type: "button", class: "primary", onclick: () => change((x) => (lib.canApprove(x) ? { ...x, status: "approved" } : null), (k, all) => `Approved ${k} of ${all}. ${all - k ? "The rest have errors or are not captioned." : ""}`) }, "Approve"),
      h("button", { type: "button", onclick: () => change((x) => ({ ...x, status: "review" }), (k) => `${plural(k, "photo")} sent to review`) }, "Send to review"),
      h("button", { type: "button", onclick: () => change((x) => {
        const text = applyFixes(x.text, { purpose: x.purpose, rules: lib.rulesFor(x.project), filename: x.name });
        return text === x.text ? null : lib.edit(x, { text });
      }, (k) => `Applied fixes to ${plural(k, "photo")}`) }, "Apply fixes"),
      move, tag,
      h("a", { class: "btn", href: "#/export/selected" }, "Export"),
      h("button", { type: "button", class: "danger", onclick: async () => {
        if (!confirm(`Delete ${plural(n, "photo")} from this device?`)) return;
        await db.removeItems([...selection]);
        selection.clear();
        items = await db.allItems();
        draw();
      } }, "Delete"),
      h("button", { type: "button", onclick: () => (selection.clear(), draw()) }, "Clear"));
  }
  function draw() {
    const list = visible();
    paintBulk();
    if (!items.length) return holder.replaceChildren(empty("No photos yet", "Add photos to start your library.", h("a", { class: "btn primary", href: "#/write" }, "Add photos")));
    if (!list.length) return holder.replaceChildren(empty("Nothing matches", "Change the search or the filters."));
    holder.replaceChildren(
      h("div", { class: "row between listhead" }, h("p", { class: "muted", role: "status" }, plural(list.length, "photo")),
        h("button", { type: "button", onclick: () => (list.forEach((x) => selection.add(x.id)), draw()) }, "Select all shown")),
      h("div", { class: "sheet" }, list.map((x) => {
        const box = h("input", { type: "checkbox", checked: selection.has(x.id), "aria-label": "Select " + x.name, onchange: () => (box.checked ? selection.add(x.id) : selection.delete(x.id), card_.classList.toggle("picked", box.checked), paintBulk()) });
        const card_ = h("article", { class: "frame-card" + (selection.has(x.id) ? " picked" : "") },
          h("label", { class: "pick" }, box),
          h("a", { href: "#/photo/" + x.id }, thumb(x, x.text || x.name), h("p", { class: "cap" }, x.purpose === "decorative" ? h("em", null, "Decorative") : x.text || h("em", null, "No alt text yet"))),
          h("div", { class: "meta" }, statusTag(x), score(x)),
          h("p", { class: "mono" }, `${x.project} · ${x.name}`, (x.tags || []).length ? ` · ${x.tags.join(", ")}` : ""));
        return card_;
      })));
  }
  root.append(pageHead("Library", "Saved on this device.", h("a", { class: "btn", href: "#/export" }, "Export and back up"), h("a", { class: "btn primary", href: "#/write" }, "Add photos")),
    h("div", { class: "toolbar" }, search,
      select("Project", [["", "All projects"], ...lib.projectsOf(items).map((p) => [p, p])], "", (v) => ((state.project = v), draw())),
      select("Status", [["", "Any status"], ...lib.STATUS, ["attention", "Has errors or warnings"]], state.status, (v) => ((state.status = v), draw()))),
    bulk, holder);
  draw();
  return onQueue((q) => q.current === null && db.allItems().then((x) => ((items = x), draw())));
}

// ---------- one photo
async function photo(root, [id]) {
  let item = await db.getItem(id);
  if (!item) return void root.append(empty("Photo not found", "It may have been deleted.", h("a", { class: "btn primary", href: "#/library" }, "Open library")));
  const all = await db.allItems();
  const at = all.findIndex((x) => x.id === id);
  const url = item.blob ? URL.createObjectURL(item.blob) : item.thumb;
  const area = h("textarea", { rows: 4, maxlength: 2000, value: item.text });
  const long = h("textarea", { rows: 4, maxlength: 5000, value: item.long || "" });
  const findings = h("div", { "aria-live": "polite" }), heard = h("p", { class: "heard" }), count = h("p", { class: "mono" }), saved = h("p", { class: "mono", role: "status" }, "Saved on this device");
  const statusHost = h("div", { class: "status-host" });
  let timer, pending = false, gone = false;
  const persist = async () => {
    clearTimeout(timer);
    if (!pending || gone) return;
    pending = false;
    await db.putItem(item);
    saved.textContent = "Saved on this device";
  };
  const update = (changes, now) => {
    item = lib.edit(item, changes);
    pending = true;
    saved.textContent = "Saving…";
    clearTimeout(timer);
    if (now) persist();
    else timer = setTimeout(persist, 400);
    paint();
  };
  const setText = (value) => ((area.value = value), update({ text: value, gen: "done" }, true));
  function paint() {
    const rules = lib.rulesFor(item.project), options = { purpose: item.purpose, rules, filename: item.name };
    const r = checkAlt(item.text, options);
    const fixable = r.issues.some((i) => i.fix !== undefined);
    count.textContent = `${item.text.length} of ${rules.maxLength} characters`;
    count.classList.toggle("error-text", item.text.length > rules.maxLength);
    heard.textContent = announce(item.text, item.purpose);
    fill(findings,
      h("p", { class: "verdict " + (r.errors ? "bad" : r.warnings ? "warn" : "good") }, h("strong", null, r.score), h("span", null, r.errors ? "Fix the errors before approving" : r.warnings ? "Worth another look" : "Passes the checks")),
      h("ul", { class: "findings" }, r.issues.map((i) => h("li", { class: i.level }, h("span", { class: "level" }, i.level === "warn" ? "Warning" : i.level === "error" ? "Error" : "Tip"), h("span", null, i.message),
        i.fix !== undefined && h("button", { type: "button", onclick: () => setText(i.fix) }, "Fix")))),
      fixable ? h("button", { type: "button", onclick: () => setText(applyFixes(item.text, options)) }, "Fix everything that can be fixed") : null);
    statusHost.replaceChildren(statusTag(item), h("div", { class: "row" },
      item.status !== "approved" && h("button", { type: "button", class: "primary", onclick: () => (lib.canApprove(item) ? update({ status: "approved" }, true) : toast("Fix the errors first.")) }, icon("check"), "Approve"),
      item.status !== "review" && h("button", { type: "button", onclick: () => update({ status: "review" }, true) }, "Needs review"),
      item.status !== "draft" && h("button", { type: "button", onclick: () => update({ status: "draft" }, true) }, "Back to draft")));
  }
  area.oninput = () => update({ text: area.value, gen: "done" });
  long.oninput = () => update({ long: long.value });
  const project = h("input", { type: "text", maxlength: 60, value: item.project, onchange: () => update({ project: project.value.trim() || lib.DEFAULT_PROJECT }, true) });
  const tags = h("input", { type: "text", maxlength: 200, value: (item.tags || []).join(", "), onchange: () => update({ tags: tags.value.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20) }, true) });
  const note = h("input", { type: "text", maxlength: 1000, value: item.note || "", placeholder: "Anything the next person should know", oninput: () => update({ note: note.value }) });
  const purposeHelp = h("p", { class: "muted small" }, PURPOSES.find((p) => p[0] === item.purpose)[2]);
  const purposes = segmented(PURPOSES.map(([v, t]) => [v, t]), item.purpose, (v) => {
    purposeHelp.textContent = PURPOSES.find((p) => p[0] === v)[2];
    update({ purpose: v }, true);
  }, "Purpose");
  const step = (d) => all[at + d] && h("a", { class: "btn", href: "#/photo/" + all[at + d].id }, d < 0 ? "Previous" : "Next");
  root.classList.add("named"); // file names keep their own capitals
  const regenerate = item.blob && h("button", { type: "button", onclick: async () => {
    if (item.text && !confirm("Replace the current text with a new draft from the model?")) return;
    update({ text: "", gen: "queued" }, true);
    area.value = "";
    await persist();
    start();
  } }, "Draft again");

  root.append(pageHead(item.name, item.width ? `${item.width} × ${item.height} pixels, project ${item.project}` : `Project ${item.project}`, step(-1), step(1), h("a", { class: "btn", href: "#/library" }, "Library")),
    h("div", { class: "editor" },
      h("div", null, h("figure", { class: "mount" }, h("img", { src: url, alt: item.text || item.name })),
        card("Details", field("Project", project), field("Tags, separated by commas", tags), field("Note for reviewers", note),
          h("div", { class: "row" },
            h("button", { type: "button", onclick: async () => {
              await persist();
              if (!item.blob) return toast("The original file is not stored for this photo.");
              const data = writeAlt(await bytesOf(item.blob), { alt: out.altOf(item), long: item.long });
              if (!data) return toast("Alt text can be written into JPEG and PNG files only.");
              download(item.name, new Blob([data], { type: item.type }));
            } }, icon("down"), "Download with alt text inside"),
            h("button", { type: "button", class: "danger", onclick: async () => {
              if (!confirm("Delete this photo from this device?")) return;
              gone = true;
              await db.removeItems([item.id]);
              location.hash = "#/library";
            } }, icon("trash"), "Delete")))),
      h("div", null,
        card(null, statusHost, h("div", { class: "field" }, h("span", { class: "label" }, "Purpose of this image"), purposes, purposeHelp),
          field("Alt text", area), count, saved,
          h("div", { class: "row" }, regenerate,
            h("button", { type: "button", onclick: () => navigator.clipboard.writeText(out.altOf(item)).then(() => toast("Copied"), () => toast("Copy was blocked by the browser.")) }, "Copy")),
          h("div", { class: "field" }, field("Long description (for charts and complex images)", long))),
        card("Checks", findings),
        card("What a screen reader is likely to say", heard,
          "speechSynthesis" in window && h("button", { type: "button", onclick: () => { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(announce(item.text, item.purpose))); } }, "Play")))));
  paint();
  const off = onQueue(async (q) => {
    if (item.gen !== "queued" || q.current === id) return;
    const fresh = await db.getItem(id);
    if (fresh && fresh.gen !== "queued") (item = fresh), (area.value = item.text), paint();
    else if (q.error) saved.textContent = q.error;
  });
  return () => {
    off();
    persist();
    if (item.blob) setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}

// ---------- page audit
const EXAMPLE_HTML = `<h1>Winter trails</h1>
<img src="/photos/snow.jpg">
<img src="/photos/ski.jpg" alt="IMG_2041.jpg">
<p><a href="/book"><img src="/icons/arrow.png" alt="button"></a></p>
<img src="/art/divider.png" alt="">
<img src="/photos/climb.jpg" alt="image of a climber on an indoor wall">`;

async function audit(root) {
  const items = await db.allItems();
  const source = h("textarea", { rows: 9, class: "code", spellcheck: "false", placeholder: "Paste the HTML of a page or a component" });
  const result = h("div", { "aria-live": "polite" });
  const file = h("input", { type: "file", accept: ".html,.htm,text/html", class: "sr", id: "htmlfile", onchange: async () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    if (f.size > 2e6) return toast("Choose an HTML file under 2 MB.");
    source.value = await f.text();
    run();
  } });
  function run() {
    if (!source.value.trim()) return result.replaceChildren(empty("Nothing to check", "Paste some HTML first."));
    if (source.value.length > 2e6) return result.replaceChildren(empty("Too large", "Paste less than 2 MB of HTML."));
    const rules = lib.rulesFor(localStorage.getItem("viewfinder.project") || lib.DEFAULT_PROJECT);
    const audited = auditHtml(source.value, { rules, library: items });
    const { rows } = audited;
    if (!rows.length) return result.replaceChildren(empty("No images found", "There are no img, image input or area elements in that HTML."));
    const summary = h("div", { class: "stats" });
    const findingsFor = (row) => checkRow(row.node, row.purpose, rules, row.file);
    const paintSummary = () => {
      const all = rows.map(findingsFor);
      summary.replaceChildren(stat("Images", rows.length), stat("With errors", all.filter((r) => r.errors).length), stat("With warnings only", all.filter((r) => !r.errors && r.warnings).length), stat("Passing", all.filter((r) => !r.errors && !r.warnings).length));
    };
    const list = rows.map((row, n) => {
      const findings = h("ul", { class: "findings" });
      const input = h("input", { type: "text", "aria-label": `Alt text for image ${n + 1}, ${row.file}`, value: row.alt ?? "", placeholder: row.alt === null ? "No alt attribute" : "Empty" });
      const paint = () => {
        const r = findingsFor(row);
        const shown = r.issues.filter((i) => i.level !== "tip");
        findings.replaceChildren(...(shown.length ? shown.map((i) => h("li", { class: i.level }, h("span", { class: "level" }, i.level === "warn" ? "Warning" : "Error"), h("span", null, i.message))) : [h("li", { class: "good" }, h("span", { class: "level" }, "Pass"), h("span", null, row.purpose === "decorative" ? "Treated as decorative." : "No problems found."))]));
        paintSummary();
      };
      const set = (v) => ((input.value = v), row.node.setAttribute("alt", v), paint());
      input.oninput = () => set(input.value);
      const purpose = select(`Purpose of image ${n + 1}`, PURPOSES.map(([v, t]) => [v, t]), row.purpose, (v) => ((row.purpose = v), v === "decorative" ? set("") : paint()));
      paint();
      return h("article", { class: "audit-row" },
        h("div", null, h("p", { class: "mono" }, `${n + 1}. <${row.tag}> ${row.src || "(no source)"}`), findings),
        h("div", { class: "audit-edit" }, input, purpose,
          row.match && h("button", { type: "button", onclick: () => ((row.purpose = row.match.purpose), (purpose.value = row.purpose), set(out.altOf(row.match))) }, "Use library text")));
    });
    const fixed = () => serialise(audited, source.value);
    result.replaceChildren(summary, card("Images on the page", list,
      h("div", { class: "row" },
        h("button", { type: "button", class: "primary", onclick: () => navigator.clipboard.writeText(fixed()).then(() => toast("Fixed HTML copied"), () => toast("Copy was blocked by the browser.")) }, "Copy fixed HTML"),
        h("button", { type: "button", onclick: () => download("fixed.html", fixed(), "text/html") }, "Download fixed HTML"),
        h("button", { type: "button", onclick: () => download("audit.csv", out.toCsv([["image", "source", "purpose", "alt", "findings"], ...rows.map((r, i) => [i + 1, r.src, r.purpose, r.node.getAttribute("alt") ?? "(missing)", findingsFor(r).issues.filter((x) => x.level !== "tip").map((x) => x.message).join(" ")])])) }, "Export findings")),
      h("p", { class: "muted small" }, "The HTML is re-serialised by the browser, so quoting and spacing may differ from your source. Nothing is run or fetched.")));
  }
  root.append(pageHead("Page audit", "Find missing and weak alt text in a page's HTML, fix it here and take the markup back."),
    card("HTML", source, h("div", { class: "row" },
      h("button", { type: "button", class: "primary", onclick: run }, "Check images"),
      h("label", { for: "htmlfile", class: "btn" }, "Open an HTML file"), file,
      h("button", { type: "button", onclick: () => ((source.value = EXAMPLE_HTML), run()) }, "Add example markup"))),
    result);
}

// ---------- export, backup, restore
async function exporter(root, [preset]) {
  const items = await db.allItems();
  const onlySelected = preset === "selected" && selection.size > 0;
  const state = { project: "", approved: false };
  const summary = h("div", { "aria-live": "polite" });
  const scope = () => items.filter((x) => x.gen !== "queued" && (!onlySelected || selection.has(x.id)) && (!state.project || x.project === state.project) && (!state.approved || x.status === "approved"));
  const need = (fn) => async () => {
    const list = scope();
    if (!list.length) return toast("Nothing to export with these choices.");
    await fn(list);
  };
  const paint = () => {
    const list = scope(), errors = list.filter((x) => lib.checkItem(x).errors).length, waiting = items.filter((x) => x.gen === "queued").length;
    fill(summary, h("p", { class: "big" }, plural(list.length, "photo")),
      errors ? h("p", { class: "error-text" }, `${errors} of them still ${errors === 1 ? "has" : "have"} errors.`) : null,
      waiting ? h("p", { class: "muted" }, `${plural(waiting, "photo")} still waiting for a caption ${waiting === 1 ? "is" : "are"} left out.`) : null);
  };
  const packageZip = need(async (list) => {
    const names = out.safeNames(list.map((x) => x.name)), files = [], unchanged = [];
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (!x.blob) { unchanged.push(`${names[i]}: the original file is not stored, so the photo is not included.`); continue; }
      const bytes = await bytesOf(x.blob);
      const data = writeAlt(bytes, { alt: out.altOf(x), long: x.long });
      if (!data) unchanged.push(`${names[i]}: included as it was. Alt text is only written into JPEG and PNG.`);
      files.push({ name: "photos/" + names[i], data: data || bytes });
    }
    const named = list.map((x, i) => ({ ...x, name: names[i] }));
    files.push({ name: "alt-text.csv", data: "\ufeff" + out.csv(named) }, { name: "snippets.html", data: out.html(named.map((x) => ({ ...x, name: "photos/" + x.name }))) });
    files.push({ name: "README.txt", data: ["Alt text is written into each JPEG and PNG as the IPTC property Alt Text (Accessibility).", "alt-text.csv lists every photo. snippets.html has ready img tags.", ...unchanged].join("\r\n") });
    download(`viewfinder-${stamp()}.zip`, new Blob([zip(files)], { type: "application/zip" }));
    toast(`Packaged ${plural(list.length, "photo")}`);
  });
  const format = (title, text, label, fn) => h("div", { class: "setting" }, h("div", null, h("h3", null, title), h("p", null, text)), h("button", { type: "button", onclick: fn }, icon("down"), label));
  const restore = h("input", { type: "file", accept: ".zip,application/zip", class: "sr", id: "restore", onchange: async () => {
    const f = restore.files[0];
    restore.value = "";
    if (!f) return;
    try {
      if (f.size > 1e9) throw new Error("That file is larger than 1 GB.");
      const n = await lib.restore(await bytesOf(f));
      toast(`Restored ${plural(n, "photo")}`);
      app.rerender();
    } catch (e) {
      toast(e instanceof SyntaxError ? "The backup file is damaged." : e.message);
    }
  } });
  root.append(pageHead("Export", "Hand over the alt text, or keep a copy of your work."),
    h("div", { class: "g-side" },
      card("Formats",
        format("Photos with alt text inside", "A ZIP of your photos with IPTC accessibility metadata, a CSV and HTML snippets.", "ZIP", packageZip),
        format("Spreadsheet", "File, alt text, long description, purpose, status and tags.", "CSV", need((l) => download("alt-text.csv", "\ufeff" + out.csv(l)))),
        format("For developers", "The same as structured data.", "JSON", need((l) => download("alt-text.json", out.json(l), "application/json"))),
        format("HTML snippets", "img tags with escaped alt attributes.", "HTML", need((l) => download("alt-text.html", out.html(l), "text/html"))),
        format("For documents", "A Markdown table.", "Markdown", need((l) => download("alt-text.md", out.markdown(l), "text/markdown"))),
        format("Quality report", "Every finding for every photo, to share with a reviewer.", "Report", need((l) => download("alt-text-checks.csv", "\ufeff" + out.qualityReport(l, lib.rulesFor))))),
      h("div", null,
        card("What to include",
          onlySelected ? h("p", null, `${plural(selection.size, "photo")} selected in the library. `, h("a", { href: "#/export", onclick: () => selection.clear() }, "Export everything instead")) : null,
          field("Project", select("Project", [["", "All projects"], ...lib.projectsOf(items).map((p) => [p, p])], "", (v) => ((state.project = v), paint()))),
          h("label", { class: "row" }, h("input", { type: "checkbox", onchange: (e) => ((state.approved = e.target.checked), paint()) }), "Approved only"), summary),
        card("Backup", h("p", { class: "muted" }, "Your library exists only in this browser. A backup holds every photo, caption and house style, and can be restored here or on another computer."),
          h("div", { class: "row" },
            h("button", { type: "button", onclick: async () => download(`viewfinder-backup-${stamp()}.zip`, new Blob([await lib.backup()], { type: "application/zip" })) }, "Download backup"),
            h("label", { for: "restore", class: "btn" }, "Restore a backup"), restore)))));
  paint();
}

// ---------- house style
async function style(root) {
  const items = await db.allItems();
  const projects = lib.projectsOf(items);
  let current = localStorage.getItem("viewfinder.project");
  if (!projects.includes(current)) current = lib.DEFAULT_PROJECT;
  const form = h("div", null);
  const load = () => {
    const r = lib.rulesFor(current);
    const max = h("input", { type: "number", min: 20, max: 500, value: r.maxLength });
    const ending = select("Ending", [["any", "Either is fine"], ["period", "End with a full stop"], ["none", "No full stop"]], r.ending, () => tryIt());
    const terms = h("textarea", { rows: 5, value: r.terms.map((t) => t.join(" => ")).join("\n"), placeholder: "snowboard => skis\nguy => man" });
    const banned = h("input", { type: "text", value: r.banned.join(", "), placeholder: "stunning, beautiful" });
    const test = h("input", { type: "text", placeholder: "Type a sentence to test the rules" }), result = h("ul", { class: "findings", "aria-live": "polite" });
    const read = () => lib.cleanRules({ maxLength: max.value, ending: ending.value, terms: terms.value.split("\n").map((l) => l.split("=>").map((s) => s.trim())), banned: banned.value.split(",") });
    function tryIt() {
      if (!test.value.trim()) return result.replaceChildren();
      const found = checkAlt(test.value, { rules: read() }).issues;
      result.replaceChildren(...(found.length ? found.map((i) => h("li", { class: i.level }, h("span", { class: "level" }, i.level === "warn" ? "Warning" : i.level === "error" ? "Error" : "Tip"), h("span", null, i.message))) : [h("li", { class: "good" }, h("span", { class: "level" }, "Pass"), h("span", null, "No findings."))]));
    }
    [max, terms, banned, test].forEach((n) => (n.oninput = tryIt));
    form.replaceChildren(h("div", { class: "g2" },
      card("Rules for " + current,
        field("Longest alt text, in characters", max), field("Ending", ending), field("Preferred terms, one per line: avoid => use", terms), field("Words to avoid, separated by commas", banned),
        h("button", { type: "button", class: "primary", onclick: async () => {
          const rules = read();
          await lib.saveRules(current, rules);
          load();
          toast("House style saved on this device");
        } }, "Save rules")),
      card("Try them", field("Test sentence", test), result, h("p", { class: "muted small" }, "Saved rules apply to every photo in this project, in the editor, the library, bulk fixes and the quality report."))));
  };
  const chooser = select("Project", projects.map((p) => [p, p]), current, (v) => ((current = v), localStorage.setItem("viewfinder.project", v), load()));
  const name = h("input", { type: "text", maxlength: 60, placeholder: "New project name", "aria-label": "New project name" });
  root.append(pageHead("House style", "Each project keeps its own rules, so different clients can have different conventions."),
    h("div", { class: "toolbar" }, chooser, name, h("button", { type: "button", onclick: async () => {
      const n = name.value.trim();
      if (!n) return toast("Give the project a name.");
      if (!projects.includes(n)) await lib.saveRules(n, lib.rulesFor(n));
      localStorage.setItem("viewfinder.project", n);
      app.rerender();
    } }, "Create project")), form);
  load();
}

await lib.loadStyles().catch((e) => console.warn(e)); // the model pages still work when storage is blocked
const moved = await lib.migrate().catch(() => 0);

const app = createApp({
  name: "Viewfinder",
  prefix: "viewfinder",
  onClear: db.clearAll,
  nav: [
    { path: "overview", label: "Overview" },
    { path: "write", label: "Add photos" },
    { path: "library", label: "Library" },
    { path: "audit", label: "Page audit" },
    { path: "export", label: "Export" },
    { path: "style", label: "House style" },
    { label: "The model", children: [
      { path: "gallery", label: "Recorded captions" },
      { path: "bleu", label: "BLEU lab" },
      { path: "network", label: "Network" },
      { path: "training", label: "Training record" },
      { path: "method", label: "Method" },
    ] },
  ],
  routes: { overview, write, library, photo, audit, export: exporter, style, gallery, example, bleu: lab, network, training, method },
  search: async () => [
    ...(await db.allItems()).map((x) => ({ label: x.text || x.name, hint: x.project, run: () => (location.hash = "#/photo/" + x.id) })),
    ...EXAMPLES.map((e) => ({ label: e.title, hint: "Recorded caption", run: () => (location.hash = "#/example/" + e.id) })),
    ...LAYERS.map((l) => ({ label: l.name, hint: "Layer " + shapeOf(l), run: () => (location.hash = "#/network") })),
  ],
  notes: [
    { title: "Captions are drafts", text: "Read them against the photo before publishing.", path: "write" },
    { title: "Back up your library", text: "It lives in this browser only.", path: "export" },
    { title: "Old BLEU scores are wrong", text: "Recomputed values are shown beside them.", path: "gallery" },
  ],
});
if (moved) toast(`Moved ${plural(moved, "photo")} from the earlier library`);
let counted, left = 0;
onQueue(async (q) => {
  if (q.running && q.current !== counted) {
    counted = q.current;
    left = (await db.allItems()).filter((x) => x.gen === "queued").length;
  }
  app.status.hidden = !q.running;
  app.status.textContent = q.download ? "Loading model" : `Captioning, ${left} left`;
});
addEventListener("beforeunload", (e) => queue.running && e.preventDefault());
