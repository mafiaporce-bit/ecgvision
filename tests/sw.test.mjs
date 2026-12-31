// Offline worker test (sw.js) with a stand-in browser: fake cache, fake network, time 20x faster.
// 7.5: a weak signal must not keep the page from opening, and an error page must never replace the saved copy.
import fs from "node:fs"; import path from "node:path";
const HERE = path.dirname(new URL(import.meta.url).pathname), SRC = path.resolve(process.argv[2] && process.argv[2] !== "." ? process.argv[2] : path.join(HERE, ".."));
const code = fs.readFileSync(path.join(SRC, "sw.js"), "utf8");
let bad = 0, n = 0; const check = (name, ok, detail) => { n++; if (!ok) bad++; console.log((ok ? "  PASS  " : "  FAIL  ") + name + (!ok && detail !== undefined ? "  ->  " + String(detail).slice(0, 300) : "")); };
const FAST = 20, wait = (ms) => new Promise((r) => setTimeout(r, ms / FAST));
const page = (txt, status = 200) => ({ ok: status >= 200 && status < 300, status, type: "basic", body: txt, clone() { return page(txt, status); } });

function world(net, savedPage) {
  const store = new Map(); if (savedPage) store.set("/index.html", page(savedPage));
  const cache = { put: async (k, v) => { store.set(typeof k === "string" ? k : new URL(k.url).pathname, v); }, addAll: async (l) => { l.forEach((k) => store.set(k, page("shell " + k))); } };
  const caches = { open: async () => cache, match: async (k) => store.get(typeof k === "string" ? k : new URL(k.url).pathname), keys: async () => [], delete: async () => true };
  const handlers = {}; const self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  const fn = new Function("self", "caches", "fetch", "location", "setTimeout", "clearTimeout", code);
  fn(self, caches, net, { origin: "https://app.test" }, (f, ms) => setTimeout(f, ms / FAST), clearTimeout);
  const go = async (url, mode = "navigate") => { let answer, called = false; const bg = [];
    handlers.fetch({ request: { url, method: "GET", mode }, respondWith: (p) => { called = true; answer = Promise.resolve(p); }, waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) });
    const t0 = Date.now(); const res = called ? await answer.catch((e) => ({ failed: String(e) })) : null; return { called, res, ms: (Date.now() - t0) * FAST, bg }; };
  return { store, go, handlers, cache };
}
const never = () => new Promise(() => {}), URL0 = "https://app.test/";

{ const w = world(never, "SAVED"); const r = await w.go(URL0);
  check("weak signal (network never answers): the saved page opens", r.res && r.res.body === "SAVED", JSON.stringify(r.res));
  check("  and it opens after about 3 seconds, not after a minute", r.ms >= 2000 && r.ms <= 4500, r.ms + " ms"); }
{ const w = world(async () => page("Service unavailable", 503), "SAVED"); const r = await w.go(URL0);
  check("the site answers with an error page (503): the saved page is shown instead", r.res && r.res.body === "SAVED", JSON.stringify(r.res));
  check("  and the error page did NOT replace the saved copy", w.store.get("/index.html").body === "SAVED", w.store.get("/index.html").body); }
{ const w = world(async () => page("NEW"), "SAVED"); const r = await w.go(URL0);
  check("good signal: the new page is shown", r.res && r.res.body === "NEW" && r.ms < 1500, JSON.stringify(r.res) + " " + r.ms);
  check("  and saved for next time", w.store.get("/index.html").body === "NEW"); }
{ const w = world(async () => { await wait(6000); return page("NEW"); }, "SAVED"); const r = await w.go(URL0);
  check("slow signal (page arrives after 6 s): the saved page opens first", r.res && r.res.body === "SAVED", JSON.stringify(r.res));
  await Promise.all(r.bg); await wait(4000);
  check("  and the new page is saved in the background for the next opening", w.store.get("/index.html").body === "NEW", w.store.get("/index.html").body); }
{ const w = world(async () => page("NEW"), null); const r = await w.go(URL0);
  check("first visit (nothing saved yet): the page comes from the network", r.res && r.res.body === "NEW", JSON.stringify(r.res)); }
{ const w = world(async () => { throw new Error("offline"); }, "SAVED"); const r = await w.go(URL0);
  check("no connection at all: the saved page opens at once", r.res && r.res.body === "SAVED" && r.ms < 1500, JSON.stringify(r.res) + " " + r.ms); }
{ const w = world(never, "SAVED"); const r = await w.go("https://app.test/api/read?id=1", "cors");
  check("requests to /api/ are never answered from a saved copy", r.called === false); }
{ const m = /const SHELL = (\[[^\]]*\])/.exec(code); const shell = m ? JSON.parse(m[1]) : [];
  check("the page is in the first-install list once, not twice", shell.includes("/index.html") && !shell.includes("/"), JSON.stringify(shell));
  check("the wait before the saved copy is used is 3 seconds", /const PAGE_WAIT_MS = 3000;/.test(code)); }
console.log("\noffline worker: " + (n - bad) + " of " + n + " checks passed"); process.exit(bad ? 1 : 0);
