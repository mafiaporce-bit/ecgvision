// Stand-in for @netlify/blobs used by the tests: everything is kept in memory (globalThis.__BLOBS).
const all = (globalThis.__BLOBS = globalThis.__BLOBS || new Map());
export function getStore(o) {
  const name = typeof o === "string" ? o : o.name;
  if (!all.has(name)) all.set(name, new Map());
  const m = all.get(name);
  const out = (v, t) => (v === undefined ? null : t && t.type === "json" ? JSON.parse(v) : v);
  return {
    async get(k, t) { return out(m.get(k), t); },
    async set(k, v) { m.set(k, typeof v === "string" ? v : String(v)); },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); },
    async delete(k) { m.delete(k); },
    async list(o = {}) { return { blobs: [...m.keys()].filter((k) => !o.prefix || k.startsWith(o.prefix)).map((key) => ({ key })) }; },
  };
}
