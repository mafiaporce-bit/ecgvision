// R3 part 5: offline worker (H67–H69, M27), review log and lessons (M16–M18, M22, M23), start request sent twice (M29.s),
// and REG.*: ordinary readings give the same answer in v7.10 and v7.11. Made-up data only.
import * as X from "./lib.mjs";
import { execFileSync } from "node:child_process";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, FL, PA, see, patient, add, tap, done, idle, settle, quick, run, runX, s, sub, kase, pic, short, around, setAge, nul, wait, fs, path, APP, PHOTO } = X;
const { TMP, STUBS } = X;

// ---------- sw.js in Node with stand-in caches and network ----------
const swCode = fs.readFileSync(path.join(APP, "sw.js"), "utf8");
const pg = (txt, status = 200, ct = "text/html; charset=utf-8", extra = {}) => Object.assign({ ok: status >= 200 && status < 300, status, type: "basic", body: txt, ct, headers: { get: (k) => (String(k).toLowerCase() === "content-type" ? ct : null) }, clone() { return pg(txt, status, ct, extra); }, arrayBuffer: async () => { if (extra.bodyFails) throw new Error("connection lost in the body"); if (extra.slowBody) await extra.slowBody; return new ArrayBuffer(txt.length); } }, {});
function world(net, savedPage, opt = {}) {
  const store = new Map(); if (savedPage) store.set("/index.html", pg(savedPage)); const flags = { skip: 0, puts: 0 };
  const key = (k) => (typeof k === "string" ? k : new URL(k.url).pathname);
  const cache = { put: async (k, v) => { flags.puts++; if (opt.putFails && (opt.putFails === true || opt.putFails())) { const e = new Error("QuotaExceededError"); e.name = "QuotaExceededError"; throw e; } store.set(key(k), v); }, addAll: async (l) => { for (const k of l) { const r = await net(k); if (!r || !r.ok) throw new TypeError("Request failed: " + k); store.set(k, r); } } };
  const caches = { open: async () => { if (opt.openFails) throw new Error("cache storage unavailable"); return cache; }, match: async (k) => { if (opt.matchFails) throw new Error("cache read failed"); return store.get(key(k)); }, keys: async () => [], delete: async () => true };
  const handlers = {}; const self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => { flags.skip++; }, clients: { claim: async () => {} } };
  let calls = 0; const fetchX = (r, ...a) => { calls++; return net(typeof r === "string" ? r : new URL(r.url).pathname, ...a); };
  const FAST = opt.fast || 20;
  new Function("self", "caches", "fetch", "location", "setTimeout", "clearTimeout", "URL", swCode)(self, caches, fetchX, { origin: "https://app.test" }, (f, ms) => setTimeout(f, ms / FAST), clearTimeout, URL);
  const nav = async (url, mode = "navigate") => { let answer, called = false; const bg = [];
    handlers.fetch({ request: { url, method: "GET", mode }, respondWith: (p) => { called = true; answer = Promise.resolve(p); }, waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) });
    const res = called ? await answer.catch((e) => ({ failed: String(e) })) : null; return { res, bg, wait: () => Promise.all(bg) }; };
  const install = async () => { let p; handlers.install({ waitUntil: (x) => { p = x; } }); const t0 = Date.now(); try { await p; return "installed (" + Math.round((Date.now() - t0) * FAST / 100) / 10 + " s)"; } catch (e) { return "install FAILED (" + String(e.message || e).slice(0, 60) + ")"; } };
  return { store, nav, install, flags, calls: () => calls };
}
const offline = async () => { throw new Error("offline"); };
const bodyOf = (w) => (w.store.get("/index.html") || {}).body;
const t = (r) => (r && r.res && r.res.failed ? "FAILS (" + short(r.res.failed, 40) + ")" : r && r.res ? "'" + short(r.res.body, 30) + "'" : "no answer");
kase("H67", async () => {
  const need = ["/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-48.png"]; const man = JSON.parse(fs.readFileSync(path.join(APP, "manifest.webmanifest"), "utf8")); const icons = (man.icons || []).map((i) => i.src.startsWith("/") ? i.src : "/" + i.src);
  const gone = [...new Set(need.concat(icons))].filter((f) => !fs.existsSync(path.join(APP, f)));
  const site = (miss = [], hang = []) => async (p) => { if (hang.includes(p)) return new Promise(() => {}); if (miss.includes(p)) return pg("not found", 404, "text/html"); if (p === "/index.html") return pg("<html>APP</html>"); if (p === "/manifest.webmanifest") return pg("{}", 200, "application/manifest+json"); return pg("png", 200, "image/png"); };
  const a = world(site(["/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-48.png"])); const ra = await a.install();
  const b = world(site([], ["/icon-512.png"])); const rb = await b.install();
  const c = world(site(["/index.html"])); const rc = await c.install();
  const d = world(async (p) => (p === "/index.html" ? pg("<html>Sign in to Wi-Fi</html>", 200, "text/plain") : pg("{}", 200, "application/json"))); const rd = await d.install();
  const e = world(site(["/manifest.webmanifest"])); const re = await e.install();
  return [gone.length > 0 || !/^installed/.test(ra) || !a.flags.skip || !a.store.has("/index.html") || !/^installed/.test(rb) || /^installed/.test(rc), `files the worker or manifest need that are missing in the folder: ${gone.length ? gone.join(", ") : "none"} | all four icons answer 404: ${ra}, page saved ${a.store.has("/index.html")}, skipWaiting ${a.flags.skip}x | one icon never answers: ${rb} | the PAGE answers 404: ${rc} | page arrives as text/plain: ${rd} | manifest 404: ${re}, page saved ${e.store.has("/index.html")}`];
});
kase("H68", async () => {
  const w = world(async () => pg('{"name":"EMS Quick ECG Guide"}', 200, "application/manifest+json"), "<html>APP</html>"); const n1 = await w.nav("https://app.test/manifest.webmanifest"); await n1.wait(); const s1 = bodyOf(w);
  const v = world(async () => pg("", 204, ""), "<html>APP</html>"); const n2 = await v.nav("https://app.test/"); await n2.wait(); const s2 = bodyOf(v);
  return [s1 !== "<html>APP</html>" || s2 !== "<html>APP</html>" || t(n2) !== "'<html>APP</html>'", `/manifest.webmanifest opened as a page (200 JSON): shown ${t(n1)}, saved page now '${short(s1, 30)}' | '/' answers 204: shown ${t(n2)}, saved page '${short(s2, 30)}'`];
});
kase("H68.a", async () => { // other answers for the app address that are not the app: empty 200 HTML, a JSON error with 200, another path, 200 HTML for "/index.html?x"
  const one = async (url, res) => { const w = world(async () => res, "<html>APP</html>"); const n = await w.nav(url); await n.wait(); return `shown ${t(n)}, saved '${short(bodyOf(w), 24)}'`; };
  const a = await one("https://app.test/", pg("", 200, "text/html")), b = await one("https://app.test/", pg('{"error":"x"}', 200, "application/json")), c = await one("https://app.test/learning", pg("<html>OTHER</html>")), d = await one("https://app.test/index.html?source=pwa", pg("<html>NEW</html>")), e = await one("https://app.test/", pg("<html>Hotel Wi-Fi: please sign in</html>")), f = await one("https://other.test/", pg("<html>ELSEWHERE</html>"));
  return [/saved '\{/.test(b) || /saved '<html>OTHER/.test(c) || !/saved '<html>NEW/.test(d), `'/' 200 HTML with an EMPTY body: ${a} | '/' 200 JSON: ${b} | '/learning' 200 HTML: ${c} | '/index.html?source=pwa': ${d} | '/' answered by a Wi-Fi sign-in page (200 HTML): ${e} | another site's page: ${f}`];
});
kase("H69", async () => {
  const live = async () => pg("LIVE"); const a = world(live, "SAVED", { putFails: true }), b = world(live, null, { putFails: true }), c = world(live, "SAVED", { matchFails: true }), d = world(live, "SAVED", { openFails: true }), e = world(offline, null, { matchFails: true });
  const ra = await a.nav("https://app.test/"), rb = await b.nav("https://app.test/"), rc = await c.nav("https://app.test/"), rd = await d.nav("https://app.test/"), re = await e.nav("https://app.test/"); await Promise.all([ra.wait(), rb.wait(), rc.wait(), rd.wait()]);
  return [t(ra) !== "'LIVE'" || t(rb) !== "'LIVE'" || t(rc) !== "'LIVE'" || t(rd) !== "'LIVE'", `network LIVE, saving fails: with a saved copy ${t(ra)}, with none ${t(rb)} | reading the cache fails: ${t(rc)} (network asked ${c.calls()}x) | cache storage cannot be opened: ${t(rd)} | offline AND the cache cannot be read: ${t(re)}`];
});
kase("M27", async () => {
  const mk = (opt = {}) => { let relA, n = 0; const heldA = new Promise((r) => { relA = r; }); const w = world(async () => { n++; if (n === 1) { await heldA; return pg("OLD"); } return pg(n === 2 ? "NEW" : "NEWER"); }, "SAVED", opt); return { w, relA }; };
  const { w, relA } = mk(); const a = await w.nav("https://app.test/"); const b = await w.nav("https://app.test/"); await b.wait(); const afterB = bodyOf(w); relA(); await a.wait(); await wait(150); const afterA = bodyOf(w);
  // variant: B's save FAILS (storage full at that moment), then the older A arrives: the only good page left to save is A's
  let fail = false; const m2 = mk({ putFails: () => fail }); const a2 = await m2.w.nav("https://app.test/"); fail = true; const b2 = await m2.w.nav("https://app.test/"); await b2.wait(); fail = false; m2.relA(); await a2.wait(); await wait(150); const v2 = bodyOf(m2.w);
  // variant: A is held, B and C finish, then A
  const m3 = mk(); const a3 = await m3.w.nav("https://app.test/"); const b3 = await m3.w.nav("https://app.test/"); await b3.wait(); const c3 = await m3.w.nav("https://app.test/"); await c3.wait(); m3.relA(); await a3.wait(); await wait(150); const v3 = bodyOf(m3.w);
  return [afterA !== "NEW" || v3 !== "NEWER", `A held past 3 s -> shows ${t(a)}; B -> shows ${t(b)}, saved '${afterB}'; then A's old answer arrives -> saved '${afterA}' | B's save fails, then A arrives: saved '${v2}' (OLD is the only page that could be saved) | A held, B and C finish, then A: saved '${v3}'`];
});

// ---------- the real review-log server (lessons.mjs) in Node, one private store per case ----------
let srvN = 0; process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm";
async function lessonsSrv() {
  const tag = "p" + process.pid + "n" + (srvN++), dir = path.join(TMP, tag), mod = path.join(dir, "node_modules/@netlify/blobs"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(mod, { recursive: true });
  fs.writeFileSync(path.join(mod, "index.js"), fs.readFileSync(path.join(STUBS, "index.js"), "utf8").replaceAll("globalThis.__BLOBS", "globalThis.__BLOBS_" + tag));
  fs.copyFileSync(path.join(STUBS, "package.json"), path.join(mod, "package.json")); fs.copyFileSync(path.join(APP, "netlify/functions/lessons.mjs"), path.join(dir, "lessons.mjs"));
  const fn = (await import(path.join(dir, "lessons.mjs"))).default, blobs = await import(path.join(mod, "index.js"));
  const call = async (method, body, { admin, query = "" } = {}) => { const hd = { "content-type": "application/json", "x-access-code": "team" }; if (admin) hd["x-admin-code"] = "adm"; const r = await fn(new Request("http://x/api/lessons" + query, { method, headers: hd, body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined })); return { status: r.status, text: await r.text() }; };
  const bridge = (page, { admin, gate, seen, fail } = {}) => page.route("**/api/lessons**", async (route) => { const req = route.request(), m = req.method(); let b = null; try { b = JSON.parse(req.postData() || "null"); } catch {} if (seen && b) seen.push(b); if (gate && b) await gate(b); if (fail && b && fail(b)) return route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"x"}' }).catch(() => {}); const r = await call(m, m === "POST" ? req.postData() : null, { admin, query: new URL(req.url()).search }); await route.fulfill({ status: r.status, contentType: "application/json", body: r.text }).catch(() => {}); });
  return { call, bridge, getStore: blobs.getStore, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const learning = async (page) => { await page.evaluate(() => window.goPage("learning")); await page.waitForFunction(() => !/Loading/.test(document.getElementById("learnMsg").textContent), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(500);
  return page.evaluate(() => { const g = (i) => document.getElementById(i).innerText.replace(/\n+/g, " "); return { msg: g("learnMsg"), stats: g("statGrid"), val: g("valBox"), use: g("useBox"), lessons: [...document.querySelectorAll("#lessonList .lesson")].map((e) => e.innerText.replace(/\n+/g, " ")), intro: document.querySelector("#page-learning .card p").innerText }; }); };
const back = (page) => page.evaluate(() => window.goPage("analyze"));
const logId = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d._logId; }, null, { timeout: 15000 }).then(() => true, () => false);
const rvBtn = (page, tx) => page.evaluate((tx) => { const b = [...document.querySelectorAll("#report .card.review button")].find((x) => x.textContent.includes(tx)); if (!b) return false; b.scrollIntoView(); b.click(); return true; }, tx);
const rvText = (page) => page.evaluate(() => { const c = document.querySelector("#report .card.review"); return c ? c.innerText.replace(/\n+/g, " ").slice(0, 90) : "(no review card)"; });
const saveLesson = (page, txt = "V1 T inversion") => page.evaluate((txt) => { const c = document.querySelector("#report .card.review"); const ta = c.querySelectorAll("textarea"); ta[0].value = txt; if (ta[1]) ta[1].value = "test"; const sel = c.querySelector("select"); if (sel) sel.value = "ACP"; const cb = c.querySelector('input[type="checkbox"]'); if (cb && !cb.checked) cb.click(); const b = [...c.querySelectorAll("button")].find((x) => /Save lesson/.test(x.textContent)); if (b) b.click(); return !!b; }, txt);
const read1 = async (o, age = 60) => { await patient(o.page, age, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); };
const acc = (L) => (/Reviewed \d+[^A]*Accuracy \d+%|Reviewed \d+.*/.exec(L.stats) || [L.stats])[0].slice(0, 90);
kase("M16", async () => {
  const S = await lessonsSrv(), seen = []; const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, { admin: true, seen }); await read1(o); const got = await logId(o.page);
  await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(700); await setAge(o.page, 60); await o.page.waitForTimeout(600);
  const c2 = await rvBtn(o.page, "Needs correction"); await o.page.waitForTimeout(300); const saved = c2 ? await saveLesson(o.page) : false; await o.page.waitForTimeout(900);
  const L = await learning(o.page); const g = JSON.parse((await S.call("GET")).text); await o.ctx.close(); S.done();
  return [!(g.stats.correct === 0 && g.stats.corrected === 1) || g.log.length !== 1, `log saved ${got}; Correct, then (age confirmed again) Needs correction saved ${saved}: server counters correct ${g.stats.correct}, corrected ${g.stats.corrected}; Learning page "${short(L.stats, 100)}"; the reading's review = '${g.log[0] && g.log[0].review}'`];
});
kase("M16.a", async () => { // Correct tapped twice; corrected -> correct; a SECOND reading reviewed (must count as 2); review of the same reading from a reloaded app
  const S = await lessonsSrv(), seen = []; const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, { admin: true, seen }); await read1(o); await logId(o.page);
  await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(600); await setAge(o.page, 60); await o.page.waitForTimeout(500); await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(600); const g1 = JSON.parse((await S.call("GET")).text).stats;
  await X.reopen(o.page); await X.waitShown(o.page); await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(700); const g2 = JSON.parse((await S.call("GET")).text).stats; const lid = seen.filter((b) => b.verdict === "correct").map((b) => (b.logId ? "linked" : "NO id")).join(",");
  await X.newPatient(o.page); await patient(o.page, 61, "Male"); await add(o.page, pic("B")); await tap(o.page); await done(o.page); await settle(o.page); await logId(o.page); await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(700); const g3 = JSON.parse((await S.call("GET")).text); await o.ctx.close(); S.done();
  return [g1.correct !== 1 || g2.correct !== 1 || g3.stats.correct !== 2, `same reading marked Correct twice: correct = ${g1.correct} | app reopened, Correct once more: correct = ${g2.correct} (reviews sent: ${lid}) | a second patient's reading marked Correct: correct = ${g3.stats.correct}, log entries ${g3.log.length}`];
});
kase("M17", async () => {
  const S = await lessonsSrv(), seen = []; let rel; const held = new Promise((r) => { rel = r; });
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, { seen, gate: (b) => (b.verdict === "log" ? held : null) }); await read1(o);
  await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(900); const t1 = await rvText(o.page); rel(); const got = await logId(o.page); await o.page.waitForTimeout(1500); const t2 = await rvText(o.page);
  const g = JSON.parse((await S.call("GET")).text); await o.ctx.close(); S.done(); const rv = seen.find((b) => b.verdict === "correct") || {};
  return [!(g.log.length === 1 && g.log[0].review === "correct" && rv.logId), `log request held; Correct tapped -> card "${short(t1, 50)}"; log released (id arrived ${got}) -> card "${short(t2, 50)}"; review sent with logId ${rv.logId ? "yes" : "NO"}; stored entry review = '${g.log[0] && g.log[0].review}'; counters ${JSON.stringify(g.stats)}`];
});
kase("M17.a", async () => { // the log request takes LONGER than the 8 s the review waits; and the log request FAILS
  const S = await lessonsSrv(), seen = []; let rel; const held = new Promise((r) => { rel = r; });
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, { seen, gate: (b) => (b.verdict === "log" ? held : null) }); await read1(o);
  await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(9500); const t1 = await rvText(o.page); rel(); await logId(o.page); await o.page.waitForTimeout(1200); const g = JSON.parse((await S.call("GET")).text); await o.ctx.close(); S.done(); const rv = seen.find((b) => b.verdict === "correct") || {};
  const S2 = await lessonsSrv(), seen2 = []; const p = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S2.bridge(p.page, { seen: seen2, fail: (b) => b.verdict === "log" }); await read1(p); await p.page.waitForTimeout(800);
  await rvBtn(p.page, "Correct"); await p.page.waitForTimeout(1500); const t2 = await rvText(p.page); const g2 = JSON.parse((await S2.call("GET")).text); await p.ctx.close(); S2.done();
  return [g.log.length === 1 && !g.log[0].review && /saved|Thanks/i.test(t1) ? true : false, `log request held 9.5 s: card says "${short(t1, 60)}", review sent with logId ${rv.logId ? "yes" : "NO"}; after the log arrives the stored entry review = '${g.log[0] && g.log[0].review}', counters ${JSON.stringify(g.stats)} | log request fails (500): card "${short(t2, 60)}", counters ${JSON.stringify(g2.stats)}, log entries ${g2.log.length}`];
});
const mkLog = (n, ref = "not_stemi", dec = "not_met") => Array.from({ length: n }, (_, i) => ({ id: "x" + ref + i, date: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(), rid: "R" + i, decision: dec, criterion: "x", conf: 90, omi: [], double: false, secs: 20, missing: 0, ref, review: "" }));
const tal = (log) => { const t2 = {}; ["stemi", "omi", "not_stemi"].forEach((r) => { t2[r] = { met: 0, consult: 0, not_met: 0, no_reading: 0, retake: 0 }; }); log.forEach((e) => { if (t2[e.ref]) t2[e.ref][e.kind || e.decision]++; }); return t2; };
const valPage = async (getBody) => { const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); let body = getBody; await o.page.route("**/api/lessons**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(typeof body === "function" ? body() : body) }) : route.fallback())); return { o, set: (b) => { body = b; } }; };
kase("M18", async () => {
  const doc = (log, withTally) => Object.assign({ lessons: [], stats: { correct: 0, corrected: 0 }, log }, withTally ? { tally: tal(log), logInfo: { shown: log.length, total: log.length, max: 2000 } } : {});
  const v = await valPage(doc(mkLog(99), true)); const tail = (x) => (/(Aim for[^.]*\.|Share these numbers[^.]*\.)/.exec(x.val) || ["(no line)"])[0];
  const out = []; let bad = false;
  for (const [name, log, wantShare, wt] of [["99 not-STEMI", mkLog(99), false, true], ["100 not-STEMI", mkLog(100), false, true], ["100 not-STEMI, old server (no totals)", mkLog(100), false, false], ["81 not-STEMI + 19 STEMI", mkLog(81).concat(mkLog(19, "stemi", "met")), false, true], ["80 + 20 STEMI", mkLog(80).concat(mkLog(20, "stemi", "met")), true, true], ["80 not-STEMI + 20 OMI (no STEMI)", mkLog(80).concat(mkLog(20, "omi", "consult")), false, true], ["30 STEMI only", mkLog(30, "stemi", "met"), false, true]]) {
    v.set(doc(log, wt)); await back(v.o.page); const L = await learning(v.o.page); const share = /Share these numbers/.test(L.val); if (share !== wantShare) bad = true; out.push(`${name}: "${short(tail(L), 60)}"${share !== wantShare ? " (WRONG)" : ""}`); }
  await v.o.ctx.close(); return [bad, out.join(" | ")];
});
kase("M22", async () => {
  const j = JSON.parse(execFileSync("node", [new URL("./srv.mjs", import.meta.url).pathname, APP, "m22"], { encoding: "utf8", timeout: 240000, env: Object.assign({}, process.env, { RECHECK3_TMP: TMP }) }).trim().split("\n").pop());
  const v = await valPage(() => JSON.parse(fs.readFileSync(path.join(TMP, "m22-b.json"), "utf8"))); const L = await learning(v.o.page); await v.o.ctx.close();
  const miss = (/MISSED \(app said NO\) \d+/.exec(L.val) || ["(no 'MISSED' cell: " + short(L.val, 60) + ")"])[0], fa = (/False activations \d+/.exec(L.val) || [""])[0];
  const t2 = j.at2700.tally || {}; const okSrv = t2.stemi && t2.stemi.not_met === 1 && t2.not_stemi.met === 1 && t2.not_stemi.consult === 1 && t2.not_stemi.not_met === 1 && t2.stemi.no_reading === 1;
  return [!okSrv || !/MISSED \(app said NO\) 1/.test(miss), `server: 2,000 readings -> confirmed in the list ${j.at2000.withRef}; after 700 more the list shows ${j.at2700.n} of ${j.at2700.info && j.at2700.info.total} stored, confirmed in the list ${j.at2700.withRef}, running totals ${JSON.stringify(t2).replace(/"/g, "")} | page: "${miss}", "${fa}", line "${short((/(Counted from[^.]*\.|Showing the newest[^.]*\.)/.exec(L.val + " " + L.use) || [""])[0], 110)}" | a confirmed answer of a reading that has left the list can still be changed: HTTP ${j.lateRef}; its decision updated: HTTP ${j.lateUpdate}`];
});
kase("M23", async () => {
  const S = await lessonsSrv(); const p2 = (i) => String(i).padStart(2, "0");
  for (let i = 1; i <= 26; i++) { await S.call("POST", { verdict: "corrected", reading: "x", lesson: { reviewed: true, text: "Review " + p2(i) + " V1", final: "test", leads: ["V1"], role: "ACP" } }, { admin: true }); await wait(3); }
  // variants: two lessons saved WITHOUT the admin code (pending) must not push approved ones out, and are never "sent"
  for (let i = 27; i <= 28; i++) await S.call("POST", { verdict: "corrected", reading: "x", lesson: { reviewed: true, text: "Review " + p2(i) + " V1", final: "test", leads: ["V1"], role: "ACP" } });
  const src = fs.readFileSync(path.join(APP, "netlify/edge-functions/read.js"), "utf8"); const m = /async function lessonsBlock\(\) \{[\s\S]*?\n\}\n/.exec(src); const max = (/const SENT_MAX = (\d+)/.exec(src) || [])[1];
  const block = await new Function("getStore", "SENT_MAX", m[0] + "\nreturn lessonsBlock;")(S.getStore, Number(max) || 25)(); const inPrompt = (block.match(/Review \d\d V1/g) || []).map((x) => x.slice(7, 9));
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, {}); const L = await learning(o.page); await o.ctx.close(); S.done();
  const num = (x) => (/Review (\d\d)/.exec(x) || [])[1]; const saysSent = L.lessons.filter((x) => /Sent to the reader/.test(x)).map(num).sort(), saysNot = L.lessons.filter((x) => /NOT sent/.test(x)).map(num).sort(), pend = L.lessons.filter((x) => /WAITING|approve|pending/i.test(x)).map(num).sort();
  const same = saysSent.join() === inPrompt.slice().sort().join();
  return [!same || !saysNot.includes("01") || inPrompt.includes("27"), `26 approved + 2 waiting lessons. Sent to the reader (read.js): ${inPrompt.length} (${inPrompt[0]}–${inPrompt[inPrompt.length - 1]}); page marks as sent: ${saysSent.length} (${saysSent[0]}–${saysSent[saysSent.length - 1]}), as NOT sent: [${saysNot}], waiting: [${pend}]; page and reader agree ${same}; intro: "${short(L.intro.slice(70), 130)}"`];
});
kase("M29.s", async () => {
  const j = JSON.parse(execFileSync("node", [new URL("./srv.mjs", import.meta.url).pathname, APP, "m29"], { encoding: "utf8", timeout: 60000, env: Object.assign({}, process.env, { RECHECK3_TMP: TMP }) }).trim().split("\n").pop());
  if (!j.same) return [null, "read.js gave no answer: " + JSON.stringify(j).slice(0, 200)];
  const bad = j.same.ids[0] !== j.same.ids[1] || j.same.queued !== 1 || j.noRq.same || j.otherRequest.samePrompt || j.otherRequest.samePhoto || j.afterStop.same || j.afterError.same;
  return [bad, `same request id twice: ids equal ${j.same.ids[0] === j.same.ids[1]}, jobs queued ${j.same.queued}, background reads started ${j.same.started} | no id: 2 jobs ${!j.noRq.same} | same id but another prompt / another photo / another effort: old job handed out ${j.otherRequest.samePrompt} / ${j.otherRequest.samePhoto} / ${j.otherRequest.sameEffort} | after Stop: old job handed out ${j.afterStop.same}; after an error: ${j.afterError.same}; after it finished: ${j.afterDone.same} | three copies at the same moment: ${j.atOnceNewLib.added} job(s) with a storage library that knows "onlyIfNew", ${j.atOnceOldLib.added} with one that ignores it (package.json asks for @netlify/blobs ${j.blobsVersionInPackageJson}); one after the other with the old library: same job ${j.oneAfterOtherOldLib.same}`];
});

// ---------- REG: the same ordinary readings in v7.10 and v7.11 ----------
const OLD = process.env.OLD_APP || ""; let hOld = null; // REG.* compare with an older copy of the app: OLD_APP=/path/to/old node tests/recheck3.test.mjs . REG
const spread = () => { const xl = (o) => ({ xl: o }); const C = [];
  const add2 = (name, o, x, age, sex, extra = {}) => C.push({ name, o, x, age, sex, extra });
  add2("inferior STEMI II,III,aVF +2", { L: { II: 2, III: 2, aVF: 2, I: -1, aVL: -1 } }, {}, 62, "Male");
  add2("anterior STEMI V2–V4 +3, man 35", { L: { V2: 3, V3: 3, V4: 3 } }, {}, 35, "Male");
  add2("V2,V3 +2.0, man 35 (cut-off 2.5)", { L: { V2: 2, V3: 2 } }, {}, 35, "Male");
  add2("V2,V3 +2.0, man 55", { L: { V2: 2, V3: 2 } }, {}, 55, "Male");
  add2("V2,V3 +1.5, woman 50", { L: { V2: 1.5, V3: 1.5 } }, {}, 50, "Female");
  add2("V2,V3 +1.5, man 50", { L: { V2: 1.5, V3: 1.5 } }, {}, 50, "Male");
  add2("lateral I,aVL +1", { L: { I: 1, aVL: 1 } }, {}, 70, "Female");
  add2("normal ECG", {}, {}, 45, "Male");
  add2("normal ECG, monitor says Normal ECG", { pm: { interp: ["Normal sinus rhythm", "Normal ECG"] } }, {}, 45, "Female");
  add2("one lead V3 +3 alone", { L: { V3: 3 } }, {}, 60, "Male");
  add2("0.75 mm in II,III (cut down)", { L: { II: 0.75, III: 0.75 } }, {}, 60, "Male");
  add2("LBBB, flat", { bbb: "LBBB", qrs_ms: 150 }, {}, 66, "Male");
  add2("LBBB + V2,V3 +3 discordant", { bbb: "LBBB", qrs_ms: 150, L: { V2: lead(3, "u", "-", 20), V3: lead(3, "u", "-", 20) } }, {}, 66, "Male");
  add2("LVH + V2,V3 +3", { lvh: 1, L: { V2: 3, V3: 3 } }, {}, 58, "Male");
  add2("paced rhythm QRS 160 + II,III +2", { rc: "paced", qrs_ms: 160, L: { II: 2, III: 2 } }, {}, 80, "Female");
  add2("RBBB + V4,V5 +2", { bbb: "RBBB", qrs_ms: 140, L: { V4: 2, V5: 2 } }, {}, 60, "Male");
  add2("posterior: V1–V3 −2 upright T", { L: { V1: -2, V2: -2, V3: -2 } }, {}, 60, "Male");
  add2("posterior met: V1,V2 −1 + V8,V9 +1", { L: { V1: -1, V2: -1 } }, xl({ V8: [1, "u"], V9: [1, "u"] }), 60, "Male");
  add2("right-sided V3R,V4R +1.5", {}, xl({ V3R: [1.5, "u"], V4R: [1.5, "u"] }), 60, "Male");
  add2("V4R alone +2", {}, xl({ V4R: [2, "u"] }), 60, "Male");
  add2("left main: 7 leads −1.5, aVR +1.5", { L: { I: -1.5, II: -1.5, aVL: -1.5, V3: -1.5, V4: -1.5, V5: -1.5, V6: -1.5, aVR: lead(1.5, "i", "-") } }, {}, 71, "Male");
  add2("chest leads missing, II,III +2", { L: { V1: null, V2: null, V3: null, V4: null, V5: null, V6: null, II: 2, III: 2 } }, {}, 60, "Male");
  add2("V5 missing beside V4 +2", { L: { V5: null, V4: 2 } }, {}, 60, "Male");
  add2("no lead readable", { L: nul() }, {}, 60, "Male");
  add2("tracing not measurable + II,III +2", { qa: [0, "Severe artifact"], L: { II: 2, III: 2 } }, {}, 60, "Male");
  add2("early repol + V4,V5 +1", { fl: FL({ 5: 1 }), L: { V4: 1, V5: 1 } }, {}, 28, "Male");
  add2("early repol + V4,V5 +2", { fl: FL({ 5: 1 }), L: { V4: 2, V5: 2 } }, {}, 28, "Male");
  add2("monitor STEMI banner, photo flat", { pm: { interp: ["*** MEETS ST ELEVATION MI CRITERIA ***"] } }, {}, 60, "Male");
  add2("monitor Normal ECG, photo II,III +2", { L: { II: 2, III: 2 }, pm: { interp: ["Normal ECG"] } }, {}, 60, "Male");
  add2("child 12, II,III +2", { L: { II: 2, III: 2 } }, {}, 12, "Male");
  add2("gain 20: II,III 4 boxes", { L: { II: 4, III: 4 } }, { cal: 20 }, 60, "Male", { storage: G(20) });
  add2("gain 5: II,III 1 box", { L: { II: 1, III: 1 } }, { cal: 5 }, 60, "Male", { storage: G(5) });
  add2("gain 5: II,III 0.5 box (= exactly 1 mm)", { L: { II: 0.5, III: 0.5 } }, { cal: 5 }, 60, "Male", { storage: G(5) });
  add2("Wellens B: V2,V3 inverted T", { L: { V2: lead(0, "i"), V3: lead(0, "i") } }, {}, 55, "Male");
  add2("De Winter V3,V4 −2 upsloping hyperacute", { L: { V3: lead(-2, "h", "+", 8, "u"), V4: lead(-2, "h", "+", 8, "u") } }, {}, 55, "Male");
  add2("VT 180", { rc: "vt_mono", rate: 180, qrs_ms: 150 }, {}, 60, "Male");
  add2("AF 140, flat", { rc: "afib", rate: 140 }, {}, 77, "Female");
  add2("printed table verified II,III 1.20 (photo 0.5)", { L: { II: 0.5, III: 0.5 }, pm: { stj: T({ II: 1.2, III: 1.2, aVF: 1.2, I: 0, aVL: -0.6, aVR: -0.6 }) } }, {}, 60, "Male", { stjLoc: LOC, stjRead: table(T({ II: 1.2, III: 1.2, aVF: 1.2, I: 0, aVL: -0.6, aVR: -0.6 }), T({ II: 1.2, III: 1.2, aVF: 1.2, I: 0, aVL: -0.6, aVR: -0.6 })) });
  add2("printed table verified 0.98 in II,III (photo +1)", { L: { II: 1, III: 1 }, pm: { stj: T({ II: 0.98, III: 0.98, aVF: 0.98, I: 0, aVL: -0.49, aVR: -0.49 }) } }, {}, 60, "Male", { stjLoc: LOC, stjRead: table(T({ II: 0.98, III: 0.98, aVF: 0.98, I: 0, aVL: -0.49, aVR: -0.49 }), T({ II: 0.98, III: 0.98, aVF: 0.98, I: 0, aVL: -0.49, aVR: -0.49 })) });
  return C; };
const regOne = async (H, c, dbl) => { const f = () => F(c.o, c.x); const sc = Object.assign({ fast: f(), thorough: f() }, c.extra, dbl ? { storage: Object.assign({}, c.extra.storage || {}, DBL), q: { fast: [f(), f()] } } : {}); const o = await H.open(Object.assign(sc, { viewport: { width: 390, height: 844 } }));
  try { await patient(o.page, c.age, c.sex); await add(o.page, PHOTO); await tap(o.page); await done(o.page); await H.settle(o.page, 12000); const r = await see(o.page); return `${r.big}|${r.sub}|${r.crit}`; } finally { await o.ctx.close(); } };
const regKase = (id, dbl, from, to) => kase(id, async () => { if (!hOld) { const { start } = await import("../harness.mjs"); hOld = await start(OLD); X.onClose(() => hOld.close()); }
  const C = spread().slice(from, to); const diff = [], same = [];
  for (const c of C) { const a = await regOne(hOld, c, dbl), b = await regOne(h, c, dbl); if (a === b) same.push(c.name + " -> " + b.split("|")[0]); else diff.push(`${c.name}: v7.10 "${short(a, 110)}" / v7.11 "${short(b, 110)}"`); }
  return [diff.length ? (diff.some((d) => { const [a, b] = d.split('" / v7.11 "'); return a.split('"')[1].split("|")[0] !== b.split("|")[0]; }) ? true : null) : false, `${dbl ? "Double-check on" : "single read"}: ${same.length} of ${C.length} the same in both versions${diff.length ? "; DIFFERENT: " + diff.join(" || ") : ""} [${same.map((x) => short(x, 46)).join("; ")}]`]; });
if (OLD && fs.existsSync(OLD)) { regKase("REG.1", false, 0, 13); regKase("REG.2", false, 13, 26); regKase("REG.3", false, 26, 40); regKase("REG.4", true, 0, 13); regKase("REG.5", true, 13, 26); regKase("REG.6", true, 26, 40); }
