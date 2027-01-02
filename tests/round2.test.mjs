// Tests for the SECOND independent check (95 findings on v7.6, 1 Jan 2027). Same IDs as the report (C28–C50 here).
// Each case repeats the steps that showed the bug and checks the fixed behaviour, with the report's control. Made-up data only.
// Usage: node tests/round2.test.mjs [app dir|.] [C28,C29,... | group]   groups: reopen, flow, read, table, recheck
import fs from "node:fs";
import { start, report, lead, LEADS, PHOTO, ROOT, pressAnalyze } from "./harness.mjs";

const APP = process.argv[2] && process.argv[2] !== "." ? process.argv[2] : undefined;
const WANT = (process.argv[3] || "").split(",").filter(Boolean);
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
// an OLD server (read.js before 6.7) accepted 0.01 mm of difference and took the first reader's number
const oldTable = (a, b) => { const stj = {}; LEADS.forEach((k) => { if (Math.abs(a[k] - b[k]) <= 0.015) stj[k] = a[k]; }); return { stj, found: true, read: 12, agree: 12, a, b, same: false, errs: [] }; };
const lookR = (m, cal = 10) => ({ cal, L: Object.fromEntries(Object.entries(m).map(([k, b]) => [k, { n: b.length, b, j: b[b.length >> 1], q: "c", w: "" }])) });
const G = (g, sp = 25) => ({ "eqg-paper": JSON.stringify({ speed: sp, gain: g }) }), DBL = { "eqg-dbl": "1" };
const FULL = (o = {}) => ({ is_ecg: true, same_patient: true, visible_leads: o.vis || LEADS, calibration: { mm_per_mv: 10 }, quality: { adequate: true, summary: "Clear" }, rhythm_class: "sinus", rate_bpm: 72, conduction: { qrs_ms: 90, bbb: "none", lvh: false }, flags: {}, primary: { rhythm: "sinus rhythm" }, omi_patterns: [], extra_leads: {}, printed: Object.assign({ interpretation: [], stj: {} }, o.printed),
  leads: Object.fromEntries(LEADS.map((k) => [k, { present: true, j_mm: (o.L || {})[k] || 0, t: k === "aVR" ? "inverted" : "upright", st_shape: "isoelectric", q: "none", s_wave: true, j_wave: false, qrs: k === "aVR" ? "negative" : "positive", qrs_mm: 8 }])) });

const see = (page) => page.evaluate(() => { const d = window.__last && window.__last(), st = (d && d.stemi) || {}; const q = (s) => (document.querySelector(s) || {}).textContent || ""; const J = {}; if (typeof st.J === "function") ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].forEach((k) => { J[k] = st.J(k); });
  const shown = !document.getElementById("report").hidden;
  return { dec: shown ? st.decision : undefined, big: shown ? q("#report .stemi .a") : "", sub: q("#report .stemi .dz-sub"), crit: shown ? st.criterion || "" : "", J, box: q("#report .stemi"), omni: q("#report .omni"), omniCls: (document.querySelector("#report .omni") || {}).className || "", all: shown ? q("#report") : "", status: q("#status"), checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), warnings: st.warnings || [], hand: d && shown && window.__handover ? window.__handover() : "", shown, age: document.getElementById("age").value, sex: document.getElementById("sex").value, thumbs: document.querySelectorAll("#thumbs .thumb").length, ver: ((d && d._stjVerified) || []).length }; });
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
const nudge = async (page) => { await page.click("#sexBtn"); await page.waitForTimeout(200); await page.keyboard.press("Escape"); await page.waitForTimeout(400); };
const reload = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1800); };
async function run(sc, age = 60, sex = "Male", files = PHOTO, before) {
  const o = await h.open(Object.assign(sc, { viewport: { width: 390, height: 844 } }));
  if (before) await before(o.page); await patient(o.page, age, sex); await add(o.page, files); await tap(o.page); await done(o.page); await settle(o.page); return o;
}
const quick = async (sc, age, sex, files, before) => { const o = await run(sc, age, sex, files, before); const r = await see(o.page); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean); r.err = o.log.errors; await o.ctx.close(); return r; };
const s = (r) => `${r.big || "(no result)"} | ${r.crit}`.slice(0, 80);

let bad = 0, n = 0; const lines = {};
const cases = []; const kase = (id, group, title, fn) => cases.push({ id, group, title, fn });
// inside a case: ok(text, condition, detail)
const mk = (id) => (name, cond, detail) => { n++; if (!cond) bad++; (lines[id] = lines[id] || []).push((cond ? "  PASS  " : "  FAIL  ") + id + " " + name + (!cond && detail !== undefined ? "  ->  " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 420) : "")); };


const EROL = () => [null, 0, 0, 0, 0, 1, 0, 0, 0], SPIKE = () => [null, 0, 0, 0, 0, 0, 1, 0, 0];
// a route in front of the stand-in server: fn(route, body, n) returns true when it answered the request itself (n counts read starts)
const front = async (page, fn) => { let n = 0; await page.route("**/api/read", async (route) => { const req = route.request(); let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {} const isPrompt = req.method() === "POST" && typeof body.prompt === "string"; if (isPrompt) n++; const handled = await fn(route, body, isPrompt ? n : 0, req); if (!handled) await route.fallback(); }); };
const clearAge = async (page) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); await page.click("#ageDone"); await page.waitForTimeout(400); };
const setGain = async (page, g) => { await page.click("#layBtn"); await page.waitForSelector("#laySheet:not([hidden])");
  if (await page.locator("#laySettings").count() && !await page.locator("#layGain").isVisible()) {
    await page.click("#laySettings summary");
    if (!await page.locator("#layGain").isVisible()) await page.click("#layManual");
  }
  await page.click(`#layGain button:text-is("${g} mm/mV")`); await page.click("#layDone"); await page.waitForTimeout(500); };
const reopen = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1200); };
const waitShown = async (page, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const done2 = await page.evaluate(() => { const d = window.__last && window.__last(); return !!(d && d.stemi) && document.getElementById("stopBtn").hidden && !document.getElementById("report").hidden; }); if (done2) break; await page.waitForTimeout(400); } await page.waitForTimeout(2500); };
const hd = (r) => (r.hand.match(/Decision: [^·]*/) || [""])[0];
const delPhotos = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").delete("photos"); tx.oncomplete = () => res(); }; r.onerror = () => res(); }));

// ================================ the app was closed during a reading ================================
kase("C28", "reopen", "a late job of patient A is never picked up for patient B", async (ok) => {
  const hold = { fast: true }; const o = await h.open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) });
  let relA, relB; const gA = new Promise((r) => { relA = r; }), gB = new Promise((r) => { relB = r; });
  await front(o.page, async (route, body, n) => { if (n === 1) { await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } if (n === 2) await gA; if (n === 3) await gB; return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(600); await tap(o.page); await idle(o.page); await o.page.waitForTimeout(500);
  await newPatient(o.page); await o.page.evaluate(() => { const c = document.getElementById("dblChk"); if (c.checked) c.click(); });
  await patient(o.page, 35, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(900); await tap(o.page); await o.page.waitForTimeout(800);
  relA(); await o.page.waitForTimeout(700); relB(); await o.page.waitForTimeout(1500);
  const ids = await o.page.evaluate(() => { try { return ((JSON.parse(localStorage.getItem("eqg-sess") || "{}").pend || {}).ids || []).length; } catch (e) { return -1; } });
  await reopen(o.page); hold.fast = false; await waitShown(o.page); const r = await see(o.page); await o.ctx.close();
  ok("only B's own job is saved for B (A's job, whose start was answered late, is not)", ids === 1, ids + " job ids saved");
  ok("after reopening, B (female 35) gets B's reading (II +2), not A's NO", r.shown && r.J.II === 2 && r.dec === "met" && r.sex === "Female", s(r) + " II=" + r.J.II);
});
kase("C29", "reopen", "Double-check with only one read picked up", async (ok) => {
  const hold = { fast: true }; const o = await h.open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}) });
  await front(o.page, async (route, body, n) => { if (n === 2) await new Promise(() => {}); return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); const r = await see(o.page); const n1 = o.log.posts.filter((p) => p.kind === "fast").length;
  ok("one of two Double-check reads picked up: said on the result, in the status and in the triage line (never a green NO)", r.shown && /only ONE of its two reads/.test(r.all) && /ONE of the two Double-check reads/.test(r.status) && /INCOMPLETE — Double-check did not finish/.test(r.omni) && !/green/.test(r.omniCls), s(r) + " | " + r.omni.slice(30, 90));
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(2500); const n2 = o.log.posts.filter((p) => p.kind === "fast").length; await o.ctx.close();
  ok("tapping Analyze then runs the Double-check again (two new reads, no 'nothing changed')", n2 - n1 === 2, `${n1} -> ${n2} fast reads`);
});
kase("C30", "reopen", "reading picked up without its photos", async (ok) => {
  const mk2 = async (del) => { const hold = { fast: true }; const o = await h.open({ hold, fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }) });
    await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500); if (del) await delPhotos(o.page);
    await reopen(o.page); hold.fast = false; await waitShown(o.page, del ? 6000 : 15000); await settle2(o.page); const r = await see(o.page); r.kinds = o.log.posts.map((p) => p.kind).filter(Boolean); await o.ctx.close(); return r; };
  const settle2 = async (page) => { try { await settle(page, 9000); } catch (e) {} };
  const a = await mk2(true), b = await mk2(false);
  ok("the saved photos are gone when the app is reopened: no result is shown, and the status says to add the photos again", !a.shown && /photos are no longer on this phone/.test(a.status), a.shown + " | " + a.status);
  ok("control: with the photos still there the reading is picked up and its YES goes through the second read", b.shown && b.kinds.includes("thorough") && b.dec === "met" && /2 reads agree on ST findings/.test(b.sub), s(b) + " " + b.kinds);
});
kase("C45", "reopen", "patient edited while the saved photos are still loading", async (ok) => {
  const mk2 = async (edit) => { const o = await h.open({ fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
    await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(1200);
    // the phone's storage answers late: the saved photos (and everything else in it) come back only when the test says so
    await o.ctx.addInitScript(() => { const orig = IDBFactory.prototype.open; window.__idbGate = new Promise((r) => { window.__idbGo = r; });
      IDBFactory.prototype.open = function (...a) { const real = orig.apply(this, a), fake = {}; real.onupgradeneeded = () => { fake.result = real.result; if (fake.onupgradeneeded) fake.onupgradeneeded(); };
        real.onsuccess = () => { window.__idbGate.then(() => { fake.result = real.result; if (fake.onsuccess) fake.onsuccess(); }); }; real.onerror = () => { fake.error = real.error; if (fake.onerror) fake.onerror(); }; return fake; }; });
    await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function"); await o.page.waitForTimeout(1000);
    if (edit) await setAge(o.page, 35); await o.page.evaluate(() => window.__idbGo()); await o.page.waitForTimeout(3500); const r = await see(o.page); await o.ctx.close(); return r; };
  const a = await mk2(true), b = await mk2(false);
  ok("age changed 45 -> 35 before the saved photos came back: the old YES (cut-off 2 mm) is not shown for the 35-year-old (cut-off 2.5 mm)", !(a.shown && a.dec === "met"), `shown ${a.shown} ${s(a)}`);
  ok("control: nothing edited: the saved YES comes back with its photo", b.shown && b.dec === "met" && b.thumbs === 1 && b.age === "45", `shown ${b.shown} ${s(b)} photos ${b.thumbs}`);
});

// ================================ result on screen while something changes ================================
kase("C31", "flow", "'Read again anyway' that fails", async (ok) => {
  const o = await h.open({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }), hold: { thorough: true } });
  await front(o.page, async (route, body, n) => { if (n === 3) { await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r1 = await see(o.page);
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(500); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(2500);
  const r2 = await see(o.page); await nudge(o.page); const r3 = await see(o.page); const th = o.log.posts.filter((p) => p.kind === "thorough").length; await o.ctx.close();
  ok("before: possible STEMI, being confirmed", r1.big === "Possible STEMI" && !!again, r1.big);
  ok("the re-read fails: box and handover still say 'possible STEMI, being confirmed' (the second read was started again)", r2.big === "Possible STEMI" && /POSSIBLE STEMI/.test(r2.hand) && !/YES, activate/.test(r2.hand) && th === 2, `${r2.big} | ${hd(r2)} | thorough reads ${th}`);
  ok("opening the sex list does not turn it into a plain YES", r3.big === "Possible STEMI" && !/YES, activate/.test(r3.hand), `${r3.big} | ${hd(r3)}`);
});
kase("C32", "flow", "age removed", async (ok) => {
  const hold = { fast: true }; let o = await h.open({ hold, fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(1500); await clearAge(o.page); hold.fast = false; await o.page.waitForTimeout(8000);
  let r = await see(o.page); await o.ctx.close();
  ok("age cleared while the read is running: no result is shown (before: YES by the 2 mm cut-off, 'Patient ? M')", !r.shown && r.age === "" && /Age or sex was removed/.test(r.status), `shown ${r.shown} | ${r.status}`);
  o = await run({ fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) }, 45, "Male", pic("A")); const r0 = await see(o.page);
  await clearAge(o.page); const r1 = await see(o.page); const dis = await o.page.evaluate(() => document.getElementById("analyzeBtn").disabled);
  await setAge(o.page, 35); await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  ok("age cleared with a result on screen: the result is taken off the screen and Analyze is off", r0.dec === "met" && !r1.shown && dis && /Age or sex is missing/.test(r1.status), `shown ${r1.shown} | ${r1.status}`);
  ok("age entered again (35): the result comes back, worked out for 35 (V2–V3 need 2.5 mm: no longer YES)", r2.shown && r2.dec !== "met" && r2.age === "35", s(r2));
});
kase("C33", "flow", "paper gain changed after the result", async (ok) => {
  const mk2 = () => ({ fast: F({ L: { II: 1, III: 1 } }, { cal: null }), thorough: F({ L: { II: 1, III: 1 } }, { cal: null }), look: { cal: 20, L: { II: { j: 1, n: 2 }, III: { j: 1, n: 2 } } } });
  const o = await h.open(Object.assign(mk2(), { storage: G(20) })); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page);
  await setGain(o.page, 10); const r2 = await see(o.page); await tap(o.page); await done(o.page); await settle(o.page); const r3 = await see(o.page);
  await o.page.click("#layBtn"); await o.page.waitForSelector("#laySheet:not([hidden])"); await o.page.click("#layDone"); await o.page.waitForTimeout(400); const r4 = await see(o.page); await o.ctx.close();
  ok("gain 20: 1 box = 0.5 mm, NO", r1.dec === "not_met" && r1.J.II === 0.5, s(r1));
  ok("gain corrected to 10: the old result is removed (before: it stayed, 'no new read needed')", !r2.shown && /paper settings changed/.test(r2.status), `shown ${r2.shown} | ${r2.status}`);
  ok("Analyze then reads again with gain 10: 1 box = 1 mm, YES", r3.dec === "met" && r3.J.II === 1, s(r3));
  ok("control: opening the layout sheet and tapping Done without a change keeps the result", r4.shown && r4.dec === "met", `shown ${r4.shown}`);
});
kase("C35", "flow", "guided camera and the previous patient's gain", async (ok) => {
  const o = await h.open({ fast: F({}), storage: G(20) }); const shoot = async (tag) => { await o.page.click("#camBtn"); await o.page.waitForSelector("#camAsk:not([hidden])", { timeout: 8000 }); await o.page.setInputFiles("#camPick", pic(tag)); await o.page.waitForSelector("#camPv:not([hidden])", { timeout: 8000 }); await o.page.click("#camNext"); await o.page.waitForSelector("#camRev:not([hidden])", { timeout: 8000 }); return o.page.evaluate(() => (document.querySelector('#revGain [aria-pressed="true"]') || {}).textContent || ""); };
  // age and sex through the screen, so the camera button is switched on like for a medic
  const who = async (age, sex) => { await setAge(o.page, age); await o.page.waitForTimeout(400); const open = await o.page.evaluate(() => !document.getElementById("sexSheet").hidden); if (!open) { await o.page.click("#sexBtn"); await o.page.waitForTimeout(200); } await o.page.click(`#sexSheet [data-sex="${sex}"]`); await o.page.waitForTimeout(450); };
  await who(50, "Male"); const g1 = await shoot("A"); await o.page.click("#camUse"); await o.page.waitForTimeout(700);
  await newPatient(o.page); await who(55, "Male"); await setGain(o.page, 10); const g2 = await shoot("B"); await o.page.click("#camUse"); await o.page.waitForTimeout(700);
  const saved = await o.page.evaluate(() => JSON.parse(localStorage.getItem("eqg-paper") || "{}").gain); await o.ctx.close();
  ok("patient A: the review shows the chosen gain 20", /^20/.test(g1), g1);
  ok("patient B chose gain 10: the camera review starts at 10, and 10 is what stays saved (before: A's 20 came back)", /^10/.test(g2) && saved === 10, `${g2} | saved ${saved}`);
});
kase("C47", "flow", "printed-number check that answers late", async (ok) => {
  const t2 = T({ V4: 2, V5: 2 }), t0 = T(); const late = async (sc, age) => { let rel; sc.holdStj = new Promise((r) => { rel = r; }); const o = await h.open(sc); await patient(o.page, age, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 16000); const before = await see(o.page); rel(); await o.page.waitForTimeout(3000); try { await done(o.page); await settle(o.page, 12000); } catch (e) {} const after = await see(o.page); await o.ctx.close(); return [before, after]; };
  const [a1, a2] = await late({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, 60);
  ok("flat photo, the check is still running: NO with a note that a check of the printout is still running", a1.dec === "not_met" && /check of the printout is still running/.test(a1.all), s(a1));
  ok("the table (V4, V5 +2.00, two readers) arrives late: the app reads again and follows it (YES, as when it arrives on time)", a2.dec === "met" && a2.ver >= 2 && !/still running/.test(a2.all), s(a2) + " verified " + a2.ver);
  const [b1, b2] = await late({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 } }), stjLoc: LOC, stjRead: table(t0, t0) }, 60);
  ok("photo +2 confirmed by two reads, then the table (all 0.00) arrives late: the YES does not stay (NO, as when it arrives on time)", b1.dec === "met" && b2.dec === "not_met", `${s(b1)} -> ${s(b2)}`);
});
kase("C48", "flow", "lead check that answers late", async (ok) => {
  const L10 = LEADS.filter((k) => k !== "V4" && k !== "V5"); const sc = () => ({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 } }) });
  const o = await h.open(sc()); let rel; const g = new Promise((r) => { rel = r; });
  await front(o.page, async (route, body) => { if (body.leads) { await g; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ leads: L10, a: L10, b: L10, errs: [] }) }); return true; } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 20000); const r1 = await see(o.page); rel(); await o.page.waitForTimeout(3000); try { await done(o.page); await settle(o.page, 12000); } catch (e) {} const r2 = await see(o.page); await o.ctx.close();
  ok("lead check still running: YES from the reading's own lead list", r1.dec === "met", s(r1));
  ok("the check answers late and V4, V5 are not in the photo: the confirmed YES does not stay (the app reads again without those leads)", r2.dec !== "met" && r2.J.V4 === null, s(r2) + " V4=" + r2.J.V4);
});

// ================================ the decision itself ================================
kase("C34", "read", "calibration pulse not seen", async (ok) => {
  const th = (g) => { const f = FULL({ L: { II: 1, III: 1 } }); f.calibration = { visible: false, mm_per_mv: g, paper_speed: "25 mm/s" }; return f; };
  const a = await quick({ fast: F({ omi: ["Wellens"] }), thorough: th(20) }, 55), b = await quick({ fast: F({ omi: ["Wellens"] }), thorough: th(10) }, 55);
  ok("pulse not seen: the crew's chosen gain 10 is used whatever the reader guessed (20 or 10): the same values and answer", a.J.II === 1 && b.J.II === 1 && a.dec === b.dec && a.dec !== "not_met", `guess 20: ${s(a)} II=${a.J.II} | guess 10: ${s(b)} II=${b.J.II}`);
});
kase("C36", "read", "printed RBBB beside LAFB", async (ok) => {
  const a = await quick({ fast: F({ bbb: "LAFB", qrs_ms: 130, pm: { interp: ["Right bundle branch block"] } }) }, 60), b = await quick({ fast: F({ qrs_ms: 130, pm: { interp: ["Right bundle branch block"] } }) }, 60), c = await quick({ fast: F({ bbb: "LAFB", qrs_ms: 100 }) }, 60);
  ok("monitor prints 'Right bundle branch block', photo read says LAFB: Consult (vi), same as when the read says 'none'", a.dec === "consult" && /RBBB/.test(a.crit) && b.dec === "consult", `${s(a)} | ${s(b)}`);
  ok("control: LAFB alone, nothing printed: NO", c.dec === "not_met", s(c));
});
kase("C37", "read", "Double-check: pacing or LBBB seen by one reader", async (ok) => {
  const t = T({ V4: 2, V5: 2 }); const A = (x = {}) => F(Object.assign({ qrs_ms: 132, L: { V4: 2, V5: 2 } }, x));
  const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), thorough: A(), stjLoc: LOC, stjRead: table(t, t) });
  const x = await quick(m([A(), A({ fl: SPIKE() })]), 60), y = await quick(m([A({ fl: SPIKE() }), A()]), 60);
  ok("pacing spikes reported by one reader (QRS 132): Consult (v) in either order", x.dec === "consult" && y.dec === "consult" && /paced/.test(x.crit), `${s(x)} | ${s(y)}`);
  const x2 = await quick(m([A({ bbb: "LAFB" }), A({ bbb: "LBBB" })]), 60), y2 = await quick(m([A({ bbb: "LBBB" }), A({ bbb: "LAFB" })]), 60);
  ok("LBBB reported by one reader, LAFB by the other: Consult (v) in either order", x2.dec === "consult" && y2.dec === "consult", `${s(x2)} | ${s(y2)}`);
  const c = await quick(m([A(), A()]), 60); ok("control: neither reader reports pacing or a block: YES from the confirmed printed numbers", c.dec === "met", s(c));
});
kase("C39", "read", "second read YES after a first read that saw nothing", async (ok) => {
  const a = await quick({ fast: F({ L: { II: 0.5, III: 0.5 }, omi: ["Wellens"] }), thorough: F({ L: { II: 1, III: 1 } }) }, 60), b = await quick({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 0.5, III: 0.5 }, omi: ["Wellens"] }) }, 60), c = await quick({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }) }, 60);
  ok("first read +0.5 (NO), second read +1 (YES): 'Consult: reads disagree', the same as in the other order", a.dec === "consult" && /Reads disagree/.test(a.crit) && b.dec === "consult", `${s(a)} | ${s(b)}`);
  ok("control: both reads +1: YES confirmed by 2 reads", c.dec === "met" && /2 reads agree on ST findings/.test(c.sub), s(c) + " " + c.sub);
});
kase("C40", "read", "second look: median against its own beats", async (ok) => {
  const lk = (j, b) => ({ cal: 10, L: { V4: { n: 2, b, j, q: "c", w: "" }, V5: { n: 2, b, j, q: "c", w: "" } } });
  const a = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(0.5, [1, 1]) }, 60), b = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(1, [1, 1]) }, 60), c = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(0.5, [0.5, 0.5]) }, 60);
  ok("beats [1, 1] with a reported median of 0.5: the beats count (Consult, like a correct median of 1)", a.dec === "consult" && b.dec === "consult", `${s(a)} | ${s(b)}`);
  ok("control: beats [0.5, 0.5]: NO", c.dec === "not_met", s(c));
});
kase("C41", "read", "pacing spikes and an empty QRS field", async (ok) => {
  const f = (q, pr) => { const x = F({ L: { V4: 2, V5: 2 }, fl: SPIKE(), pm: { qrs: pr ? "150" : "" } }); x.pa[4] = pr ? "150" : ""; x.qrs_ms = q; return x; };
  const a = await quick({ fast: f(null, true), thorough: f(null, true) }, 60), b = await quick({ fast: f(150, true), thorough: f(150, true) }, 60), u = await quick({ fast: f(null, false), thorough: f(null, false) }, 60);
  ok("spikes, QRS field empty, 150 ms printed and listed: wide paced rule (Consult), like QRS field 150", a.dec === "consult" && /paced/.test(a.crit) && b.dec === "consult", `${s(a)} | ${s(b)}`);
  ok("spikes and no QRS width anywhere: counted as wide (Consult), never a YES by the narrow-QRS rule", u.dec === "consult", s(u));
  const n = () => { const x = F({ L: { V4: 2, V5: 2 }, fl: SPIKE() }); x.qrs_ms = 90; return x; }; const c = await quick({ fast: n(), thorough: n() }, 60);
  ok("control: spikes with a narrow QRS (90 ms): the standard rule applies, YES", c.dec === "met", s(c));
});
kase("C42", "read", "impossible value in an extra lead", async (ok) => {
  const a = await quick({ fast: F({}, { xl: { V3R: [21, "u"], V4R: [21, "u"] } }) }, 60), c = await quick({ fast: F({}, { xl: { V3R: [0.5, "u"], V4R: [0.5, "u"] } }) }, 60);
  ok("V3R, V4R +21 mm: named as not believable, Consult (before: a quiet NO)", a.dec === "consult" && /not believable/.test(a.crit) && /V3R, V4R/.test(a.warnings.join(" ")), s(a) + " | " + a.warnings.join(" ").slice(0, 90));
  ok("control: V3R, V4R +0.5 mm: NO, no such warning", c.dec === "not_met" && !/believable/.test(c.warnings.join(" ")), s(c));
});
kase("C49", "read", "Double-check pattern votes at the crew's gain", async (ok) => {
  const A = (cal) => F({ L: { V1: 0.5, V5: -0.5 }, omi: ["Precordial swirl"] }, { cal }); const m = (cal) => ({ storage: Object.assign({}, DBL, G(5)), q: { fast: [A(cal), A(cal)] }, fast: A(cal), thorough: F({}, { cal }) });
  const x = await quick(m(null), 60), y = await quick(m(5), 60);
  ok("two readers find a swirl at crew gain 5, pulse not seen: the same answer as with the pulse seen (Consult, not NO)", x.dec === "consult" && y.dec === "consult", `${s(x)} | ${s(y)}`);
});
kase("C50", "read", "lead names in lower case", async (ok) => {
  const f = (v) => F({ L: { II: 2, III: 2 }, vis: v }); const low = ["I", "ii", "iii", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
  const a = await quick({ fast: f(low), thorough: f(low) }, 60), c = await quick({ fast: f(LEADS.filter((k) => k !== "II" && k !== "III")), thorough: f(LEADS.filter((k) => k !== "II" && k !== "III")) }, 60);
  ok("the reader lists 'ii', 'iii': II and III are kept (YES), not thrown out as 'not in the photo'", a.dec === "met" && a.J.II === 2, s(a) + " II=" + a.J.II);
  ok("control: II and III really missing from the list: they are not used", c.dec !== "met" && c.J.II === null, s(c));
});

// ================================ printed STJ numbers ================================
kase("C38", "table", "unconfirmed printed number and the margin rule", async (ok) => {
  const f = (st) => F({ L: { V4: 1, V5: 1 }, fl: EROL(), pm: st ? { stj: st } : {} });
  const a = await quick({ fast: f(T({ V4: 1.5, V5: 1.5 })), thorough: f(T({ V4: 1.5, V5: 1.5 })), stjLoc: { img: -1 } }, 60), a2 = await quick({ fast: f({ V4: 1.5, V5: 1.5 }), thorough: f({ V4: 1.5, V5: 1.5 }), stjLoc: { img: -1 } }, 60), b = await quick({ fast: f(), thorough: f(), stjLoc: { img: -1 } }, 60);
  ok("early repolarisation, trace +1, unconfirmed printed copy +1.50: Consult (the copy cannot supply the margin)", a.dec === "consult" && a2.dec === "consult", `${s(a)} | ${s(a2)}`);
  ok("control: no printed copy: Consult at the cut-off", b.dec === "consult", s(b));
  const t = T({ V4: 1.5, V5: 1.5 }); const v = await quick({ fast: f(t), thorough: f(t), stjLoc: LOC, stjRead: table(t, t) }, 60);
  ok("control: the same +1.50 confirmed by two readers: YES", v.dec === "met", s(v));
});
kase("C43", "table", "confirmed numbers against unconfirmed rows", async (ok) => {
  const two = (v) => ({ stj: { II: v, III: v }, found: true, read: 2, agree: 2, a: { II: v, III: v }, b: { II: v, III: v }, same: false, errs: [] });
  const A = (st) => ({ fast: F({ L: { II: 1, III: 1 }, pm: st ? { stj: st } : {} }), thorough: F({ L: { II: 1, III: 1 }, pm: st ? { stj: st } : {} }), stjLoc: LOC, stjRead: two(1) });
  const a = await quick(A(T()), 60), a0 = await quick(A(null), 60);
  ok("II, III +1.00 confirmed by two readers; the main read's own copy says 0 everywhere: the confirmed numbers stay (YES, as without the copy)", a.dec === "met" && a0.dec === "met" && a.J.II === 1, `${s(a)} II=${a.J.II} | ${s(a0)}`);
  const tb = { I: 0, II: 1, III: 1, aVR: -0.5, aVL: -0.5, aVF: 1, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 };
  const B = (st) => ({ fast: F({ pm: st ? { stj: st } : {} }), thorough: F({ pm: st ? { stj: st } : {} }), stjLoc: LOC, stjRead: two(0) });
  const b = await quick(B(tb), 60), b0 = await quick(B(null), 60);
  ok("II, III 0.00 confirmed; the main copy says +1 with matching limb rows: no YES from the copy (NO, as without it)", b.dec === "not_met" && b0.dec === "not_met" && b.J.II === 0, `${s(b)} II=${b.J.II} | ${s(b0)}`);
  const E = await (async () => { const o = await h.open({ fast: F({}) }); const r = await o.page.evaluate(() => [window.__einthoven({ I: 0, II: 1, III: 1, aVR: 0, aVL: 0, aVF: 0 }, ["II", "III"]), window.__einthoven({ I: 0, II: 1, III: 1, aVR: -0.5, aVL: -0.5, aVF: 1.4 }, ["II", "III"]), window.__einthoven({ I: 1, II: 1, III: 1, aVR: -1, aVL: 0, aVF: 1 }, ["I", "II", "III"])]); await o.ctx.close(); return r; })();
  ok("limb-lead arithmetic: confirmed leads are never 'corrected'; one wrong unconfirmed row still is; confirmed leads that do not add up are reported", E[0].ok === false && E[0].why === "unconfirmed" && E[1].ok === true && E[1].out.join() === "aVF" && E[2].ok === false && E[2].why === "inconsistent", JSON.stringify(E.map((e) => [e.ok, e.why, e.out])));
});
kase("C44", "table", "two different copies of the printed table", async (ok) => {
  const A = () => F({ L: { V4: 1, V5: 1 }, pm: { stj: T() } }), B = () => F({ L: { V4: 1, V5: 1 }, pm: { stj: T({ V4: 1, V5: 1 }) } });
  const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), thorough: F({ L: { V4: 1, V5: 1 } }), stjLoc: { img: -1 } });
  const x = await quick(m([A(), B()]), 60), y = await quick(m([B(), A()]), 60), c = await quick(m([B(), B()]), 60);
  ok("reader 1 copies V4, V5 as 0.00 and reader 2 as 1.00: Consult 'printed numbers not confirmed' in either order", x.dec === "consult" && y.dec === "consult" && /not confirmed/.test(x.crit) && /not confirmed/.test(y.crit), `${s(x)} | ${s(y)}`);
  ok("control: both copies say 1.00: no 'read differently' consult", !/not confirmed/.test(c.crit), s(c));
});
kase("C46", "table", "a third decimal is never rounded up", async (ok) => {
  const src = fs.readFileSync((APP || ROOT) + "/netlify/edge-functions/read.js", "utf8"); const m = src.match(/const stjNum = \(v\) => \{[\s\S]*?\n\};/); const stjNum = new Function(m[0] + "; return stjNum;")();
  ok("server: 0.995 -> 0.99, 0.994 -> 0.99, 1.005 -> 1, -0.999 -> -0.99, 0.29 -> 0.29, 2.5 -> 2.5, '−1,25' -> -1.25", stjNum("0.995") === 0.99 && stjNum("0.994") === 0.99 && stjNum("1.005") === 1 && stjNum("-0.999") === -0.99 && stjNum("0.29") === 0.29 && stjNum("2.5") === 2.5 && stjNum("\u22121,25") === -1.25, [stjNum("0.995"), stjNum("1.005"), stjNum("-0.999"), stjNum("0.29"), stjNum("\u22121,25")].join(" "));
  const rd = (v) => ({ stj: { V4: v, V5: v }, found: true, read: 2, agree: 2, a: { V4: v, V5: v }, b: { V4: v, V5: v }, same: false, errs: [] });
  const a = await quick({ fast: F({}), stjLoc: LOC, stjRead: rd(0.995) }, 60), c = await quick({ fast: F({}), stjLoc: LOC, stjRead: rd(1) }, 60);
  ok("app: two readers send 0.995 for V4, V5: used as 0.99, NO (before: 1.00, immediate YES)", a.dec === "not_met" && a.J.V4 === 0.99, s(a) + " V4=" + a.J.V4);
  ok("control: 1.00 from both readers: YES", c.dec === "met" && c.J.V4 === 1, s(c));
});


// ================================ found by the independent re-check of the fixes (v7.10) ================================
kase("R01", "recheck", "one reader's printed table that only 'adds up'", async (ok) => {
  const tb = { I: 0, II: 1.2, III: 1.2, aVR: -0.6, aVL: -0.6, aVF: 1.2, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 };
  const a = await quick({ fast: F({ pm: { stj: tb } }), thorough: F({ pm: { stj: tb } }), stjLoc: { img: -1 } }, 60), c = await quick({ fast: F({}), stjLoc: { img: -1 } }, 60);
  ok("flat photo, ONE reader copies a limb table that adds up (II, III, aVF +1.2), no close-up table: not a YES (before: immediate YES, '6 verified')", a.dec !== "met" && a.ver === 0, s(a) + " verified " + a.ver);
  ok("control: no copy: NO", c.dec === "not_met", s(c));
  const two = (o) => ({ stj: o, found: true, read: 2, agree: 2, a: o, b: o, same: false, errs: [] });
  const v = await quick({ fast: F({ pm: { stj: tb } }), thorough: F({ pm: { stj: tb } }), stjLoc: LOC, stjRead: two({ II: 1.2, III: 1.2 }) }, 60);
  ok("control: II and III confirmed by two readers: the other limb leads follow from them, YES", v.dec === "met" && v.ver >= 6, s(v) + " verified " + v.ver);
});
kase("R02", "recheck", "age removed while a reading is picked up", async (ok) => {
  const hold = { fast: true }; const o = await h.open({ hold, fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); await clearAge(o.page); hold.fast = false; await o.page.waitForTimeout(8000); const r = await see(o.page); await o.ctx.close();
  ok("app reopened, age cleared while 'Picking up your reading…': no result (before: YES 'confirmed by 2 reads', 'Patient ? M')", !r.shown && r.age === "" && /Age or sex was removed/.test(r.status), `shown ${r.shown} | ${r.status}`);
});
kase("R03", "recheck", "no signal and 'Read again anyway'", async (ok) => {
  const hold = { thorough: true }; const o = await h.open({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }), hold });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900);
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(500); await o.ctx.setOffline(true); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(1200);
  const r2 = await see(o.page); await nudge(o.page); const r3 = await see(o.page); await o.ctx.setOffline(false); hold.thorough = false; await settle(o.page, 14000); const r4 = await see(o.page); await o.ctx.close();
  ok("offline: 'No connection', and the possible STEMI stays 'being confirmed' in the box and the handover, also after a redraw", /No connection/.test(r2.status) && r2.big === "Possible STEMI" && !/YES, activate/.test(r2.hand) && r3.big === "Possible STEMI", `${r2.big} | ${r3.big} | ${hd(r2)}`);
  ok("back online the same second read finishes: YES confirmed by 2 reads", r4.big === "YES" && /2 reads agree on ST findings/.test(r4.sub), `${r4.big} ${r4.sub}`);
});
kase("R04", "recheck", "lead check that answers while the table check is waited for", async (ok) => {
  const L10 = LEADS.filter((k) => k !== "III" && k !== "aVF"); let relS; const o = await h.open({ fast: F({ L: { II: 1 } }), holdStj: new Promise((r) => { relS = r; }) }); let relL; const g = new Promise((r) => { relL = r; });
  await front(o.page, async (route, body) => { if (body.leads) { await g; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ leads: L10, a: L10, b: L10, errs: [] }) }); return true; } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(8500); relL(); await o.page.waitForTimeout(2500); relS(); await done(o.page); await settle(o.page, 12000); const r = await see(o.page); await o.ctx.close();
  const c = await quick({ fast: F({ L: { II: 1 } }), leads: { leads: L10, a: L10, b: L10, errs: [] } }, 60);
  ok("II +1 with III and aVF not in the photo; the lead check answers after its own wait but before the result is made: used (Consult, as on time), no 'still running' note left", r.dec === c.dec && c.dec === "consult" && !/still running/.test(r.all), `${s(r)} | on time: ${s(c)}`);
});
kase("R05", "recheck", "interrupted Double-check: the mark stays and Analyze always runs it again", async (ok) => {
  const hold = { fast: true }; const o = await h.open({ storage: DBL, hold, q: { fast: [F({ omi: ["Wellens"] })] }, fast: F({}), thorough: F({}) });
  await front(o.page, async (route, body, n) => { if (n === 2) await new Promise(() => {}); return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); await settle(o.page, 12000); const r = await see(o.page);
  ok("the one picked-up read names a pattern, so a second read runs: the result still says the Double-check did not finish (amber, not a plain NO)", r.dec === "not_met" && /only ONE of its two reads/.test(r.all) && /Double-check did not finish/.test(r.omni), s(r) + " | " + r.omni.slice(30, 90));
  await reopen(o.page); await o.page.waitForTimeout(800); const n1 = o.log.posts.filter((p) => p.kind === "fast").length; await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(2500); const n2 = o.log.posts.filter((p) => p.kind === "fast").length; await o.ctx.close();
  ok("after another reopen, Analyze still runs the Double-check (2 new reads), not 'Nothing changed'", n2 - n1 === 2, `${n1} -> ${n2}`);
});
kase("R06", "recheck", "Double-check: only one reader saw the calibration pulse", async (ok) => {
  const A = (cal) => F({ L: { II: 2, III: 2 } }, { cal }); const m = (q) => ({ storage: Object.assign({}, DBL, G(20)), q: { fast: q }, fast: A(null), thorough: A(null) });
  const x = await quick(m([A(20), A(null)]), 60), y = await quick(m([A(null), A(20)]), 60), z = await quick(m([A(null), A(null)]), 60);
  ok("crew gain 20, II and III 2 boxes (= 1 mm): the same value and answer whichever reader saw the pulse, or neither", x.J.II === 1 && y.J.II === 1 && z.J.II === 1 && x.dec === y.dec && y.dec === z.dec, `${s(x)} II=${x.J.II} | ${s(y)} II=${y.J.II} | ${s(z)} II=${z.J.II}`);
});
kase("R07", "recheck", "odd reader replies", async (ok) => {
  const lk = (j, b) => ({ cal: 10, L: { V4: { n: 2, b, j, q: "c", w: "" }, V5: { n: 2, b, j, q: "c", w: "" } } });
  const a = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(0.5, ["1", "1"]) }, 60), b = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(1, [0.5, 0.5]) }, 60);
  ok("second look: beats sent as text count, and when the median and the beats contradict each other the higher one is used (Consult, never a quiet NO)", a.dec === "consult" && b.dec === "consult", `${s(a)} | ${s(b)}`);
  const f = () => { const x = F({ L: { II: 2, III: 2 } }); x.L.ii = x.L.II; x.L.iii = x.L.III; delete x.L.II; delete x.L.III; return x; }; const c = await quick({ fast: f(), thorough: f() }, 60);
  ok("measurements sent under 'ii' and 'iii' are used (YES), not dropped", c.dec === "met" && c.J.II === 2, s(c) + " II=" + c.J.II);
});
kase("R08", "recheck", "age removed while a re-read runs", async (ok) => {
  const sc = { fast: F({ L: { II: 2, III: 2 } }), thorough: F({ L: { II: 2, III: 2 } }), hold: {} }; const o = await run(sc, 45, "Male", pic("A")); const r0 = await see(o.page);
  sc.hold.fast = true; await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(500); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(1500);
  await clearAge(o.page); const r1 = await see(o.page); sc.hold.fast = false; await o.page.waitForTimeout(7000); const r2 = await see(o.page);
  await setAge(o.page, 45); await settle(o.page, 12000); const r3 = await see(o.page); await o.ctx.close();
  ok("YES on screen, re-read running, age removed: the old YES is taken off the screen at once, and nothing is shown when the read ends", r0.dec === "met" && !r1.shown && !r2.shown, `${r1.shown} ${r2.shown} | ${r2.status}`);
  ok("age entered again: the result comes back for that age", r3.shown && r3.dec === "met" && r3.age === "45", s(r3));
});

const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: reopen, flow, read, table, recheck."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 3;
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++]; try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\nround2: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
