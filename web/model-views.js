// Pages about the project's own model: recorded captions, BLEU lab, network, training record.
import { h, store, toast, stat, card, pageHead, empty, lineChart, download, toCsv, field } from "./kit.js";
import { EXAMPLES, SCORED, LOSS, LAYERS, shapeOf } from "./data.js";
import { bleu } from "./bleu.js";
import { networkStage } from "./scenes.js";

const comparisons = () => store.get("viewfinder.bleu", []);
const table = (head, rows) => h("div", { class: "scroll" }, h("table", null, h("thead", null, h("tr", null, head.map((c, i) => h("th", { class: i ? "num" : null }, c)))), h("tbody", null, rows.map((r, k) => h("tr", { style: `--i:${k}` }, r.map((c, i) => h("td", { class: i ? "num" : null }, c)))))));
const shot = (e) => h("a", { class: "shot", href: "#/example/" + e.id }, h("img", { src: `img/${e.id}.jpg`, alt: e.title, loading: "lazy" }), h("p", null, e.predicted));
const wordsRow = (result) => h("div", { class: "words" }, result.words.map((w, i) => h("span", { class: result.matched[i] ? "hit" : null, style: `--i:${i}` }, w)));

export function gallery(root) {
  root.append(pageHead("Recorded captions", "What the project's trained model wrote in the original run."), h("div", { class: "shots" }, EXAMPLES.map(shot)),
    card("Scores written in the notebook, re-checked", table(["Photo", "Recorded", "BLEU-4", "BLEU-1"], SCORED.map((s) => [h("span", null, s.title, h("br"), h("span", { class: "muted" }, s.predicted)), s.recorded.toFixed(3), bleu([s.reference], s.predicted).score.toFixed(3), bleu([s.reference], s.predicted, { order: 1 }).score.toFixed(3)])),
      h("p", { class: "muted" }, "BLEU-4 is zero when no four words in a row match. The recorded figures cannot be produced from these sentences, so treat them as wrong.")));
}

export function example(root, [id]) {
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
  const ctl = networkStage(el, { photo: `img/${e.id}.jpg`, caption: e.predicted });
  return () => ctl.dispose();
}

export function lab(root) {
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

export function network(root) {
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
  ctl = networkStage(el, { onPick: (i) => pick(i, false) });
  return () => ctl.dispose();
}

export function training(root) {
  const best = LOSS.val.indexOf(Math.min(...LOSS.val));
  root.append(pageHead("Training record", "The original run: 49,631 training and 16,353 validation samples."),
    h("div", { class: "stats" }, stat("Lowest validation loss", LOSS.val[best], "dec3"), stat("At epoch", best + 1), stat("Seconds per epoch", 460)),
    card("Loss by epoch", lineChart({ labels: LOSS.val.map((_, i) => i + 1), format: (v) => v.toFixed(2), series: [{ name: "Training", color: "var(--ink)", values: LOSS.train }, { name: "Validation", color: "var(--mark)", values: LOSS.val }] }), h("p", { class: "muted" }, "The dark line is training, the chartreuse line is validation. After epoch five the model keeps improving on what it has seen and gets worse on what it has not.")),
    card("Epochs", table(["Epoch", "Training", "Validation"], LOSS.val.map((v, i) => [i + 1, LOSS.train[i].toFixed(4), v.toFixed(4)]))));
}

export function method(root) {
  root.append(pageHead("Method", "Two models, kept apart."),
    h("div", { class: "g3" },
      card("The project's model", h("p", null, "VGG16 features and an LSTM trained on Flickr8k (8,091 photos, five captions each). Its results here are the ones recorded in the notebook. The trained weights are not in the repository, so it cannot run on new photos.")),
      card("The alt text writer", h("p", null, "Uses ViT-GPT2, an open pretrained model, quantised and run in your browser. It is not the model trained in this project.")),
      card("Your data", h("p", null, "Photos, captions and house style are stored in this browser. Your photos are not uploaded. Clearing the browser's site data removes them, so keep a backup."))),
    card("Errors found and fixed in the notebook", h("ul", null, ["Image features were the 1000 class probabilities, because layers.pop() no longer removes a layer.", "The training cell learned from random noise and random word numbers.", "Train, validation and test were not real splits, and were cut by caption rather than by photo.", "The vocabulary was built from test captions too.", "The headline BLEU of 0.875 was a number typed into a comment and printed from a leftover variable."].map((t) => h("li", null, t)))));
}

