// The library lives in IndexedDB on this device: photos, alt text and house style.
const NAME = "viewfinder", VERSION = 1;
let opening;
const open = () =>
  (opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("items", { keyPath: "id" });
      req.result.createObjectStore("meta");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => ((opening = null), reject(req.error));
  }));

async function tx(store, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const request = work(t.objectStore(store));
    t.oncomplete = () => resolve(request?.result);
    t.onerror = t.onabort = () => reject(t.error || new Error("The browser refused to save."));
  });
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const allItems = async () => (await tx("items", "readonly", (s) => s.getAll())).sort((a, b) => b.added.localeCompare(a.added) || a.name.localeCompare(b.name));
export const getItem = (id) => tx("items", "readonly", (s) => s.get(id));
export const putItem = (item) => tx("items", "readwrite", (s) => s.put(item));
export const putItems = (items) => tx("items", "readwrite", (s) => items.forEach((i) => s.put(i)));
export const removeItems = (ids) => tx("items", "readwrite", (s) => ids.forEach((id) => s.delete(id)));
export const getMeta = (key) => tx("meta", "readonly", (s) => s.get(key));
export const setMeta = (key, value) => tx("meta", "readwrite", (s) => s.put(value, key));
export const clearAll = async () => {
  await tx("items", "readwrite", (s) => s.clear());
  await tx("meta", "readwrite", (s) => s.clear());
};
