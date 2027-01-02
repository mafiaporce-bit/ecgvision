// Tests for the 27 Critical bugs found by the independent check of v7.6 (31 Dec 2026). One case per bug, same IDs (C01–C27).
// Each case repeats the steps that showed the bug and checks the SAFE result, plus a control that a true finding still shows.
// Made-up data only: scripted AI answers and the synthetic picture. No key, no internet, no patient data.
// Usage: node tests/critical.test.mjs [app dir|.] [C01,C02,... | group name]   groups: photo, edit, read
import { openArchivedScores } from "./archived-scores.mjs";
import fs from "node:fs";
import { start, report, lead, LEADS, PHOTO, pressAnalyze } from "./harness.mjs";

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
  return { dec: shown ? st.decision : undefined, big: shown ? q("#report .stemi .a") : "", sub: q("#report .stemi .dz-sub"), crit: shown ? st.criterion || "" : "", J, box: q("#report .stemi"), omni: q("#report .omni"), all: shown ? q("#report") : "", status: q("#status"), checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), warnings: st.warnings || [], hand: d && shown && window.__handover ? window.__handover() : "", shown, age: document.getElementById("age").value, sex: document.getElementById("sex").value, thumbs: document.querySelectorAll("#thumbs .thumb").length, ver: ((d && d._stjVerified) || []).length }; });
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

// ================================ wrong photo or wrong patient ================================
kase("C11", "photo", "printed table from another photo", async (ok) => {
  const t = T();
  // Since 7.13 the crew says in the photo review whether the photos are one ECG. Crew "one ECG" but the reader read a second, later ECG:
  // no answer is given, and (7.14) the leads over the cut-off are named. Crew "different ECGs, photo 2 is the latest": photo 2 is read.
  const two = { mi: 2, ser: ["later ECG: new ST elevation V4-V5"] }, files = () => [pic("p1"), pic("p2")];
  const o1 = await run({ fast: F({ L: { V4: 2, V5: 2 } }, two), stjLoc: LOC, stjRead: table(t, t) }, 60, "Male", files());
  const t1 = await o1.page.evaluate(() => document.getElementById("report").innerText.replace(/\s+/g, " ")); await o1.ctx.close();
  ok("the reader read another ECG than the crew confirmed: no reading, and V4, V5 over the cut-off are named with the UMOC call, never a NO", /No reading was made/.test(t1) && /ST elevation at or over the cut-off in V4, V5/.test(t1) && /call UMOC/.test(t1) && !/No activation criterion met/.test(t1), t1.slice(0, 300));
  let r = await quick({ medic: { grouping: "several", latest: 1 }, fast: F({ L: { V4: 2, V5: 2 } }), stjLoc: LOC }, 60, "Male", files());
  ok("two ECGs of one patient: ST elevation measured on photo 2, the latest, is the answer and is not wiped by photo 1", r.dec === "met" && r.J.V4 === 2, s(r) + " V4=" + r.J.V4 + " verified " + r.ver);
  r = await quick({ fast: F({ L: { V4: 2, V5: 2 } }), stjLoc: LOC, stjRead: table(t, t) }, 60, "Male", [pic("p1"), pic("p2")]);
  ok("two photos and the reader does not say which one it measured: the table is not used as exact", r.dec !== "not_met" && r.ver === 0, s(r));
  r = await quick({ fast: F({}, { mi: 2 }), stjLoc: LOC, stjRead: table(T({ V4: 2, V5: 2 }), T({ V4: 2, V5: 2 })) }, 60, "Male", [pic("p1"), pic("p2")]);
  ok("the reverse: an old table with ST elevation does not give YES on a flat newer ECG", r.dec !== "met" && r.ver === 0, s(r));
  r = await quick({ fast: F({}, { mi: 1 }), stjLoc: LOC, stjRead: table(T({ V4: 2, V5: 2 }), T({ V4: 2, V5: 2 })) }, 60, "Male", [pic("p1"), pic("p2")]);
  ok("control: the table on the SAME photo that was measured is still used (verified YES)", r.dec === "met" && r.ver === 12, s(r) + " verified " + r.ver);
  r = await quick({ fast: F({}, { mi: 0 }), stjLoc: LOC, stjRead: table(T({ V4: 2, V5: 2 }), T({ V4: 2, V5: 2 })) }, 60, "Male", [pic("p1"), pic("p2")]);
  ok("control: two pages of ONE recording: the table is used", r.dec === "met" && r.ver === 12, s(r));
  r = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(T({ V4: 2, V5: 2 }), T({ V4: 2, V5: 2 })) });
  ok("control: one photo: the table is used as before", r.dec === "met" && r.ver === 12, s(r));
});
kase("C12", "photo", "one reader says mixed patients", async (ok) => {
  const A = F({ L: { II: 2, III: 2 } }), B = F({ L: nul() }, { same: 0, same_why: "A and B age conflict", vis: [] });
  for (const [name, q] of [["sound reader first", [A, B]], ["mixed-patient reader first", [B, A]]]) {
    const r = await quick({ storage: DBL, q: { fast: q.slice() }, fast: A, thorough: A }, 55, "Male", [pic("a"), pic("b")]);
    ok(`Double-check, ${name}: the mixed-patient block stays, no YES, no second read`, r.big === "" && /different patients/.test(r.all) && r.dec === "consult" && !r.posts.includes("thorough") && !r.posts.includes("look"), (r.big || r.all.slice(0, 60)) + " reads " + r.posts);
  }
  const r = await quick({ fast: A, thorough: F({ L: nul() }, { same: 0, same_why: "names differ", vis: [] }) }, 55, "Male", [pic("a"), pic("b")]);
  ok("the second read says mixed patients: the block is shown, not a YES", r.big === "" && /different patients/.test(r.all), r.big || r.all.slice(0, 60));
});
kase("C13", "photo", "two tabs", async (ok) => {
  const hold = { thorough: true };
  const A = await h.open({ fast: F({ L: { II: 2, III: 2 } }), hold }); await patient(A.page, 55, "Male"); await add(A.page, pic("A")); await A.page.waitForTimeout(500); await tap(A.page); await done(A.page); await A.page.waitForTimeout(700);
  const B = await h.open({ fast: F({}) }, A.ctx); await B.page.waitForTimeout(900); await newPatient(B.page);
  await patient(B.page, 35, "Female"); await add(B.page, pic("B")); await B.page.waitForTimeout(600); await tap(B.page); await done(B.page); await settle(B.page, 5000);
  const b1 = await see(B.page); hold.thorough = false; await A.page.waitForTimeout(5000); const a1 = await see(A.page);
  await reload(B.page); await settle(B.page, 6000); const b2 = await see(B.page);
  ok("tab A's own late result still shows in tab A", a1.big === "YES", s(a1));
  ok("tab B reopened: female 35 keeps her own NO (tab A's YES is not attached to her)", b1.dec === "not_met" && b2.dec === "not_met" && b2.age === "35" && b2.sex === "Female" && b2.thumbs === 1, `before ${s(b1)} / after ${b2.age}${b2.sex[0]} ${s(b2)}`);
  await A.ctx.close();
  // the variant from the report: two EMPTY tabs opened first, nobody taps New patient
  const hold2 = { thorough: true }; const A2 = await h.open({ fast: F({ L: { II: 2, III: 2 } }), hold: hold2 }); const B2 = await h.open({ fast: F({}) }, A2.ctx); await B2.page.waitForTimeout(600);
  await patient(A2.page, 55, "Male"); await add(A2.page, pic("A")); await A2.page.waitForTimeout(500); await tap(A2.page); await done(A2.page); await A2.page.waitForTimeout(700);
  await patient(B2.page, 35, "Female"); await add(B2.page, pic("B")); await B2.page.waitForTimeout(600); await tap(B2.page); await done(B2.page); await settle(B2.page, 5000);
  hold2.thorough = false; await A2.page.waitForTimeout(5000); await reload(B2.page); await settle(B2.page, 6000); const b3 = await see(B2.page);
  ok("two empty tabs, no New patient: tab B reopened still shows its own patient, photo and NO", b3.dec === "not_met" && b3.age === "35" && b3.sex === "Female", `${b3.age}${(b3.sex || "?")[0]} ${s(b3)}`);
  await A2.ctx.close();
});
kase("C14", "photo", "photo replaced during the read", async (ok) => {
  const hold = { fast: true }; const o = await h.open({ q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({ L: { II: 2, III: 2 } }), hold });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(1500);
  await o.page.click("#thumbs .thumb button:not(.rot)"); await add(o.page, pic("B")); await o.page.waitForTimeout(600); hold.fast = false; await idle(o.page); await o.page.waitForTimeout(2500);
  const a = await see(o.page);
  ok("photo A replaced by photo B while A was being read: A's answer is NOT shown beside B", !a.shown, s(a) + " | " + a.status.slice(0, 70));
  await tap(o.page); await done(o.page); await settle(o.page, 9000); const b = await see(o.page); const k = o.log.posts.filter((p) => p.kind === "fast").length;
  ok("Analyze then reads photo B itself (a second read is sent, B's own result shows)", k === 2 && b.dec === "met", `fast reads ${k}; ${s(b)}`);
  await o.ctx.close();
});
kase("C15", "photo", "photo changed after the result", async (ok) => {
  const o = await run({ fast: F({}) }, 55, "Male", pic("A")); const a0 = await see(o.page);
  await o.page.click("#thumbs .thumb button:not(.rot)"); await add(o.page, pic("B")); await o.page.waitForTimeout(900); const a = await see(o.page);
  ok("result of photo A, then photo A removed and photo B added: the old result is gone", a0.big === "NO" && !a.shown && a.thumbs === 1, s(a));
  await reload(o.page); const b = await see(o.page);
  ok("app reopened: photo B is back WITHOUT a result", !b.shown && b.thumbs === 1 && b.age === "55", s(b) + " photos " + b.thumbs);
  await o.ctx.close();
  const p = await run({ fast: F({ L: { II: 2, III: 3, aVF: 2.5 } }) }, 55, "Male", pic("A")); await p.page.waitForTimeout(700); await reload(p.page); await settle(p.page, 5000); const c = await see(p.page);
  ok("control: nothing changed, app reopened: the same result comes back with its photo", c.big === "YES" && c.thumbs === 1, s(c));
  await p.ctx.close();
});
kase("C16", "photo", "same file name, size and date", async (ok) => {
  const o = await h.open({ q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) }); await patient(o.page, 55, "Male");
  const put = (tag) => o.page.evaluate(async ([b64, t]) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const f = new File([bin, new TextEncoder().encode(t)], "ECG.jpg", { type: "image/jpeg", lastModified: 1798729200000 }); const dt = new DataTransfer(); dt.items.add(f); const i = document.getElementById("fileInput"); i.files = dt.files; i.dispatchEvent(new Event("change", { bubbles: true })); }, [buf.toString("base64"), tag]);
  await put("AAAA"); await tap(o.page); await done(o.page); await settle(o.page, 6000); const a = await see(o.page);
  await o.page.click("#thumbs .thumb button:not(.rot)"); await put("BBBB"); await o.page.waitForTimeout(700); await tap(o.page); await done(o.page); await settle(o.page, 9000);
  const r = await see(o.page), k = o.log.posts.filter((p) => p.kind === "fast").length;
  ok("a different photo with the same name, size and date gets its own read", a.big === "NO" && k === 2 && r.dec === "met", `fast reads ${k}; ${s(r)}`);
  await o.ctx.close();
  const p = await run({ fast: F({}) }, 55, "Male", pic("A")); await p.page.waitForTimeout(600); await tap(p.page); await p.page.waitForTimeout(1500); const c = await see(p.page);
  ok("control: tapping Analyze again with nothing changed sends no new read", p.log.posts.filter((x) => x.kind === "fast").length === 1 && /Nothing changed|Same photo/.test(c.all), c.all.slice(0, 80));
  await p.ctx.close();
});
kase("C17", "photo", "answer saved under the wrong patient details", async (ok) => {
  const L = { V2: 1.5, V3: 1.5 }; const o = await run({ fast: F({ L }) }, 35, "Male", pic("A")); const a = await see(o.page); await o.page.waitForTimeout(600);
  await setSex(o.page, "Female"); await settle(o.page); await o.page.waitForTimeout(900); const b = await see(o.page);
  await newPatient(o.page); await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 6000); const c = await see(o.page);
  ok("male 35 NO, corrected to female (YES), New patient, male 35 with the same photo: he gets NO, not her YES", a.dec === "not_met" && b.dec === "met" && c.dec === "not_met" && c.sex === "Male", `male ${s(a)} / female ${s(b)} / male again ${s(c)}`);
  await o.ctx.close();
  // the other way round: sex changed while the first read was still running
  const hold = { fast: true }; const p = await h.open({ fast: F({ L }), hold }); await patient(p.page, 35, "Female"); await add(p.page, pic("A")); await tap(p.page); await p.page.waitForTimeout(1500);
  await setSex(p.page, "Male"); hold.fast = false; await done(p.page); await settle(p.page); const m = await see(p.page);
  await newPatient(p.page); await patient(p.page, 35, "Female"); await add(p.page, pic("A")); await tap(p.page); await done(p.page); await settle(p.page); const f = await see(p.page);
  ok("sex changed to male during the read: the male answer is not given back later to a female 35", m.dec === "not_met" && f.dec === "met" && f.sex === "Female", `male ${s(m)} / female later ${s(f)}`);
  await p.ctx.close();
  // age only: 35 -> 45 -> New patient -> 35
  const q = await run({ fast: F({ L: { V2: 2, V3: 2 } }) }, 35, "Male", pic("A")); await q.page.waitForTimeout(600); await setAge(q.page, 45); await settle(q.page); await q.page.waitForTimeout(800); const y = await see(q.page);
  await newPatient(q.page); await patient(q.page, 35, "Male"); await add(q.page, pic("A")); await tap(q.page); await done(q.page); await settle(q.page); const z = await see(q.page);
  ok("age 35 -> 45 (YES) -> New patient -> 35 with the same photo: not the 45-year-old's YES", y.dec === "met" && z.dec === "consult", `45: ${s(y)} / 35 again: ${s(z)}`);
  await q.ctx.close();
});
kase("C23", "photo", "failed re-read after the sex was changed", async (ok) => {
  const hold = {}; const sc = { fast: F({ L: { V2: 1.5, V3: 1.5 } }), hold }; const o = await h.open(sc); await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const a = await see(o.page);
  await tap(o.page); await o.page.waitForTimeout(500); hold.fast = true; sc.jobError = { kind: "fast", body: { error: "network" } }; await o.page.click('button:has-text("Read again anyway")'); await o.page.waitForTimeout(1500);
  await setSex(o.page, "Female"); hold.fast = false; await idle(o.page); await o.page.waitForTimeout(1500); delete sc.jobError; await settle(o.page); const b = await see(o.page);
  ok("male 35 NO; re-read fails after the sex was changed to female: no handover that says 'Patient 35 F ... NO'", a.dec === "not_met" && !(/35 F/.test(b.hand) && /NOT met \(NO\)/.test(b.hand)) && b.dec !== "not_met", `${s(b)} | ${b.hand.slice(40, 150)}`);
  ok("the handover names the patient the answer was worked out for", /Patient 35 F/.test(b.hand) && b.dec === "met", b.hand.slice(40, 120) + " " + b.dec);
  await o.ctx.close();
});
kase("C26", "photo", "slow saved-result lookup crosses New patient", async (ok) => {
  const o = await run({ q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({ L: { II: 2, III: 2 } }) }, 55, "Male", pic("A")); await o.page.waitForTimeout(700);
  await newPatient(o.page); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await ready(o.page);
  // hold the phone's answer for the saved-result lookup
  await o.page.evaluate(() => { window.__g = []; const og = IDBObjectStore.prototype.get; IDBObjectStore.prototype.get = function (k) { const t = this.transaction; if (k === "readcache" && !window.__open) { let cb = null; Object.defineProperty(t, "oncomplete", { configurable: true, set(f) { cb = f; }, get() { return cb; } }); t.addEventListener("complete", () => window.__g.push(() => cb && cb.call(t))); } return og.call(this, k); }; });
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(900); const held = await o.page.evaluate(() => window.__g.length);
  await newPatient(o.page); await patient(o.page, 35, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(500);
  await o.page.evaluate(() => { window.__open = true; window.__g.forEach((f) => f()); }); await o.page.waitForTimeout(1500); const r = await see(o.page);
  ok("old patient's saved answer arrives late, after New patient and a new photo: it is not shown", held > 0 && !r.shown && r.age === "35", `held ${held}; ${r.age}${(r.sex || "?")[0]} shows ${s(r)}`);
  await tap(o.page); await done(o.page); await settle(o.page); const b = await see(o.page);
  ok("Analyze then reads the new patient's own photo", b.dec === "met" && o.log.posts.filter((p) => p.kind === "fast").length === 2, s(b));
  await o.ctx.close();
});
kase("C27", "photo", "mixed patients fill the calculators", async (ok) => {
  const A = F({ L: nul() }, { same: 0, same_why: "conflict", rate: null }), B = F({ rate: 135, L: { V4: lead(0, "u", "+", 12) } });
  const o = await run({ storage: DBL, q: { fast: [A, B] }, fast: B }, 30, "Male", [pic("a"), pic("b")]); const top = await see(o.page);
  await openArchivedScores(o.page); await o.page.waitForTimeout(400);
  const t = await o.page.evaluate(() => ({ pre: document.querySelectorAll("#page-calc .cpre:not(p .cpre)").length, hr: [...document.querySelectorAll("#page-calc input")].map((i) => i.value).filter(Boolean).join(",") }));
  ok("photos of mixed patients are blocked AND nothing from them is filled into the calculators", /different patients/.test(top.all) && t.hr === "", JSON.stringify(t));
  await o.ctx.close();
});

// ================================ after an edit, cancel or retry ================================
kase("C18", "edit", "sex corrected after two reads disagreed", async (ok) => {
  const sc = () => ({ fast: F({ L: { V2: 2.5, V3: 2.5 } }), thorough: F({ L: { V2: 1.5, V3: 1.5 } }) });
  const o = await run(sc(), 39, "Female"); const a = await see(o.page); await setSex(o.page, "Male"); await settle(o.page); const b = await see(o.page);
  const c = await quick(sc(), 39, "Male");
  ok("female 39 corrected to male: the same answer as when started as male (Consult, reads disagree), not NO", a.dec === "consult" && b.dec === "consult" && c.dec === "consult" && /disagree/i.test(b.crit), `female ${s(a)} / to male ${s(b)} / fresh male ${s(c)}`);
  await setSex(o.page, "Female"); await settle(o.page); const d = await see(o.page);
  ok("and back to female gives the female answer again", d.dec === a.dec && d.crit === a.crit, s(d));
  await o.ctx.close();
});
kase("C19", "edit", "age changed after a focused second look", async (ok) => {
  const sc = () => ({ fast: F({ L: { V1: 0.5, V2: 2 } }), look: lookR({ V1: [0.5, 0.5], V2: [2.5, 2.5] }) });
  const o = await run(sc(), 40); const a = await see(o.page); await setAge(o.page, 39); await settle(o.page); const b = await see(o.page); await o.ctx.close();
  const c = await quick(sc(), 39);
  ok("age 40 corrected to 39: the second look is judged against the new cut-off (Consult, like a fresh read), not NO", b.dec === "consult" && c.dec === "consult", `40 ${s(a)} / to 39 ${s(b)} / fresh 39 ${s(c)}`);
  // a lead that only comes close to the cut-off after the edit gets its second look then
  const p = await run({ fast: F({ L: { V2: 1.5, V3: 1.5 } }), look: lookR({ V2: [2, 2], V3: [2, 2] }) }, 39); const looks0 = p.log.posts.filter((x) => x.kind === "look").length;
  await setAge(p.page, 45); await settle(p.page); const e = await see(p.page);
  ok("age 39 -> 45: V2/V3 are now close to the cut-off and get a second look, which changes NO to Consult", looks0 === 0 && p.log.posts.filter((x) => x.kind === "look").length === 1 && e.dec === "consult", `${s(e)} looks ${p.log.posts.filter((x) => x.kind === "look").length}`);
  await p.ctx.close();
});
kase("C20", "edit", "pacemaker setting and result after reopening", async (ok) => {
  const dev = (p) => p.click('.devchip[data-dev="Pacemaker"]');
  const o = await h.open({ fast: F({ qrs_ms: 130 }) }); await patient(o.page, 55, "Male"); await dev(o.page); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await done(o.page); await settle(o.page); const a = await see(o.page);
  await dev(o.page); await o.page.waitForTimeout(700); const b = await see(o.page); await reload(o.page); const c = await see(o.page), on = await o.page.getAttribute('.devchip[data-dev="Pacemaker"]', "aria-pressed");
  ok("Pacemaker on (Consult), turned off (NO), app reopened: the setting and the answer agree", a.dec === "consult" && b.dec === "not_met" && ((on === "false" && c.dec === "not_met") || (on === "true" && c.dec === "consult")), `reopened: pacemaker ${on}, ${s(c)}`);
  await dev(o.page); await o.page.waitForTimeout(700); await reload(o.page); const d = await see(o.page), on2 = await o.page.getAttribute('.devchip[data-dev="Pacemaker"]', "aria-pressed");
  ok("turned on again and reopened: Pacemaker on with Consult", on2 === "true" && d.dec === "consult", `pacemaker ${on2}, ${s(d)}`);
  await o.ctx.close();
});
kase("C21", "edit", "Cancel thorough read", async (ok) => {
  const hold = { thorough: true }; const o = await h.open({ fast: F({ L: { II: 1, III: 1 } }), hold }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(800);
  await o.page.click('button:text-is("Cancel thorough read")'); await o.page.waitForTimeout(600); const a = await see(o.page); await nudge(o.page); const b = await see(o.page);
  ok("a YES exactly at the cut-off whose second read was cancelled is Consult at once, and stays the same after tapping Sex", a.dec === "consult" && b.dec === "consult" && /cancelled/.test(a.status), `cancel ${s(a)} / tap ${s(b)}`);
  await reload(o.page); const c = await see(o.page);
  ok("and after the app is reopened", c.dec === "consult" || c.big === "Possible STEMI", s(c));
  await o.ctx.close();
  const hold2 = { thorough: true }; const p = await h.open({ fast: F({ L: { II: 2, III: 3, aVF: 2.5 } }), hold: hold2 }); await patient(p.page, 55, "Male"); await add(p.page, pic("A")); await tap(p.page); await done(p.page); await p.page.waitForTimeout(800);
  await p.page.click('button:text-is("Cancel thorough read")'); await p.page.waitForTimeout(600); const d = await see(p.page);
  ok("control: a clear STEMI whose second read was cancelled stays YES, marked 'not double-checked'", d.big === "YES" && /not double-checked/.test(d.box), s(d));
  await p.ctx.close();
});
kase("C22", "edit", "Run thorough read after a failure", async (ok) => {
  const failed = page => page.waitForFunction(() => window.__last()?._bgFailed &&
    document.querySelector("#bgCard button")?.textContent === "Run thorough read", null, { timeout: 40000 });
  const retried = page => page.waitForFunction(() => window.__last()?._mode === "thorough", null, { timeout: 40000 });
  const fl = [null, 0, 0, 0, 0, 1, 0, 0, 0]; const sc = { fast: F({ L: { II: 1, III: 1 }, fl }), thorough: F({}), jobError: { kind: "thorough", body: { error: "network" } } };
  const o = await h.open(sc); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await failed(o.page); const a = await see(o.page);
  delete sc.jobError; await o.page.click('button:text-is("Run thorough read")'); await retried(o.page); await settle(o.page); const b = await see(o.page); await o.ctx.close();
  const control = await run({ fast: F({ L: { II: 1, III: 1 }, fl }), thorough: F({}) }, 55);
  await retried(control.page); const c = await see(control.page); await control.ctx.close();
  ok("second read fails, 'Run thorough read' finds nothing: the answer is Consult like the automatic path, not NO", a.dec === "consult" && b.dec === "consult" && c.dec === "consult", `failed ${s(a)} / retry ${s(b)} / automatic ${s(c)}`);
  const sc2 = { hold: { thorough: true }, fast: F({ L: { II: 2, III: 3, aVF: 2.5 } }), jobError: { kind: "thorough", body: { error: "network" } } };
  const p = await h.open(sc2); await patient(p.page, 55, "Male"); await add(p.page, pic("A")); await tap(p.page); await done(p.page); await p.page.waitForTimeout(4700);
  const pending = await see(p.page);
  ok("a still-running second check is provisional even after 4.5 seconds", pending.big === "Possible STEMI" && !/not double-checked/.test(pending.box), s(pending));
  sc2.hold.thorough = false; await failed(p.page); const d = await see(p.page);
  delete sc2.jobError; await p.page.click('button:text-is("Run thorough read")'); await retried(p.page); await settle(p.page); const e = await see(p.page);
  ok("control: clear STEMI, second read fails (YES not double-checked), retry agrees: YES confirmed by 2 reads", /not double-checked/.test(d.box) && e.big === "YES" && /2 reads agree on ST findings/.test(e.sub), `failed ${s(d)} / retry ${s(e)} ${e.sub}`);
  await p.ctx.close();
});
kase("C25", "edit", "Double-check after an edit", async (ok) => {
  const A = () => F({ L: { V2: 1.5, V3: 1.5 } }), B = () => F({});
  const o = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: B() }, 39); const a = await see(o.page); await setSex(o.page, "Female"); await settle(o.page); const b = await see(o.page); await o.ctx.close();
  const c = await quick({ storage: DBL, q: { fast: [A(), B()] }, fast: B() }, 39, "Female");
  ok("Double-check, male 39 (NO) corrected to female: Consult because one read alone meets her cut-off, as in a fresh read", a.dec === "not_met" && b.dec === "consult" && c.dec === "consult", `male ${s(a)} / to female ${s(b)} / fresh female ${s(c)}`);
});

// ================================ reading the ECG ================================
kase("C01", "read", "one posterior lead", async (ok) => {
  for (const [k, v] of [["V7", 0.5], ["V8", 2], ["V9", 1]]) { const r = await quick({ fast: F({}, { xl: { [k]: [v, "u"] } }) }); ok(`${k} +${v} mm alone is Consult, not NO`, r.dec === "consult" && /posterior|LCx/i.test(r.crit), s(r)); }
  let r = await quick({ fast: F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }) }); ok("control: V7 and V8 +0.5 still meet criterion (iii)", r.dec === "met", s(r));
  r = await quick({ fast: F({}, { xl: { V7: [0, "u"], V8: [0, "u"], V9: [0, "u"] } }) }); ok("control: V7–V9 recorded and flat stays NO", r.dec === "not_met", s(r));
});
kase("C02", "read", "unconfirmed printed number at another gain", async (ok) => {
  const r = await quick({ storage: G(20), fast: F({ L: { V2: 3.5, V3: 3.5 }, pm: { stj: { V2: 2, V3: 2 } } }, { cal: 20 }) }), c = await quick({ storage: G(20), fast: F({ L: { V2: 3.5, V3: 3.5 } }, { cal: 20 }) });
  ok("gain 20, trace 1.75 mm, unconfirmed printed 2.00: Consult (the trace is cut down to 1.5, not rounded up to 2)", r.dec === "consult" && c.dec === "consult" && r.ver === 0, `with printed ${s(r)} / without ${s(c)}`);
});
kase("C03", "read", "two table readers 0.01 mm apart", async (ok) => {
  const A = T({ V4: 1, V5: 1 }), B = T({ V4: 0.99, V5: 0.99 });
  const x = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(A, B) }), y = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(B, A) });
  ok("readers print 1.00 and 0.99: the same answer whichever is first, and it is Consult", x.dec === "consult" && y.dec === "consult", `A first ${s(x)} / B first ${s(y)}`);
  const x2 = await quick({ fast: F({}), stjLoc: LOC, stjRead: oldTable(A, B) }), y2 = await quick({ fast: F({}), stjLoc: LOC, stjRead: oldTable(B, A) });
  ok("also with an OLD server file that still accepts the 0.01 difference", x2.dec === "consult" && y2.dec === "consult", `A first ${s(x2)} / B first ${s(y2)}`);
  const z = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(T({ V4: 1, V5: 1 }), T({ V4: 1, V5: 1 })) });
  ok("control: both readers print 1.00: verified YES", z.dec === "met" && z.ver === 12, s(z));
  const src = fs.readFileSync(new URL("../netlify/edge-functions/read.js", import.meta.url), "utf8");
  ok("server file: two readers agree only on the same printed hundredths", /Math\.round\(x \* 100\) === Math\.round\(y \* 100\)/.test(src) && !/Math\.abs\(x - y\) <= 0\.015/.test(src));
});
kase("C04", "read", "three different printed numbers", async (ok) => {
  let r = await quick({ fast: F({ pm: { stj: T({ V4: 2, V5: 2 }) } }), stjLoc: LOC, stjRead: table(T({ V4: 1, V5: 1 }), T({ V4: 1.5, V5: 1.5 })) });
  ok("main copy 2.00, readers 1.00 and 1.50 (all above the cut-off), flat trace: Consult, not NO", r.dec === "consult" && /STJ/.test(r.crit + r.all), s(r));
  r = await quick({ fast: F({ pm: { stj: T({ V4: 0.3, V5: 0.2 }) } }), stjLoc: LOC, stjRead: table(T({ V4: 0.1, V5: 0.4 }), T({ V4: 0.2, V5: 0.3 })) });
  ok("control: three different numbers that are all far below the cut-off stay NO", r.dec === "not_met", s(r));
});
kase("C05", "read", "second look at another gain", async (ok) => {
  const r = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lookR({ V4: [0.5, 0.5], V5: [0.5, 0.5] }, 5) });
  ok("first read 0.5 box at gain 10, second look 0.5 box at gain 5 (= 1 mm): Consult, not NO", r.dec === "consult", s(r));
  const c = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lookR({ V4: [0.5, 0.5], V5: [0.5, 0.5] }) });
  ok("control: the same second look at gain 10 agrees: NO", c.dec === "not_met", s(c));
});
kase("C06", "read", "unsafe tracing and the extra criteria", async (ok) => {
  const qa = { qa: [0, "Severe noise"] };
  const a = await quick({ fast: F({}, { ...qa, xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }) }), b = await quick({ fast: F({ L: { I: -1, II: -1, III: -1, aVL: -1, aVF: -1, V5: -1, aVR: lead(1, "i", "-") } }, qa) });
  ok("tracing 'not safely measurable' + V7/V8: Consult and a new 12-lead, not YES", a.dec === "consult" && /not measure|could not measure/i.test(a.crit), s(a));
  ok("tracing 'not safely measurable' + left main picture: Consult, not YES", b.dec === "consult", s(b));
  const c = await quick({ fast: F({}, qa) });
  ok("tracing 'not safely measurable' and nothing found: 'Retake ECG', not NO", c.big === "Retake ECG" && c.dec === "consult" && !/Transport to the nearest appropriate facility/.test(c.box), s(c));
  const d = await quick({ fast: F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }) });
  ok("control: a clear tracing with V7/V8 is still YES", d.dec === "met", s(d));
});
kase("C07", "read", "monitor banner and unrelated words", async (ok) => {
  let r = await quick({ fast: F({ pm: { interp: ["*** MEETS ST ELEVATION MI CRITERIA *** NO PREVIOUS ECG AVAILABLE"] } }) });
  ok("STEMI banner on the same line as 'NO PREVIOUS ECG AVAILABLE' still counts: Consult, not NO", r.dec === "consult" && /monitor/i.test(r.crit), s(r));
  r = await quick({ fast: F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Normal ECG", "No abnormal ST findings"] } }) });
  ok("'Normal ECG' still counts when another line says 'No abnormal ST findings': photo YES becomes Consult", r.dec === "consult" && /Normal ECG/.test(r.crit), s(r));
  r = await quick({ fast: F({ pm: { interp: ["No ST elevation MI criteria met", "Sinus rhythm"] } }) });
  ok("control: 'No ST elevation MI criteria met' is not a STEMI banner (NO stays NO)", r.dec === "not_met", s(r));
  r = await quick({ fast: F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Abnormal ECG", "ST elevation, consider anterior injury"] } }) });
  ok("control: 'Abnormal ECG' is not read as 'Normal ECG'", r.dec !== "consult" || !/Normal ECG/.test(r.crit), s(r));
  r = await quick({ fast: F({ L: { II: 2, III: 2 }, pm: { interp: ["No evidence of left ventricular hypertrophy"] } }) });
  ok("'No evidence of left ventricular hypertrophy' does not switch LVH on", !/LVH/.test(r.crit), s(r));
  r = await quick({ fast: F({ L: { II: 2, III: 2 }, pm: { interp: ["Left ventricular hypertrophy"] } }) });
  ok("control: a plain 'Left ventricular hypertrophy' line still gives Consult", r.dec === "consult" && /LVH/.test(r.crit), s(r));
});
kase("C08", "read", "monitor banner sent as one text", async (ok) => {
  const a = await quick({ fast: F({ omi: ["Aslanger"] }), thorough: FULL({ printed: { interpretation: "*** MEETS ST ELEVATION MI CRITERIA ***" } }) }, 55), b = await quick({ fast: F({ omi: ["Aslanger"] }), thorough: FULL({ printed: { interpretation: ["*** MEETS ST ELEVATION MI CRITERIA ***"] } }) }, 55);
  ok("the banner counts whether the full-format reader sends it as text or as a list", a.dec === "consult" && b.dec === "consult" && /monitor/i.test(a.crit), `text ${s(a)} / list ${s(b)}`);
});
kase("C09", "read", "Double-check and the printed LBBB line", async (ok) => {
  const A = () => F({ L: { V4: 2, V5: 2 } }), B = () => F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Left bundle branch block"] } }), t = T({ V4: 2, V5: 2 });
  const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), stjLoc: LOC, stjRead: table(t, t) }); const x = await quick(m([A(), B()])), y = await quick(m([B(), A()]));
  ok("only one of the two readers copied 'Left bundle branch block': Consult in either order", x.dec === "consult" && y.dec === "consult" && /LBBB/.test(x.crit), `A first ${s(x)} / B first ${s(y)}`);
});
kase("C10", "read", "reader says no lead is visible", async (ok) => {
  const r = await quick({ fast: F({ L: { V2: 4, V3: 4 } }, { vis: [] }), thorough: FULL({ L: { V2: 4, V3: 4 }, vis: [] }) });
  ok("the reader lists NO visible lead but still gives numbers: 'No reading', never YES", r.big === "No reading" && r.dec === "consult", s(r));
  const c = await quick({ fast: F({ L: { V2: 4, V3: 4 } }) });
  ok("control: the normal answer with all 12 leads listed is YES", c.dec === "met", s(c));
});
kase("C24", "read", "age 0 and children", async (ok) => {
  const o = await h.open({ fast: F({ L: { V2: 2, V3: 2 } }) }); await o.page.click("#ageBtn"); await o.page.waitForTimeout(200); await o.page.click('#keypad button:text-is("0")'); await o.page.click("#ageDone"); await o.page.waitForTimeout(400);
  if (await o.page.evaluate(() => document.getElementById("sexSheet").hidden)) await o.page.click("#sexBtn"); await o.page.click('#sexSheet [data-sex="Male"]'); await o.page.waitForTimeout(400);
  const thr = (await o.page.textContent("#thr")).trim(); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page); await o.ctx.close();
  ok("age 0, male, V2/V3 2 mm: no YES, and the cut-off on the card (2.5) is the one the decision uses", r.dec === "consult" && /2\.5/.test(thr) && /needs ≥2\.5/.test(r.all), `card "${thr.slice(0, 40)}": ${s(r)}`);
  let c = await quick({ fast: F({ L: { II: 2, III: 3, aVF: 2.5 } }) }, 12);
  ok("under 16: the adult rule does not give YES; Consult with the reason", c.dec === "consult" && /under 16/i.test(c.crit + c.all), s(c));
  c = await quick({ fast: F({}) }, 12);
  ok("under 16 with a flat ECG: Consult, not a plain NO", c.dec === "consult" && c.big !== "NO", s(c));
  for (const [age, v, want] of [[39, 2, "consult"], [40, 2, "met"], [16, 2.5, "met"]]) { c = await quick({ fast: F({ L: { V2: v, V3: v } }) }, age); ok(`control: male ${age}, V2/V3 ${v} mm -> ${want === "met" ? "YES" : "Consult (borderline)"}`, c.dec === want, s(c)); }
});

const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: photo, edit, read."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 3;
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++]; try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\ncritical: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
