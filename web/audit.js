// Page audit: finds images in pasted HTML and checks their alt text. DOMParser never runs scripts or loads files.
import { checkAlt } from "./check.js";

const baseName = (src) => {
  const path = String(src || "").split(/[?#]/)[0];
  try {
    return decodeURIComponent(path.slice(path.lastIndexOf("/") + 1));
  } catch {
    return path.slice(path.lastIndexOf("/") + 1);
  }
};

export function auditHtml(source, { rules, library = [] } = {}) {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const byName = new Map(library.filter((x) => x.text || x.purpose === "decorative").map((x) => [x.name.toLowerCase(), x]));
  const rows = [...doc.querySelectorAll('img, input[type="image"], area[href]')].map((node) => {
    const alt = node.getAttribute("alt"), src = node.getAttribute("src") || node.getAttribute("href") || "";
    const control = node.closest("a[href], button");
    const controlHasText = control && control.textContent.trim() !== "";
    const hidden = node.getAttribute("aria-hidden") === "true" || ["presentation", "none"].includes(node.getAttribute("role"));
    let purpose = "informative";
    if (node.matches('input, area') || (control && !controlHasText)) purpose = "functional";
    else if (hidden || (alt === "" && !control) || (alt === "" && controlHasText)) purpose = "decorative";
    const file = baseName(src), match = byName.get(file.toLowerCase());
    return { node, src, file, tag: node.localName, alt, purpose, match, check: () => checkRow(node, purposeOf(), rules, file) };
    function purposeOf() { return purpose; }
  });
  return { doc, rows };
}

export function checkRow(node, purpose, rules, filename) {
  const alt = node.getAttribute("alt");
  if (alt === null) return { errors: 1, warnings: 0, score: 60, issues: [{ level: "error", message: "No alt attribute. A screen reader may read the file name." }] };
  if (purpose === "decorative") return { errors: 0, warnings: 0, score: 100, issues: [] };
  return checkAlt(alt, { purpose, rules, filename });
}

export function serialise({ doc }, source) {
  if (/<html[\s>]|<!doctype/i.test(source)) return "<!doctype html>\n" + doc.documentElement.outerHTML + "\n";
  return (doc.head.innerHTML + doc.body.innerHTML).trim() + "\n";
}
