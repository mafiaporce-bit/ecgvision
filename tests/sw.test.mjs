// Offline worker test (sw.js) with a stand-in browser: fake cache, fake network, time 20x faster.
// 7.5: a weak signal must not keep the page from opening, and an error page must never replace the saved copy.
import fs from "node:fs"; import path from "node:path";
const HERE = path.dirname(new URL(import.meta.url).pathname), SRC = path.resolve(process.argv[2] && process.argv[2] !== "." ? process.argv[2] : path.join(HERE, ".."));
const code = fs.readFileSync(path.join(SRC, "sw.js"), "utf8");
let bad = 0, n = 0; const check = (name, ok, detail) => { n++; if (!ok) bad++; console.log((ok ? "  PASS  " : "  FAIL  ") + name + (!ok && detail !== undefined ? "  ->  " + String(detail).slice(0, 300) : "")); };
const FAST = 20, wait = (ms) => new Promise((r) => setTimeout(r, ms / FAST));
// 7.10: the stand-in answer now also says what KIND of file it is (content type) and can hand over its whole body,
// like a real answer. A page is "text/html" unless a check says otherwise. bodyMs = how long the body takes to arrive.
const HTML = "text/html; charset=UTF-8";
const page = (txt, status = 200, ctype = HTML, bodyMs = 0) => ({ ok: status >= 200 && status < 300, status, type: "basic", body: txt, headers: { get: (h) => (String(h).toLowerCase() === "content-type" ? ctype : null) },
  arrayBuffer: async () => { if (bodyMs) await wait(bodyMs); return new TextEncoder().encode(txt).buffer; }, clone() { return page(txt, status, ctype, bodyMs); } });

// 7.10: opt can break the storage on purpose: putFails (storage full), matchFails (saved copies cannot be read),
// openFails (storage cannot be opened), keys (names of the caches on the phone). calls = how often the network was asked.
function world(net, savedPage, opt = {}) {
  const key = (k) => (typeof k === "string" ? k : new URL(k.url).pathname), full = () => { const e = new Error("QuotaExceededError"); e.name = "QuotaExceededError"; return e; };
  const store = new Map(); if (savedPage) store.set("/index.html", page(savedPage));
  const calls = [], deleted = [], asked = (req) => { calls.push(typeof req === "string" ? req : new URL(req.url).pathname); return net(req); };
  // put works like the real one: the whole body must have arrived before the copy is stored.
  const cache = { put: async (k, v) => { if (opt.putFails) throw full(); if (v && v.arrayBuffer) await v.arrayBuffer(); store.set(key(k), v); }, // addAll works like the real one: every file is asked from the network, and ONE bad answer fails the whole list.
    addAll: async (l) => { const got = await Promise.all(l.map((k) => asked(k))); if (got.some((r) => !r || !r.ok)) throw new TypeError("addAll: a file did not arrive"); if (opt.putFails) throw full(); l.forEach((k, i) => store.set(k, got[i])); } };
  const caches = { open: async () => { if (opt.openFails) throw new Error("storage cannot be opened"); return cache; }, match: async (k) => { if (opt.matchFails) throw new Error("storage cannot be read"); return store.get(key(k)); },
    keys: async () => opt.keys || [], delete: async (k) => { deleted.push(k); return true; } };
  let skipped = 0; const handlers = {}; const self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => { skipped++; }, clients: { claim: async () => {} } };
  const fn = new Function("self", "caches", "fetch", "location", "setTimeout", "clearTimeout", code);
  fn(self, caches, asked, { origin: "https://app.test" }, (f, ms) => setTimeout(f, ms / FAST), clearTimeout);
  const go = async (url, mode = "navigate") => { let answer, called = false; const bg = [];
    handlers.fetch({ request: { url, method: "GET", mode }, respondWith: (p) => { called = true; answer = Promise.resolve(p); }, waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) });
    const t0 = Date.now(); const res = called ? await answer.catch((e) => ({ failed: String(e) })) : null; return { called, res, ms: (Date.now() - t0) * FAST, bg }; };
  // 7.10: run the first install (or the switch to a new version) and say how it ended.
  const lifecycle = async (what) => { let job = Promise.resolve(); const t0 = Date.now(); handlers[what]({ waitUntil: (p) => { job = Promise.resolve(p); } });
    const err = await job.then(() => null, (e) => String(e && e.message || e)); return { ok: err === null, err, ms: (Date.now() - t0) * FAST, skipped }; };
  return { store, go, handlers, cache, opt, calls, deleted, install: () => lifecycle("install"), activate: () => lifecycle("activate") };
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
// ---------------------------------------------------------------------------------------------------------------
// 7.10: checks for the four bugs of the second independent check (H67, H68, H69, M27). Each has a control.
let loose = 0; process.on("unhandledRejection", () => { loose++; });
const body = (w) => (w.store.get("/index.html") || {}).body, done = async (r) => { await Promise.all(r.bg); await wait(100); };
const JSONT = "application/manifest+json", MANIFEST = '{"name":"EMS Quick ECG Guide"}';
check("the cache name is eqg-shell-v4", /const CACHE = "eqg-shell-v4";/.test(code));

// H68: only a real page (200 + HTML) for "/" or "/index.html" may become the saved page.
{ const w = world(async () => page(MANIFEST, 200, JSONT), "SAVED"); const r = await w.go("https://app.test/manifest.webmanifest"); await done(r);
  check("H68 the manifest opened in a tab (200, JSON) is shown as it is", r.res && r.res.body === MANIFEST, JSON.stringify(r.res));
  check("H68   and it did NOT replace the saved app page", body(w) === "SAVED" && w.store.size === 1, body(w) + " / entries " + w.store.size); }
{ const w = world(async () => page("", 204), "SAVED"); const r = await w.go(URL0); await done(r);
  check("H68 '/' answers 204 (empty): the saved app page is shown instead", r.res && r.res.body === "SAVED", JSON.stringify(r.res));
  check("H68   and the empty answer did NOT replace the saved app page", body(w) === "SAVED", body(w)); }
// 7.11 (re-check of H68): "200, text/html" with NO content is not a page either.
{ const empty = () => { const p = page("", 200); p.headers = { get: (h) => (String(h).toLowerCase() === "content-type" ? HTML : String(h).toLowerCase() === "content-length" ? "0" : null) }; p.clone = empty; return p; };
  const w = world(async () => empty(), "SAVED"); const r = await w.go(URL0); await done(r);
  check("H68 '/' answers 200 text/html with zero bytes: the saved app page is shown instead", r.res && r.res.body === "SAVED", JSON.stringify(r.res));
  check("H68   and the empty page did NOT replace the saved app page", body(w) === "SAVED", body(w)); }
{ const w = world(async () => page("", 200), "SAVED"); const r = await w.go(URL0); await done(r);
  check("H68 an empty 200 page that does not say its length is never SAVED as the app page", body(w) === "SAVED", body(w)); }
{ const w = world(async () => page(MANIFEST, 200, "application/json"), "SAVED"); const r = await w.go(URL0); await done(r);
  check("H68 '/' answers 200 but not HTML: saved page shown and kept", r.res && r.res.body === "SAVED" && body(w) === "SAVED", JSON.stringify(r.res) + " " + body(w)); }
{ const w = world(async () => page("OTHER PAGE"), "SAVED"); const r = await w.go("https://app.test/qa/other.html"); await done(r);
  check("H68 another HTML page (not the app's address) is shown but never saved as the app page", r.res && r.res.body === "OTHER PAGE" && body(w) === "SAVED" && w.store.size === 1, JSON.stringify(r.res) + " " + body(w)); }
{ const w = world(async () => page(MANIFEST, 200, JSONT), null); const r = await w.go("https://app.test/manifest.webmanifest"); await done(r);
  check("H68 nothing saved yet + manifest opened in a tab: shown, and still nothing saved as the app page", r.res && r.res.body === MANIFEST && !w.store.has("/index.html"), JSON.stringify(r.res)); }
{ const w = world(async () => page("NEW"), "SAVED"); const r = await w.go("https://app.test/index.html"); await done(r);
  check("H68 control: '/index.html' with a real page is shown and saved", r.res && r.res.body === "NEW" && body(w) === "NEW", JSON.stringify(r.res) + " " + body(w)); }
{ const w = world(async () => page("NEW", 200, "Text/HTML"), "SAVED"); const r = await w.go("https://app.test/?source=pwa"); await done(r);
  check("H68 control: '/?source=pwa' with a real page is shown and saved", r.res && r.res.body === "NEW" && body(w) === "NEW", JSON.stringify(r.res) + " " + body(w)); }

// H69: the online answer is always usable. Saving is best effort. A saved copy that cannot be read = nothing saved.
{ const w = world(async () => page("LIVE"), "SAVED", { putFails: true }); const r = await w.go(URL0); await done(r);
  check("H69 storage full + a saved copy: the good online page is shown, not the old copy", r.res && r.res.body === "LIVE" && r.ms < 1500, JSON.stringify(r.res) + " " + r.ms);
  w.opt.putFails = false; const r2 = await w.go(URL0); await done(r2);
  check("H69   and when storage works again the next opening is saved as usual", r2.res && r2.res.body === "LIVE" && body(w) === "LIVE", body(w)); }
{ const w = world(async () => page("LIVE"), null, { putFails: true }); const r = await w.go(URL0); await done(r);
  check("H69 storage full + nothing saved: the good online page still opens", r.res && r.res.body === "LIVE", JSON.stringify(r.res)); }
{ const w = world(async () => page("LIVE"), "SAVED", { openFails: true }); const r = await w.go(URL0); await done(r);
  check("H69 storage cannot be opened for writing: the good online page still opens", r.res && r.res.body === "LIVE", JSON.stringify(r.res)); }
{ const w = world(async () => page("LIVE"), "SAVED", { matchFails: true }); const r = await w.go(URL0); await done(r);
  check("H69 the saved copy cannot be read: the network is still asked", w.calls.length === 1, JSON.stringify(w.calls));
  check("H69   and the online page opens", r.res && r.res.body === "LIVE", JSON.stringify(r.res)); }
{ const w = world(async () => page("ICON NET", 200, "image/png"), null, { matchFails: true }); const r = await w.go("https://app.test/icon-192.png", "no-cors"); await done(r);
  check("H69 an icon whose saved copy cannot be read comes from the network", r.res && r.res.body === "ICON NET" && w.calls.length === 1, JSON.stringify(r.res)); }
{ const w = world(async () => page("ICON NET", 200, "image/png"), null, { putFails: true }); const r = await w.go("https://app.test/icon-192.png", "no-cors"); await done(r);
  check("H69 an icon that cannot be saved (storage full) is still answered", r.res && r.res.body === "ICON NET", JSON.stringify(r.res)); }
{ const w = world(async () => page("ICON NEW", 200, "image/png"), null); w.store.set("/icon-192.png", page("ICON SAVED", 200, "image/png")); const r = await w.go("https://app.test/icon-192.png", "no-cors"); await done(r);
  check("H69 control: a saved icon is used at once and refreshed in the background", r.res && r.res.body === "ICON SAVED" && w.store.get("/icon-192.png").body === "ICON NEW", JSON.stringify(r.res)); }
{ const w = world(async () => { throw new Error("offline"); }, "SAVED", { putFails: true }); const r = await w.go(URL0); await done(r);
  check("H69 control: no connection + storage full: the saved page still opens", r.res && r.res.body === "SAVED", JSON.stringify(r.res)); }

// M27: an older page request never writes over what a newer request already saved.
{ let n = 0, letA; const a = new Promise((ok) => { letA = ok; });
  const w = world(() => (++n === 1 ? a : Promise.resolve(page("NEW"))), "SAVED");
  const ra = await w.go(URL0);
  check("M27 request A is slow (over 3 s): the saved page opens", ra.res && ra.res.body === "SAVED" && ra.ms >= 2000, JSON.stringify(ra.res) + " " + ra.ms);
  const rb = await w.go(URL0); await done(rb);
  check("M27 request B finishes: NEW is shown and saved", rb.res && rb.res.body === "NEW" && body(w) === "NEW", JSON.stringify(rb.res) + " " + body(w));
  letA(page("OLD")); await done(ra);
  check("M27 request A finishes late with OLD: NEW stays saved", body(w) === "NEW", body(w));
  const off = world(async () => { throw new Error("offline"); }, null); off.store.set("/index.html", w.store.get("/index.html")); const ro = await off.go(URL0);
  check("M27   and the next opening without signal shows NEW", ro.res && ro.res.body === "NEW", JSON.stringify(ro.res)); }
{ // A's answer starts first, but its body is still arriving while B starts and finishes.
  let n = 0; const w = world(async () => (++n === 1 ? page("OLD", 200, HTML, 2000) : page("NEW")), "SAVED");
  const ra = await w.go(URL0), rb = await w.go(URL0); await done(rb); await done(ra); await wait(2500);
  check("M27 A's page is still downloading while B finishes: NEW stays saved", rb.res && rb.res.body === "NEW" && body(w) === "NEW", body(w)); }
{ let n = 0; const w = world(async () => page(++n === 1 ? "FIRST" : "SECOND"), "SAVED");
  const r1 = await w.go(URL0); await done(r1); const mid = body(w); const r2 = await w.go(URL0); await done(r2);
  check("M27 control: requests in the normal order, each newer page replaces the older one", mid === "FIRST" && body(w) === "SECOND", mid + " then " + body(w)); }
{ let n = 0, letA; const a = new Promise((ok) => { letA = ok; });
  const w = world(() => (++n === 1 ? a : Promise.resolve(page("Service unavailable", 503))), "SAVED");
  const ra = await w.go(URL0), rb = await w.go(URL0); await done(rb); letA(page("A PAGE")); await done(ra);
  check("M27 control: the newer request saved nothing (503), so the slow older page IS saved", body(w) === "A PAGE", body(w)); }

// H67: the page and the manifest are required for the install. Icons are saved when they arrive.
const site = (over = {}) => async (req) => { const p = typeof req === "string" ? req : new URL(req.url).pathname; if (p in over) return over[p]();
  return p === "/index.html" ? page("APP") : p === "/manifest.webmanifest" ? page(MANIFEST, 200, JSONT) : page("png " + p, 200, "image/png"); };
const SHELL6 = ["/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-48.png"];
{ const w = world(site(), null); const r = await w.install();
  check("H67 control: every file answers, the install finishes and all 6 files are saved", r.ok && r.skipped === 1 && SHELL6.every((p) => w.store.has(p)) && body(w) === "APP", r.err + " " + [...w.store.keys()]); }
{ const w = world(site({ "/icon-512.png": async () => page("Not found", 404) }), null); const r = await w.install();
  check("H67 one icon answers 404: the install still finishes", r.ok && r.skipped === 1, r.err);
  check("H67   the page, the manifest and the other icons are saved, the missing icon is not", SHELL6.every((p) => w.store.has(p) === (p !== "/icon-512.png")) && body(w) === "APP", [...w.store.keys()]);
  const off = world(async () => { throw new Error("offline"); }, null); off.store.set("/index.html", w.store.get("/index.html")); const ro = await off.go(URL0);
  check("H67   and the app opens without signal after that install", ro.res && ro.res.body === "APP", JSON.stringify(ro.res)); }
{ const gone = async () => page("Not found", 404); const w = world(site({ "/icon-192.png": gone, "/icon-512.png": gone, "/apple-touch-icon.png": gone, "/favicon-48.png": gone }), null); const r = await w.install();
  check("H67 all four icons missing (404): the install still finishes with the page and the manifest", r.ok && r.skipped === 1 && w.store.size === 2 && body(w) === "APP", r.err + " " + [...w.store.keys()]); }
{ const w = world(site({ "/favicon-48.png": async () => { throw new Error("connection lost"); } }), null); const r = await w.install();
  check("H67 one icon fails with a connection error: the install still finishes", r.ok && r.skipped === 1 && !w.store.has("/favicon-48.png") && w.store.has("/icon-192.png"), r.err); }
{ const w = world(site({ "/icon-192.png": never }), null); const r = await w.install();
  check("H67 one icon never answers: the install finishes anyway (after about 8 s)", r.ok && r.skipped === 1 && r.ms >= 6000 && r.ms <= 11000 && body(w) === "APP", r.err + " " + r.ms + " ms"); }
{ const w = world(site({ "/index.html": async () => page("Not found", 404) }), null); const r = await w.install();
  check("H67 control: the PAGE is missing (404): the install fails, nothing is switched on", !r.ok && r.skipped === 0 && !w.store.has("/index.html"), r.err + " " + [...w.store.keys()]); }
{ const w = world(site({ "/manifest.webmanifest": async () => page("Not found", 404) }), null); const r = await w.install();
  check("H67 control: the MANIFEST is missing (404): the install fails", !r.ok && r.skipped === 0, r.err); }
{ const w = world(site({ "/index.html": async () => page("", 204) }), null); const r = await w.install();
  check("H67 control: an empty answer (204) for the page at install is not saved as the app page", !r.ok && !w.store.has("/index.html"), r.err); }
{ const w = world(site(), null, { keys: ["eqg-shell-v3", "eqg-shell-v4", "eqg-shell-v2"] }); const r = await w.activate();
  check("new version switched on: the old caches are deleted, the new one is kept", r.ok && w.deleted.join() === "eqg-shell-v3,eqg-shell-v2", w.deleted.join()); }
await wait(600);
check("no storage or network failure was left unhandled in any of the checks above", loose === 0, loose + " unhandled");
console.log("\noffline worker: " + (n - bad) + " of " + n + " checks passed"); process.exit(bad ? 1 : 0);
