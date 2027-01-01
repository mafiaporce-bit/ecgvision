// Stand-in for @netlify/blobs used by the tests: everything is kept in memory (globalThis.__BLOBS).
const all = (globalThis.__BLOBS = globalThis.__BLOBS || new Map());
export function getStore(o) {
  const name = typeof o === "string" ? o : o.name;
  if (!all.has(name)) all.set(name, new Map());
  const m = all.get(name);
  const slow = () => new Promise((r) => setTimeout(r, globalThis.__BLOB_SLOW));
  const out = (v, t) => (v === undefined ? null : t && t.type === "json" ? JSON.parse(v) : v);
  return {
    // 7.11: globalThis.__BLOB_SLOW = milliseconds makes every read and write take that long (as real storage does), so
    // a test can have two requests truly at work at the same moment.
    async get(k, t) { if (globalThis.__BLOB_SLOW) await slow(); return out(m.get(k), t); },
    // 7.11: like the real library from version 10 on: { onlyIfNew: true } writes only when the key is not there yet,
    // and the answer says whether it wrote. globalThis.__OLD_BLOB_LIB = true acts like the older library (option ignored, no answer).
    async set(k, v, o) { if (globalThis.__BLOB_SLOW) await slow(); const old = globalThis.__OLD_BLOB_LIB === true; if (!old && o && o.onlyIfNew && m.has(k)) return { modified: false }; m.set(k, typeof v === "string" ? v : String(v)); return old ? undefined : { modified: true }; },
    async setJSON(k, v, o) { return this.set(k, JSON.stringify(v), o); },
    async getMetadata(k) { if (globalThis.__BLOB_SLOW) await slow(); return m.has(k) ? { etag: "t", metadata: {} } : null; },
    async delete(k) { m.delete(k); },
    async list(o = {}) { return { blobs: [...m.keys()].filter((k) => !o.prefix || k.startsWith(o.prefix)).map((key) => ({ key })) }; },
  };
}
