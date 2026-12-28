import { h, store, toast, stat, card, pageHead, empty, lineChart, download, toCsv, createApp, field } from "./kit.js";
import { EXAMPLES, SCORED, LOSS, LAYERS, shapeOf } from "./data.js";
import { bleu } from "./bleu.js";
import { networkStage } from "./scenes.js";
import { caption as runModel } from "./captioner.js";

const library = () => store.get("viewfinder.library", []);
const setLibrary = (list) => store.set("viewfinder.library", list);
const comparisons = () => store.get("viewfinder.bleu", []);
let live = [];
const keep = (c) => (live.push(c), c);
const done = () => () => (live.forEach((c) => c.dispose()), (live = []));
const table = (head, rows) => h("div", { class: "scroll" }, h("table", null, h("thead", null, h("tr", null, head.map((c, i) => h("th", { class: i ? "num" : null }, c)))), h("tbody", null, rows.map((r, k) => h("tr", { style: `--i:${k}` }, r.map((c, i) => h("td", { class: i ? "num" : null }, c)))))));
const shot = (e) => h("a", { class: "shot", href: "#/example/" + e.id }, h("img", { src: `img/${e.id}.jpg`, alt: e.title, loading: "lazy" }), h("p", null, e.predicted));
const wordsRow = (result) => h("div", { class: "words" }, result.words.map((w, i) => h("span", { class: result.matched[i] ? "hit" : null, style: `--i:${i}` }, w)));

function overview(root) {
  const items = library();
  root.append(
    pageHead("Overview", "Your caption library and the model behind the project.", h("a", { class: "btn primary", href: "#/write" }, "Caption a photo")),
    h("div", { class: "stats" }, stat("Photos in your library", items.length), stat("Saved comparisons", comparisons().length), stat("Network parameters", 138357544), stat("Best validation loss", Math.min(...LOSS.val), "dec3")),
    card("Recently captioned", items.length
      ? h("div", { class: "shots" }, items.slice(0, 4).map((x) => h("a", { class: "shot", href: "#/library" }, h("img", { src: x.thumb, alt: x.text }), h("p", null, x.text))))
      : empty("Your library is empty", "Captioned photos are kept on this device.", h("a", { class: "btn primary", href: "#/write" }, "Add your first photo"))),
    card("From the training run", h("div", { class: "shots" }, EXAMPLES.slice(0, 4).map(shot)), h("p", null, h("a", { href: "#/gallery" }, "See all recorded captions"))));
}

// shrink to a small JPEG so a library fits in browser storage
function thumbnail(img) {
  const k = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = h("canvas", { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

function write(root) {
  const input = h("input", { type: "file", accept: "image/*", "aria-label": "Choose a photo", onchange: () => take(input.files[0]) });
  const out = h("div", { "aria-live": "polite" });
  const drop = h("div", { class: "drop" }, h("p", null, h("strong", null, "Drop a photo here"), " or choose one."), input, h("p", { class: "muted" }, "The picture stays on your device. The first caption downloads the open ViT-GPT2 model (about 250 MB), then your browser keeps it."), h("button", { type: "button", onclick: () => use("img/snow.jpg", "example-dog.jpg") }, "Add an example photo"));
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add("over"));
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => (e.preventDefault(), drop.classList.remove("over"), take(e.dataTransfer.files[0]));
  let turn = 0;
  function take(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("That file is not an image.");
    use(URL.createObjectURL(file), file.name);
  }
  async function use(url, name) {
    const mine = ++turn;
    const img = h("img", { class: "photo", alt: "Selected photo" });
    const meter = h("i"), status = h("p", { class: "muted" }, "Preparing the model…");
    out.replaceChildren(h("div", { class: "g2" }, card(name, img), card("Caption", status, h("div", { class: "meter" }, meter))));
    img.src = url;
    try {
      await img.decode();
    } catch {
      return void out.replaceChildren(card("Could not read that image", h("p", null, "Try a JPEG or PNG file.")));
    }
    try {
      const text = await runModel(url, (loaded, total) => {
        meter.style.width = (100 * loaded) / total + "%";
        status.textContent = loaded < total ? `Downloading the model: ${Math.round(loaded / 1e6)} of ${Math.round(total / 1e6)} MB` : "Looking at your photo…";
      });
      if (mine !== turn || !out.isConnected) return;
      const area = h("textarea", { rows: 4, maxlength: 300, "aria-label": "Alt text" });
      area.value = text;
      const count = h("p", { class: "muted" });
      const tally = () => (count.textContent = `${area.value.length} characters. Screen reader users prefer under 125.`);
      area.oninput = tally;
      tally();
      out.firstChild.lastChild.replaceWith(card("Alt text", h("p", { class: "muted" }, "A machine draft. Check it against the picture."), area, count,
        h("div", { class: "row" },
          h("button", { type: "button", class: "primary", onclick: () => {
            if (!area.value.trim()) return toast("Write some text first.");
            setLibrary([{ id: Date.now().toString(36), name, text: area.value.trim(), thumb: thumbnail(img), added: new Date().toISOString().slice(0, 10) }, ...library()].slice(0, 60));
            if (!library().some((x) => x.name === name)) return toast("Browser storage is full. Remove some photos first.");
            toast("Saved on this device");
          } }, "Save to library"),
          h("button", { type: "button", onclick: () => navigator.clipboard.writeText(area.value).then(() => toast("Copied"), () => toast("Copy was blocked by the browser.")) }, "Copy"))));
    } catch (e) {
      console.warn(e);
      if (mine === turn) status.textContent = "The model could not be loaded. Check your connection and choose the photo again.";
    }
  }
  root.append(pageHead("Caption a photo", "Draft alt text, then make it yours."), card(null, drop), out);
}

function libraryView(root) {
  const holder = h("div", null), search = h("input", { type: "search", placeholder: "Search your captions", "aria-label": "Search your captions", oninput: () => draw() });
  const draw = () => {
    const all = library(), list = all.filter((x) => (x.name + " " + x.text).toLowerCase().includes(search.value.toLowerCase()));
    if (!all.length) return holder.replaceChildren(empty("No photos yet", "Caption a photo and save it to build your library.", h("a", { class: "btn primary", href: "#/write" }, "Caption a photo")));
    holder.replaceChildren(!list.length ? empty("Nothing matches", "Try another word.") : h("div", { class: "shots" }, list.map((x) => {
      const area = h("textarea", { rows: 3, maxlength: 300, "aria-label": "Alt text for " + x.name, onchange: () => (setLibrary(library().map((y) => (y.id === x.id ? { ...y, text: area.value.trim() || y.text } : y))), toast("Updated")) });
      area.value = x.text;
      return h("div", { class: "shot" }, h("img", { src: x.thumb, alt: x.text }), h("p", null, area), h("p", { class: "row between" }, h("span", { class: "muted" }, x.added), h("button", { type: "button", onclick: () => (setLibrary(library().filter((y) => y.id !== x.id)), draw()) }, "Remove")));
    })));
  };
  draw();
  root.append(pageHead("Library", "Saved on this device.", h("button", { type: "button", onclick: () => (library().length ? download("alt-text.csv", toCsv([["file", "alt_text", "added"], ...library().map((x) => [x.name, x.text, x.added])])) : toast("Nothing to export yet.")) }, "Export CSV")), search, holder);
}

function gallery(root) {
  root.append(pageHead("Recorded captions", "What the project's trained model wrote in the original run."), h("div", { class: "shots" }, EXAMPLES.map(shot)),
    card("Scores written in the notebook, re-checked", table(["Photo", "Recorded", "BLEU-4", "BLEU-1"], SCORED.map((s) => [h("span", null, s.title, h("br"), h("span", { class: "muted" }, s.predicted)), s.recorded.toFixed(3), bleu([s.reference], s.predicted).score.toFixed(3), bleu([s.reference], s.predicted, { order: 1 }).score.toFixed(3)])),
      h("p", { class: "muted" }, "BLEU-4 is zero when no four words in a row match. The recorded figures cannot be produced from these sentences, so treat them as wrong.")));
}

function example(root, [id]) {
  const e = EXAMPLES.find((x) => x.id === id);
  if (!e) return void root.append(empty("Photo not found", "That example does not exist.", h("a", { class: "btn primary", href: "#/gallery" }, "All captions")));
  const el = h("div", null), result = h("div", null);
  const reference = h("textarea", { rows: 2, "aria-label": "Your reference caption", placeholder: "Describe the photo yourself to score the model" });
  reference.value = e.reference || "";
  const score = () => {
    const r = bleu([reference.value], e.predicted, { smooth: true });
    result.replaceChildren(r ? h("div", null, wordsRow(r), h("p", { class: "big" }, r.score.toFixed(3)), h("p", { class: "muted" }, "Smoothed BLEU-4. Highlighted words also appear in the reference.")) : h("p", { class: "muted" }, "Write a reference to see a score."));
  };
  reference.oninput = score;
  score();
  root.append(pageHead(e.title, e.predicted, h("a", { class: "btn", href: "#/gallery" }, "All captions")),
    h("div", { class: "g2" }, card("Photo", h("img", { class: "photo", src: `img/${e.id}.jpg`, alt: e.title })), card(e.reference ? "Against the human caption" : "Score it yourself", reference, result)),
    card("Through the network", el));
  keep(networkStage(el, { photo: `img/${e.id}.jpg`, caption: e.predicted }));
  return done();
}

function lab(root) {
  const refs = h("textarea", { rows: 4, "aria-label": "Reference captions, one per line", placeholder: "One human caption per line" });
  const cand = h("input", { type: "text", "aria-label": "Candidate caption", placeholder: "Caption to score" });
  const smooth = h("input", { type: "checkbox", checked: true });
  const result = h("div", { "aria-live": "polite" }), saved = h("div", null);
  const compute = () => bleu(refs.value.split("\n"), cand.value, { smooth: smooth.checked });
  const score = () => {
    const r = compute();
    if (!r) return result.replaceChildren(empty("Nothing to score", "Add at least one reference line and a caption."));
    result.replaceChildren(h("p", { class: "big" }, r.score.toFixed(3)), wordsRow(r), table(["n-gram", "Matched", "Precision"], r.precisions.map((p) => [`${p.n}-gram`, `${p.hit} of ${p.total}`, (p.hit / p.total).toFixed(3)])), h("p", { class: "muted" }, `Brevity penalty ${r.brevity.toFixed(3)}.`));
  };
  const drawSaved = () => {
    const list = comparisons();
    saved.replaceChildren(list.length ? h("div", null, table(["Caption", "BLEU-4", ""], list.map((c) => [h("button", { type: "button", onclick: () => ((refs.value = c.refs), (cand.value = c.cand), (smooth.checked = c.smooth), score()) }, c.cand), c.score.toFixed(3), h("button", { type: "button", "aria-label": "Delete comparison", onclick: () => (store.set("viewfinder.bleu", comparisons().filter((x) => x.id !== c.id)), drawSaved()) }, "Delete")])),
      h("button", { type: "button", onclick: () => download("bleu.csv", toCsv([["caption", "references", "smoothed", "bleu4"], ...list.map((c) => [c.cand, c.refs.replace(/\n/g, " | "), c.smooth, c.score.toFixed(4)])])) }, "Export CSV"))
      : empty("No saved comparisons", "Save a score to keep it here."));
  };
  refs.oninput = cand.oninput = smooth.onchange = score;
  root.append(pageHead("BLEU lab", "Clipped n-gram precision with a brevity penalty, computed as you type."),
    h("div", { class: "g2" },
      card("Input", field("References", refs), field("Candidate", cand), h("label", { class: "row" }, smooth, "Smooth zero counts"),
        h("div", { class: "row", style: "margin-top:12px" },
          h("button", { type: "button", class: "primary", onclick: () => { const r = compute(); if (!r) return toast("Add a reference and a caption first."); store.set("viewfinder.bleu", [{ id: Date.now().toString(36), refs: refs.value, cand: cand.value, smooth: smooth.checked, score: r.score }, ...comparisons()].slice(0, 30)); drawSaved(); toast("Saved on this device"); } }, "Save"),
          h("button", { type: "button", onclick: () => ((refs.value = "a brown dog runs through the snow\na dog is running across a snowy field"), (cand.value = "brown dog is running through the snow"), score()) }, "Add example text"))),
      card("Score", result)),
    card("Saved", saved));
  score();
  drawSaved();
}

function network(root) {
  const el = h("div", null), info = h("div", null);
  let ctl;
  const pick = (i, move) => {
    const l = LAYERS[i];
    info.replaceChildren(h("h3", null, l.name), h("p", null, `Output ${shapeOf(l)}. ${l.params ? l.params.toLocaleString("en-US") + " parameters." : "No parameters."}${l.kind === "dropped" ? " Removed for feature extraction." : ""}`));
    list.querySelectorAll("tbody tr").forEach((tr, k) => (tr.style.background = k === i ? "var(--panel-2)" : ""));
    if (move) ctl.focus(i);
  };
  const list = table(["Layer", "Output", "Parameters"], LAYERS.map((l, i) => [h("button", { type: "button", onclick: () => pick(i, true) }, l.name), shapeOf(l), l.params.toLocaleString("en-US")]));
  info.append(h("p", { class: "muted" }, "Click a slab or a layer name."));
  root.append(pageHead("Network explorer", "VGG16, the image half of the captioning model.", h("button", { type: "button", onclick: () => (ctl.whole(), 0) }, "Show whole network")),
    card(null, el, info), card("Layers", list));
  ctl = keep(networkStage(el, { onPick: (i) => pick(i, false) }));
  return done();
}

function training(root) {
  const best = LOSS.val.indexOf(Math.min(...LOSS.val));
  root.append(pageHead("Training record", "The original run: 49,631 training and 16,353 validation samples."),
    h("div", { class: "stats" }, stat("Lowest validation loss", LOSS.val[best], "dec3"), stat("At epoch", best + 1), stat("Seconds per epoch", 460)),
    card("Loss by epoch", lineChart({ labels: LOSS.val.map((_, i) => i + 1), format: (v) => v.toFixed(2), series: [{ name: "Training", color: "var(--ink)", values: LOSS.train }, { name: "Validation", color: "var(--accent)", values: LOSS.val }] }), h("p", { class: "muted" }, "Black is training, yellow is validation. After epoch five the model keeps improving on what it has seen and gets worse on what it has not.")),
    card("Epochs", table(["Epoch", "Training", "Validation"], LOSS.val.map((v, i) => [i + 1, LOSS.train[i].toFixed(4), v.toFixed(4)]))));
}

function method(root) {
  root.append(pageHead("Method", "Two models, kept apart."),
    h("div", { class: "g3" },
      card("The project's model", h("p", null, "VGG16 features and an LSTM trained on Flickr8k (8,091 photos, five captions each). Its results here are the ones recorded in the notebook. The trained weights are not in the repository, so it cannot run on new photos.")),
      card("The alt text writer", h("p", null, "Uses ViT-GPT2, an open pretrained model, quantised and run in your browser. It is not the model trained in this project.")),
      card("Your data", h("p", null, "Photos, captions and comparisons stay in this browser's storage. Nothing is uploaded."))),
    card("Errors found and fixed in the notebook", h("ul", null, ["Image features were the 1000 class probabilities, because layers.pop() no longer removes a layer.", "The training cell learned from random noise and random word numbers.", "Train, validation and test were not real splits, and were cut by caption rather than by photo.", "The vocabulary was built from test captions too.", "The headline BLEU of 0.875 was a number typed into a comment and printed from a leftover variable."].map((t) => h("li", null, t)))));
}

createApp({
  name: "Viewfinder",
  prefix: "viewfinder",
  mark: () => h("svg", { viewBox: "0 0 32 32" }, h("rect", { width: 32, height: 32, rx: 6, fill: "#141414" }), h("circle", { cx: 16, cy: 16, r: 7, fill: "#e8b400" })),
  nav: [
    { path: "overview", label: "Overview", icon: "home" },
    { group: "Alt text" },
    { path: "write", label: "Caption a photo", icon: "image" },
    { path: "library", label: "Library", icon: "grid" },
    { group: "The model" },
    { path: "gallery", label: "Recorded captions", icon: "list" },
    { path: "bleu", label: "BLEU lab", icon: "edit" },
    { path: "network", label: "Network explorer", icon: "cube" },
    { path: "training", label: "Training record", icon: "chart" },
    { group: "About" },
    { path: "method", label: "Method", icon: "info" },
  ],
  routes: { overview, write, library: libraryView, gallery, example, bleu: lab, network, training, method },
  search: () => [
    ...library().map((x) => ({ label: x.text, hint: "Your library", run: () => (location.hash = "#/library") })),
    ...EXAMPLES.map((e) => ({ label: e.title, hint: "Recorded caption", run: () => (location.hash = "#/example/" + e.id) })),
    ...LAYERS.map((l) => ({ label: l.name, hint: "Layer " + shapeOf(l), run: () => (location.hash = "#/network") })),
  ],
  notes: [
    { title: "Captions are drafts", text: "Read them against the photo before publishing.", path: "write" },
    { title: "Old BLEU scores are wrong", text: "Recomputed values are shown beside them.", path: "gallery" },
  ],
});
