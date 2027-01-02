// Tests for PART 2 of the second independent check (95 findings on v7.6, 1 Jan 2027): the High findings H26–H74 and the
// Medium / Low findings M09–M30, L02, fixed in v7.11. Same IDs as the report. Each case repeats the steps that showed the
// bug and checks the FIXED behaviour (what must be on screen, in the result, or sent), with the report's control where it
// has one. Made-up data only: the synthetic picture and scripted AI answers. No real patient, no key, no internet.
//
// Usage: node tests/part2.test.mjs [app dir|.] [H33,M17,... | group]
//   groups: flow (photos, uploads, reopening), viewer, dbl (Double-check), agree (answer vs text), pattern, rhythm, calc, text, learn
//   PAR=3 runs three cases at a time (default 2). Each case opens its own pages; the time of each case is printed after its title.
//
// Not in this file (nothing to test in the page): H67, H68, H69, M27 are about the offline worker -> tests/sw.test.mjs.
// The server halves of H48, M16, M22, M23, M29 are in tests/lessons.test.mjs and tests/server.test.mjs; here only what the PAGE
// shows or sends is checked. (M16 has no page change: its case runs the real lessons.mjs behind the page, see there.)
// Already fixed before v7.10, so these cases pass on v7.10 as well: H26, H50, H60, H74, M28.
import { openArchivedScores } from "./archived-scores.mjs";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { start, report, lead, LEADS, PHOTO, ROOT, pressAnalyze } from "./harness.mjs";

const APP = process.argv[2] && process.argv[2] !== "." ? process.argv[2] : undefined;
const WANT = (process.argv[3] || "").split(",").map((x) => x.trim()).filter(Boolean);
const SRC = path.resolve(APP || ROOT);   // the app folder under test (its index.html and netlify/ files)
const h = await start(APP);
const buf = fs.readFileSync(PHOTO);
// different made-up photos: the same synthetic picture with different bytes at the end
const pic = (tag, name) => ({ name: name || "ecg-" + tag + ".jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buf, Buffer.from("synthetic-" + tag)]) });
const F = (o = {}, x = {}) => { const f = report(o); for (const k of Object.keys(x)) f[k] = x[k]; return f; };
const nul = (keep = {}) => Object.fromEntries(LEADS.map((k) => [k, k in keep ? keep[k] : null]));
const LOC = { img: 0, box: [0.1, 0.1, 0.9, 0.9], rot: 0 };
const T = (o = {}) => Object.assign(Object.fromEntries(LEADS.map((k) => [k, 0])), o);
// what the server answers for the printed-table close-up: it keeps a number only when both readers print the same hundredths
const table = (a, b) => { const stj = {}; let ag = 0; LEADS.forEach((k) => { if (Math.round(a[k] * 100) === Math.round(b[k] * 100)) { stj[k] = a[k]; ag++; } }); return { stj, found: true, read: 12, agree: ag, a, b, same: false, errs: [] }; };
const G = (g, sp = 25) => ({ "eqg-paper": JSON.stringify({ speed: sp, gain: g }) }), DBL = { "eqg-dbl": "1" };
// the reader's flag list: [QTc ms, delta wave, Brugada, hyperK, pericarditis, early repolarisation, pacing spikes, failure to capture, diffuse STD + aVR]
const FL = (o = {}) => { const a = [null, 0, 0, 0, 0, 0, 0, 0, 0]; for (const k of Object.keys(o)) a[k] = o[k]; return a; };
const EROL = () => FL({ 5: 1 }), SPIKE = () => FL({ 6: 1 });
// the reader's measured-parameters list: [rate, regularity, P waves, PR, QRS, QT/QTc, axis]
const PA = (o = {}) => { const a = ["72", "regular", "present", "150", "90", "400/420", "normal"]; for (const k of Object.keys(o)) a[k] = o[k]; return a; };
const PHONE = { viewport: { width: 390, height: 844 } }, WIDE = { viewport: { width: 1300, height: 1000 } };

const see = (page) => page.evaluate(() => { const d = window.__last && window.__last(), st = (d && d.stemi) || {}; const q = (s) => (document.querySelector(s) || {}).textContent || ""; const J = {}; if (typeof st.J === "function") ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].forEach((k) => { J[k] = st.J(k); });
  const shown = !document.getElementById("report").hidden;
  return { dec: shown ? st.decision : undefined, big: shown ? q("#report .stemi .a") : "", sub: q("#report .stemi .dz-sub"), crit: shown ? st.criterion || "" : "", J, box: q("#report .stemi"), omni: q("#report .omni"), omniCls: (document.querySelector("#report .omni") || {}).className || "", all: shown ? q("#report") : "", status: q("#status"), checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), warnings: st.warnings || [], hand: d && shown && window.__handover ? window.__handover() : "", shown, age: document.getElementById("age").value, sex: document.getElementById("sex").value, thumbs: document.querySelectorAll("#thumbs .thumb").length, ver: ((d && d._stjVerified) || []).length,
    omi: shown ? (st.omi || []).map((x) => (x.confirmed ? "CONFIRMED " : "unconfirmed ") + x.n + " [" + x.why + "]") : [], conf: d && d._conf ? { score: d._conf.score, level: d._conf.level, why: d._conf.why || [] } : null, dis: (d && d._disagree) || [] }; });
const patient = (page, age, sex) => page.evaluate(([a, s]) => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = a; S.value = s; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); try { syncPick(); } catch (e) {} try { gate(); } catch (e) {} }, [String(age), sex]);
const add = (page, files) => page.setInputFiles("#fileInput", files);
const ready = (page) => page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
const tap = async (page) => { await ready(page); await pressAnalyze(page); };   // 7.12+: goes through "Review photos" when the app asks for it
const done = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 40000 });
const idle = (page) => page.waitForFunction(() => document.getElementById("stopBtn").hidden, null, { timeout: 40000 });
const settle = (page, ms = 12000) => h.settle(page, ms);
const newPatient = async (page) => { await page.evaluate(() => document.getElementById("clearBtn").click()); await page.waitForTimeout(500); };
const setSex = async (page, s) => { await page.click("#sexBtn"); await page.waitForTimeout(150); await page.click(`#sexSheet [data-sex="${s}"]`); await page.waitForTimeout(450); };
const setAge = async (page, a) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); for (const c of String(a)) await page.click(`#keypad button:text-is("${c}")`); await page.click("#ageDone"); await page.waitForTimeout(450); };
const clearAge = async (page) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); await page.click("#ageDone"); await page.waitForTimeout(400); };
// reopen the app (same phone storage)
const reopen = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1200); };
const waitShown = async (page, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const ok2 = await page.evaluate(() => { const d = window.__last && window.__last(); return !!(d && d.stemi) && document.getElementById("stopBtn").hidden && !document.getElementById("report").hidden; }); if (ok2) break; await page.waitForTimeout(400); } await page.waitForTimeout(2500); };
async function run(sc, age = 60, sex = "Male", files = PHOTO, before) {
  const o = await h.open(Object.assign({}, PHONE, sc));
  if (before) await before(o.page); await patient(o.page, age, sex); await add(o.page, files); await tap(o.page); await done(o.page); await settle(o.page); return o;
}
const kinds = (log) => log.posts.map((p) => p.kind).filter(Boolean);
// run one scripted reading to its end and give back what is on screen (+ fn(page, log) read before the page is closed)
const quick = async (sc, age, fn, sex = "Male", files) => { const o = await run(sc, age, sex, files || PHOTO); const r = await see(o.page); r.posts = kinds(o.log); r.lessons = o.log.lessons || []; r.err = o.log.errors; r.x = fn ? await fn(o.page, o.log) : null; await o.ctx.close(); return r; };
// several independent readings at the same time (each in its own page)
const all = (...fns) => Promise.all(fns.map((f) => f()));
const s = (r) => `${r.big || "(no result)"} | ${r.crit}`.slice(0, 90);
const short = (t, n = 110) => String(t == null ? "" : t).replace(/\s+/g, " ").slice(0, n);
const near = (t, re, n = 170) => { const m = re.exec(t || ""); return m ? t.slice(Math.max(0, m.index - 40), m.index + n).replace(/\s+/g, " ") : "(not on screen)"; };
const hd = (r) => (r.hand.match(/Decision: [^·]*/) || [""])[0];
const pats = (r, re) => r.omi.filter((x) => re.test(x)).join(" ; ") || "(not listed)";
// a route in front of the stand-in server: fn(route, body, n, req) returns true when it answered the request itself (n counts read starts)
const front = async (page, fn) => { let n = 0; await page.route((u) => u.pathname === "/api/read" && !u.searchParams.get("id"), async (route) => { const req = route.request(); let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {} const isPrompt = req.method() === "POST" && typeof body.prompt === "string"; if (isPrompt) n++; const handled = await fn(route, body, isPrompt ? n : 0, req); if (!handled) await route.fallback(); }); };
const delPhotos = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").delete("photos"); tx.oncomplete = () => res(); }; r.onerror = () => res(); }));
// a page with an extra start-up script (a made-up camera, recorded canvas calls, a canvas that fails)
const hooked = async (sc, init, arg) => { const ctx = await h.browser.newContext({ viewport: sc.viewport || { width: 420, height: 900 }, serviceWorkers: "block" }); await ctx.addInitScript(init, arg); return h.open(sc, ctx); };
const read1 = async (o, age, files) => { await patient(o.page, age, "Male"); await add(o.page, files || PHOTO); await tap(o.page); await done(o.page); await settle(o.page); };
// what the other requests of the app carry (photo bytes): upload, lead check, printed-table check, direction check
const heavy = (p) => p.upload || p.leads || p.stj || p.orient, kindOf = (p) => (p.upload ? "upload" : p.leads ? "lead check" : p.stj ? "printed-table check" : p.orient ? "direction check" : "?");

let bad = 0, n = 0; const lines = {};
const cases = []; const kase = (id, group, title, fn) => cases.push({ id, group, title, fn });
// inside a case: ok(what is checked, condition, what was seen)
const mk = (id) => (name, cond, detail) => { n++; if (!cond) bad++; (lines[id] = lines[id] || []).push((cond ? "  PASS  " : "  FAIL  ") + id + " " + name + (!cond && detail !== undefined ? "  ->  " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 520) : "")); };

// ================================ photos, uploads, closing and reopening the app ================================
kase("H26", "flow", "a picked-up reading is not read again by itself (already fixed before v7.10)", async (ok) => {
  const sc = { hold: { fast: true }, fast: F({}), thorough: F({}) }; const o = await h.open(sc);
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); sc.hold.fast = false; await waitShown(o.page); const r1 = await see(o.page);
  sc.fast = F({ L: { II: 2, III: 2 } }); sc.thorough = F({ L: { II: 2, III: 2 } }); const n0 = kinds(o.log).length;   // any NEW read would now say YES
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1500); const offer = !!(await o.page.$(".notice.reuse .linkbtn")); await idle(o.page); await settle(o.page);
  const r2 = await see(o.page); const sent = kinds(o.log).slice(n0); await o.ctx.close();
  ok("the reading that was running when the app closed is picked up after reopening (NO)", r1.shown && r1.dec === "not_met", s(r1) + " | " + r1.status);
  ok("Analyze tapped again with nothing changed: 'Read again anyway' is offered, no new read is sent and the NO stays", offer && sent.length === 0 && r2.dec === "not_met", `offered ${offer}; new reads [${sent}]; now ${s(r2)}`);
});
kase("H27", "flow", "Double-check: the first finished read stays on the server until both are in", async (ok) => {
  const mkSc = () => ({ storage: DBL, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}), thorough: F({ L: { II: 1, III: 1 } }) });
  const o = await h.open(mkSc()); let ids = null, re = false; const del = [], gone = new Set(), num = (id) => parseInt(String(id).slice(3, 7), 36); let known; const gate = new Promise((r) => { known = r; });
  const name = (id) => (ids && id === ids[0] ? "J1" : ids && id === ids[1] ? "J2" : "?");
  // job polls and deletes (?id=...) as a real server answers them: a deleted job is gone for good
  await o.page.route((u) => u.pathname === "/api/read" && !!u.searchParams.get("id"), async (route) => { const req = route.request(), id = new URL(req.url()).searchParams.get("id");
    const j = (b) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (req.method() === "DELETE") { await gate; del.push((re ? "after reopening: " : "first sitting: ") + name(id)); gone.add(id); return j({ ok: true }); }
    if (req.method() !== "GET") return route.fallback(); await gate;
    if (gone.has(id)) return j({ status: "lost" });
    if (id === ids[1] && !re) return j({ status: "running", phase: "thinking" });   // J2 is still running when the app is closed
    return route.fallback(); });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page);
  for (let i = 0; i < 40 && !ids; i++) { await o.page.waitForTimeout(250); const a = await o.page.evaluate(() => { try { return (JSON.parse(localStorage.getItem("eqg-sess") || "{}").pend || {}).ids || []; } catch (e) { return []; } }); if (a.length >= 2) ids = a.slice().sort((x, y) => num(x) - num(y)); }
  if (!ids) { await o.ctx.close(); ok("both Double-check job ids are saved on the phone", false, "not saved"); return; } known();
  await o.page.waitForTimeout(4500); const d1 = del.slice();   // J1 (all 0) has been collected by now, J2 is still running
  re = true; await reopen(o.page); await waitShown(o.page, 14000); const r = await see(o.page); await o.page.waitForTimeout(3500); const d2 = del.slice(d1.length); await o.ctx.close();
  ok("J1 is collected while J2 still runs: its server copy is NOT deleted yet", d1.length === 0, d1);
  ok("app closed and reopened, J2 now finished: the pair is picked up and gives the Double-check answer (Consult, the two reads disagree)", r.shown && r.dec === "consult" && /Two reads disagree/.test(r.crit) && !/couldn't be picked up/.test(r.status), `shown ${r.shown} ${s(r)} | ${short(r.status, 90)}`);
  ok("once the result is there, both server copies are deleted (nothing is left behind)", d2.length === 2 && d2.some((x) => /J1/.test(x)) && d2.some((x) => /J2/.test(x)), d2);
});
kase("H31", "flow", "camera that answers after Cancel is switched off", async (ok) => {
  // a made-up camera: a small canvas stream that is handed over only when the test says so
  const GUM = () => { window.__gum = { asked: 0 }; const mkS = () => { const c = document.createElement("canvas"); c.width = 64; c.height = 48; const x = c.getContext("2d"); let i = 0; setInterval(() => { x.fillStyle = i++ % 2 ? "#123" : "#456"; x.fillRect(0, 0, 64, 48); }, 60); const st = c.captureStream(15); window.__gum.stream = st; return st; };
    if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {} });
    navigator.mediaDevices.getUserMedia = () => { window.__gum.asked++; return new Promise((res) => { window.__gum.give = () => res(mkS()); }); }; };
  const state = (page) => page.evaluate(() => { const g = window.__gum, v = document.getElementById("camVid"); return { asked: g.asked, open: !document.getElementById("camOv").hidden, tracks: g.stream ? g.stream.getTracks().map((t) => t.readyState).join(",") : "none", attached: !!v.srcObject, playing: !!v.srcObject && !v.paused }; });
  const one = async (cancelFirst) => { const o = await hooked({ fast: F({}) }, GUM); await setAge(o.page, 55);
    if (await o.page.evaluate(() => !document.getElementById("sexSheet").hidden)) { await o.page.click('#sexSheet [data-sex="Male"]'); await o.page.waitForTimeout(450); } else await setSex(o.page, "Male");
    await o.page.click("#camBtn"); await o.page.waitForTimeout(600); const a = await state(o.page);
    if (cancelFirst) { await o.page.click("#camCancel"); await o.page.waitForTimeout(300); } await o.page.evaluate(() => window.__gum.give()); await o.page.waitForTimeout(1200); const b = await state(o.page);
    let c = null; if (!cancelFirst) { await o.page.click("#camCancel"); await o.page.waitForTimeout(400); c = await state(o.page); } await o.ctx.close(); return { a, b, c }; };
  const [x, y] = await all(() => one(true), () => one(false));
  ok("the guided camera asked for the (made-up) camera", x.a.asked === 1 && y.a.asked === 1 && x.a.open, x.a);
  ok("Cancel first, then the camera answers: the guide stays closed and the late video track is stopped, not attached, not playing", !x.b.open && x.b.tracks === "ended" && !x.b.attached && !x.b.playing, x.b);
  ok("control: the camera answers first: it is shown live, and Cancel stops it", y.b.open && y.b.tracks === "live" && y.b.attached && y.c.tracks === "ended" && !y.c.open, { b: y.b, c: y.c });
});
kase("H32", "flow", "'Read again anyway' asks failed side checks again", async (ok) => {
  const t = T({ V4: 2, V5: 2 }), loc = { img: 0, box: [0, 0, 1, 1], rot: 0 }; const sc = () => ({ fast: F({}), thorough: F({}), stjLoc: loc, stjRead: table(t, t) });
  const ctl = quick(sc(), 55, null, "Male", pic("A"));   // control: a fresh session where the side checks work
  const o = await h.open(sc()); let fail = true; const side = [];
  await front(o.page, async (route, body) => { if (body.leads || body.stj) { side.push((fail ? "503 " : "ok ") + (body.leads ? "lead check" : body.crop ? "table read" : "table find")); if (fail) { await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } } return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); const n1 = side.length, p1 = kinds(o.log).length;
  fail = false; await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(700); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(800); await done(o.page); await settle(o.page);
  const r2 = await see(o.page); const p2 = kinds(o.log).length, side2 = side.slice(n1); await o.ctx.close(); const c = await ctl;
  ok("lead check and printed-table check answer 503: the reading says that the lead check did not run", r1.shown && side.slice(0, n1).some((x) => /503 lead check/.test(x)) && side.slice(0, n1).some((x) => /503 table find/.test(x)) && r1.warnings.some((w) => /check of which leads are in the photo did not run/.test(w)), `${s(r1)} [${side.slice(0, n1)}] ${short(r1.warnings.join(" | "), 160)}`);
  ok("services back, 'Read again anyway': the photo is read again AND the lead check and the printed-table check are asked again", !!again && p2 > p1 && side2.some((x) => /ok lead check/.test(x)) && side2.some((x) => /ok table find/.test(x)) && side2.some((x) => /ok table read/.test(x)), `offered ${!!again}; new reads ${p2 - p1}; new side requests [${side2}]`);
  ok("the re-read now uses the confirmed printed table (V4, V5 +2): YES, the same answer as a fresh session with the same photo", r2.dec === "met" && r2.J.V4 === 2 && r2.ver === 12 && c.dec === "met" && c.ver === 12, `re-read ${s(r2)} verified ${r2.ver} | fresh ${s(c)} verified ${c.ver}`);
});
kase("H70", "flow", "nothing of the old photo is sent after New patient", async (ok) => {
  // (a) the report's way: the picture decoder is held, New patient is tapped, then the decoder is let go
  const HOLD = () => { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"); window.__held = []; window.__holdImg = false; Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get() { return d.get.call(this); }, set(v) { if (window.__holdImg && String(v).startsWith("blob:")) window.__held.push(() => d.set.call(this, v)); else d.set.call(this, v); } }); window.__imgGo = () => { window.__holdImg = false; const l = window.__held; window.__held = []; l.forEach((f) => f()); }; };
  const a = async (tapNew) => { const o = await hooked({ fast: F({}) }, HOLD); await patient(o.page, 35, "Male"); await o.page.evaluate(() => { window.__holdImg = true; }); await add(o.page, pic("A", "A.jpg")); await o.page.waitForTimeout(900);
    const heldN = await o.page.evaluate(() => window.__held.length); const before = o.log.posts.filter(heavy).map(kindOf); const n0 = o.log.posts.length;
    if (tapNew) await newPatient(o.page); const thumbs = await o.page.evaluate(() => document.querySelectorAll("#thumbs .thumb").length); await o.page.evaluate(() => window.__imgGo()); await o.page.waitForTimeout(4000);
    const after = o.log.posts.slice(n0).filter(heavy).map(kindOf); await o.ctx.close(); return { heldN, before, thumbs, after }; };
  // (b) a plain fast tap: New patient a few milliseconds after the photo was added
  const b = async () => { const o = await h.open({ fast: F({}) }); await patient(o.page, 35, "Male"); await add(o.page, pic("B", "B.jpg")); const n0 = o.log.posts.length; await o.page.evaluate(() => document.getElementById("clearBtn").click()); await o.page.waitForTimeout(4000);
    const after = o.log.posts.slice(n0).filter(heavy).map(kindOf); const thumbs = await o.page.evaluate(() => document.querySelectorAll("#thumbs .thumb").length); await o.ctx.close(); return { after, thumbs }; };
  const [x, y, c] = await all(() => a(true), b, () => a(false));
  ok("photo added, its preparation held, nothing sent yet, New patient tapped: the photo list is empty", x.heldN > 0 && x.before.length === 0 && x.thumbs === 0, x);
  ok("when the held preparation goes on, NOTHING of the old photo is sent (no upload, no lead check, no printed-table check)", x.after.length === 0, x.after);
  ok("New patient tapped a few milliseconds after adding a photo: nothing of that photo is sent either", y.thumbs === 0 && y.after.length === 0, y);
  ok("control: without New patient the same held photo IS uploaded and checked", c.after.includes("upload") && c.after.includes("lead check") && c.thumbs === 1, c);
});
kase("H71", "flow", "a photo that cannot be prepared never leaves 'Preparing photo…' for ever", async (ok) => {
  // the app prepares a photo with canvases; here one of them gives no drawing surface (as on a phone out of graphics memory)
  const src = fs.readFileSync(path.join(SRC, "index.html"), "utf8").split("\n");
  const LN = { crop: src.findIndex((l) => /cx\.imageSmoothingEnabled=true/.test(l) && !/toDataURL/.test(l)) + 1, shrink: src.findIndex((l) => /cx\.imageSmoothingEnabled=true/.test(l) && /toDataURL/.test(l)) + 1 };
  const BRK = ([line, max]) => { const g = HTMLCanvasElement.prototype.getContext; window.__nulls = 0; HTMLCanvasElement.prototype.getContext = function (...a) { const st = String(new Error().stack || ""); if (line && st.includes("index.html:" + line + ":") && window.__nulls < max) { window.__nulls++; return null; } return g.apply(this, a); }; };
  const st = (o) => o.page.evaluate(() => ({ disabled: document.getElementById("analyzeBtn").disabled, bar: document.getElementById("upBar").hidden ? "(bar hidden)" : document.getElementById("upTxt").textContent, status: document.getElementById("status").textContent, nulls: window.__nulls || 0 }));
  const one = async (line, max, thenTap) => { const o = await hooked({ fast: F({}) }, BRK, [line, max]); await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg"));
    // up to 12 s for Analyze ECG to unlock (a preparation that hangs never unlocks it)
    await o.page.waitForFunction(() => !document.getElementById("analyzeBtn").disabled && !/Preparing|Uploading/.test(document.getElementById("upBar").hidden ? "" : document.getElementById("upTxt").textContent), null, { timeout: 12000 }).catch(() => {}); await o.page.waitForTimeout(800);
    const v = await st(o); v.uploads = o.log.posts.filter((p) => p.upload).length; v.err = o.log.errors.join(" | ").slice(0, 120);
    if (thenTap && !v.disabled) { await o.page.click("#analyzeBtn"); await o.page.waitForFunction(() => /couldn't be read|ready/i.test(document.getElementById("status").textContent), null, { timeout: 12000 }).catch(() => {}); await o.page.waitForTimeout(800); v.after = await st(o); v.after.shown = await o.page.evaluate(() => !document.getElementById("report").hidden); v.after.reads = kinds(o.log).length; }
    await o.ctx.close(); return v; };
  if (!LN.crop || !LN.shrink) { ok("the two canvas lines of the photo preparation are found in index.html", false, LN); return; }
  const [a, b, c] = await all(() => one(LN.crop, 1, false), () => one(LN.shrink, 99, true), () => one(0, 0, false));
  ok("the zoom-crop canvas fails once (the report's case): no script error, not stuck on 'Preparing photo…', the photo is uploaded and Analyze ECG unlocks", a.nulls === 1 && !a.err && !/Preparing/.test(a.bar) && !a.disabled && a.uploads === 1, a);
  ok("the photo can never be drawn: still no endless 'Preparing photo…', Analyze ECG is not locked", b.nulls >= 1 && !b.err && !/Preparing/.test(b.bar) && !b.disabled, b);
  ok("  and tapping Analyze ECG then shows an error that says to retake the photo (no reading, no endless wait)", !!b.after && /couldn't be read\. Retake it/.test(b.after.status) && !b.after.shown && b.after.reads === 0 && !b.after.disabled, b.after);
  ok("control: a normal photo is prepared and uploaded", c.nulls === 0 && /Photo uploaded/.test(c.bar) && c.uploads === 1 && !c.disabled, c);
});
kase("H72", "flow", "Analyze ECG stays locked without an age when an upload finishes later", async (ok) => {
  const f = () => F({ L: { V2: 2, V3: 2 } }); const o = await h.open({ fast: f(), thorough: f() }); let rel, seen = false; const g = new Promise((r) => { rel = r; });
  await front(o.page, async (route, body) => { if (body.upload) { seen = true; await g; } return false; });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg")); for (let i = 0; i < 40 && !seen; i++) await o.page.waitForTimeout(250);
  const st = () => o.page.evaluate(() => ({ disabled: document.getElementById("analyzeBtn").disabled, age: document.getElementById("age").value, bar: document.getElementById("upTxt").textContent }));
  const d0 = await st(); await clearAge(o.page); const d1 = await st(); rel(); await o.page.waitForTimeout(1500); const d2 = await st(); const reads0 = kinds(o.log).length;
  await setAge(o.page, 35); await o.page.waitForTimeout(400); const d3 = await st(); await o.ctx.close();
  ok("the upload is held: Analyze ECG is locked while it runs", seen && d0.disabled, d0);
  ok("age cleared during the upload, then the upload finishes (100%): Analyze ECG is STILL locked and no read was started", d1.age === "" && /uploaded/i.test(d2.bar) && d2.disabled && reads0 === 0, { cleared: d1, finished: d2, reads: reads0 });
  ok("control: age entered again: Analyze ECG unlocks", d3.age === "35" && !d3.disabled, d3);
});
kase("H74", "flow", "Double-check switched on during a single read (already fixed before v7.10)", async (ok) => {
  const hold = { fast: true }; const o = await h.open({ hold, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({ L: { II: 1, III: 1 } }) });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A", "A.jpg")); await tap(o.page); await o.page.waitForTimeout(2000);
  await o.page.evaluate(() => { const c = document.getElementById("dblChk"); if (!c.checked) c.click(); }); await o.page.waitForTimeout(300); hold.fast = false;
  await idle(o.page); await o.page.waitForTimeout(2500); const r1 = await see(o.page); const n1 = kinds(o.log).filter((k) => k === "fast").length;
  await tap(o.page); await o.page.waitForTimeout(1500); const reuse = await o.page.evaluate(() => !!document.querySelector("#report .notice.reuse"));
  await idle(o.page).catch(() => {}); const n2 = kinds(o.log).filter((k) => k === "fast").length; await o.ctx.close();
  ok("the single read that was running is stopped and shows no result (the setting changed)", !r1.shown && /settings changed during the reading/.test(r1.status) && n1 === 1, `shown ${r1.shown} | ${short(r1.status, 100)} | fast reads ${n1}`);
  ok("Analyze tapped again: no 'nothing changed' notice, the Double-check runs (two new fast reads)", !reuse && n2 - n1 === 2, `notice ${reuse}; new fast reads ${n2 - n1}`);
});
kase("M28", "flow", "saved result without its photos (already fixed before v7.10)", async (ok) => {
  const f = () => F({ L: { V2: 2, V3: 2 } });
  const mk2 = async (del) => { const o = await h.open(Object.assign({ fast: f(), thorough: f() }, PHONE)); await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); await o.page.waitForTimeout(1200);
    if (del) await delPhotos(o.page); await reopen(o.page); await o.page.waitForTimeout(2500); const r = await see(o.page); r.first = r1.dec; r.clearHidden = await o.page.evaluate(() => document.getElementById("clearBtn").hidden); await o.ctx.close(); return r; };
  const [a, c] = await all(() => mk2(true), () => mk2(false));
  ok("reopened with the saved photos gone: the saved YES is NOT shown (so no text can point at a hidden New patient button)", a.first === "met" && !a.shown && !/New patient/.test(a.status), `shown ${a.shown} | ${a.status}`);
  ok("control: photos kept: the result comes back, the status says 'Tap New patient' and the New patient button is there", c.shown && c.dec === "met" && /New patient/.test(c.status) && !c.clearHidden, `shown ${c.shown} ${s(c)} | button hidden ${c.clearHidden} | ${short(c.status, 80)}`);
});
kase("M29", "flow", "a start request that is sent again carries the same request id", async (ok) => {
  const RQ = /^[A-Za-z0-9_-]{8,40}$/;   // what read.js accepts as a request id
  const lost = async () => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const sent = [];
    // the first start request reaches the server, but its answer (the job id) never reaches the phone
    await front(o.page, async (route, body, n2, req) => { if (!n2) return false; sent.push(JSON.parse(req.postData())); if (n2 === 1) { await route.abort("connectionreset"); return true; } return false; });
    await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page);
    // a second, separate reading of the same photo ("Read again anyway") is a new request
    await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(700); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(1500); await done(o.page);
    await o.ctx.close(); return { sent, r }; };
  const dbl = async () => { const o = await h.open(Object.assign({ storage: DBL, fast: F({}) }, PHONE)); const sent = []; await front(o.page, async (route, body, n2, req) => { if (n2) sent.push(JSON.parse(req.postData())); return false; });
    await patient(o.page, 60, "Male"); await add(o.page, pic("B")); await tap(o.page); await done(o.page); await o.ctx.close(); return sent; };
  const [a, d] = await all(lost, dbl); const [s1, s2, s3] = a.sent;
  ok("answer to the first start request lost: the app sends the request again and the reading is shown", a.sent.length >= 2 && a.r.shown && a.r.dec === "not_met", `${a.sent.length} start requests | ${s(a.r)}`);
  ok("the first request carries a request id 'rq' in the form the server accepts", !!s1 && typeof s1.rq === "string" && RQ.test(s1.rq), s1 && { keys: Object.keys(s1), rq: s1.rq });
  ok("the retry is word for word the same request, with the SAME request id (so the server can answer with the job it already has)", !!s2 && !!s1.rq && s2.rq === s1.rq && JSON.stringify(s1) === JSON.stringify(s2), s2 && { rq1: s1.rq, rq2: s2.rq });
  ok("a new reading of the same photo ('Read again anyway') gets a NEW request id", !!s3 && !!s3.rq && s3.rq !== s1.rq && s3.prompt === s1.prompt, s3 && { rq1: s1.rq, rq3: s3.rq });
  ok("control: the two Double-check readers send two DIFFERENT request ids (two jobs on purpose)", d.length === 2 && RQ.test(d[0].rq || "") && RQ.test(d[1].rq || "") && d[0].rq !== d[1].rq, d.map((x) => x.rq));
});
kase("M30", "flow", "same-photo memory: 12 hours from the READ, not from the last time it was shown", async (ok) => {
  const H = 3600000; const yes = () => F({ L: { II: 2, III: 2 } });
  // the "clock": instead of moving the phone's clock forward, the saved time of the remembered reading is moved back
  const back = (page, ms) => page.evaluate((ms) => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"), st = tx.objectStore("kv"), g = st.get("readcache"); g.onsuccess = () => { const a = g.result || []; a.forEach((x) => { x.at -= ms; }); st.put(a, "readcache"); }; tx.oncomplete = () => res(); }; r.onerror = () => res(); }), ms);
  const ageH = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const g = r.result.transaction("kv").objectStore("kv").get("readcache"); g.onsuccess = () => res((g.result || []).map((x) => Math.round((Date.now() - x.at) / 360000) / 10)); g.onerror = () => res(["?"]); }; r.onerror = () => res(["?"]); }));
  const again = async (page) => { await newPatient(page); await patient(page, 55, "Male"); await add(page, pic("A")); await page.waitForTimeout(700); await tap(page); await page.waitForTimeout(1500); await done(page); await settle(page); const r = await see(page); r.rid = await page.evaluate(() => window.__last()._rid); r.reuse = await page.evaluate(() => !!document.querySelector(".notice.reuse")); return r; };
  // hour 0: the photo is read as NO; any read after that would say YES
  const first = async () => { const o = await h.open(Object.assign({ q: { fast: [F({})] }, fast: yes(), thorough: yes() }, PHONE)); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(800); const r = await see(o.page); r.rid = await o.page.evaluate(() => window.__last()._rid); return [o, r]; };
  const visit = async () => { const [o, r0] = await first(); await back(o.page, 11 * H); const r11 = await again(o.page); await o.page.waitForTimeout(800); const a11 = await ageH(o.page); await back(o.page, 11 * H); const r22 = await again(o.page); await o.ctx.close(); return { r0, r11, a11, r22 }; };
  const noVisit = async () => { const [o, r0] = await first(); await back(o.page, 22 * H); const r22 = await again(o.page); await o.ctx.close(); return { r0, r22 }; };
  const [v, c] = await all(visit, noVisit);
  ok("hour 11, same photo and patient: the remembered reading is shown again (same read number, no new read)", v.r0.dec === "not_met" && v.r11.reuse && v.r11.rid === v.r0.rid && v.r11.dec === "not_met", `${v.r0.big} #${v.r0.rid} -> ${v.r11.big} #${v.r11.rid} reused ${v.r11.reuse}`);
  ok("showing it again does not make it younger: it is still about 11 hours old", v.a11.length === 1 && v.a11[0] >= 10.9 && v.a11[0] <= 11.2, v.a11);
  ok("hour 22: the reading is too old, the photo is read again (new read number, here YES)", !v.r22.reuse && v.r22.rid !== v.r0.rid && v.r22.dec === "met", `${v.r22.big} #${v.r22.rid} reused ${v.r22.reuse}`);
  ok("control without the hour-11 visit: the same at hour 22 (fresh read)", !c.r22.reuse && c.r22.rid !== c.r0.rid && c.r22.dec === "met", `${c.r22.big} reused ${c.r22.reuse}`);
});
kase("L02", "flow", "the only photo could not be opened", async (ok) => {
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); await patient(o.page, 35, "Male");
  await add(o.page, { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") }); await o.page.waitForTimeout(250); const toast = await o.page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / "));
  await o.page.waitForTimeout(3000); const r = await see(o.page); const dis = await o.page.evaluate(() => document.getElementById("analyzeBtn").disabled);
  await add(o.page, pic("A")); await ready(o.page); await o.page.waitForTimeout(800); const r2 = await see(o.page); await o.ctx.close();
  ok("a file that is not a picture is refused with a short message and removed", /Couldn't open that photo/.test(toast) && r.thumbs === 0 && dis, `'${toast}' photos ${r.thumbs} Analyze locked ${dis}`);
  ok("3 seconds later the lasting status line says to add another photo, and does not say 'Tap Analyze ECG'", /could not be opened\. Add another ECG photo/.test(r.status) && !/Tap Analyze/i.test(r.status), r.status);
  ok("control: a good photo added afterwards: the line changes to the normal 'Tap Analyze ECG' and the button unlocks", r2.thumbs === 1 && /Tap Analyze ECG/.test(r2.status) && !/could not be opened/.test(r2.status), r2.status);
});

// ================================ lead viewer (photo with lead boxes, lead strips, ruler) ================================
// every drawImage / fillText on the lead-strip canvas is recorded: which picture, which part of it, which labels
const CANVAS = () => { window.__cv = []; window.__urls = {}; const P = CanvasRenderingContext2D.prototype, di = P.drawImage, ft = P.fillText, cu = URL.createObjectURL;
  URL.createObjectURL = function (f) { const u = cu.call(URL, f); try { window.__urls[u] = (f.name || "?") + ":" + f.size; } catch (e) {} return u; };
  P.drawImage = function (img, ...a) { if (this.canvas && this.canvas.id === "lvStripsCv") { const m = this.getTransform(); window.__cv.push({ op: "img", src: img.src || "", flip: m.d < 0 || m.a < 0 }); } return di.call(this, img, ...a); };
  P.fillText = function (t) { if (this.canvas && this.canvas.id === "lvStripsCv") window.__cv.push({ op: "txt", t: String(t) }); return ft.apply(this, arguments); }; };
// wait until the viewer's picture is loaded (a viewer left blank runs into the time limit and the check then says so)
const imgReady = async (page, ms = 6000) => { await page.waitForFunction(() => { const im = document.getElementById("lvImg"); return !!im.getAttribute("src") && im.complete && im.naturalWidth > 0; }, null, { timeout: ms }).catch(() => {}); await page.waitForTimeout(350); };
const lvOpen = async (page, k) => { await page.evaluate((k) => window.__lvOpen(k), k); await imgReady(page); };
const nextPhoto = async (page) => { await page.click("#lvPhoto"); await page.waitForTimeout(150); await imgReady(page); };
// wait until the strips are drawn (12 crops and the line under them) or a note is shown instead
const stripsDone = async (page, ms = 6000) => { await page.waitForFunction(() => { const a = window.__cv || [], nt = document.getElementById("lvStripsNote"); return (a.filter((c) => c.op === "img").length >= 12 && a.some((c) => c.op === "txt" && /Real photo pixels/.test(c.t))) || (document.getElementById("lvStripsCv").hidden && !nt.hidden); }, null, { timeout: ms }).catch(() => {}); await page.waitForTimeout(300); };
const toStrips = async (page) => { await page.evaluate(() => { window.__cv = []; }); await page.click("#lvViewStrips"); await stripsDone(page); };
const strips = (page) => page.evaluate(() => { const u = window.__urls, a = window.__cv, cv = document.getElementById("lvStripsCv"), nt = document.getElementById("lvStripsNote"); return { crops: a.filter((c) => c.op === "img").length, from: [...new Set(a.filter((c) => c.op === "img").map((c) => (u[c.src] || c.src).split(":")[0]))], labels: a.filter((c) => c.op === "txt").map((c) => c.t), canvasHidden: cv.hidden, note: nt.hidden ? "" : nt.textContent }; });
const lvState = (page) => page.evaluate(() => { const g = (i) => document.getElementById(i), im = g("lvImg"); return { open: !g("lvOv").hidden, nat: im.naturalWidth + "x" + im.naturalHeight, loaded: !!im.getAttribute("src") && im.naturalWidth > 0, photoBtn: g("lvPhoto").hidden ? "(hidden)" : g("lvPhoto").textContent, val: g("lvVal").textContent, meas: g("lvMeas").textContent, calib: g("lvCalib").getAttribute("aria-pressed"), boxes: document.querySelectorAll("#lvCells .lv-cell").length, note: g("lvNote").textContent, toast: [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / ") }; });
// a place in the picture (natural y) -> the place on the screen; touches are sent to the viewer's stage
const yOf = (page, y) => page.evaluate((y) => { const im = document.getElementById("lvImg"), r = im.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + y * r.height / im.naturalHeight }; }, y);
const ptr = (page, type, x, y) => page.evaluate(([type, x, y]) => document.getElementById("lvStage").dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true })), [type, x, y]);
const tapNat = async (page, y) => { const p = await yOf(page, y); await ptr(page, "pointerdown", p.x, p.y); await ptr(page, "pointerup", p.x, p.y); await page.waitForTimeout(150); };
const dragLine = async (page, id, y) => { const from = await page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; }, id); const to = await yOf(page, y); await ptr(page, "pointerdown", from.x, from.y); await ptr(page, "pointermove", to.x, to.y); await ptr(page, "pointerup", to.x, to.y); await page.waitForTimeout(150); };
const lineNat = (page) => page.evaluate(() => { const im = document.getElementById("lvImg"), fit = parseFloat(im.style.height) / im.naturalHeight; const f = (i) => { const e = document.getElementById(i); return e.hidden ? null : Math.round(parseFloat(e.style.top) / fit); }; return { base: f("lvBase"), j: f("lvJ") }; });
const pxmm = (t) => (/([\d.]+) px\/mm \(pulse\)/.exec(t) || [])[1] || "";

kase("H28", "viewer", "no lead strips from a photo the reader had to turn", async (ok) => {
  const one = async (rot) => { const o = await hooked({ fast: F({}, { rot }), thorough: F({}, { rot }) }, CANVAS); await read1(o, 60); await lvOpen(o.page, "I"); const v = await lvState(o.page); await toStrips(o.page); const st = await strips(o.page); await o.ctx.close(); return { v, st }; };
  const [a, c] = await all(() => one(90), () => one(0));
  ok("reader turned the photo 90°: the photo view shows no lead boxes and says why", a.v.boxes === 0 && /reader turned this photo/.test(a.v.note), a.v);
  ok("Lead strips: NO crop is drawn and no lead label is put on the unturned photo; a note says the photo is not cut into strips", a.st.crops === 0 && a.st.labels.length === 0 && a.st.canvasHidden && /not cut into lead strips/.test(a.st.note), a.st);
  ok("control: a photo that was not turned is cut into 12 labelled strips", c.st.crops === 12 && !c.st.canvasHidden && c.v.boxes === 12 && ["I", "aVR", "V1", "V6"].every((k) => c.st.labels.some((t) => t.startsWith(k + " "))), c.st);
});
kase("H29", "viewer", "lead strips come from the photo that is selected", async (ok) => {
  const A = { name: "A.jpg", mimeType: "image/jpeg", buffer: buf }, B = pic("second-recording", "B.jpg");
  const o = await hooked({ fast: F({}), thorough: F({}) }, CANVAS); await read1(o, 60, [A, B]); const r = await see(o.page);
  await lvOpen(o.page, "I"); await toStrips(o.page); const s1 = await strips(o.page), b1 = (await lvState(o.page)).photoBtn;
  await o.page.evaluate(() => { window.__cv = []; }); await o.page.click("#lvPhoto"); await stripsDone(o.page); const s2 = await strips(o.page), b2 = (await lvState(o.page)).photoBtn; await o.ctx.close();
  ok("two one-page recordings as two photos; strips opened on photo 1: all 12 strips are cut from A.jpg and the strips say 'photo 1 of 2'", r.thumbs === 2 && /Photo 1 of 2/.test(b1) && s1.crops === 12 && s1.from.join() === "A.jpg" && s1.labels.some((t) => /Photo 1 of 2/.test(t)) && /cut from photo 1 of 2/.test(s1.note), { b1, s1 });
  ok("photo button tapped (toolbar says Photo 2 of 2): the strips are drawn again, all 12 from B.jpg, and say 'photo 2 of 2'", /Photo 2 of 2/.test(b2) && s2.crops === 12 && s2.from.join() === "B.jpg" && s2.labels.some((t) => /Photo 2 of 2/.test(t)) && /cut from photo 2 of 2/.test(s2.note), { b2, s2 });
});
kase("H30", "viewer", "Cabrera printout: the aVR strip is labelled −aVR", async (ok) => {
  const f = () => F({ L: { aVR: lead(-1, "i", "-") } });
  const one = async (layout) => { const o = await hooked({ storage: { "eqg-layout": JSON.stringify({ id: layout }) }, fast: f(), thorough: f() }, CANVAS); await read1(o, 60); const r = await see(o.page);
    await lvOpen(o.page, "aVR"); const box = await o.page.evaluate(() => [...document.querySelectorAll("#lvCells .lv-cell span")].map((e) => e.textContent).filter((t) => /aVR/.test(t)).join(" / ")); await toStrips(o.page); const st = await strips(o.page); await o.ctx.close(); return { r, box, st, lab: st.labels.filter((t) => /aVR/.test(t)) }; };
  const [a, c] = await all(() => one("c34"), () => one("s34"));
  ok("Cabrera 3×4, app value aVR −1: the strip that shows the printed −aVR is labelled '−aVR = aVR −1 mm' (as in the photo view)", a.r.J.aVR === -1 && a.st.crops === 12 && a.lab.length === 1 && /^−aVR = aVR −1 mm/.test(a.lab[0]) && /−aVR/.test(a.box), { box: a.box, lab: a.lab });
  ok("the note under the strips explains it: −aVR is aVR printed upside down, and the app's value is for aVR", /−aVR: it is aVR printed upside down, and the app's value is for aVR/.test(a.st.note), a.st.note);
  ok("control: standard 3×4 layout: the strip is labelled plain 'aVR −1 mm' and there is no −aVR note", c.lab.length === 1 && /^aVR −1 mm/.test(c.lab[0]) && !/−aVR/.test(c.st.note), { lab: c.lab, note: c.st.note });
});
kase("M09", "viewer", "the viewer opens on a photo of THIS patient", async (ok) => {
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE));
  await patient(o.page, 60, "Male"); await add(o.page, [pic("A"), pic("B")]); await tap(o.page); await done(o.page); await settle(o.page);
  await lvOpen(o.page, "I"); const a = await lvState(o.page); await nextPhoto(o.page); const b = await lvState(o.page); await o.page.click("#lvClose");
  await newPatient(o.page); await patient(o.page, 60, "Male"); await add(o.page, pic("C")); await tap(o.page); await done(o.page); await settle(o.page);
  const tile = await o.page.evaluate(() => { const t = [...document.querySelectorAll("#report .leadmap .lead")].find((e) => (e.querySelector("b") || {}).textContent === "V1"); if (t) { t.scrollIntoView(); t.click(); } return !!t; });
  await o.page.waitForTimeout(300); await imgReady(o.page, 5000); const c = await lvState(o.page); const r = await see(o.page); await o.ctx.close();
  ok("patient 1 with two photos: the viewer is switched to 'Photo 2 of 2' and closed", /Photo 1 of 2/.test(a.photoBtn) && /Photo 2 of 2/.test(b.photoBtn) && b.loaded, { a: a.photoBtn, b: b.photoBtn });
  ok("New patient with ONE photo, V1 tile tapped: the viewer opens with that photo loaded (not blank), header for V1, no photo switch", tile && r.thumbs === 1 && c.open && c.loaded && /^V1/.test(c.val) && c.photoBtn === "(hidden)", c);
});
kase("M10", "viewer", "a calibration started on one photo cannot be finished on another", async (ok) => {
  const mk2 = async () => { const o = await h.open(Object.assign({ fast: F({}, { cal: 20 }), storage: G(20) }, WIDE)); await patient(o.page, 60, "Male"); await add(o.page, [pic("A"), pic("B")]); await tap(o.page); await done(o.page); await settle(o.page); await lvOpen(o.page, "I"); await o.page.click("#lvFit"); return o; };
  const mixed = async () => { const o = await mk2(); await o.page.click("#lvCalib"); await tapNat(o.page, 100); const mid = await lvState(o.page);
    await nextPhoto(o.page); const sw = await lvState(o.page); await tapNat(o.page, 500); await o.page.waitForTimeout(200); const end = await lvState(o.page); await o.ctx.close(); return { mid, sw, end }; };
  const same = async () => { const o = await mk2(); await nextPhoto(o.page); await o.page.click("#lvCalib"); await tapNat(o.page, 300); await tapNat(o.page, 500); await o.page.waitForTimeout(200); const v = await lvState(o.page); await o.ctx.close(); return v; };
  const [m, c] = await all(mixed, same);
  ok("Calibrate, first tap (top of the pulse) on photo 1: the viewer waits for the second tap", /Photo 1 of 2/.test(m.mid.photoBtn) && /BOTTOM of the pulse/.test(m.mid.meas) && m.mid.calib === "true", m.mid);
  ok("switching to photo 2 ends that calibration (Calibrate is off, no 'tap the bottom' prompt)", /Photo 2 of 2/.test(m.sw.photoBtn) && m.sw.calib === "false" && !/BOTTOM of the pulse/.test(m.sw.meas), m.sw);
  ok("a tap on photo 2 then saves NO pulse calibration made of taps on two photos", !pxmm(m.end.meas) && !/Calibrated:/.test(m.end.toast), m.end);
  ok("control: both taps on photo 2 (200 px apart, 20 mm pulse): 10.0 px/mm", pxmm(c.meas) === "10.0", c.meas);
});
// gain 20 mm/mV, V1 = 2 paper boxes (= +1 mm at 10 mm/mV); pulse calibrated at 10 px/mm; baseline at y 200, J-point at y 180 (2 mm on paper)
const ruler = async () => {
  const o = await h.open(Object.assign({ fast: F({ L: { V1: 2 } }, { cal: 20 }), storage: G(20) }, WIDE)); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
  await lvOpen(o.page, "V1"); await o.page.click("#lvFit"); await o.page.click("#lvCalib"); await tapNat(o.page, 100); await tapNat(o.page, 300); await o.page.waitForTimeout(200);
  await dragLine(o.page, "lvBase", 900); await dragLine(o.page, "lvJ", 180); await dragLine(o.page, "lvBase", 200); return o;   // (the two lines start close together: the baseline is moved away first)
};
kase("M11", "viewer", "the ruler names both scales at a gain other than 10 mm/mV", async (ok) => {
  const o = await ruler(); const v = await lvState(o.page), ln = await lineNat(o.page), r = await see(o.page); await o.ctx.close();
  ok("the lines are where the test put them (baseline 200, J 180) and the app's value for V1 is +1 mm", ln.base === 200 && ln.j === 180 && r.J.V1 === 1, { ln, V1: r.J.V1 });
  ok("read-out: the ruler's +2.0 mm is named as paper mm at 20 mm/mV and given as +1.0 mm at 10 mm/mV", /ST at J: \+2\.0 mm on paper \(20 mm\/mV\) = \+1\.0 mm at 10 mm\/mV/.test(v.meas), v.meas);
  ok("  and the app's value is named with its scale: 'app V1 +1 mm (at 10 mm/mV)'", /app V1 \+1 mm \(at 10 mm\/mV\)/.test(v.meas), v.meas);
});
kase("M12", "viewer", "the ruler follows the selected lead", async (ok) => {
  const o = await ruler(); const v1 = await lvState(o.page), l1 = await lineNat(o.page);
  await o.page.evaluate(() => [...document.querySelectorAll("#lvChips button")].find((b) => b.querySelector("b").textContent === "V6").click()); await o.page.waitForTimeout(500);
  const v2 = await lvState(o.page), l2 = await lineNat(o.page); await o.ctx.close();
  ok("before: header and read-out are for V1, lines at 200 / 180", /^V1/.test(v1.val) && /app V1 /.test(v1.meas) && l1.base === 200 && l1.j === 180, { val: v1.val, meas: v1.meas, l1 });
  ok("chip V6 tapped: the header says V6 and the read-out says 'app V6', no longer 'app V1'", /^V6: 0 mm/.test(v2.val) && /app V6 0 mm/.test(v2.meas) && !/app V1/.test(v2.meas), { val: v2.val, meas: v2.meas });
  ok("  and the two lines have left V1's marks (they are set anew for V6)", l2.base !== null && l2.j !== null && (l2.base !== l1.base || l2.j !== l1.j), { before: l1, after: l2 });
});

// ================================ Double-check (two readers) ================================
// calculators page
const calc = async (page) => { await openArchivedScores(page); await page.waitForTimeout(350); };
const card = (page, t) => page.evaluate((t) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); return { text: c.innerText.replace(/\n+/g, " "), res: c.querySelector(".cres").innerText.replace(/\n+/g, " "), inp: [...c.querySelectorAll("input")].map((i) => i.value), sel: [...c.querySelectorAll(".cq")].map((q) => { const b = q.querySelector('[aria-pressed="true"]'); return b ? b.firstChild.textContent : "-"; }) }; }, t);
const type = (page, t, vals) => page.evaluate(([t, vals]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); const i = c.querySelectorAll("input"); vals.forEach((v, k) => { if (v === null) return; i[k].value = v; i[k].dispatchEvent(new Event("input", { bubbles: true })); }); }, [t, vals]);
const pickQ = (page, t, q, b) => page.evaluate(([t, q, b]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); c.querySelectorAll(".cq")[q].querySelectorAll("button")[b].click(); }, [t, q, b]);
const calcNote = (page) => page.evaluate(() => (document.getElementById("calcNote") || {}).textContent || "");
const dblSc = (a, b, thorough, extra) => Object.assign({ storage: DBL, q: { fast: [a, b] }, fast: a, thorough }, extra || {});

kase("H35", "dbl", "the average of two readers is not a reader that found the pattern", async (ok) => {
  // Aslanger needs STE in III, ST depression in V4–V6 and V1 > V2. Reader A has no V4 depression, reader B has no V1 > V2.
  const A = () => F({ L: { III: 1, V1: 1 }, omi: ["Aslanger"] }), B = () => F({ L: { III: 1, V4: -1 }, omi: ["Aslanger"] }), Th = () => F({ L: { III: 1, V1: 0.5, V4: -0.5 }, omi: ["Aslanger"] });
  const [r, c] = await all(() => quick(dblSc(A(), B(), Th()), 60), () => quick(dblSc(Th(), Th(), Th()), 60));
  const a = pats(r, /Aslanger/), b = pats(c, /Aslanger/);
  ok("each Double-check reader lacks a different part; only the thorough read has the whole pattern: it is listed as found by ONE read, not confirmed", r.posts.join() === "fast,fast,thorough" && /^unconfirmed Aslanger/.test(a) && /found by one read only/.test(a) && !/found by 2 reads/.test(a), `${s(r)} | reads ${r.posts} | ${a}`);
  ok("  so the decision is not 'OMI pattern seen' on the strength of a blended reader", !/OMI pattern seen/.test(r.crit), s(r));
  ok("control: both Double-check readers measure the whole pattern themselves: CONFIRMED, found by 2 reads, Consult", /^CONFIRMED Aslanger/.test(b) && /found by 2 reads/.test(b) && c.dec === "consult", `${s(c)} | ${b}`);
});
kase("H51", "dbl", "a value over 20 mm from one reader is not averaged into a believable one", async (ok) => {
  const hold = { thorough: true }; const A = () => F({ L: { II: 22, III: 22 } }), B = () => F({});
  const interim = async () => { const o = await h.open(dblSc(A(), B(), B(), { hold })); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1500); const r = await see(o.page); r.posts = kinds(o.log); await o.ctx.close(); return r; };
  const [r, c] = await all(interim, () => quick({ fast: A(), thorough: A() }, 60));
  const said = (x) => /not believable/i.test(x.crit + " " + x.warnings.join(" "));
  ok("reader A says II, III +22 mm, reader B says 0: the first result on screen is NOT 'Possible STEMI' and shows no averaged +11 mm", r.shown && r.big !== "Possible STEMI" && r.dec !== "met" && r.J.II !== 11 && r.J.III !== 11 && !/\+11 mm/.test(r.checks.join(" ")), `${r.big} '${r.sub}' II=${r.J.II} | ${short(r.checks[0], 80)}`);
  ok("it says that a value from the reader is not believable (Consult) and records that the two readers differ", r.dec === "consult" && said(r) && r.dis.some((x) => /II J 22 vs 0/.test(x)), `${s(r)} | disagree [${r.dis}]`);
  ok("control: ONE reader with +22 mm is handled the same way (Consult, value not believable, II not shown as a number)", c.dec === "consult" && said(c) && c.J.II === null, `${s(c)} II=${c.J.II}`);
});
kase("H53", "dbl", "extra leads of BOTH readers are kept, in either order", async (ok) => {
  const A = () => F({}), B = () => F({}, { xl: { V3R: [2, "u"], V4R: [2, "u"] } }); const xs = (page) => page.evaluate(() => { const st = window.__last().stemi; return typeof st.X === "function" ? { V3R: st.X("V3R"), V4R: st.X("V4R") } : null; });
  const [x, y] = await all(() => quick(dblSc(A(), B(), B()), 60, xs), () => quick(dblSc(B(), A(), B()), 60, xs)); const th = (r) => r.posts.filter((k) => k === "thorough").length;
  ok("reader WITHOUT extra leads first: the other reader's V3R, V4R +2 are kept and get their second read", !!x.x && x.x.V3R === 2 && x.x.V4R === 2 && th(x) === 1 && /Extra leads: V3R \+2, V4R \+2/.test(x.hand), `${s(x)} '${x.sub}' extra ${JSON.stringify(x.x)} thorough reads ${th(x)}`);
  ok("reader WITH the extra leads first: the same values, the same second read", !!y.x && y.x.V3R === 2 && y.x.V4R === 2 && th(y) === 1, `${s(y)} '${y.sub}' extra ${JSON.stringify(y.x)} thorough reads ${th(y)}`);
  ok("both orders end with the same answer and the same criterion, which names the right-sided leads (never a plain NO)", x.dec === y.dec && x.crit === y.crit && x.sub === y.sub && x.dec !== "not_met" && /Right ventricular/.test(x.crit), `${s(x)} || ${s(y)}`);
});
kase("H54", "dbl", "'confirmed by 2 reads' needs a reader that found it on its own", async (ok) => {
  // Since the Double-check rule "a YES needs both readers" the answer is Consult straight after the two reads; a third read could not
  // change it and is no longer asked for, so both "fast,fast" and "fast,fast,thorough" are accepted below.
  const A = () => F({ L: { I: 3 } }), B = () => F({ L: { aVL: 3 } }), Tq = () => F({ L: { I: 1.5, aVL: 1.5 } });
  const [r, a1, b1, c] = await all(() => quick(dblSc(A(), B(), Tq()), 60), () => quick({ fast: A() }, 60), () => quick({ fast: B() }, 60), () => quick(dblSc(Tq(), Tq(), Tq()), 60));
  ok("each reader alone is a NO (A: only I +3, B: only aVL +3)", a1.dec === "not_met" && b1.dec === "not_met", `${s(a1)} || ${s(b1)}`);
  ok("Double-check of A and B, thorough read I, aVL +1.5: NOT 'YES · confirmed by 2 reads' (only the thorough reader saw a pair): Consult, reads disagree", /^fast,fast(,thorough)?$/.test(r.posts.join()) && r.dec === "consult" && /Reads disagree/.test(r.crit) && !/2 reads agree on ST findings|confirmed by 2 reads/.test(r.sub) && r.big !== "YES", `${s(r)} '${r.sub}' I=${r.J.I} aVL=${r.J.aVL}`);
  ok("control: both readers see the pair themselves and the thorough read agrees: YES, confirmed by 2 reads", c.dec === "met" && /2 reads agree on ST findings/.test(c.sub), `${s(c)} '${c.sub}'`);
});
kase("H59", "dbl", "two different printed QT/QTc copies: same calculators in either order, difference recorded", async (ok) => {
  const A = () => F({ rate: 60, L: { V2: 0.5, V3: 0.5, V4: lead(0.5, "u", "+", 12) }, pm: { qtc: "400/400" } }, { pa: PA({ 0: "60", 5: "400/400" }) });
  const B = () => F({ rate: 60, L: { V2: 0.5, V3: 0.5, V4: lead(0.5, "u", "+", 12) }, fl: FL({ 0: 510 }), pm: { qtc: "510/510" } }, { pa: PA({ 0: "60", 5: "510/510" }) });
  const one = async (a, b) => { const o = await run(dblSc(a, b, A()), 50); const r = await see(o.page); await calc(o.page); await type(o.page, "Subtle anterior", [null, "15", null, "1.5"]); const sm = await card(o.page, "Subtle anterior"), qt = await card(o.page, "QTc"); await o.ctx.close();
    return { smithQtc: sm.inp[0], smith: short(sm.res, 14), qtIn: qt.inp.join("|"), qtRes: short(qt.res, 60), alert: /Prolonged QTc/.test(r.all), dis: r.dis.join("; ") }; };
  const [x, y] = await all(() => one(A(), B()), () => one(B(), A()));
  ok("reader with 400/400 first or reader with 510/510 first: the Smith card gets the same QTc and gives the same score", !!x.smithQtc && x.smithQtc === y.smithQtc && x.smith === y.smith, `${x.smithQtc} → ${x.smith} || ${y.smithQtc} → ${y.smith}`);
  ok("the QTc card is the same in both orders, and the QT the two readers copied differently is not filled in", x.qtIn === y.qtIn && x.qtRes === y.qtRes && x.qtIn.split("|")[0] === "" && !/Within normal limits/.test(x.qtRes), `'${x.qtIn}' ${x.qtRes} || '${y.qtIn}' ${y.qtRes}`);
  ok("the long-QT alert on the result does not depend on the order (the higher value, 510 ms, is kept)", x.alert && y.alert, `${x.alert} || ${y.alert}`);
  ok("the difference is recorded in both orders ('printed QT/QTc 400/400 vs 510/510')", /printed QT\/QTc 400\/400 vs 510\/510/.test(x.dis) && /printed QT\/QTc 510\/510 vs 400\/400/.test(y.dis), `[${x.dis}] || [${y.dis}]`);
});
kase("H62", "dbl", "the 65% ceiling for a wide paced rhythm does not depend on the block field", async (ok) => {
  const f = (bbb) => () => F({ rc: "paced", qrs_ms: 150, bbb }, { pa: PA({ 4: "150" }) });
  const [a, b] = await all(() => quick(dblSc(f("none")(), f("none")(), f("none")()), 60), () => quick(dblSc(f("paced")(), f("paced")(), f("paced")()), 60));
  const cap = (r) => (r.conf.why.find((w) => /ST is hard to measure from a photo in a wide QRS/.test(w)) || "");
  ok("rhythm read 'paced', QRS 150, block field 'none': recognised as wide paced (Consult) and confidence is capped at 65% with the reason 'Paced rhythm'", a.dec === "consult" && /paced/.test(a.crit) && a.conf.score <= 65 && /^Paced rhythm/.test(cap(a)), `${s(a)} ${a.conf.level} ${a.conf.score}% | ${cap(a)}`);
  ok("the same with block field 'paced': the same confidence", b.dec === "consult" && b.conf.score === a.conf.score && b.conf.level === a.conf.level, `${b.conf.level} ${b.conf.score}% vs ${a.conf.level} ${a.conf.score}%`);
});
kase("H63", "dbl", "no 'the two reads agreed' when they measured different leads", async (ok) => {
  const limb = ["I", "II", "III", "aVR", "aVL", "aVF"], chest = ["V1", "V2", "V3", "V4", "V5", "V6"]; const A = () => F({ L: Object.fromEntries(chest.map((k) => [k, null])) }), B = () => F({ L: Object.fromEntries(limb.map((k) => [k, null])) }), C = () => F({});
  const [r, c] = await all(() => quick(dblSc(A(), B(), A()), 60), () => quick(dblSc(C(), C(), C()), 60)); const agreed = (x) => x.conf.why.filter((w) => /agreed/.test(w)).join(" | ");
  ok("A measured only the limb leads, B only V1–V6 (all 0): the confidence panel does NOT say the two reads agreed", r.shown && !agreed(r), agreed(r));
  ok("  it says the two reads have no lead in common, and the score is not raised above a single read (75% or less)", r.conf.why.some((w) => /measured different leads \(none in common\)/.test(w)) && r.conf.why.some((w) => /could not be compared lead by lead/.test(w)) && r.conf.score <= 75, `${r.conf.level} ${r.conf.score}% | ${r.conf.why.join(" | ")}`);
  ok("control: both readers measured all 12 leads the same: 'Two independent reads agreed on every lead' and a higher score", /Two independent reads agreed on every lead/.test(agreed(c)) && c.conf.score > r.conf.score, `${c.conf.level} ${c.conf.score}% | ${agreed(c)}`);
});
kase("H73", "dbl", "one reader's 'tracing not measurable' is kept, whichever reader says it", async (ok) => {
  const A = () => F({}), B = () => F({ qa: [0, "Severe noise"] }); const sig = (r) => (/signal ([a-z-]+)/.exec(r.omni) || [])[1];
  const [x, y] = await all(() => quick(dblSc(A(), B(), A()), 60), () => quick(dblSc(B(), A(), A()), 60));
  ok("clean reader first, noisy reader second: the tracing is NOT called optimal; the answer is 'Retake ECG' and the noise is named", x.big === "Retake ECG" && sig(x) === "re-acquire" && /noise/i.test(x.all + x.hand), `${s(x)} | signal ${sig(x)} | noise named ${/noise/i.test(x.all + x.hand)}`);
  ok("noisy reader first: the same answer, the same signal rating, the same confidence", y.big === x.big && y.dec === x.dec && sig(y) === sig(x) && y.conf.score === x.conf.score, `${s(y)} | signal ${sig(y)} | ${y.conf.score}% vs ${x.conf.score}%`);
  ok("both orders record that the two readers rated the tracing differently", x.dis.some((d) => /tracing quality: one reader could not measure it safely/.test(d)) && y.dis.some((d) => /tracing quality/.test(d)), `[${x.dis}] || [${y.dis}]`);
});
kase("M24", "dbl", "the confidence panel does not say 'agreed' and 'disagreed' about the same two reads", async (ok) => {
  const [r, c] = await all(() => quick({ storage: DBL, q: { fast: [F({ L: { V4: 0.5 } }), F({ L: { V4: 1 } })] }, fast: F({ L: { V4: 1 } }) }, 60), () => quick({ storage: DBL, q: { fast: [F({ L: { V4: 0.5 } }), F({ L: { V4: 0.5 } })] }, fast: F({ L: { V4: 0.5 } }) }, 60));
  const why = r.conf.why.join(" | ");
  ok("readers give V4 +0.5 and +1 (either side of the 1 mm cut-off): the panel names the difference as one of THE TWO READS", /The two reads disagreed on V4 \(\+0\.5 mm vs \+1 mm\)/.test(why) && !/Second look disagreed/.test(why), why);
  ok("  and does not also say that the two reads agreed on every lead", !/agreed on every lead/.test(why) && /not on the same side of a cut-off/.test(why), why);
  ok("control: both readers give V4 +0.5: 'Two independent reads agreed on every lead', no disagreement line", /Two independent reads agreed on every lead/.test(c.conf.why.join(" | ")) && !/disagreed/.test(c.conf.why.join(" | ")), c.conf.why.join(" | "));
});

// ================================ the answer and its text agree ================================
const mapText = (page) => page.evaluate(() => { const m = document.querySelector("#report .leadmap"); const c = m && (m.closest(".card") || m.parentElement); return c ? c.innerText.replace(/\n+/g, " | ") : ""; });
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lead")].map((e) => { const b = e.querySelector("b"), jv = e.querySelector(".jv"), sp = e.querySelector("span"); return (b ? b.textContent : "") + "=" + (jv ? jv.textContent : sp ? sp.textContent : "").replace(/\s+/g, " ").trim(); }));
const both = (f) => ({ fast: f(), thorough: f() });

kase("H33", "agree", "photo-only leads do not cancel a pair confirmed from the printed table", async (ok) => {
  // the monitor prints "Normal ECG"; its printed STJ table gives V4, V5 +1 and both table readers confirm them
  const two = { stj: { V4: 1, V5: 1 }, found: true, read: 2, agree: 2, a: { V4: 1, V5: 1 }, b: { V4: 1, V5: 1 }, same: false, errs: [] };
  const sc = (L, stj) => { const f = () => F({ L, pm: { interp: ["Normal ECG"], stj: stj ? { V4: 1, V5: 1 } : {} } }); return stj ? { fast: f(), thorough: f(), stjLoc: LOC, stjRead: two } : both(f); };
  const [a, b, c] = await all(() => quick(sc({ V4: 1, V5: 1 }, true), 60), () => quick(sc({ V4: 1, V5: 1, II: 2, III: 2 }, true), 60), () => quick(sc({ II: 2, III: 2 }, false), 60));
  const note = (r) => r.warnings.find((w) => /while its printed STJ numbers meet the activation criteria/.test(w)) || "";
  ok("confirmed pair alone: YES, with the note that the monitor's own statement says Normal ECG", a.dec === "met" && a.ver === 2 && /in V4, V5\. Tell UMOC both/.test(note(a)), `${s(a)} verified ${a.ver} | ${note(a)}`);
  ok("the same plus II, III +2 seen on the photo only: still YES (the confirmed V4, V5 pair stands), not 'Consult: monitor says Normal ECG'", b.dec === "met" && b.ver === 2 && !/monitor's own analysis says Normal ECG/.test(b.crit), `${s(b)} verified ${b.ver}`);
  ok("  and the note names the CONFIRMED leads V4, V5 (not the photo-only II, III)", /meet the activation criteria in V4, V5\. Tell UMOC both/.test(note(b)), note(b));
  ok("control: only photo leads (II, III +2) against 'Normal ECG', nothing confirmed: Consult, check the paper", c.dec === "consult" && /Normal ECG/.test(c.crit), s(c));
});
kase("H34", "agree", "a clear extra-lead criterion stands when the standard pair is only at its cut-off", async (ok) => {
  const f = (L) => () => F({ L, fl: EROL() }, { xl: { V3R: [2, "u"], V4R: [2, "u"] } }); const g = () => F({ L: { V4: 1, V5: 1 }, fl: EROL() });
  const [a, b, c] = await all(() => quick(both(f({})), 60), () => quick(both(f({ V4: 1, V5: 1 })), 60), () => quick(both(g), 60));
  const line = (r, re) => r.checks.find((x) => re.test(x)) || "(no such line)";
  ok("early repolarisation + V3R, V4R +2: YES, criterion (iii) right ventricular MI", a.dec === "met" && /\(iii\) Right ventricular MI/.test(a.crit), s(a));
  ok("the same + V4, V5 +1 (at the cut-off): the decision is still YES on (iii), it does not drop to Consult", b.dec === "met" && /\(iii\) Right ventricular MI/.test(b.crit), s(b));
  ok("the protocol list agrees with the decision: '(iii) RV MI MET' is ticked, and (i) is shown as 'at the cut-off, not counted', not as MET", /^\[Y\] \(iii\) RV MI MET/.test(line(b, /\(iii\)/)) && /^\[\?\] \(i\) Standard STEMI at the cut-off, not counted on a doubtful tracing/.test(line(b, /^\[.\] \(i\)/)), `${line(b, /^\[.\] \(i\)/).slice(0, 110)} || ${line(b, /\(iii\)/)}`);
  ok("a warning says which leads were not counted and what the YES rests on", b.warnings.some((w) => /standard leads V4, V5 are only at their cut-off on a doubtful tracing and were not counted\. The YES rests on \(iii\) Right ventricular MI/.test(w)), short(b.warnings.join(" | "), 260));
  ok("control: the weak pair alone (V4, V5 +1 with early repolarisation, no extra leads) is still Consult", c.dec === "consult" && /cut-off/.test(c.crit), s(c));
});
kase("H45", "agree", "V4R alone: next steps say BOTH right-sided leads are needed", async (ok) => {
  const f = () => F({ L: { II: 2, III: 2 } }, { xl: { V4R: [1, "u"] } }); const a = await quick(both(f), 60); const iii = a.checks.find((c) => /\(iii\)/.test(c)) || "(no iii line)";
  ok("II, III +2 and V4R +1 alone: the standard YES stands, and the protocol list says V3R and V4R are both needed", a.dec === "met" && /\(i\) Standard STEMI/.test(a.crit) && /V4R only; V3R and V4R are both needed/.test(iii), `${s(a)} | ${iii}`);
  ok("Next ECG steps say the same: STE ≥1 mm in BOTH V3R and V4R meets criterion (iii); one alone → discuss with UMOC", /Record right-sided leads V3R–V4R/.test(a.all) && /STE ≥1 mm in BOTH V3R and V4R meets criterion \(iii\)/.test(a.all) && /In one of them only: discuss with UMOC/.test(a.all), near(a.all, /Record right-sided leads/, 230));
  ok("  and no longer 'STE ≥1 mm in V4R means right-ventricular infarct'", !/in V4R means right-ventricular infarct/.test(a.all), near(a.all, /V4R means/, 80));
});
kase("H46", "agree", "headline 'No STEMI' under a YES", async (ok) => {
  const f = (dx) => () => F({ L: { V2: 2.5, V3: 2.5 }, dx }); const hl = (page) => page.evaluate(() => window.__headline());
  const [a, b, c] = await all(() => quick(both(f("No STEMI")), 60, hl), () => quick(both(f("STEMI criteria not met")), 60, hl), () => quick(both(f("Normal ECG")), 60, hl));
  const good = (r) => r.dec === "met" && !!r.x && /ST elevation V2 \+2\.5, V3 \+2\.5/.test(r.x.text);
  ok("V2, V3 +2.5 (YES), reader's wording 'No STEMI': the headline names the ST elevation, it does not say 'No STEMI'", good(a) && !/^No STEMI/i.test(a.x.text), `${s(a)} | headline '${a.x && a.x.text}'`);
  ok("  and the reader's own wording is kept in a note next to it", /reader's own wording was .No STEMI/.test((a.x && a.x.note) || ""), a.x && a.x.note);
  ok("the same for 'STEMI criteria not met'", good(b) && !/not met/i.test(b.x.text), `headline '${b.x && b.x.text}'`);
  ok("control: 'Normal ECG' under a YES is replaced the same way", good(c), `headline '${c.x && c.x.text}'`);
});
kase("H48", "agree", "'No reading' and 'Retake ECG' are not written or logged as a Consult", async (ok) => {
  const wait = async (page) => { await page.waitForTimeout(700); return null; }; const logs = (r, v) => r.lessons.filter((b) => b.verdict === v).map((b) => b.entry || {});
  const unread = () => F({ L: nul() }), noisy = () => F({ qa: [0, "Severe noise"] });
  const usage = async () => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const e = (i, kind) => Object.assign({ id: "x" + i, date: new Date(Date.UTC(2026, 11, 30, 10, i)).toISOString(), rid: "R" + i, decision: "consult", criterion: "made-up", conf: 60, omi: [], double: false, secs: 20, missing: 0, ref: "", review: "" }, kind ? { kind } : {});
    await o.page.route("**/api/lessons**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ lessons: [], stats: { correct: 0, corrected: 0 }, log: [e(1), e(2, "no_reading"), e(3, "retake")] }) }) : route.fallback()));
    const L = await learning(o.page); await o.ctx.close(); return L.usage; };
  const [a, b, c, u] = await all(() => quick(both(unread), 50, wait), () => quick(both(noisy), 50, wait), () => quick({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({}) }, 50, wait), usage);
  ok("all 12 leads unreadable: the box says 'No reading' and the handover says 'NO READING (no decision; retake the photo)', not 'consult UMOC'", /No reading/i.test(a.big) && /Decision: NO READING \(no decision; retake the photo\)/.test(a.hand) && !/not fully met, consult UMOC/.test(a.hand), `${a.big} | ${hd(a)}`);
  ok("  the log entry the page sends is marked kind 'no_reading'", logs(a, "log").length === 1 && logs(a, "log")[0].kind === "no_reading", logs(a, "log").map((e) => [e.decision, e.kind]));
  ok("tracing not measurable, nothing found: 'Retake ECG', handover 'RETAKE ECG (tracing not measurable; no decision)', log kind 'retake'", b.big === "Retake ECG" && /Decision: RETAKE ECG \(tracing not measurable; no decision\)/.test(b.hand) && logs(b, "log").length === 1 && logs(b, "log")[0].kind === "retake", `${b.big} | ${hd(b)} | ${JSON.stringify(logs(b, "log").map((e) => [e.decision, e.kind]))}`);
  ok("control: a real Consult (first read YES, second read flat) is sent with an EMPTY kind, in the first entry and in its update", c.dec === "consult" && /not fully met, consult UMOC/.test(c.hand) && logs(c, "log").length === 1 && logs(c, "log")[0].kind === "" && logs(c, "update").length >= 1 && logs(c, "update").every((e) => e.kind === "" && e.decision === "consult"), `${s(c)} | log ${JSON.stringify(logs(c, "log").map((e) => [e.decision, e.kind]))} update ${JSON.stringify(logs(c, "update").map((e) => [e.decision, e.kind]))}`);
  ok("Learning page, usage log with one Consult, one 'no_reading' and one 'retake': 'Consult 1' and 'No reading / retake 2'", u.Readings === "3" && u.Consult === "1" && u["No reading / retake"] === "2", u);
});
kase("H49", "agree", "the handover lists the extra leads the YES rests on", async (ok) => {
  const f = () => F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }); const [r, c] = await all(() => quick(both(f), 50), () => quick(both(() => F({ L: { II: 2, III: 2 } })), 50));
  ok("V7, V8 +0.5, every standard lead 0: YES on (iii) LCx occlusion", r.dec === "met" && /\(iii\) LCx occlusion/.test(r.crit) && /YES, activate/.test(r.hand), `${s(r)} | ${hd(r)}`);
  ok("the handover text lists them: 'Extra leads: V7 +0.5, V8 +0.5'", /· Extra leads: V7 \+0\.5, V8 \+0\.5 ·/.test(r.hand), near(r.hand, /J-points/, 200));
  ok("control: a reading without extra leads has no 'Extra leads' part", c.dec === "met" && !/Extra leads/.test(c.hand), near(c.hand, /J-points/, 160));
});
kase("H52", "agree", "a Sgarbossa-positive lead is not also called 'a lone lead, not ST elevation'", async (ok) => {
  const f = () => F({ bbb: "LBBB", qrs_ms: 150, L: { V4: lead(1, "u", "+", 10) }, omi: ["Modified Sgarbossa"] }), g = () => F({ L: { V4: lead(1, "u", "+", 10) } });
  const [r, c] = await all(() => quick(both(f), 60, mapText), () => quick(both(g), 60, mapText)); const sg = r.checks.find((x) => /Sgarbossa/.test(x)) || "";
  ok("LBBB, V4 +1 with an upright QRS: modified Sgarbossa is seen (concordant STE V4 +1)", r.dec === "consult" && /SEEN by 2 reads: concordant STE V4 \+1/.test(sg), `${s(r)} | ${sg}`);
  ok("the lead map does NOT add 'At the cut-off: V4 … not called ST elevation' (the standard lone-lead rule is not used in LBBB)", !/At the cut-off: V4/.test(r.x) && !/not called ST elevation/.test(r.all) && /LBBB: the standard mm thresholds don't apply/.test(r.x), near(r.x, /At the cut-off|standard mm thresholds/, 150));
  ok("control: the same V4 +1 without LBBB: the lone-lead note is shown", c.dec === "not_met" && /At the cut-off: V4 reads exactly \+1 mm/.test(c.x) && /not called ST elevation/.test(c.x), near(c.x, /At the cut-off/, 150));
});
kase("H61", "agree", "no 'Activation stands' while the second read is still confirming", async (ok) => {
  const hold = { thorough: true }; const f = () => F({ L: { V4: 2, V5: 2 }, fl: EROL() }); const o = await h.open({ fast: f(), thorough: f(), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1500); const r = await see(o.page); hold.thorough = false; await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  const mim = (x) => x.warnings.filter((w) => /mimic STEMI/.test(w));
  ok("second read held: the box says 'Possible STEMI' and the handover 'not yet a YES'", r.big === "Possible STEMI" && /not yet a YES/.test(r.hand), `${r.big} | ${hd(r)}`);
  ok("the mimic warning says the possible STEMI is still being confirmed; nothing on screen says 'Activation stands'", mim(r).length === 1 && /still being confirmed by a second read/.test(mim(r)[0]) && !/Activation stands/.test(r.all + " " + r.warnings.join(" ")), mim(r));
  ok("control: after the second read agrees (YES): ONE mimic warning, now 'Activation stands per the criteria'", r2.dec === "met" && r2.big === "YES" && mim(r2).length === 1 && /Activation stands per the criteria/.test(mim(r2)[0]) && !/still being confirmed/.test(r2.warnings.join(" ")), `${s(r2)} | ${JSON.stringify(mim(r2))}`);
});
kase("H64", "agree", "a conflict with the monitor's statement is not blamed on the second reader", async (ok) => {
  const r = await quick({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Normal ECG"] } }) }, 60);
  const c = await quick({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({}) }, 60);
  ok("both reads measure V4, V5 +2; only the second copies the monitor's 'Normal ECG': Consult, and the reason is the monitor's statement", r.dec === "consult" && r.J.V4 === 2 && r.J.V5 === 2 && /monitor's own analysis says Normal ECG/.test(r.crit), `${s(r)} V4=${r.J.V4} V5=${r.J.V5}`);
  ok("the 'decision changed' note says the deeper read measured the SAME and the monitor's printed statement disagrees", /Fast read said YES; the deeper read measured the same, but the monitor's own printed statement disagrees/.test(r.all) && !/deeper read did not see ST elevation/.test(r.all), near(r.all, /Fast read said YES/, 200));
  ok("control: a second read that really is flat: Consult 'reads disagree', and the note says the deeper read did not see ST elevation", c.dec === "consult" && /Reads disagree/.test(c.crit) && /deeper read did not see ST elevation/.test(c.all), `${s(c)} | ${near(c.all, /Fast read said YES/, 120)}`);
});
kase("H65", "agree", "next steps do not invent ST depression for a pattern that was only named", async (ok) => {
  const f = () => F({ omi: ["Posterior OMI"] }), g = () => F({ L: { V1: -1, V2: -1 } });
  const [r, c, n0] = await all(() => quick(both(f), 60), () => quick(both(g), 60), () => quick({ fast: F({}) }, 60));
  ok("all leads 0, the reader only NAMES 'Posterior OMI': NO, and the next step says a posterior pattern was suggested and that no ST depression was measured in V1–V3", r.dec === "not_met" && r.J.V1 === 0 && r.J.V2 === 0 && r.J.V3 === 0 && /Record posterior leads V7–V9: a posterior pattern was suggested \(no ST depression was measured in V1–V3\)/.test(r.all), `${s(r)} | ${near(r.all, /Record posterior leads/, 170)}`);
  ok("  it does not say 'Record posterior leads V7–V9: ST depression in V1–V3.'", !/Record posterior leads V7–V9: ST depression in/.test(r.all), near(r.all, /Record posterior leads/, 90));
  ok("control: V1, V2 −1 really measured: the step names those leads ('ST depression in V1, V2')", /Record posterior leads V7–V9: ST depression in V1, V2\./.test(c.all), near(c.all, /Record posterior leads/, 120));
  ok("control: nothing named, nothing measured: no posterior-leads step at all", !/Record posterior leads/.test(n0.all), near(n0.all, /Record posterior leads/, 60));
});
kase("H66", "agree", "the lead summary does not say 'No lead meets threshold' under a YES", async (ok) => {
  const [r, c] = await all(() => quick({ fast: F({ L: { V4: 1, V5: 1 } }), thorough: F({ L: { V4: 2, V5: 2 } }) }, 60, mapText), () => quick(both(() => F({ L: { V4: 2, V5: 2 } })), 60, mapText));
  ok("fast read V4, V5 +1, thorough read +2: YES (V4, V5 +2), and the tiles ask to check both leads because the reads differ", r.dec === "met" && r.J.V4 === 2 && r.J.V5 === 2 && /2 to check on the paper/.test(r.x), `${s(r)} | ${near(r.x, /Lead-by-lead read/, 130)}`);
  ok("the summary counts them: '2 leads reach their cut-off (the reads differ: check them on the paper)', not 'No lead meets threshold'", /2 leads reach their cut-off \(the reads differ: check them on the paper\)/.test(r.x) && !/No lead meets threshold/.test(r.x), near(r.x, /Lead-by-lead read/, 170));
  ok("control: both reads +2: '2 leads meet threshold'", c.dec === "met" && /2 leads meet threshold/.test(c.x), near(c.x, /Lead-by-lead read/, 100));
});

// ================================ patterns, blocks, pacing ================================
const omiTags = (page) => page.evaluate(() => [...document.querySelectorAll("#report .omi-hit")].map((x) => (x.querySelector(".omi-tag") || {}).textContent + " " + (x.querySelector("b") || {}).textContent));

kase("H36", "pattern", "a printed axis with a real minus sign (−110) is minus 110", async (ok) => {
  const f = (ax) => () => F({ L: { aVR: lead(0.5, "i", "-"), aVL: lead(1, "i"), II: -0.5, V4: -0.5 }, omi: ["Northern OMI"], pm: { axes: ax } }); const ax = (page) => page.evaluate(() => window.__last()._axisNote || "");
  const [a, b, c] = await all(() => quick(both(f("10/60/\u2212110")), 60, ax), () => quick(both(f("10/60/-110")), 60, ax), () => quick(both(f("10/60/110")), 60, ax));
  const nor = (r) => pats(r, /Northern/).split(" [")[0];
  ok("T axis printed '−110' with the typographic minus sign: read as minus 110 (the T-wave note says -110°)", /T axis \(-110°\)/.test(a.x), a.x || "(no axis note)");
  ok("the same answer and the same pattern status as with the keyboard hyphen '-110'", a.dec === b.dec && a.crit === b.crit && nor(a) === nor(b) && a.x === b.x, `−110: ${s(a)}; ${nor(a)} || -110: ${s(b)}; ${nor(b)}`);
  ok("control: a printed +110 gives the other result (Northern OMI confirmed, Consult), so the sign really decides here", c.dec === "consult" && /^CONFIRMED Northern OMI/.test(nor(c)) && c.dec !== a.dec, `${s(c)}; ${nor(c)}`);
});
kase("H37", "pattern", "an S wave, J wave or QRS direction that was not reported stays unknown", async (ok) => {
  const v2 = (sw, jw) => () => F({ L: { V2: [1, "u", "i", "n", sw, jw, "+", 8] } }); const sg = (pol) => () => F({ bbb: "LBBB", qrs_ms: 150, L: { V5: [1, "u", "i", "n", 1, 0, pol, 8] }, omi: ["Modified Sgarbossa"] });
  const raw = (page) => page.evaluate(() => { const L = window.__last().leads; return { s: L.V2.s_wave, j: L.V2.j_wave, pol: L.V5.qrs }; });
  const [a, a1, b, b1] = await all(() => quick({ fast: v2(null, null)() }, 60, raw), () => quick({ fast: v2(0, 0)() }, 60, raw), () => quick(both(sg(null)), 60, raw), () => quick(both(sg("+")), 60, raw));
  const sx = (r) => r.checks.find((c) => /Sgarbossa/.test(c)) || "(no Sgarbossa line)";
  ok("V2 +1 with S wave and J wave NOT reported: they stay unknown, and 'Terminal QRS distortion' (no S, no J) is not found", a.x.s === null && a.x.j === null && pats(a, /Terminal/) === "(not listed)" && a.dec === "not_met", `${s(a)} | ${JSON.stringify(a.x)} | ${pats(a, /Terminal/)}`);
  ok("control: S wave and J wave reported as ABSENT: Terminal QRS distortion is found", a1.x.s === false && a1.x.j === false && /^CONFIRMED Terminal QRS distortion/.test(pats(a1, /Terminal/)), `${s(a1)} | ${pats(a1, /Terminal/)}`);
  ok("LBBB, V5 +1, QRS direction NOT reported: the direction stays unknown and no 'concordant' ST elevation is claimed", b.x.pol === "" && !/concordant STE/.test(sx(b)) && !/SEEN/.test(sx(b)), `${s(b)} | pol '${b.x.pol}' | ${sx(b)}`);
  ok("control: direction reported as upright: concordant STE V5 +1 is seen by 2 reads", b1.x.pol === "positive" && /SEEN by 2 reads: concordant STE V5 \+1 \(upright QRS\)/.test(sx(b1)), sx(b1));
});
kase("H38", "pattern", "a bifascicular block is not 'confirmed new' when the monitor prints 'unchanged'", async (ok) => {
  const f = (i) => () => F({ bbb: "bifascicular", qrs_ms: 150, pm: { interp: i } });
  const [a, c] = await all(() => quick(both(f(["Bifascicular block unchanged from prior ECG"])), 60, omiTags), () => quick(both(f([])), 60, omiTags));
  const line = a.checks.find((x) => /Bifascicular block is present/.test(x)) || "";
  ok("monitor prints 'Bifascicular block unchanged from prior ECG': 'New-onset bifascicular block' is NOT in the pattern list", pats(a, /bifascicular/i) === "(not listed)" && !a.x.some((t) => /New-onset/.test(t)) && !/CONFIRMED\s*New-onset/.test(a.all), `${pats(a, /bifascicular/i)} | on screen [${a.x}]`);
  ok("the protocol list says the block is present but not counted as new, and the answer stays Consult (RBBB)", /unchanged from an earlier ECG: not counted as NEW-onset/.test(line) && a.dec === "consult" && /RBBB/.test(a.crit), `${s(a)} | ${line}`);
  ok("without a comparison the block stays unconfirmed in the decision, report and handover", c.x.some((t) => /NOT CONFIRMED\s+Bifascicular block — onset unknown/.test(t)) && /^unconfirmed Bifascicular block .*One ECG cannot show whether this block is new/.test(pats(c, /bifascicular/i)) && !/new-onset bifascicular|OMI pattern confirmed/i.test(c.all + c.hand) && c.dec === "consult", `[${c.x}] | ${pats(c, /bifascicular/i)}`);
});
kase("H39", "pattern", "Wellens A needs two biphasic T waves and an ST segment at the baseline", async (ok) => {
  // Owner decision pending (protocol): half a millimetre is one step of a photo reading, so ST −0.5 still counts as "at the baseline"
  // (a Wellens picture must not become a plain NO over half a millimetre). ST −1 or lower is depression: no Wellens.
  const f = (t2, t3, j) => () => F({ L: { V2: lead(j, t2), V3: lead(j, t3) } });
  const [a, b, c, d, e] = await all(() => quick(both(f("i", "b", 0)), 60), () => quick(both(f("b", "b", -0.5)), 60), () => quick(both(f("b", "b", 0)), 60), () => quick(both(f("i", "i", 0)), 60), () => quick(both(f("b", "b", -1)), 60));
  const w = (r) => pats(r, /Wellens/);
  ok("V2 inverted, V3 biphasic, ST 0: not called 'Wellens pattern A' (only one biphasic T); it is named 'A and B mixed' and stays Consult", /^CONFIRMED Wellens pattern \(A and B mixed\)/.test(w(a)) && !/Wellens pattern A\b/.test(w(a)) && a.dec === "consult", `${s(a)} | ${w(a)}`);
  ok("V2, V3 both biphasic, ST −0.5 (one photo step): still Consult, and the finding shows the ST values it was made from (never a plain NO)", b.dec === "consult" && /^CONFIRMED Wellens pattern A \[/.test(w(b)) && /V2 -0\.5, V3 -0\.5 mm/.test(w(b)), `${s(b)} | ${w(b)}`);
  ok("V2, V3 both biphasic with ST −1 (ST depression): no Wellens pattern is confirmed", !/CONFIRMED Wellens/.test(w(e)), `${s(e)} | ${w(e)}`);
  ok("control: V2, V3 both biphasic, ST 0: CONFIRMED Wellens pattern A, Consult", /^CONFIRMED Wellens pattern A \[/.test(w(c)) && c.dec === "consult", `${s(c)} | ${w(c)}`);
  ok("control: V2, V3 both inverted, ST 0: CONFIRMED Wellens pattern B, Consult", /^CONFIRMED Wellens pattern B \[/.test(w(d)) && d.dec === "consult", `${s(d)} | ${w(d)}`);
});
kase("H40", "pattern", "De Winter: the text shows the measured values, not a fixed '1–3 mm … tall T'", async (ok) => {
  const f = () => F({ L: { V5: lead(-3.5, "u", "+", 8, "u"), V6: lead(-3.5, "u", "+", 8, "u") } }), g = () => F({ L: { V3: lead(-2, "h", "+", 8, "u"), V4: lead(-2, "h", "+", 8, "u") } });
  const [a, c] = await all(() => quick(both(f), 60), () => quick(both(g), 60)); const w = (r) => pats(r, /De Winter/);
  // (Whether −3.5 mm with an ordinary upright T should count as De Winter at all is a question for the protocol owner: the
  //  detector still takes it, and the reference text under the finding still says "1–3 mm, tall T". This case only checks
  //  that the finding's OWN text no longer describes something that was not measured.)
  ok("V5, V6 −3.5 mm upsloping with an ordinary upright T: the finding's own text does not describe it as '1–3 mm' ST depression or as a 'tall' T", !/1–3 mm/.test(w(a)) && !/tall/i.test(w(a)) && !/upsloping 1–3 mm ST depression with tall T in V5, V6/.test(a.all), `${s(a)} | ${w(a)}`);
  ok("  where De Winter is listed, its text gives the measured values and the T wave that was read (V5 -3.5, V6 -3.5 mm with upright T)", w(a) === "(not listed)" || /upsloping ST depression V5 -3\.5, V6 -3\.5 mm with upright T/.test(w(a)), w(a));
  ok("control: V3, V4 −2 mm upsloping with hyperacute T: CONFIRMED, 'V3 -2, V4 -2 mm with tall (hyperacute) T'", /^CONFIRMED De Winter T wave \[upsloping ST depression V3 -2, V4 -2 mm with tall \(hyperacute\) T/.test(w(c)) && c.dec === "consult", `${s(c)} | ${w(c)}`);
});
kase("H47", "pattern", "'Atrial paced rhythm' on the printout does not make a narrow QRS 'wide paced'", async (ok) => {
  const f = (i) => () => F({ rc: "paced", qrs_ms: 90, L: { V4: 2, V5: 2 }, pm: { interp: i } }); const wd = (page) => page.evaluate(() => ({ wide: window.__last().stemi.wide, note: window.__last()._monNote || "" }));
  const [a, b, c] = await all(() => quick(both(f(["Atrial paced rhythm"])), 60, wd), () => quick(both(f([])), 60, wd), () => quick(both(f(["Ventricular paced rhythm"])), 60, wd));
  ok("QRS 90 ms, V4, V5 +2, monitor prints 'Atrial paced rhythm': not treated as wide paced; the same answer as without the printed line (YES, standard criteria)", a.x.wide === false && b.x.wide === false && a.dec === b.dec && a.crit === b.crit && a.dec === "met", `with: ${s(a)} wide=${a.x.wide} || without: ${s(b)} wide=${b.x.wide}`);
  ok("  and no note claims that the monitor printed a paced rhythm 'which the photo read did not report'", a.x.note === "" && !/photo read did not report/.test(a.all + a.warnings.join(" ")), a.x.note);
  ok("control: 'Ventricular paced rhythm' printed: the monitor's statement counts (wide paced, Consult under (v))", c.x.wide === true && c.dec === "consult" && /\(v\) LBBB \/ paced/.test(c.crit), `${s(c)} wide=${c.x.wide}`);
});
kase("H55", "pattern", "bifascicular block and RBBB are treated the same next to pacing spikes", async (ok) => {
  const f = (bbb) => () => F({ bbb, qrs_ms: 150, fl: SPIKE(), L: { V4: 2, V5: 2 } });
  const [a, b] = await all(() => quick(both(f("bifascicular")), 60), () => quick(both(f("RBBB")), 60)); const ck = (r) => r.checks.filter((c) => /\((v|vi)\)/.test(c));
  // (Which answer is right for pacing spikes with a right bundle branch block is a question for the protocol owner. The finding
  //  is that ONE label was counted as RBBB in one check and as not-RBBB in the other.)
  ok("spikes, QRS 150, V4, V5 +2: block 'bifascicular' (= RBBB + LAFB) and block 'RBBB' get the same answer and the same criterion", a.dec === b.dec && a.crit === b.crit && a.big === b.big, `bifascicular: ${s(a)} || RBBB: ${s(b)}`);
  ok("  and the same (v) / (vi) lines in the protocol list: bifascicular is not handled as 'paced' AND as 'RBBB' at once", JSON.stringify(ck(a)) === JSON.stringify(ck(b)) && !(ck(a).some((c) => /\(v\) LBBB \/ paced/.test(c) && !/^\[N\]/.test(c)) && ck(a).some((c) => /\(vi\) RBBB/.test(c) && !/^\[N\]/.test(c))), `${JSON.stringify(ck(a))} || ${JSON.stringify(ck(b))}`);
});

// ================================ rhythm alerts ================================
const rhythm = (page) => page.evaluate(() => { const d = window.__last() || {}, r = d._rhythm || {}; return { level: r.level, title: r.title || "", flags: (r.flags || []).map((x) => x.lv + ": " + x.t), cards: [...document.querySelectorAll("#report .rhythm")].map((e) => e.className + ": " + e.textContent), alerts: [...document.querySelectorAll("#report .alert h3")].map((e) => e.textContent) }; });

kase("H41", "rhythm", "VT with a long QTc: one message about amiodarone, not 'give it' and 'avoid it'", async (ok) => {
  const f = (q) => () => F({ rc: "vt_mono", rate: 180, qrs_ms: 150, fl: FL({ 0: q }) }, { pa: ["180", "regular", "absent", "", "150", "295/" + (q || 400), "normal"] });
  const [a, c] = await all(() => quick(both(f(510)), 60, rhythm), () => quick(both(f(null)), 60, rhythm)); const card = (r) => r.x.cards.join(" ");
  ok("monomorphic VT 180/min with QTc 510: the 'pulse + stable' line does NOT say to give amiodarone 150 mg; it says the QTc is long and to call UMOC before giving it", /critical/.test(card(a)) && !/amiodarone 150 mg/i.test(a.all) && /Pulse \+ stable: the QTc is long \(~510 ms\) and amiodarone prolongs the QT: 12-lead and call UMOC before giving it/.test(card(a)), near(card(a), /Pulse \+ stable/, 150));
  ok("the long-QTc line does not list amiodarone among the drugs to avoid as if it were a second, opposite order; it refers to UMOC for it", /Prolonged QTc \(~510 ms\)/.test(a.all) && !/Avoid QT-prolonging drugs \(e\.g\. [^)]*amiodarone/.test(a.all) && /amiodarone also prolongs the QT, so follow UMOC for it/.test(a.all), near(a.all, /Prolonged QTc/, 190));
  ok("control: the same VT without a long QTc: 'Pulse + stable: amiodarone 150 mg IV over 10 min', no QTc warning", /Pulse \+ stable: amiodarone 150 mg IV over 10 min/.test(card(c)) && !/Prolonged QTc/.test(c.all), near(card(c), /Pulse \+ stable/, 90));
});
kase("H42", "rhythm", "no 'No critical EMS alert' card under a critical rhythm alert", async (ok) => {
  const f = () => F({ rc: "vt_mono", rate: 180, qrs_ms: 150 }, { pa: ["180", "regular", "absent", "", "150", "295/400", "normal"] });
  const [a, c] = await all(() => quick(both(f), 60, rhythm), () => quick({ fast: F({}) }, 60, rhythm));
  ok("VT 180/min (the reader's own alert level is 'none'): the red rhythm alert is shown", a.x.level === "critical" && a.x.cards.some((t) => /^rhythm critical: Rhythm alert\s*Monomorphic ventricular tachycardia/.test(t)), a.x.cards.map((t) => t.slice(0, 80)));
  ok("the alert card below does not say 'No critical EMS alert'; it points to the rhythm alert", !a.x.alerts.some((t) => /No critical EMS alert/.test(t)) && !/No critical EMS alert/.test(a.all) && a.x.alerts.some((t) => /See the rhythm alert at the top/.test(t)), a.x.alerts);
  ok("control: sinus rhythm, nothing critical: 'No critical EMS alert' is shown", c.x.level !== "critical" && c.x.alerts.some((t) => /No critical EMS alert/.test(t)), c.x.alerts);
});
kase("H43", "rhythm", "failure to capture is critical also when the rhythm was not named", async (ok) => {
  const f = (rc) => () => F({ rc, bbb: "paced", qrs_ms: 150, fl: FL({ 6: 1, 7: 1 }) });
  const [a, b] = await all(() => quick(both(f("undetermined")), 60, rhythm), () => quick(both(f("paced")), 60, rhythm));
  ok("spikes + failure to capture flagged, rhythm 'undetermined': the rhythm card is the red critical one", a.x.level === "critical" && a.x.cards.some((t) => /^rhythm critical/.test(t)), { level: a.x.level, cards: a.x.cards.map((t) => t.slice(0, 70)) });
  ok("  and it says FAILURE TO CAPTURE with what to do (check the monitor, transcutaneous pacing, UMOC)", a.x.flags.some((t) => /^critical: FAILURE TO CAPTURE flagged/.test(t)) && a.x.cards.some((t) => /FAILURE TO CAPTURE flagged[^.]*: check the monitor now.*transcutaneous pacing.*UMOC/.test(t)), a.x.flags);
  ok("control: rhythm 'paced' with the same flags: critical 'Paced rhythm with FAILURE TO CAPTURE'", b.x.level === "critical" && b.x.cards.some((t) => /^rhythm critical: Rhythm alert\s*Paced rhythm with FAILURE TO CAPTURE/.test(t)), b.x.cards.map((t) => t.slice(0, 90)));
});
kase("H44", "rhythm", "atrial fibrillation without a rate is not called 'rate controlled'", async (ok) => {
  const f = (hr) => () => F({ rc: "afib", pm: { hr } }, { rate: null, pa: [hr, "irregular", "absent", "", "90", "400/420", "normal"] });
  const ctl = () => F({ rc: "afib", rate: 80, pm: { hr: "80" } }, { pa: ["80", "irregular", "absent", "", "90", "400/420", "normal"] });
  const rc = async (page) => { const r = await rhythm(page); await calc(page); r.qtcRate = (await card(page, "QTc")).inp[1]; return r; };
  const [a, b, c] = await all(() => quick(both(f("160")), 60, rc), () => quick(both(f("")), 60, rc), () => quick(both(ctl), 60, rc)); const cd = (r) => r.x.cards.join(" ");
  ok("AF, the reader's rate field empty, 160 printed by the monitor: the card says 'Atrial fibrillation at ~160/min' with the fast-rate steps, not 'Rate controlled'", /caution/.test(cd(a)) && /Atrial fibrillation at ~160\/min/.test(cd(a)) && /rate control/i.test(cd(a)) && !/Rate controlled/.test(a.all), short(cd(a), 200));
  ok("  the same 160 is what the calculators get (one rate everywhere)", a.x.qtcRate === "160", a.x.qtcRate);
  ok("AF with NO rate anywhere: 'The rate was not read from the photo: count it on the monitor', not 'Rate controlled'; no rate in the calculators", /The rate was not read from the photo: count it on the monitor/.test(cd(b)) && !/Rate controlled/.test(b.all) && b.x.qtcRate === "", `${short(cd(b), 170)} | calculator rate '${b.x.qtcRate}'`);
  ok("control: AF with a read rate of 80: 'Rate controlled'", /Atrial fibrillation at ~80\/min/.test(cd(c)) && /Rate controlled: monitor, 12-lead/.test(cd(c)), short(cd(c), 150));
});
kase("H58", "rhythm", "a printed QTc of 501 gives the long-QTc alert on the result too", async (ok) => {
  const f = (qt, q, flag) => () => F({ rate: 94, fl: FL({ 0: flag }), pm: { hr: "94", qtc: qt + "/" + q } }, { pa: PA({ 0: "94", 5: qt + "/" + q }) });
  const qc = async (page) => { await calc(page); return (await card(page, "QTc")).res; };
  const [a, b, c] = await all(() => quick({ fast: f(400, 501, null)() }, 60, qc), () => quick({ fast: f(400, 501, 501)() }, 60, qc), () => quick({ fast: f(352, 440, null)() }, 60, qc));
  ok("monitor prints QT/QTc 400/501, the reader's QTc flag is empty: the result shows 'Prolonged QTc (~501 ms, printed by the monitor)'", /Prolonged QTc \(~501 ms, printed by the monitor\)/.test(a.all), near(a.all, /Prolonged QTc/, 120));
  ok("  in line with the QTc calculator (501 ms, ≥ 500 ms warning)", /501 ms \(Bazett\)/.test(a.x) && /≥ 500 ms/.test(a.x), short(a.x, 100));
  ok("the reader's own flag 501: the alert is shown as before (without 'printed by the monitor')", /Prolonged QTc \(~501 ms\)/.test(b.all), near(b.all, /Prolonged QTc/, 80));
  ok("control: printed 352/440 at the same rate: no long-QTc alert on the result, none in the calculator", !/Prolonged QTc/.test(c.all) && !/≥ 500 ms/.test(c.x) && /QTc 4\d\d ms/.test(c.x), short(c.x, 90));
});

// ================================ calculators ================================
kase("H50", "calc", "Smith: the V4 height does not depend on the paper gain (already fixed before v7.10)", async (ok) => {
  // the same voltage at two gains: gain 10, V4 R wave 6 boxes, ST 0.5 box; gain 20, 12 boxes, ST 1 box
  const one = async (g, j, q) => { const o = await run({ storage: G(g), fast: F({ L: { V2: j, V3: j, V4: lead(j, "u", "+", q) }, pm: { qtc: "360/410" } }, { cal: g, pa: PA({ 5: "360/410" }) }) }, 60); const r = await see(o.page); await calc(o.page); const t = "Subtle anterior"; const before = await card(o.page, t); await type(o.page, t, [null, "15", null, "1.5"]); const after = await card(o.page, t); await o.ctx.close(); return { v4: before.inp[2], qtc: before.inp[0], res: short(after.res, 40), J: r.J.V4 }; };
  const [a, b] = await all(() => one(10, 0.5, 6), () => one(20, 1, 12));
  ok("gain 10 (V4 R wave 6 boxes) and gain 20 (12 boxes) are the same voltage: the V4 field is filled with the same number (6 mm at 10 mm/mV)", a.v4 === "6" && b.v4 === "6" && a.J === 0.5 && b.J === 0.5 && a.qtc === "410" && b.qtc === "410", `'${a.v4}' / '${b.v4}' | V4 J ${a.J} / ${b.J}`);
  ok("with V2 15 and ST60 1.5 typed in, both give the same Smith result", /Formula 19\.04/.test(a.res) && a.res === b.res, `${a.res} || ${b.res}`);
});
kase("H56", "calc", "reader's rate and the monitor's printed rate differ: no rate is filled into the calculators", async (ok) => {
  const f = (hr) => F({ rate: 60, fl: FL({ 0: 566 }), pm: { hr, qtc: "400/566" } }, { pa: PA({ 0: "60", 5: "400/566" }) });
  const clash = async () => { const o = await run({ fast: f("120") }, 60); const r = await see(o.page); await calc(o.page);
    const q1 = await card(o.page, "QTc"); const w = "Wells"; await pickQ(o.page, w, 0, 1); for (const i of [1, 3, 4, 5, 6]) await pickQ(o.page, w, i, 0); const w1 = await card(o.page, w); const note = await calcNote(o.page);
    await type(o.page, "QTc", [null, "120"]); const q2 = await card(o.page, "QTc"); await pickQ(o.page, w, 2, 1); const w2 = await card(o.page, w); await o.ctx.close(); return { r, q1, w1, note, q2, w2 }; };
  const same = async () => { const o = await run({ fast: f("62") }, 60); await calc(o.page); const q = await card(o.page, "QTc"); const note = await calcNote(o.page); await o.ctx.close(); return { q, note }; };
  const [x, c] = await all(clash, same);
  ok("reader counted 60/min, monitor printed 120/min, printed QT/QTc 400/566: the QTc card gets the QT (400) but NO heart rate", x.q1.inp[0] === "400" && x.q1.inp[1] === "", x.q1.inp);
  ok("  so it does not work out 'QTc 400 ms … within normal limits' next to a printed 566", !/Within normal limits/.test(x.q1.res) && !/QTc 400 ms/.test(x.q1.res), short(x.q1.res, 120));
  ok("  the note on the page says why: 'The heart rate was NOT filled in: the reader counted 60/min but the monitor printed 120/min'", /heart rate was NOT filled in: the reader counted 60\/min but the monitor printed 120\/min/.test(x.note), x.note);
  ok("Wells: the 'heart rate over 100' item is left for the crew (no automatic No), so there is no score yet", x.w1.sel[2] === "-" && !/Wells \d/.test(x.w1.res), `rate answer '${x.w1.sel[2]}' | ${short(x.w1.res, 60)}`);
  ok("the result page still warns about the long QTc (566 ms)", /Prolonged QTc \(~566 ms\)/.test(x.r.all), near(x.r.all, /Prolonged QTc/, 60));
  ok("the report's control: rate 120 typed in: QTc 566 ms (Bazett) with the ≥ 500 ms warning, and Wells with the rate item Yes = 4.5, PE likely", /566 ms \(Bazett\)/.test(x.q2.res) && /≥ 500 ms/.test(x.q2.res) && /Wells 4\.5 · PE likely/.test(x.w2.res), `${short(x.q2.res, 90)} | ${short(x.w2.res, 40)}`);
  ok("control: reader 60/min, monitor 62/min (they agree): the rate IS filled in and there is no such note", c.q.inp[1] === "60" && !/NOT filled in/.test(c.note), `${c.q.inp} | ${c.note}`);
});
kase("H57", "calc", "HEART: LAFB is a conduction block (+1), not a normal ECG", async (ok) => {
  const heart = async (bbb, qrs) => { const o = await run({ fast: F({ bbb, qrs_ms: qrs }, { pa: PA({ 4: String(qrs), 5: "" }) }) }, 50); const r = await see(o.page); await calc(o.page); const t = "HEART";
    const auto = (await card(o.page, t)).sel[1]; await pickQ(o.page, t, 0, 1); await pickQ(o.page, t, 3, 1); await pickQ(o.page, t, 4, 1); const a = await card(o.page, t); await o.ctx.close(); return { r, auto, res: a.res }; };
  const [a, c, n0] = await all(() => heart("LAFB", 100), () => heart("RBBB", 130), () => heart("none", 90));
  ok("LAFB, otherwise flat (NO): the HEART 'ECG' item is filled in as the +1 answer (non-specific: block), not 'Normal'", a.r.dec === "not_met" && !/^Normal/.test(a.auto) && /Non-specific/.test(a.auto), a.auto);
  ok("  with history +1, risk factors +1, troponin normal: HEART 4, moderate risk (not 3, low)", /HEART 4 \/ 10 · moderate risk/.test(a.res), short(a.res, 50));
  ok("control: RBBB is filled in the same way", /Non-specific/.test(c.auto) && /HEART 4 \/ 10/.test(c.res), `${c.auto} | ${short(c.res, 40)}`);
  ok("control: no block, normal ECG: 'Normal', HEART 3, low risk", /^Normal/.test(n0.auto) && /HEART 3 \/ 10 · low risk/.test(n0.res), `${n0.auto} | ${short(n0.res, 40)}`);
});
kase("M13", "calc", "a paced rhythm is called paced, not LBBB", async (ok) => {
  const f = (rc, bbb) => () => F({ rc, bbb, qrs_ms: 150, omi: ["Modified Sgarbossa"], L: { V1: lead(3, "u", "-", 10) } });
  const rd = async (page) => { const map = await mapText(page); await calc(page); const c = await card(page, "Modified Sgarbossa"); return { map, res: c.res }; };
  const [r, c] = await all(() => quick(both(f("paced", "none")), 50, rd), () => quick(both(f("sinus", "LBBB")), 50, rd));
  ok("paced rhythm, QRS 150, block field 'none', V1 +3 with a 10 mm deep QRS: the calculator is positive and says 'despite the paced rhythm', not 'despite the LBBB'", r.dec === "consult" && /POSITIVE · modified Sgarbossa/.test(r.x.res) && /despite the paced rhythm/.test(r.x.res) && !/LBBB/.test(r.x.res.replace(/LBBB or a ventricular paced/, "")), short(r.x.res, 170));
  ok("the note under the lead map says 'Paced rhythm: the standard mm thresholds don't apply', not 'LBBB: …'", /Paced rhythm: the standard mm thresholds don't apply/.test(r.x.map) && !/LBBB: the standard mm thresholds/.test(r.x.map), near(r.x.map, /the standard mm thresholds/, 80));
  ok("control: a real LBBB: 'despite the LBBB' and 'LBBB: the standard mm thresholds don't apply'", /despite the LBBB/.test(c.x.res) && /LBBB: the standard mm thresholds don't apply/.test(c.x.map), `${short(c.x.res, 120)} | ${near(c.x.map, /the standard mm thresholds/, 60)}`);
});

// ================================ wording on the result ================================
kase("M14", "text", "one count of readable leads everywhere", async (ok) => {
  const f = () => F({ L: nul({ I: 0, II: 0, aVR: 0 }) });
  const r = await quick(both(f), 60, tiles); const num = r.x.filter((x) => /=[+−-]?\d/.test(x)); const w = r.warnings.find((x) => /could be read/.test(x)) || "", om = near(r.omni, /could be read/, 60);
  ok("only I, II and aVR are readable (all 0): 'No reading', and three tiles show a number", /No reading/.test(r.big) && num.length === 3 && ["I", "II", "aVR"].every((k) => num.some((t) => t.startsWith(k + "="))), `${r.big} | ${num.join(" ")}`);
  ok("the warning says 'Only 3 of 12 leads (I, II, aVR) could be read'", /^Only 3 of 12 leads \(I, II, aVR\) could be read from this photo/.test(w), w);
  ok("the protocol list says 'Only 3 leads could be read (I, II, aVR)'", /Only 3 leads could be read \(I, II, aVR\), so the criteria could not be checked/.test(r.checks[0] || ""), r.checks[0]);
  ok("the triage line says 'Only 3 of 12 leads could be read', not 'No lead could be read'", /Only 3 of 12 leads could be read\./.test(r.omni) && !/No lead could be read/.test(r.omni), om);
});
kase("M15", "text", "two neighbouring leads at the cut-off are not called 'a lone lead'", async (ok) => {
  const f = () => F({ L: { V4: 1, V5: 1 }, fl: EROL() });
  const pair = async () => { const o = await h.open(Object.assign({ fast: f(), thorough: f(), hold: { thorough: true } }, PHONE)); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi; }, null, { timeout: 40000 }); await o.page.waitForTimeout(2500);
    const r = await see(o.page); r.ev = await o.page.evaluate(() => ((window.__last() || {}).evidence || []).map((e) => e.claim + " [" + e.criterion + "]")); await o.ctx.close(); return r; };
  const ev = (page) => page.evaluate(() => ((window.__last() || {}).evidence || []).map((e) => e.claim + " [" + e.criterion + "]"));
  const [r, c] = await all(pair, () => quick({ fast: F({ L: { V4: 1 } }) }, 60, ev)); const line = r.ev.find((x) => /Exactly at the cut-off/.test(x)) || "";
  ok("V4 and V5 both +1 with early repolarisation (Consult): 'Why this reading' says 'Exactly at the cut-off in neighbouring leads: V4 +1 mm, V5 +1 mm'", r.dec === "consult" && /^Exactly at the cut-off in neighbouring leads: V4 \+1 mm, V5 \+1 mm \[neighbouring leads, but with no margin on a doubtful tracing/.test(line) && /Exactly at the cut-off in neighbouring leads: V4 \+1 mm, V5 \+1 mm/.test(r.all), `${s(r)} | ${line}`);
  ok("  'Why this reading' does not call them 'a lone lead' and does not say 'no neighbouring lead elevated'", !r.ev.some((x) => /lone lead|no neighbouring lead elevated/.test(x)) && !/cut-off in a lone lead/.test(r.all) && !/no neighbouring lead elevated/.test(r.all), near(r.all, /cut-off in a lone lead|no neighbouring lead elevated/, 110));
  // The colour key under the lead map belongs to the same finding: V4 and V5 are the two amber tiles it explains. (The first
  // v7.11 work changed only the 'Why this reading' text; the key still read "Exactly at the cut-off, lone lead".)
  ok("  the colour key under the lead map does not explain the two amber tiles (V4, V5) as 'lone lead' either", !/lone lead/.test(r.all), near(r.all, /lone lead/, 70));
  ok("control: V4 +1 alone really is a lone lead and is called so", c.x.some((x) => /^Exactly at the cut-off in a lone lead: V4 \+1 mm \[no neighbouring lead elevated/.test(x)), c.x);
});
kase("M19", "text", "the Sgarbossa count includes concordant ST depression", async (ok) => {
  const f = (L) => () => F({ bbb: "LBBB", qrs_ms: 150, omi: ["Modified Sgarbossa"], L });
  const [r, c] = await all(() => quick(both(f({ V1: lead(-1, "u", "-", 10), V5: lead(2, "u", "+", 10) })), 60, mapText), () => quick(both(f({ V5: lead(2, "u", "+", 10) })), 60, mapText)); const sg = pats(r, /Sgarbossa/);
  ok("LBBB with concordant STE in V5 (+2) and concordant ST depression in V1 (−1): both are in the confirmed finding", /^CONFIRMED/.test(sg) && /concordant STE V5 \+2/.test(sg) && /concordant STD V1 -1/.test(sg), sg);
  ok("the lead map summary counts both: '2 leads Sgarbossa-positive'", /\b2 leads Sgarbossa-positive/.test(r.x) && !/\b1 lead Sgarbossa-positive/.test(r.x), near(r.x, /Sgarbossa-positive/, 40));
  ok("control: only V5: '1 lead Sgarbossa-positive'", /\b1 lead Sgarbossa-positive/.test(c.x), near(c.x, /Sgarbossa-positive/, 40));
});
kase("M20", "text", "LCx and right ventricular MI are both named when both are met", async (ok) => {
  const f = (xl) => () => F({}, { xl }); const post = { V7: [1.5, "u"], V8: [1.5, "u"] }, rv = { V3R: [2, "u"], V4R: [2, "u"] };
  const [a, b, c] = await all(() => quick(both(f(Object.assign({}, post, rv))), 60), () => quick(both(f(rv)), 60), () => quick(both(f(post)), 60)); const ck = (r) => r.checks.filter((x) => /\(iii\)/.test(x)).join(" ; ");
  ok("V7, V8 +1.5 AND V3R, V4R +2: YES, and the criterion names both: '(iii) LCx occlusion and right ventricular MI'", a.dec === "met" && /\(iii\) LCx occlusion and right ventricular MI/.test(a.crit) && /LCx occlusion and right ventricular MI/.test(a.box), s(a));
  ok("the protocol list ticks both '(iii) LCx occlusion MET' and '(iii) RV MI MET', and the handover lists all four leads", /\[Y\] \(iii\) LCx occlusion MET/.test(ck(a)) && /\[Y\] \(iii\) RV MI MET/.test(ck(a)) && /Extra leads: V3R \+2, V4R \+2, V7 \+1\.5, V8 \+1\.5/.test(a.hand), `${ck(a)} | ${near(a.hand, /Extra leads/, 60)}`);
  ok("control: right-sided pair only: '(iii) Right ventricular MI', RV MI MET, no LCx line", b.dec === "met" && /\(iii\) Right ventricular MI/.test(b.crit) && /RV MI MET/.test(ck(b)) && !/LCx/.test(ck(b)), `${s(b)} | ${ck(b)}`);
  ok("control: posterior pair only: '(iii) LCx occlusion', no RV line", c.dec === "met" && /\(iii\) LCx occlusion$/.test(c.crit) && !/RV MI/.test(ck(c)), `${s(c)} | ${ck(c)}`);
});
kase("M21", "text", "posterior ST depression is described with the T wave that was read", async (ok) => {
  const f = (t) => () => F({ L: { V1: lead(-1, t), V2: lead(-1, t) } }); const tw = (page) => page.evaluate(() => { const d = window.__last(); return [d.leads.V1.t, d.leads.V2.t, d.stemi.reasoning].join(" | "); });
  const [r, c] = await all(() => quick(both(f("f")), 60, tw), () => quick(both(f("u")), 60, tw));
  ok("V1, V2 −1 with FLAT T waves: posterior STEMI suspected (Consult), and the text says '(T wave: V1 flat, V2 flat)'", r.dec === "consult" && /\(ii\) Posterior STEMI suspected/.test(r.crit) && /ST depression in V1, V2 \(T wave: V1 flat, V2 flat\)\. Record V7–V9/.test(r.all), `${s(r)} | ${near(r.all, /ST depression in V1, V2/, 90)}`);
  ok("  it does not say 'with upright T'", !/ST depression in V1, V2 with upright T/.test(r.all), r.x);
  ok("control: upright T waves: 'ST depression in V1, V2 with upright T'", c.dec === "consult" && /ST depression in V1, V2 with upright T\. Record V7–V9/.test(c.all), near(c.all, /ST depression in V1, V2/, 70));
});
kase("M25", "text", "only real photo measurements are called 'photo measurements'", async (ok) => {
  // V4 +2 is printed in the monitor's STJ table and confirmed by both table readers; V5 +1 is read from the photo only
  const f = (stj) => () => F({ L: { V4: 1, V5: 1 }, fl: EROL(), pm: { stj } }); const tb = { stj: { V4: 2 }, found: true, read: 1, agree: 1, a: { V4: 2 }, b: { V4: 2 }, same: false, errs: [] };
  const rd = async (page) => ({ map: await mapText(page), ver: await page.evaluate(() => window.__last()._stjVerified || []) });
  const [r, c] = await all(() => quick({ fast: f({ V4: 2 })(), thorough: f({ V4: 2 })(), stjLoc: LOC, stjRead: tb }, 60, rd), () => quick(both(f({})), 60, rd));
  ok("V4 +2 from the confirmed printed table, V5 +1 from the photo, early repolarisation: Consult (V5 is at its cut-off)", r.dec === "consult" && r.J.V4 === 2 && r.J.V5 === 1 && r.x.ver.join() === "V4" && /cut-off/.test(r.crit), `${s(r)} V4=${r.J.V4} V5=${r.J.V5} verified [${r.x.ver}]`);
  ok("the decision text tells them apart: 'V4 +2 mm (needs ≥1, confirmed printed number), V5 +1 mm (needs ≥1, photo). V5 is a photo measurement …'", /V4 \+2 mm \(needs ≥1, confirmed printed number\), V5 \+1 mm \(needs ≥1, photo\)\. V5 is a photo measurement with no confirmed printed STJ number behind it/.test(r.all), near(r.all, /Possible STEMI, not activated/, 230));
  ok("the note under the lead map says the same about V5 only; V4 is nowhere called a photo measurement", /V5 is a photo measurement with no confirmed printed STJ number behind it/.test(r.x.map) && !/V4 \+2 mm \(needs ≥1\), V5 \+1 mm \(needs ≥1\) are photo measurements/.test(r.all + r.x.map), near(r.x.map, /Not activated/, 230));
  ok("control: no printed table: both are photo measurements and are called so", c.dec === "consult" && /V4 \+1 mm \(needs ≥1\), V5 \+1 mm \(needs ≥1\) are photo measurements with no printed STJ number behind them/.test(c.all), near(c.all, /Possible STEMI, not activated/, 170));
});
kase("M26", "text", "the pacemaker note does not say 'the standard criteria apply' next to LVH", async (ok) => {
  const one = async (lvh) => { const o = await h.open(Object.assign({ fast: F({ lvh }), thorough: F({ lvh }) }, PHONE)); await patient(o.page, 60, "Male");
    const set = await o.page.evaluate(() => { const b = document.querySelector('.devchip[data-dev="Pacemaker"]'); if (!b) return "no chip"; b.click(); return b.getAttribute("aria-pressed"); });
    await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page); r.set = set; r.dev = await o.page.evaluate(() => window.__last()._device || ""); await o.ctx.close(); return r; };
  const [r, c] = await all(() => one(1), () => one(0));
  ok("Pacemaker chosen, QRS narrow (90 ms), LVH present: the decision is 'LVH: standard criteria not valid' (Consult)", r.set === "true" && r.dec === "consult" && /LVH: standard criteria not valid/.test(r.crit), `chip ${r.set} | ${s(r)}`);
  ok("the pacemaker note says the paced-rhythm rule (modified Sgarbossa) is not used; it does NOT say 'the standard STEMI criteria apply'", /Pacemaker reported, but the QRS is narrow \(90 ms\)/.test(r.all) && /so the paced-rhythm rule \(modified Sgarbossa\) is not used for this reading/.test(r.dev) && !/standard STEMI criteria apply/.test(r.all + r.dev), r.dev);
  ok("control: the same without LVH: the same note, answer NO", c.dec === "not_met" && /paced-rhythm rule \(modified Sgarbossa\) is not used/.test(c.dev) && /Pacemaker reported/.test(c.all), `${s(c)} | ${c.dev}`);
});

// ================================ Learning page, review log ================================
// open the Learning page and read its cards
const learning = async (page) => { await page.evaluate(() => window.goPage("learning")); await page.waitForFunction(() => !/Loading/.test(document.getElementById("learnMsg").textContent), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400);
  return page.evaluate(() => { const g = (i) => document.getElementById(i).innerText.replace(/\n+/g, " "); const pairs = (id) => Object.fromEntries([...document.querySelectorAll("#" + id + " .param")].map((c) => [c.querySelector(".pk").textContent, c.querySelector(".pv").textContent]));
    return { msg: g("learnMsg"), stats: pairs("statGrid"), val: g("valBox"), valN: pairs("valBox"), use: g("useBox"), usage: pairs("useBox"), lessons: [...document.querySelectorAll("#lessonList .lesson")].map((e) => e.innerText.replace(/\n+/g, " ")), intro: document.querySelector("#page-learning .card p").innerText }; }); };
const goAway = (page) => page.evaluate(() => window.goPage("analyze"));
// made-up review-log entries for the Learning page
const entry = (i, o = {}) => Object.assign({ id: "x" + i, date: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(), rid: "R" + i, decision: "not_met", criterion: "No activation criterion met", conf: 90, omi: [], double: false, secs: 20, missing: 0, ref: "", review: "" }, o);
const feed = async (page, get) => page.route("**/api/lessons**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(get()) }) : route.fallback()));
const zero = () => ({ met: 0, consult: 0, not_met: 0, no_reading: 0, retake: 0 });
const tallyOf = (o = {}) => ({ stemi: Object.assign(zero(), o.stemi), omi: Object.assign(zero(), o.omi), not_stemi: Object.assign(zero(), o.not_stemi) });
const rvBtn = (page, t) => page.evaluate((t) => { const b = [...document.querySelectorAll("#report .card.review button")].find((x) => x.textContent.includes(t)); if (!b) return false; b.scrollIntoView(); b.click(); return true; }, t);
const rvText = (page) => page.evaluate(() => { const c = document.querySelector("#report .card.review"); return c ? c.innerText.replace(/\n+/g, " ").slice(0, 90) : "(no review card)"; });
const logIdOf = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d._logId; }, null, { timeout: 15000 }).then(() => page.evaluate(() => window.__last()._logId), () => "");

kase("H60", "learn", "a 'possible STEMI' that ends as Consult is ONE log entry (already fixed before v7.10)", async (ok) => {
  const hold = { thorough: true }; const o = await h.open({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({}), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); const id1 = await logIdOf(o.page); const r1 = await see(o.page);
  const notStemi = () => o.page.evaluate(() => { const b = [...document.querySelectorAll("#report .card.review .opt")].find((x) => /Not STEMI/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
  const c1 = await notStemi(); await o.page.waitForTimeout(700); hold.thorough = false; await settle(o.page); await o.page.waitForTimeout(1500);
  const r2 = await see(o.page); const id2 = await o.page.evaluate(() => window.__last()._logId || ""); const c2 = await notStemi(); await o.page.waitForTimeout(800); const L = o.log.lessons || []; await o.ctx.close();
  const logs = L.filter((b) => b.verdict === "log"), ups = L.filter((b) => b.verdict === "update"), refs = L.filter((b) => b.verdict === "reference");
  ok("first read: 'Possible STEMI' is logged once; confirmed answer 'Not STEMI' is saved for that entry", r1.big === "Possible STEMI" && !!id1 && c1 && logs.length === 1 && logs[0].entry.decision === "met", `${r1.big} id ${id1} | logs ${logs.length}`);
  ok("the second read makes it Consult: the SAME entry is updated (no second entry), and the result keeps the same log id", r2.dec === "consult" && logs.length === 1 && ups.length >= 1 && ups.every((b) => b.id === id1 && b.entry.decision === "consult") && id2 === id1, `${s(r2)} | logs ${logs.length}, updates ${JSON.stringify(ups.map((b) => [b.id, b.entry.decision]))}, id now ${id2}`);
  ok("the confirmed answer chosen again goes to that same entry: one reading, counted once with its final decision", c2 && refs.length === 2 && refs.every((b) => b.id === id1 && b.ref === "not_stemi"), refs.map((b) => [b.id, b.ref]));
});
kase("M16", "learn", "two reviews of one reading count as ONE reviewed reading (the real lessons.mjs behind the page)", async (ok) => {
  // The fix is in the server file (its own checks are in tests/lessons.test.mjs). Here the page talks to the REAL lessons.mjs of
  // the app folder under test, with in-memory storage, to see the whole path: two taps -> one reading on the Learning page.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eqg-p2-")), mod = path.join(tmp, "node_modules/@netlify/blobs"); fs.mkdirSync(mod, { recursive: true });
  const stub = path.join(ROOT, "tests/stubs/blobs"); fs.writeFileSync(path.join(mod, "index.js"), fs.readFileSync(path.join(stub, "index.js"), "utf8").replaceAll("globalThis.__BLOBS", "globalThis.__BLOBS_P2")); fs.copyFileSync(path.join(stub, "package.json"), path.join(mod, "package.json"));
  fs.copyFileSync(path.join(SRC, "netlify/functions/lessons.mjs"), path.join(tmp, "lessons.mjs")); process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm";
  const fn = (await import(path.join(tmp, "lessons.mjs"))).default; const seen = [];
  const call = async (method, body, query = "") => { const r = await fn(new Request("http://x/api/lessons" + query, { method, headers: { "content-type": "application/json", "x-access-code": "team", "x-admin-code": "adm" }, body: body || undefined })); return { status: r.status, text: await r.text() }; };
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE));
  await o.page.route("**/api/lessons**", async (route) => { const req = route.request(), m = req.method(); try { const b = JSON.parse(req.postData() || "null"); if (b) seen.push(b); } catch {} const r = await call(m, m === "POST" ? req.postData() : null, new URL(req.url()).search); await route.fulfill({ status: r.status, contentType: "application/json", body: r.text }).catch(() => {}); });
  try {
    await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const id = await logIdOf(o.page);
    const c1 = await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(800); const t1 = await rvText(o.page);
    await setAge(o.page, 60); await o.page.waitForTimeout(600); const t2 = await rvText(o.page);   // age confirmed again: the review card comes back
    const c2 = await rvBtn(o.page, "Needs correction"); await o.page.waitForTimeout(300); let saved = false;
    if (c2) { saved = await o.page.evaluate(() => { const c = document.querySelector("#report .card.review"); const ta = c.querySelectorAll("textarea"); ta[0].value = "V1 T inversion"; ta[1].value = "test"; c.querySelector("select").value = "ACP"; c.querySelector('input[type="checkbox"]').click(); const b = [...c.querySelectorAll("button")].find((x) => /Save lesson/.test(x.textContent)); b.click(); return true; }); await o.page.waitForTimeout(1000); }
    const L = await learning(o.page); const g = JSON.parse((await call("GET")).text); const rv = seen.filter((b) => ["correct", "corrected"].includes(b.verdict));
    ok("one reading is logged; 'Correct' is saved, the review card comes back after the age is confirmed again, and 'Needs correction' is saved too", !!id && c1 && /Review saved/.test(t1) && /Review this reading/.test(t2) && saved && rv.length === 2, `id ${id} | '${short(t1, 50)}' | '${short(t2, 40)}' | reviews sent ${rv.map((b) => b.verdict)}`);
    ok("both reviews were sent for that same reading (same log id)", rv.length === 2 && rv.every((b) => b.logId === id), rv.map((b) => [b.verdict, b.logId]));
    ok("Learning page, Accuracy: Reviewed 1, Correct 0, Corrected 1 (the reading counts once, by its last review), not Reviewed 2 at 50%", L.stats.Reviewed === "1" && L.stats.Correct === "0" && L.stats.Corrected === "1" && L.stats.Accuracy === "0%" && /Based on 1 reviewed reading\./.test(L.msg), `${JSON.stringify(L.stats)} | ${L.msg}`);
    ok("the Usage log agrees: 1 reading, 1 reviewed; the stored entry's review is 'corrected'", L.usage.Readings === "1" && L.usage.Reviewed === "1" && g.log.length === 1 && g.log[0].review === "corrected", `${JSON.stringify(L.usage)} | stored ${g.log.length}: ${g.log[0] && g.log[0].review}`);
  } finally { await o.ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});
kase("M17", "learn", "a review waits until the reading is in the log", async (ok) => {
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const seen = []; let rel; const held = new Promise((r) => { rel = r; });
  // the "save this reading in the log" request is slow: its answer (the log id) is held until the test lets it go
  await o.page.route("**/api/lessons**", async (route) => { const req = route.request(); let b = null; try { b = JSON.parse(req.postData() || "null"); } catch {} if (req.method() === "POST" && b) { seen.push(b); if (b.verdict === "log") await held; } await route.fallback(); });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
  const before = await o.page.evaluate(() => !!window.__last()._logId); const c1 = await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(1200); const t1 = await rvText(o.page); const early = seen.filter((b) => b.verdict === "correct").length;
  rel(); const id = await logIdOf(o.page); await o.page.waitForTimeout(900); const t2 = await rvText(o.page); const rv = seen.filter((b) => b.verdict === "correct"); await o.ctx.close();
  ok("the log request is still on its way (no log id on the phone) when 'Correct' is tapped", !before && c1 && seen.some((b) => b.verdict === "log"), { before, c1 });
  ok("the review is NOT sent yet and the card does not say 'Review saved' (it waits for the log id)", early === 0 && !/Review saved/.test(t1), `reviews sent ${early} | '${short(t1, 60)}'`);
  ok("the log answers: now the review is sent ONCE, with that reading's log id, and the card says it is saved", !!id && rv.length === 1 && rv[0].logId === id && /Review saved/.test(t2) && /Marked as correct/.test(t2), `id ${id} | sent ${JSON.stringify(rv.map((b) => b.logId))} | '${short(t2, 60)}'`);
});
kase("M18", "learn", "'Share these numbers' needs 100 confirmed readings AND 20 real STEMIs", async (ok) => {
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); let cur = null; await feed(o.page, () => cur);
  const nots = (n0) => Array.from({ length: n0 }, (_, i) => entry(i, { ref: "not_stemi" })), base = (log, tally) => Object.assign({ lessons: [], stats: { correct: 0, corrected: 0 }, log }, tally ? { tally, logInfo: { shown: log.length, total: log.length, max: 2000 } } : {});
  const show = async (get) => { cur = get; await goAway(o.page); return learning(o.page); }; const tail = (L) => (/(Aim for|Share these)[^|]*/.exec(L.val) || [""])[0];
  const a = await show(base(nots(99), tallyOf({ not_stemi: { not_met: 99 } })));
  const b = await show(base(nots(100), tallyOf({ not_stemi: { not_met: 100 } })));
  const b0 = await show(base(nots(100)));   // the same list from an older server, which sends no running totals
  const mix = nots(80).concat(Array.from({ length: 20 }, (_, i) => entry(100 + i, { ref: "stemi", decision: "met", criterion: "(i) Standard STEMI" })));
  const c = await show(base(mix, tallyOf({ not_stemi: { not_met: 80 }, stemi: { met: 20 } }))); await o.ctx.close();
  ok("99 confirmed 'not STEMI': 'Aim for at least 100 confirmed readings, including 20+ real STEMIs … (now 99 confirmed, 0 STEMIs)'", /^Aim for at least 100 confirmed readings, including 20\+ real STEMIs, before trusting these numbers \(now 99 confirmed, 0 STEMIs\)/.test(tail(a)), tail(a));
  ok("100 confirmed, still 0 real STEMIs: the page STILL says 'Aim for … 20+ real STEMIs' (now 100 confirmed, 0 STEMIs), not 'Share these numbers'", a.valN["Confirmed STEMIs"] === "0" && b.valN["Confirmed STEMIs"] === "0" && /^Aim for at least 100 .*\(now 100 confirmed, 0 STEMIs\)/.test(tail(b)) && !/Share these numbers/.test(b.val), tail(b));
  ok("  the same when the server sends no running totals (counted from the list)", /^Aim for at least 100 .*\(now 100 confirmed, 0 STEMIs\)/.test(tail(b0)) && !/Share these numbers/.test(b0.val), tail(b0));
  ok("control: 100 confirmed with 20 real STEMIs: 'Share these numbers with your medical director.'", c.valN["Confirmed STEMIs"] === "20" && /^Share these numbers with your medical director\./.test(tail(c)), `${c.valN["Confirmed STEMIs"]} STEMIs | ${tail(c)}`);
});
kase("M22", "learn", "the validation tally covers all stored readings, and the page says what it shows", async (ok) => {
  // what the 7.11 server answers once reading 2,001 has pushed the only confirmed miss off the list: the list (newest 2,000,
  // none with a confirmed answer), how many readings are stored in all, and the running totals (1 confirmed STEMI, app said NO)
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); let cur = null; await feed(o.page, () => cur);
  const list = Array.from({ length: 2000 }, (_, i) => entry(i)); const base = (log, total, tally) => ({ lessons: [], stats: { correct: 0, corrected: 0 }, log, logInfo: { shown: log.length, total, max: 2000 }, tally });
  const show = async (get) => { cur = get; await goAway(o.page); return learning(o.page); };
  const a = await show(base(list, 2001, tallyOf({ stemi: { not_met: 1 } })));
  const c = await show(base(list.slice(0, 5), 5, tallyOf())); await o.ctx.close();
  ok("2,001 readings stored, the list shows the newest 2,000 (none confirmed), the totals hold 1 confirmed STEMI the app missed: the tally still shows it ('MISSED (app said NO)' 1)", a.valN["Confirmed STEMIs"] === "1" && a.valN["MISSED (app said NO)"] === "1" && !/No confirmed answers yet/.test(a.val), `${JSON.stringify(a.valN)} | ${short(a.val, 90)}`);
  ok("the tally says what it covers: 'Counted from all 2,001 stored readings (the usage log lists only the newest 2,000)'", /Counted from all 2,001 stored readings \(the usage log lists only the newest 2,000\)/.test(a.val), short(a.val, 120));
  ok("the usage log says what it lists: 'Showing the newest 2,000 of 2,001 stored readings.' and counts 2000 readings", /Showing the newest 2,000 of 2,001 stored readings\./.test(a.use) && a.usage.Readings === "2000", short(a.use, 110));
  ok("control: 5 readings, all listed, nothing confirmed: 'No confirmed answers yet', and no 'Showing the newest …' line", /No confirmed answers yet/.test(c.val) && !/Showing the newest/.test(c.use) && !/Counted from all/.test(c.val) && c.usage.Readings === "5", `${short(c.val, 70)} | ${short(c.use, 60)}`);
});
kase("M23", "learn", "each lesson says whether it is sent to the reader", async (ok) => {
  // what the 7.11 server answers for 26 approved lessons and one that waits for approval: the newest 25 approved are "sent"
  const p2 = (i) => String(i).padStart(2, "0"); const les = Array.from({ length: 26 }, (_, i) => ({ id: "l" + (i + 1), date: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(), role: "ACP", leads: ["V1"], text: "Review " + p2(i + 1) + " V1", final: "test", pending: false, sent: i > 0 }));
  les.push({ id: "l27", date: new Date(Date.UTC(2026, 11, 2)).toISOString(), role: "ACP", leads: ["V2"], text: "Review 27 V2", final: "test", pending: true, sent: false });
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); await feed(o.page, () => ({ lessons: les, sentMax: 25, stats: { correct: 0, corrected: 27 }, log: [] })); const L = await learning(o.page); await o.ctx.close();
  const row = (t) => L.lessons.find((x) => x.includes(t)) || "", sent = L.lessons.filter((x) => /Sent to the reader with every read\./.test(x)), not = L.lessons.filter((x) => /NOT sent to the reader any more/.test(x));
  ok("all 27 lessons are listed", L.lessons.length === 27, L.lessons.length);
  ok("the oldest approved lesson (01) is marked 'NOT sent to the reader any more: only the newest 25 approved lessons are sent.'", not.length === 1 && /Review 01 V1/.test(not[0]) && /only the newest 25 approved lessons are sent\./.test(not[0]), short(row("Review 01 V1"), 170));
  ok("the 25 newest approved lessons (02–26) are each marked 'Sent to the reader with every read.'", sent.length === 25 && /Sent to the reader/.test(row("Review 02 V1")) && /Sent to the reader/.test(row("Review 26 V1")), `${sent.length} marked as sent`);
  ok("the lesson that waits for approval is marked as waiting / not used yet, with no 'sent' line", /WAITING FOR ADMIN APPROVAL/.test(row("Review 27 V2")) && /Not used by the reader yet/.test(row("Review 27 V2")) && !/Sent to the reader|NOT sent/.test(row("Review 27 V2")), short(row("Review 27 V2"), 140));
  ok("the page text no longer promises that every correction is sent with all future reads; it says the newest 25 approved lessons are sent", /The newest 25 approved lessons are sent with future reads/.test(L.intro) && !/sent with all future reads/.test(L.intro), L.intro);
});

const GROUPS = [...new Set(cases.map((c) => c.group))];
const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: " + GROUPS.join(", ") + "."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 2, secs = {};
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++], t0 = Date.now(); try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } secs[c.id] = Math.round((Date.now() - t0) / 1000); } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title + " · " + secs[c.id] + " s"); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\npart2: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
