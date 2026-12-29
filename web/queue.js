// Batch captioning: works through queued photos one at a time, so a long batch can be paused.
import * as db from "./db.js";
import { caption } from "./captioner.js";

export const queue = { running: false, current: null, download: null, error: null, done: 0 };
const listeners = new Set();
export const onQueue = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const tell = () => listeners.forEach((fn) => fn(queue));
let stopping = false;

export function pause() {
  if (!queue.running) return;
  stopping = true;
  tell();
}
export const pausing = () => queue.running && stopping;

export async function start() {
  if (queue.running) return (stopping = false);
  Object.assign(queue, { running: true, error: null, done: 0 });
  stopping = false;
  tell();
  const failed = new Set();
  while (!stopping) {
    // oldest first, read again each time so deletions and new uploads are respected
    const next = (await db.allItems()).reverse().find((x) => x.gen === "queued" && x.blob && !failed.has(x.id));
    if (!next) break;
    queue.current = next.id;
    tell();
    const url = URL.createObjectURL(next.blob);
    try {
      const text = await caption(url, (loaded, total) => {
        const next = loaded < total ? [loaded, total] : null, mb = (d) => d && Math.round(d[0] / 1e6);
        const changed = mb(next) !== mb(queue.download);
        queue.download = next;
        if (changed) tell();
      });
      queue.download = null;
      const fresh = await db.getItem(next.id);
      // keep anything typed while the model was working
      if (fresh) await db.putItem({ ...fresh, gen: "done", ...(fresh.text ? {} : { text, source: "model" }) });
      queue.done++;
    } catch (e) {
      console.warn(e);
      if (e.modelUnavailable) {
        queue.error = "The captioning model could not be loaded. Check your connection and press Start again. You can still write alt text by hand.";
        break;
      }
      failed.add(next.id);
      queue.error = `${next.name} could not be captioned. Write its alt text by hand.`;
    } finally {
      URL.revokeObjectURL(url);
    }
    queue.current = null;
    tell();
  }
  Object.assign(queue, { running: false, current: null, download: null });
  stopping = false;
  tell();
}
