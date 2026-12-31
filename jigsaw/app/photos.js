// The player's own photos. They're kept in this browser's storage on this device, and nothing in this app sends them anywhere.
const Photos = (() => {
const BASE = 'tablecloth-jigsaw', SHELF = 'photos', kept = new Map(); // kept: used when the browser won't store anything, until the page closes
let opening = null;
function open() {
  return opening ||= new Promise((yes, no) => {
    const q = indexedDB.open(BASE, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(SHELF, { keyPath: 'id' });
    q.onsuccess = () => yes(q.result); q.onerror = q.onblocked = () => no(q.error);
  });
}
async function shelf(mode, work) {
  const base = await open();
  return new Promise((yes, no) => {
    const t = base.transaction(SHELF, mode), q = work(t.objectStore(SHELF));
    t.oncomplete = () => yes(q.result); t.onerror = t.onabort = () => no(t.error);
  });
}
const urls = new Map();
const url = (p) => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(new Blob([p.data], { type: 'image/jpeg' }))); return urls.get(p.id); };
// Newest first. Each is { id, shape, data }.
async function all() {
  let list = [];
  try { list = await shelf('readonly', (s) => s.getAll()); } catch (e) { /* no storage here */ }
  return [...list, ...kept.values()].sort((a, b) => b.id - a.id);
}
async function find(id) { return (await all()).find((p) => p.id === id); }
// Answers { id, saved }. saved is false when the photo will be gone once the page closes.
async function add(shape, blob) {
  const p = { id: Date.now(), shape, data: await blob.arrayBuffer() };
  try { await shelf('readwrite', (s) => s.put(p)); return { id: p.id, saved: true }; } catch (e) { kept.set(p.id, p); return { id: p.id, saved: false }; }
}
async function remove(id) {
  kept.delete(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  try { await shelf('readwrite', (s) => s.delete(id)); } catch (e) { /* nothing was stored */ }
}
return { all, find, add, remove, url };
})();
