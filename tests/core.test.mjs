import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkAlt, applyFixes, announce } from "../web/check.js";
import { readAlt, writeAlt, buildXmp } from "../web/meta.js";
import { zip, unzip } from "../web/zip.js";
import { toCsv, html, csv, markdown, safeNames } from "../web/exports.js";
import { bleu } from "../web/bleu.js";

const ids = (r) => r.issues.map((i) => i.id);
const jpeg = () => new Uint8Array(readFileSync(new URL("../web/img/snow.jpg", import.meta.url)));
// 1x1 PNG
const png = () => new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

test("empty and decorative alt text", () => {
  assert.deepEqual(ids(checkAlt("")), ["empty"]);
  assert.equal(checkAlt("", { purpose: "decorative" }).score, 100);
  assert.equal(checkAlt("A flourish", { purpose: "decorative" }).errors, 1);
  assert.equal(applyFixes("A flourish", { purpose: "decorative" }), "");
});

test("common mistakes are found and fixed", () => {
  assert.equal(applyFixes("an image of  a brown brown dog"), "A brown dog");
  assert.ok(ids(checkAlt("IMG_2041")).includes("filename"));
  assert.ok(ids(checkAlt("photo")).includes("placeholder"));
  assert.ok(ids(checkAlt("A".repeat(10) + " dog ".repeat(30))).includes("long"));
  assert.equal(applyFixes("A DOG RUNNING IN THE SNOW"), "A dog running in the snow");
  assert.ok(ids(checkAlt("Download button", { purpose: "functional" })).includes("control"));
});

test("house style terms, banned words, limit and ending", () => {
  const rules = { maxLength: 40, terms: [["puppy", "dog"]], banned: ["cute"], ending: "period" };
  const r = checkAlt("Puppy in a cute coat running across a very wide snowy field", { rules });
  assert.deepEqual(ids(r).filter((i) => i !== "people"), ["long", "term:puppy", "banned:cute", "ending"]);
  assert.equal(applyFixes("puppy in snow", { rules }), "Dog in snow.");
  // a term that contains its replacement must not loop, and part-words are left alone
  assert.equal(applyFixes("Puppyish dog", { rules: { ...rules, ending: "any" } }), "Puppyish dog");
});

test("announcement preview", () => {
  assert.equal(announce("Home", "functional"), "Link, Home");
  assert.match(announce("x", "decorative"), /skipped/);
});

for (const [name, make] of [["JPEG", jpeg], ["PNG", png]]) {
  test(`${name}: alt text round trip, rewrite keeps one copy`, () => {
    const first = writeAlt(make(), { alt: 'Dog & "snow" <1> — été', long: "Long detail" });
    assert.deepEqual(readAlt(first), { alt: 'Dog & "snow" <1> — été', long: "Long detail" });
    const second = writeAlt(first, { alt: "Replaced" });
    assert.deepEqual(readAlt(second), { alt: "Replaced", long: "" });
    assert.equal(Buffer.from(second).toString("latin1").split("<x:xmpmeta").length, 2);
  });
}

test("other metadata in an existing packet survives", () => {
  const old = '<x:xmpmeta><rdf:RDF><rdf:Description xmlns:dc="d"><dc:rights>Keep me</dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>';
  const out = buildXmp({ alt: "New $& text" }, old);
  assert.match(out, /Keep me/);
  assert.match(out, /New \$&amp; text/);
});

test("unsupported formats are reported, not damaged", () => {
  assert.equal(writeAlt(new Uint8Array([0x47, 0x49, 0x46, 0x38]), { alt: "x" }), null);
});

test("zip round trip and damage detection", () => {
  const z = zip([{ name: "a.txt", data: "hello" }, { name: "photos/é.jpg", data: jpeg() }]);
  const files = unzip(z);
  assert.equal(new TextDecoder().decode(files.get("a.txt")), "hello");
  assert.deepEqual(files.get("photos/é.jpg"), jpeg());
  z[30 + 5] ^= 1;
  assert.throws(() => unzip(z), /damaged/);
  assert.throws(() => unzip(new Uint8Array(40)), /not a ZIP/);
});

test("exports escape spreadsheet formulas and HTML", () => {
  assert.equal(toCsv([["=1+1", "-2", "@x", 'a"b']]), '"\'=1+1","\'-2","\'@x","a""b"');
  const item = { name: 'a".jpg', text: 'x" onload="y', long: "", purpose: "informative", status: "draft", project: "P", tags: [], added: "2026-01-01" };
  assert.equal(html([item]), '<img src="a&quot;.jpg" alt="x&quot; onload=&quot;y">\n');
  assert.match(csv([{ ...item, purpose: "decorative" }]), /"a"".jpg","",/);
  assert.match(markdown([{ ...item, text: "a|b" }]), /a\\\|b/);
  assert.deepEqual(safeNames(["a.jpg", "A.jpg", "../x/y.png", ""]), ["a.jpg", "A-2.jpg", "_x_y.png", "photo"]);
});

test("BLEU", () => {
  assert.equal(bleu(["a brown dog runs in snow"], "a brown dog runs in snow").score, 1);
  assert.equal(bleu([""], "dog"), null);
});
