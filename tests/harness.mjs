// Shared test harness: serves the app from the repo folder and gives each test a fresh page whose server (/api/*)
// is a stand-in that returns SCRIPTED answers. No real AI service, no key, no patient data, no internet.
// Used by browser.test.mjs and by helper agents (ATC). See tests/README.md.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const PHOTO = process.env.PHOTO || path.join(ROOT, "tests/fixtures/test-ecg.jpg");   // synthetic picture, not a patient
export const OUT = process.env.TEST_OUT || path.join(ROOT, "tests/out");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".json": "application/json" };

export const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
// compact lead: [j, t, shape, q, s, jw, pol, qrsmm]
export const lead = (j, t = "u", pol = "+", qrs = 8, shape = "i") => [j, t, shape, "n", 1, 0, pol, qrs];
export function report(o = {}) {
  const L = {};
  LEADS.forEach((k) => { const v = (o.L || {})[k]; L[k] = v === null ? null : Array.isArray(v) ? v : lead(typeof v === "number" ? v : 0, k === "aVR" ? "i" : "u", k === "aVR" ? "-" : "+"); });
  return { ok: 1, same: 1, same_why: "", used: "", ser: [], vis: o.vis || LEADS.filter((k) => L[k]), qa: o.qa || [1, ""], rot: 0, cal: 10, speed: 25, dx: o.dx || "sinus rhythm, no significant ST deviation", conf: "h",
    pa: ["72", "regular", "present", "150", "90", "400/420", "normal"], rc: o.rc || "sinus", rate: o.rate || 72, qrs_ms: o.qrs_ms || 90, bbb: o.bbb || "none", lvh: o.lvh ? 1 : 0,
    fl: o.fl || [null, 0, 0, 0, 0, 0, 0, 0, 0], L, xl: {}, pm: Object.assign({ interp: [], stj: {}, hr: "", pr: "", qrs: "", qtc: "", axes: "", age: "", sex: "" }, o.pm || {}), omi: o.omi || [], al: ["none", ""] };
}
export const SRV = { model: "claude-sonnet-5", asked: "claude-sonnet-5", effort: "low", usage: { in: 14000, out: 1100 }, note: [] };


// start(appDir) -> { base, browser, open, analyze, settle, close }
export async function start(APP = ROOT, opt = {}) {
  APP = path.resolve(APP); fs.mkdirSync(OUT, { recursive: true });
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p === "/") p = "/index.html";
    const f = path.join(APP, p);
    if (!f.startsWith(APP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  // one page per case: fresh storage, scripted server.
  // Extra options for timing tests (7.8): sc.hold = { fast|thorough|look: true } keeps that kind of read "running" until the
  // flag is set to false; sc.q = { fast: [..], thorough: [..], look: [..] } gives different answers in request order;
  // sc.holdStj = a promise the printed-table check waits for; a second argument reuses a browser context (two tabs, one phone).
  async function open(sc = {}, shared) {
    const ctx = shared || await browser.newContext(Object.assign({ viewport: sc.viewport || opt.viewport || { width: 420, height: 900 }, serviceWorkers: "block", deviceScaleFactor: Number(process.env.DSF) || 1 }, sc.context || {}));
    // Tests are offline by design: anything that is not this computer (Google Fonts) fails at once, the same on every machine.
    if (!sc.allowInternet) await ctx.route((u) => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), (r) => r.abort());
    const page = await ctx.newPage();
    const log = { posts: [], errors: [] };
    page.on("pageerror", (e) => log.errors.push(String(e)));
    const jobs = new Map(); let n = 0;
    await page.route("**/api/**", async (route) => {
      const req = route.request(), url = new URL(req.url()), method = req.method();
      const j = (o, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
      if (url.pathname === "/api/usage") return j({ ok: true });
      if (url.pathname === "/api/lessons") return method === "GET" ? j({ lessons: [], stats: { correct: 0, corrected: 0 }, log: [] }) : (() => { let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {} (log.lessons = log.lessons || []).push(b); return j({ ok: true, id: "log" + log.lessons.length }); })();
      if (url.pathname !== "/api/read") return route.fulfill({ status: 404, body: "nf" });
      if (sc.noServer) return route.fulfill({ status: 404, contentType: "text/html", body: "<h1>Not found</h1>" });
      if (method === "GET" && url.searchParams.get("ver")) return sc.oldServer ? route.fulfill({ status: 204, body: "" }) : j({ v: sc.ver || "6.8" });
      if (method === "GET" && !url.searchParams.get("id")) return route.fulfill({ status: 204, body: "" });
      if (method === "DELETE") return j({ ok: true });
      if (method === "GET") { const job = jobs.get(url.searchParams.get("id")); if (job && sc.hold && sc.hold[job.kind]) return j({ status: "running", phase: "thinking" }); if (!job) return j({ status: "lost" }); job.polls++; if (job.polls < 2) return j({ status: "running", phase: "thinking" }); return j(job.result); }
      let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {}
      log.posts.push(body.upload ? { upload: true, n: (body.images || []).length, bytes: (req.postData() || "").length, dims: body.images } : body.prompt ? { prompt: true, effort: body.effort, kind: /second-look measurer/.test(body.prompt) ? "look" : body.effort === "fast" ? "fast" : "thorough" } : Object.assign({}, body, { images: undefined }));
      if (body.selftest) return sc.selftest ? j(sc.selftest.body, sc.selftest.status || 200) : j({ v: "6.8", key: true, admin: true, models: { main: "claude-sonnet-5", first: "claude-sonnet-5", help: "claude-haiku-5-5" }, effort: { fast: "low", thorough: "medium" }, custom: {}, store: { ok: true, ms: 80 }, background: { ok: true, status: 202, ms: 150 }, pings: [{ ok: true, model: "claude-sonnet-5", ms: 1300 }, { ok: true, model: "claude-haiku-5-5", ms: 700 }] });
      if (body.upload) return j({ img: "abc123-" + "x".repeat(8) + (n++) });
      if (body.leads) return j(sc.leads || { leads: LEADS, a: LEADS, b: LEADS, errs: [] });
      if (body.stj && sc.holdStj) await sc.holdStj; if (body.stj && body.crop) return j(sc.stjRead || { stj: {}, found: false, read: 0, agree: 0, a: null, b: null, errs: [] });
      if (body.stj) return j(sc.stjLoc || { img: -1 });
      if (body.orient) return j({ pick: -1 });
      if (typeof body.prompt === "string") {
        const kind = /second-look measurer/.test(body.prompt) ? "look" : body.effort === "fast" ? "fast" : "thorough";
        const id = "job" + (n++).toString(36).padStart(4, "0") + "-abcd" + n;
        const Q = sc.q && sc.q[kind]; const ans = Q && Q.length ? Q.shift() : kind === "look" ? (sc.look || { cal: 10, L: {} }) : kind === "fast" ? sc.fast : (sc.thorough || sc.fast);
        const result = sc.jobError && kind === (sc.jobError.kind || "fast") ? Object.assign({ status: "error" }, sc.jobError.body) : Object.assign({ status: "done", text: JSON.stringify(ans), ms: { queue: 100, ai: 900, total: 1000 } }, sc.srv === null ? {} : (kind === "fast" ? (sc.srv || SRV) : Object.assign({}, sc.srv || SRV, { effort: "medium" })));
        jobs.set(id, { polls: 0, result, kind });
        return j({ id });
      }
      return j({ error: "bad_request" }, 400);
    });
    await page.addInitScript((st) => { try { for (const k of Object.keys(st)) localStorage.setItem(k, st[k]); } catch (e) {} }, Object.assign({ "eqg-code": "team", "eqg-name": "Test", "eqg-layout": JSON.stringify({ id: "s34" }), "eqg-paper": JSON.stringify({ speed: 25, gain: 10 }) }, sc.storage || {}));
    await page.goto(base + "/index.html", { waitUntil: "load" });
    await page.waitForFunction(() => typeof window.__last === "function");
    return { page, ctx, log };
  }
  async function analyze(page, age = "55", sex = "Male") {
    await page.evaluate(([a, s]) => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = a; S.value = s; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); if (typeof syncPick === "function") try { syncPick(); } catch (e) {} if (typeof gate === "function") try { gate(); } catch (e) {} }, [age, sex]);
    await page.setInputFiles("#fileInput", PHOTO);
    await page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
    await page.click("#analyzeBtn");
    await page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi; }, null, { timeout: 40000 });
  }
  // wait until background work (thorough read, second look) has settled
  async function settle(page, ms = 9000) {
    const t0 = Date.now(); let last = "";
    while (Date.now() - t0 < ms) {
      const s = await page.evaluate(() => { const d = window.__last(); return JSON.stringify([d && d._mode, d && d.stemi && d.stemi.decision, !!(d && d._look && d._look.pending), document.getElementById("bgCard") ? 1 : 0]); });
      if (s === last && !/true/.test(s) && !/,1\]$/.test(s) && Date.now() - t0 > 2500) break;
      last = s; await page.waitForTimeout(500);
    }
    return page.evaluate(() => { const d = window.__last(), st = d.stemi || {}; const J = {}; ["I","II","III","aVR","aVL","aVF","V1","V2","V3","V4","V5","V6"].forEach(k => { J[k] = typeof st.J === "function" ? st.J(k) : null; });
      return { mode: d._mode, decision: st.decision, criterion: st.criterion, reasoning: st.reasoning, warnings: st.warnings || [], J, verified: d._stjVerified || [], unverified: d._stjUnverified || [], mathFixed: d._stjMathFixed || [], math: d._stjMath, check: d._stjCheck || [], monSet: d._monSet || [], mon: st._mon || "", invFail: d._invFail || "", conf: d._conf, srv: d._srv || null, bbb: (d.conduction || {}).bbb, lvh: (d.conduction || {}).lvh, text: document.getElementById("report").innerText, all: document.getElementById("report").textContent }; });
  }
  const close = async () => { await browser.close(); server.close(); };
  return { base, browser, open, analyze, settle, close };
}
