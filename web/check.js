// Alt text checks. Pure functions: no DOM, shared by the editor, the page audit, exports and tests.
export const DEFAULT_RULES = { maxLength: 125, terms: [], banned: [], ending: "any" };
export const PURPOSES = [
  ["informative", "Informative", "Carries information the page needs. Describe what matters in this context."],
  ["functional", "Link or button", "The image is a control. Say what it does, not what it looks like."],
  ["complex", "Chart or diagram", "Give a short summary here and the full detail in the long description."],
  ["decorative", "Decorative", "Adds nothing to the content. Its alt text should be empty."],
];

const LEAD = /^\s*(?:(?:an?|the)\s+)?(?:image|picture|photo|photograph|graphic)\s+(?:of|showing)\s+/i;
const FILEISH = /\.(?:jpe?g|png|gif|webp|svg|avif|tiff?|bmp|heic)\s*$|^\s*(?:img|dsc|dscn|pxl|screenshot)[ _-]?\d+/i;
const PLACEHOLDER = /^\s*(?:image|photo|picture|graphic|logo|icon|banner|untitled|alt|alt text|placeholder|spacer)\s*\.?$/i;
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (w, flags = "giu") => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`, flags);

export function checkAlt(value, { purpose = "informative", rules = DEFAULT_RULES, filename = "" } = {}) {
  const raw = String(value ?? ""), text = raw.trim(), issues = [];
  const add = (id, level, message, fix) => issues.push({ id, level, message, ...(fix !== undefined && fix !== raw ? { fix } : {}) });
  const r = { ...DEFAULT_RULES, ...rules };
  const done = () => {
    const count = (l) => issues.filter((i) => i.level === l).length;
    return { issues, errors: count("error"), warnings: count("warn"), score: Math.max(0, 100 - 40 * count("error") - 15 * count("warn")) };
  };

  if (purpose === "decorative") {
    if (raw !== "") add("decorative", "error", 'Decorative images should have empty alt text (alt="").', "");
    return done();
  }
  if (!text) {
    add("empty", "error", "There is no alt text yet.");
    return done();
  }
  if (PLACEHOLDER.test(text)) add("placeholder", "error", "This is a placeholder, not a description.");
  else if (FILEISH.test(text) || (filename && text.toLowerCase() === filename.toLowerCase())) add("filename", "error", "This reads like a file name.");
  if (raw !== raw.replace(/\s+/g, " ").trim()) add("spacing", "tip", "Extra spaces or line breaks.", raw.replace(/\s+/g, " ").trim());
  if (LEAD.test(text)) add("lead", "warn", 'Screen readers already say it is an image. Drop the "image of" opening.', capital(text.replace(LEAD, "")));
  if (text.length > r.maxLength) add("long", "warn", `${text.length} characters. The limit for this project is ${r.maxLength}.`);
  if (text.length < 10) add("short", "warn", "Very short. Check that it says what the reader needs.");
  const repeat = /(?<![\p{L}\p{N}])([\p{L}]+)(\s+\1)+(?![\p{L}\p{N}])/iu;
  if (repeat.test(text)) add("repeat", "warn", "A word is repeated.", text.replace(new RegExp(repeat.source, "giu"), "$1"));
  const letters = text.replace(/[^\p{L}]/gu, "");
  if (letters.length > 8 && letters.replace(/[^\p{Lu}]/gu, "").length / letters.length > 0.7)
    add("caps", "warn", "All capitals can be read letter by letter.", capital(text.toLowerCase()));
  else if (/^\p{Ll}/u.test(text)) add("case", "tip", "Start with a capital letter.", capital(text));
  for (const [from, to] of r.terms) {
    if (!from || !wordRe(from, "iu").test(text)) continue;
    const fixed = text.replace(wordRe(from), (m) => (/^\p{Lu}/u.test(m) ? capital(to) : to));
    if (fixed !== text) add("term:" + from, "warn", `House style: use "${to}" instead of "${from}".`, fixed);
  }
  for (const word of r.banned) if (word && wordRe(word, "iu").test(text)) add("banned:" + word, "warn", `House style: avoid "${word}".`);
  if (r.ending === "period" && !/[.!?]$/.test(text)) add("ending", "tip", "House style: end with a full stop.", text + ".");
  if (r.ending === "none" && /\.$/.test(text)) add("ending", "tip", "House style: no full stop at the end.", text.replace(/\.+$/, ""));
  if (purpose === "functional" && /\b(?:button|link|icon|click here|tap here)\b/i.test(text))
    add("control", "warn", "Name the action or destination. The control type is already announced.");
  if (purpose === "complex") add("complex", "tip", "Put the data or steps in the long description, or in text next to the image.");
  if (/\b(?:man|woman|men|women|boy|girl|boys|girls)\b/i.test(text))
    add("people", "tip", "Check that gender and age are correct and relevant. A model only guesses from appearance.");
  return done();
}

// Applies every automatic fix until nothing changes.
export function applyFixes(value, options) {
  let text = String(value ?? "");
  for (let i = 0; i < 12; i++) {
    const next = checkAlt(text, options).issues.find((x) => x.fix !== undefined);
    if (!next) break;
    text = next.fix;
  }
  return text;
}

// What a screen reader is likely to announce.
export function announce(text, purpose) {
  if (purpose === "decorative") return "Nothing. The image is skipped.";
  const t = String(text || "").trim();
  if (!t) return "An unlabelled image, or its file name.";
  return `${purpose === "functional" ? "Link" : "Image"}, ${t}`;
}
