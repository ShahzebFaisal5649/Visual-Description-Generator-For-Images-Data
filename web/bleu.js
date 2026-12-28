export const tokens = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);
const grams = (words, n) => {
  const m = new Map();
  for (let i = 0; i + n <= words.length; i++) {
    const k = words.slice(i, i + n).join(" ");
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
};
// Sentence BLEU: clipped n-gram precision, brevity penalty, geometric mean.
// With smooth=true a zero count is replaced by 0.1 (NLTK method1).
export function bleu(references, candidate, { order = 4, smooth = false } = {}) {
  const refs = references.map(tokens).filter((r) => r.length), cand = tokens(candidate);
  if (!refs.length || !cand.length) return null;
  const precisions = [];
  for (let n = 1; n <= order; n++) {
    let hit = 0, total = 0;
    for (const [k, count] of grams(cand, n)) {
      total += count;
      hit += Math.min(count, Math.max(...refs.map((r) => grams(r, n).get(k) || 0)));
    }
    precisions.push({ n, hit, total: Math.max(1, total) });
  }
  const closest = refs.map((r) => r.length).sort((a, b) => Math.abs(a - cand.length) - Math.abs(b - cand.length) || a - b)[0];
  const brevity = cand.length > closest ? 1 : Math.exp(1 - closest / cand.length);
  const values = precisions.map((p) => (p.hit || (smooth ? 0.1 : 0)) / p.total);
  const score = precisions[0].hit === 0 || values.some((v) => v === 0) ? 0 : brevity * Math.exp(values.reduce((s, v) => s + Math.log(v), 0) / order);
  return { score, precisions, brevity, words: cand, matched: cand.map((w) => refs.some((r) => r.includes(w))) };
}
