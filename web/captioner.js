// Pretrained captioning model, run entirely in the browser. Downloaded only when first used.
const LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5";
export const MODEL = "Xenova/vit-gpt2-image-captioning";
let loading;
export function load(onProgress) {
  loading ||= (async () => {
    const { pipeline } = await import(LIB);
    const files = new Map();
    return pipeline("image-to-text", MODEL, {
      dtype: "q8",
      progress_callback: (p) => {
        if (p.status !== "progress") return;
        files.set(p.file, [p.loaded, p.total]);
        const all = [...files.values()];
        onProgress?.(all.reduce((s, f) => s + f[0], 0), all.reduce((s, f) => s + f[1], 0));
      },
    });
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
export async function caption(source, onProgress) {
  const run = await load(onProgress).catch((e) => {
    throw Object.assign(new Error("model unavailable", { cause: e }), { modelUnavailable: true });
  });
  const [out] = await run(source, { max_new_tokens: 24 });
  const text = out.generated_text.trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
