// Helpers for tests/recheck3.test.mjs: the cases an independent checker wrote on 1 Jan 2027 to break the v7.11 fixes
// (Part 2 findings H26-H74, M09-M30, L02, each with close variants). Made-up data only.
// node recheck2.mjs [app folder | .] [ids,comma,separated]   (an id also selects its variants: H33 -> H33, H33.a, H33.b)
import { openArchivedScores } from "../archived-scores.mjs";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.TEST_OUT = process.env.TEST_OUT || path.join(os.tmpdir(), "recheck3-out");
const { start, report, lead, LEADS, PHOTO, ROOT, pressAnalyze } = await import("../harness.mjs");
export { report, lead, LEADS, PHOTO, ROOT, fs, os, path };
export const APP = process.argv[2] && process.argv[2] !== "." ? path.resolve(process.argv[2]) : ROOT;
export const TMP = path.join(os.tmpdir(), "recheck3-tmp-" + process.pid); fs.mkdirSync(TMP, { recursive: true });
export const STUBS = path.join(ROOT, "tests/stubs/blobs");
export const WANT = (process.argv[3] || "").split(",").filter(Boolean);
export const h = await start(APP);
export const buf = fs.readFileSync(PHOTO);
// different made-up photos: the same synthetic picture with different bytes at the end
export const pic = (tag, name) => ({ name: name || "ecg-" + tag + ".jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buf, Buffer.from("synthetic-" + tag)]) });
export const F = (o = {}, x = {}) => { const f = report(o); for (const k of Object.keys(x)) f[k] = x[k]; return f; };
export const nul = (keep = {}) => Object.fromEntries(LEADS.map((k) => [k, k in keep ? keep[k] : null]));
export const LOC = { img: 0, box: [0.1, 0.1, 0.9, 0.9], rot: 0 };
export const T = (o = {}) => Object.assign(Object.fromEntries(LEADS.map((k) => [k, 0])), o);
// what the server answers for the printed-table close-up: it keeps a number only when both readers print the same hundredths
export const table = (a, b) => { const stj = {}; let ag = 0; LEADS.forEach((k) => { if (Math.round(a[k] * 100) === Math.round(b[k] * 100)) { stj[k] = a[k]; ag++; } }); return { stj, found: true, read: 12, agree: ag, a, b, same: false, errs: [] }; };
// an OLD server (read.js before 6.7) accepted 0.01 mm of difference and took the first reader's number
export const oldTable = (a, b) => { const stj = {}; LEADS.forEach((k) => { if (Math.abs(a[k] - b[k]) <= 0.015) stj[k] = a[k]; }); return { stj, found: true, read: 12, agree: 12, a, b, same: false, errs: [] }; };
export const lookR = (m, cal = 10) => ({ cal, L: Object.fromEntries(Object.entries(m).map(([k, b]) => [k, { n: b.length, b, j: b[b.length >> 1], q: "c", w: "" }])) });
export const G = (g, sp = 25) => ({ "eqg-paper": JSON.stringify({ speed: sp, gain: g }) }), DBL = { "eqg-dbl": "1" };
export const FULL = (o = {}) => ({ is_ecg: true, same_patient: true, visible_leads: o.vis || LEADS, calibration: { mm_per_mv: 10 }, quality: { adequate: true, summary: "Clear" }, rhythm_class: "sinus", rate_bpm: 72, conduction: { qrs_ms: 90, bbb: "none", lvh: false }, flags: {}, primary: { rhythm: "sinus rhythm" }, omi_patterns: [], extra_leads: {}, printed: Object.assign({ interpretation: [], stj: {} }, o.printed),
  leads: Object.fromEntries(LEADS.map((k) => [k, { present: true, j_mm: (o.L || {})[k] || 0, t: k === "aVR" ? "inverted" : "upright", st_shape: "isoelectric", q: "none", s_wave: true, j_wave: false, qrs: k === "aVR" ? "negative" : "positive", qrs_mm: 8 }])) });

export const see = (page) => page.evaluate(() => { const d = window.__last && window.__last(), st = (d && d.stemi) || {}; const q = (s) => (document.querySelector(s) || {}).textContent || ""; const J = {}; if (typeof st.J === "function") ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].forEach((k) => { J[k] = st.J(k); });
  const shown = !document.getElementById("report").hidden;
  return { dec: shown ? st.decision : undefined, big: shown ? q("#report .stemi .a") : "", sub: q("#report .stemi .dz-sub"), crit: shown ? st.criterion || "" : "", J, box: q("#report .stemi"), omni: q("#report .omni"), omniCls: (document.querySelector("#report .omni") || {}).className || "", all: shown ? q("#report") : "", status: q("#status"), checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), warnings: st.warnings || [], hand: d && shown && window.__handover ? window.__handover() : "", shown, age: document.getElementById("age").value, sex: document.getElementById("sex").value, thumbs: document.querySelectorAll("#thumbs .thumb").length, ver: ((d && d._stjVerified) || []).length }; });
export const patient = (page, age, sex) => page.evaluate(([a, s]) => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = a; S.value = s; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); try { syncPick(); } catch (e) {} try { gate(); } catch (e) {} }, [String(age), sex]);
export const add = (page, files) => page.setInputFiles("#fileInput", files);
export const ready = (page) => page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
export const tap = async (page) => { await ready(page); await pressAnalyze(page); };   // 7.12+: goes through "Review photos" when the app asks for it
export const done = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 40000 });
export const idle = (page) => page.waitForFunction(() => document.getElementById("stopBtn").hidden, null, { timeout: 40000 });
export const settle = (page, ms = 12000) => h.settle(page, ms);
export const newPatient = async (page) => { await page.evaluate(() => document.getElementById("clearBtn").click()); await page.waitForTimeout(500); };
export const setSex = async (page, s) => { await page.click("#sexBtn"); await page.waitForTimeout(150); await page.click(`#sexSheet [data-sex="${s}"]`); await page.waitForTimeout(450); };
export const setAge = async (page, a) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); for (const c of String(a)) await page.click(`#keypad button:text-is("${c}")`); await page.click("#ageDone"); await page.waitForTimeout(450); };
export const nudge = async (page) => { await page.click("#sexBtn"); await page.waitForTimeout(200); await page.keyboard.press("Escape"); await page.waitForTimeout(400); };
export const reload = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1800); };
export async function run(sc, age = 60, sex = "Male", files = PHOTO, before) {
  const o = await h.open(Object.assign(sc, { viewport: { width: 390, height: 844 } }));
  if (before) await before(o.page); await patient(o.page, age, sex); await add(o.page, files); await tap(o.page); await done(o.page); await settle(o.page); return o;
}
export const quick = async (sc, age, sex, files, before) => { const o = await run(sc, age, sex, files, before); const r = await see(o.page); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean); r.err = o.log.errors; await o.ctx.close(); return r; };
export const s = (r) => `${r.big || "(no result)"} | ${r.crit}`.slice(0, 80);


// kase(id, fn): fn returns [stillThere (true / false / null = cannot tell), detail]
const closers = []; export const onClose = (f) => closers.push(f);
const cases = []; export const kase = (id, fn) => cases.push({ id, fn });
export async function go() {
  const pick = cases.filter((c) => !WANT.length || WANT.some((w) => c.id === w || c.id.startsWith(w + ".") || (w.endsWith("*") && c.id.startsWith(w.slice(0, -1))))); const par = Number(process.env.PAR) || 4; let i = 0; const out = {};
  await Promise.all(Array.from({ length: par }, async () => { while (i < pick.length) { const c = pick[i++]; try { const [bug, det] = await c.fn(); out[c.id] = (bug === true ? "BUG  " : bug === false ? "ok   " : "??   ") + c.id + "  " + String(det).replace(/\s+/g, " ").slice(0, 1700); } catch (e) { out[c.id] = "ERR  " + c.id + "  " + String((e && e.stack) || e).replace(/\s+/g, " ").slice(0, 400); } console.log(out[c.id]); } }));
  for (const f of closers) { try { await f(); } catch (e) {} } await h.close(); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  // "ok" = as it should be. "BUG" / "ERR" = the test fails. "??" = information a person has to judge (owner decisions); it does not fail the test.
  const all = Object.values(out), bad = all.filter((l) => /^(BUG|ERR)/.test(l)).length, ask = all.filter((l) => /^\?\?/.test(l)).length;
  console.log(`\nrecheck3: ${all.length - bad} of ${all.length} cases passed` + (ask ? ` (${ask} marked ?? for the owner)` : "")); process.exit(bad || !all.length ? 1 : 0);
}
// a route in front of the stand-in server: fn(route, body, n) returns true when it handled the request itself
export const front = async (page, fn) => { let n = 0; await page.route((u) => u.pathname === "/api/read", async (route) => { const req = route.request(); let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {} const isPrompt = req.method() === "POST" && typeof body.prompt === "string"; if (isPrompt) n++; const done = await fn(route, body, isPrompt ? n : 0, req); if (!done) await route.fallback(); }); };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const setGain = async (page, g) => { await page.click("#layBtn"); await page.waitForSelector("#laySheet:not([hidden])");
  if (await page.locator("#laySettings").count() && !await page.locator("#layGain").isVisible()) {
    await page.click("#laySettings summary");
    if (!await page.locator("#layGain").isVisible()) await page.click("#layManual");
  }
  await page.click(`#layGain button:text-is("${g} mm/mV")`); await page.click("#layDone"); await page.waitForTimeout(500); };
export const openP = async (sc, age, sex, files) => { const o = await h.open(Object.assign(sc, { viewport: { width: 390, height: 844 } })); if (age) await patient(o.page, age, sex || "Male"); if (files !== null) { await add(o.page, files || PHOTO); await o.page.waitForTimeout(500); } return o; };

export const clearAge = async (page) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); await page.click("#ageDone"); await page.waitForTimeout(400); };
// reopen the app (same phone storage), and wait until a result is on screen
export const reopen = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1200); };
export const waitShown = async (page, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const ok = await page.evaluate(() => { const d = window.__last && window.__last(); return !!(d && d.stemi) && document.getElementById("stopBtn").hidden; }); if (ok) break; await page.waitForTimeout(400); } await page.waitForTimeout(2500); };
// calculators page
export const calc = async (page) => { await openArchivedScores(page); await page.waitForTimeout(350); };
export const card = (page, t) => page.evaluate((t) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); return { text: c.innerText.replace(/\n+/g, " "), res: c.querySelector(".cres").innerText.replace(/\n+/g, " "), inp: [...c.querySelectorAll("input")].map((i) => i.value), sel: [...c.querySelectorAll(".cq")].map((q) => { const b = q.querySelector('[aria-pressed="true"]'); return b ? b.firstChild.textContent : "-"; }) }; }, t);
// run a scenario and also read something from the page before it is closed: fn(page, log) -> extra
export const runX = async (sc, age, fn, sex = "Male", files) => { const o = await run(sc, age, sex, files || PHOTO); const r = await see(o.page); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean); r.lessons = o.log.lessons || []; r.x = fn ? await fn(o.page, o.log) : null; await o.ctx.close(); return r; };

// ---------- R3 additions ----------
export const FL = (o = {}) => { const a = [null, 0, 0, 0, 0, 0, 0, 0, 0]; for (const k of Object.keys(o)) a[k] = o[k]; return a; };   // 0 qtc, 1 delta, 2 brugada, 3 hyperK, 4 pericarditis, 5 early repol, 6 spikes, 7 capture failure, 8 diffuse STD+aVR
export const PA = (o = {}) => { const a = ["72", "regular", "present", "150", "90", "400/420", "normal"]; for (const k of Object.keys(o)) a[k] = o[k]; return a; };
export const omiOf = (page) => page.evaluate(() => { const d = window.__last() || {}, st = d.stemi || {}; return (st.omi || []).map((x) => (x.confirmed ? (x.tag ? "[" + x.tag + "] " : "CONFIRMED ") : "unconfirmed ") + x.n + " [" + x.why + "]"); });
export const confOf = (page) => page.evaluate(() => { const d = window.__last() || {}; return d._conf ? { score: d._conf.score, level: d._conf.level, why: d._conf.why || [] } : { score: null, level: "", why: [] }; });
export const short = (t, n = 110) => String(t == null ? "" : t).replace(/\s+/g, " ").slice(0, n);
export const around = (t, re, n = 130, back = 20) => { const m = re.exec(t || ""); return m ? short(t.slice(Math.max(0, m.index - back), m.index + n), n + back) : "(not on screen)"; };
export const sub = (r) => `${r.big || "(no result)"}${r.sub ? " '" + short(r.sub, 60) + "'" : ""} | ${short(r.crit, 70)}`;
export const last = (page, fn) => page.evaluate(fn);
export const dis = (page) => page.evaluate(() => ((window.__last() || {})._disagree || []).join("; "));
export const kinds = (o) => o.log.posts.filter((p) => p.kind).map((p) => p.kind).join(",");
export const S_ = (x) => (x == null ? "" : String(x));
// two runs with the two Double-check readers in either order; th = the thorough answer for any second read
export const both = async (A, B, th, age = 60, sex = "Male", fn, extra = {}) => { const one = async (q) => { const o = await run(Object.assign({ storage: Object.assign({}, DBL, extra.storage || {}), q: { fast: q }, fast: q[0], thorough: (typeof th === "function" ? th() : th) || q[0] }, extra.sc || {}), age, sex); const r = await see(o.page); r.posts = kinds(o); r.dis = await dis(o.page); r.conf = await confOf(o.page); r.x = fn ? await fn(o.page, o) : null; await o.ctx.close(); return r; }; return [await one([A(), B()]), await one([B(), A()])]; };
