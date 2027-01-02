// Tests for the 25 High, 8 Medium and 1 Low bugs found by the independent check of v7.6 (31 Dec 2026). Same IDs (H01–H25, M01–M08, L01).
// Each case repeats the steps that showed the bug and checks the fixed behaviour. Made-up data only.
// Usage: node tests/high.test.mjs [app dir|.] [H01,H02,... | group]   groups: checks, calc, text, log
import { openArchivedScores } from "./archived-scores.mjs";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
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


const EROL = [null, 0, 0, 0, 0, 1, 0, 0, 0], BRU = [null, 0, 1, 0, 0, 0, 0, 0, 0];
const calc = async (page) => { await openArchivedScores(page); await page.waitForTimeout(350); };
const card = (page, t) => page.evaluate((t) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); return { text: c.innerText.replace(/\n+/g, " "), res: c.querySelector(".cres").innerText.replace(/\n+/g, " "), inp: [...c.querySelectorAll("input")].map((i) => i.value), ph: [...c.querySelectorAll("input")].map((i) => i.placeholder), sel: [...c.querySelectorAll(".cq")].map((q) => { const b = q.querySelector('[aria-pressed="true"]'); return b ? b.firstChild.textContent : "-"; }) }; }, t);
const type = (page, t, vals) => page.evaluate(([t, vals]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); const i = c.querySelectorAll("input"); vals.forEach((v, k) => { if (v === null) return; i[k].value = v; i[k].dispatchEvent(new Event("input", { bubbles: true })); }); }, [t, vals]);
const pickQ = (page, t, q, b) => page.evaluate(([t, q, b]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); c.querySelectorAll(".cq")[q].querySelectorAll("button")[b].click(); }, [t, q, b]);
const fresh = async (age, sex) => { const o = await h.open({ fast: F({}) }); if (age) await patient(o.page, age, sex); await calc(o.page); return o; };
const srv = async (f, env) => { const t = fs.mkdtempSync(path.join(os.tmpdir(), "hi-")); fs.cpSync(path.join(ROOT, "tests/stubs/blobs"), t + "/node_modules/@netlify/blobs", { recursive: true }); fs.copyFileSync(path.join(APP || ROOT, "netlify/functions", f), path.join(t, f)); Object.assign(process.env, env); return (await import(path.join(t, f))).default; };

// ================================ second checks ================================
kase("H01", "checks", "extra-lead YES beside a verified table", async (ok) => {
  const t = T(); let r = await quick({ fast: F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }), stjLoc: LOC, stjRead: table(t, t) });
  ok("12 confirmed zeros + V7/V8 from the photo: the YES still gets its second read", r.posts.includes("thorough") && r.dec === "met" && /2 reads agree on ST findings/.test(r.sub), s(r) + " reads " + r.posts);
  r = await quick({ fast: F({}, { xl: { V3R: [1, "u"], V4R: [1, "u"] } }), thorough: F({}), stjLoc: LOC, stjRead: table(t, t) });
  ok("V3R/V4R seen by the first read only: Consult (reads disagree), not an unchecked YES", r.dec === "consult", s(r));
  const v = T({ V4: 2, V5: 2 }); r = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(v, v) });
  ok("control: a YES that rests only on confirmed printed numbers needs no second read", r.dec === "met" && !r.posts.includes("thorough"), s(r) + " reads " + r.posts);
});
kase("H02", "checks", "Normal ECG line and a verified left main result", async (ok) => {
  const t = T({ I: -1, II: -2, III: -1, aVR: 1.5, aVL: 0, aVF: -1.5, V4: -1, V5: -1 }); const m = (i) => ({ fast: F({ pm: { stj: t, interp: i } }), stjLoc: LOC, stjRead: table(t, t) });
  const a = await quick(m(["Normal ECG"]), 55), b = await quick(m([]), 55);
  ok("criterion (iv) proven by 12 confirmed printed numbers stays YES; the 'Normal ECG' line is a warning", a.dec === "met" && b.dec === "met" && a.warnings.some((w) => /Normal ECG/.test(w)), `with line ${s(a)} / without ${s(b)}`);
  const c = await quick({ fast: F({ L: { II: 2, III: 2 }, pm: { interp: ["Normal ECG"] } }) });
  ok("control: a photo YES against 'Normal ECG' is still Consult", c.dec === "consult", s(c));
});
kase("H03", "checks", "app reopened during a second check", async (ok) => {
  for (const [n, sc, want] of [["second look", { fast: F({ L: { II: 0.5, III: 0.5 } }), look: lookR({ II: [1.5, 1.5, 1.5], III: [1.5, 1.5, 1.5] }), hold: { look: true } }, "consult"], ["thorough read after a named OMI pattern", { fast: F({ omi: ["Wellens"] }), thorough: F({ L: { II: 2, III: 2 } }), hold: { thorough: true } }, "consult"]]) {
    const o = await h.open(sc); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(600); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1200);
    await o.page.waitForSelector("#bgCard");
    await reload(o.page); sc.hold.look = sc.hold.thorough = false;
    await o.page.waitForFunction(() => {
      const d = window.__last();
      return d && (d._mode === "thorough" || d._look?.done || d._look?.failed || d._bgFailed);
    }, null, { timeout: 40000 });
    const r = await see(o.page); await o.ctx.close();
    // 7.10: in the second scenario the first read saw nothing and only the second read says YES: the two reads disagree, so the
    // answer is "consult" with or without reopening (before 7.10 it was a plain YES). The point of this test is unchanged:
    // the check starts again after reopening and ends in the same answer as a run without reopening.
    const plain = await quick(Object.assign({}, sc, { hold: {} }), 55, "Male", pic("A"));
    ok(`${n} still running when the app is reopened: it starts again and reaches the same answer as without reopening`, r.dec === want && plain.dec === want, s(r) + " | without reopening: " + s(plain));
  }
});
kase("H04", "checks", "Stop during the side checks", async (ok) => {
  let rel; const sc = { fast: F({ L: { II: 2, III: 2 } }), holdStj: new Promise((r) => { rel = r; }) }; const o = await h.open(sc); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(4500);
  await o.page.click("#stopBtn"); await o.page.waitForTimeout(300); rel(); await o.page.waitForTimeout(3000); const r = await see(o.page), p = o.log.posts.map((x) => x.kind).filter(Boolean); await o.ctx.close();
  ok("Stop while the printed-table check is running: nothing is shown and no second read starts", !r.shown && !p.includes("thorough") && /stopped/i.test(r.status), s(r) + " reads " + p + " | " + r.status);
});
kase("H05", "checks", "second read that cannot read the photo", async (ok) => {
  const a = await quick({ fast: F({ L: { II: 2, III: 3, aVF: 2.5 } }), thorough: F({ L: nul() }, { ok: 0, vis: [], qa: [0, "not an ECG"] }) });
  ok("first read YES, second read says 'not an ECG': the YES stays visible, marked not double-checked", a.big === "YES" && /not double-checked/.test(a.box) && !/Not readable as an ECG/.test(a.all), s(a));
  const b = await quick({ fast: F({ L: { V2: lead(0, "b"), V3: lead(0, "b") }, omi: ["Wellens pattern A"] }), thorough: F({ L: nul() }) });
  ok("second read returns no readable lead: no 'Confirmed by thorough read' over 'No reading'", b.big !== "No reading" && !/Confirmed by thorough read/.test(b.all) && /didn't finish/.test(b.all), s(b));
});
kase("H06", "checks", "check list after reopening", async (ok) => {
  const o = await run({ fast: F({ L: { II: 1, III: 1 }, fl: EROL }) }, 55, "Male", pic("A")); await o.page.waitForTimeout(600); const a = await see(o.page); await reload(o.page); const b = await see(o.page); await o.ctx.close();
  ok("Consult at the cut-off, app reopened: the Protocol check still says 'NOT activated', not 'MET'", a.dec === "consult" && b.dec === "consult" && !b.checks.some((c) => /^\[Y\] \(i\)/.test(c)) && b.checks.join("|") === a.checks.join("|"), b.checks[0]);
});
kase("H18", "checks", "unclear single beat", async (ok) => {
  const x = () => ({ n: 1, b: [0.5], j: 0.5, q: "u", w: "Noisy" }); const o = await run({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: { cal: 10, L: { V4: x(), V5: x() } } }, 55); const r = await see(o.page);
  const tick = await o.page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lk2")].length); await o.ctx.close();
  ok("second look saw one unclear beat: no 'confirmed' in the status and no tick on the lead", !/V4, V5 confirmed/.test(r.status) && /not|could not/i.test(r.status) && tick === 0, r.status + " ticks " + tick);
  const c = await run({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lookR({ V4: [0.5, 0.5], V5: [0.5, 0.5] }) }, 55); const cr = await see(c.page); const t2 = await c.page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lk2")].length); await c.ctx.close();
  ok("control: two clear beats that agree are confirmed with a tick", /V4, V5 confirmed/.test(cr.status) && t2 === 2, cr.status + " ticks " + t2);
});
kase("H22", "checks", "Double-check at two paper gains", async (ok) => {
  const A = () => F({}, { cal: 5 }), B = () => F({ L: { V4: 1.5, V5: 1.5 } }, { cal: 20 }); const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), thorough: F({}) });
  const x = await quick(m([A(), B()])), y = await quick(m([B(), A()]));
  ok("reads at gain 5 (flat) and gain 20 (1.5 boxes = 0.75 mm): the same answer in either order", x.dec === y.dec && x.dec === "not_met" && x.warnings.concat(y.warnings).some((w) => /calibration/.test(w)), `A first ${s(x)} / B first ${s(y)}`);
  const C = () => F({ L: { V4: 2, V5: 2 } }, { cal: 20 }), D = () => F({ L: { V4: 1, V5: 1 } }, { cal: 10 }); const z = await quick({ storage: DBL, q: { fast: [C(), D()] }, fast: D(), thorough: D() });
  ok("control: 2 boxes at gain 20 and 1 box at gain 10 are both 1 mm: they agree and meet", z.J.V4 === 1 && (z.dec === "met" || z.dec === "consult"), s(z) + " V4=" + z.J.V4);
});

// ================================ calculators ================================
kase("H07", "calc", "calculators open while the reading changes", async (ok) => {
  // Each reply states the same rate in both fields. Across two reads the limit is 10/min.
  const L = { V2: lead(0, "i"), V3: lead(0, "i") };
  const params = rate => ({ pa: [String(rate), "regular", "present", "150", "90", "400/420", "normal"] });
  for (const first of [72, 116, 115]) {
    const hold = { thorough: true };
    const o = await h.open({ fast: F({ L, rate: first }, params(first)), thorough: F({ L, rc: "sinus_tach", rate: 126 }, params(126)), hold });
    await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForSelector("#bgCard");
    await calc(o.page); const a = await card(o.page, "Shock index"); hold.thorough = false;
    await o.page.waitForFunction(() => window.__last()?._mode === "thorough", null, { timeout: 40000 });
    const b = await card(o.page, "Shock index");
    const note = await o.page.locator("#calcNote").textContent(), alert = await o.page.evaluate(() => window.__last()._rhythm?.title || "");
    await o.ctx.close();
    const clash = 126 - first > 10;
    const updated = clash ? b.inp[0] === "" && note.includes(`the two reads counted ${first}/min and 126/min`) : b.inp[0] === "126";
    ok(`rate ${first} then 126 while open: ${clash ? "calculator empty with both values explained" : "calculator updates to 126"}, alert uses 126`,
      a.inp[0] === String(first) && updated && /126/.test(alert), `before ${a.inp[0]} after [${b.inp[0]}] alert ${alert} note ${note}`);
  }
});
kase("H08", "calc", "failed reading in the scores", async (ok) => {
  const o = await run({ fast: F({ L: nul() }) }, 30); await calc(o.page); const a = await card(o.page, "HEART"); await o.ctx.close();
  ok("'No reading': the HEART ECG item is left open, not 'Normal'", !a.sel.includes("Normal") && /Answer every question/.test(a.res), a.sel + " | " + a.res.slice(0, 40));
  const p = await run({ fast: F({ bbb: "LBBB", qrs_ms: 150, L: nul({ I: 0, II: 0, III: 0 }) }) }, 60); await calc(p.page); const b = await card(p.page, "Modified Sgarbossa"); await p.ctx.close();
  ok("LBBB with only 3 leads readable: Sgarbossa is not answered 'negative' by itself", !/Negative/.test(b.res), b.res.slice(0, 50));
  const q = await run({ fast: F({}) }, 30); await calc(q.page); const c = await card(q.page, "HEART"); await q.ctx.close();
  ok("control: a complete normal reading still fills in ECG 'Normal'", c.sel.includes("Normal"), c.sel);
});
kase("H09", "calc", "ST/S ratio and paper gain", async (ok) => {
  const m = (g, j, q) => ({ storage: G(g), fast: F({ bbb: "LBBB", qrs_ms: 150, omi: ["modified Sgarbossa"], L: { V1: lead(j, "u", "-", q) } }, { cal: g }) }); const f = (r) => (r.checks.find((c) => /Sgarbossa/.test(c)) || "none");
  const a = await quick(m(5, 1, 6)), b = await quick(m(20, 6, 20));
  ok("gain 5: ST 1 box / S 6 boxes = 2 mm / 12 mm = 17%: NOT positive", !/SEEN|Possible Modified/.test(f(a)), f(a).slice(0, 110));
  ok("gain 20: ST 6 boxes / S 20 boxes = 3 mm / 10 mm = 30%: positive, shown as +3/S 10", /ST\/S ≥25% V1 \+3\/S 10/.test(f(b)), f(b).slice(0, 110));
  const o = await run(m(20, 6, 20), 60); const box = await o.page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lead")].find((x) => x.querySelector("b").textContent === "V1").innerText.replace(/\n/g, " ")); await calc(o.page); const c = await card(o.page, "Modified Sgarbossa"); await o.ctx.close();
  ok("the lead box and the calculator use the same numbers (ratio 0.30)", /ST\/S ≥25%/.test(box) && c.inp[0] === "3" && c.inp[1] === "10" && /0\.30/.test(c.res), box + " | " + c.inp + " | " + c.res.slice(-40));
});
kase("H10", "calc", "Sgarbossa answer and numbers", async (ok) => {
  const o = await fresh(60, "Male"); const t = "Modified Sgarbossa"; await pickQ(o.page, t, 0, 0); await pickQ(o.page, t, 1, 0); await type(o.page, t, ["1", "10"]); let a = await card(o.page, t);
  ok("numbers 1 / 10 typed: criterion 3 shows No and the result is Negative", a.sel[2] === "No" && /Negative/.test(a.res), a.sel + " | " + a.res.slice(0, 30));
  await pickQ(o.page, t, 2, 1); a = await card(o.page, t);
  ok("tapping Yes clears the numbers and gives POSITIVE (the answer shown is the answer used)", a.sel[2] === "Yes" && /POSITIVE/.test(a.res) && a.inp.join("") === "", a.sel + " | " + a.res.slice(0, 30) + " | " + a.inp);
  await type(o.page, t, ["3", "10"]); a = await card(o.page, t); ok("numbers 3 / 10: criterion 3 switches to Yes, POSITIVE", a.sel[2] === "Yes" && /POSITIVE/.test(a.res), a.sel + " | " + a.res.slice(0, 30));
  await type(o.page, t, ["2", "10"]); a = await card(o.page, t); ok("numbers 2 / 10: criterion 3 switches to No, Negative", a.sel[2] === "No" && /Negative/.test(a.res), a.sel + " | " + a.res.slice(0, 30));
  await o.ctx.close();
});
kase("H11", "calc", "Smith formula inputs", async (ok) => {
  const o = await fresh(60, "Male"); const t = "Subtle anterior"; await type(o.page, t, ["410", "15", null, "1.5"]); let a = await card(o.page, t);
  ok("H11 V4 left empty: 'Enter all four values', no result", /Enter all four values/.test(a.res), a.res.slice(0, 50));
  await type(o.page, t, [null, null, "12", null]); a = await card(o.page, t); ok("H11 with V4 12: a result (17.4, below 18.2)", /Formula 17\.4\d · < 18\.2/.test(a.res), a.res.slice(0, 50));
  await type(o.page, t, ["399", "15", "7", "1.5"]); a = await card(o.page, t); ok("H12 exactly 18.2 is shown as 18.20 and counted as ≥ 18.2", /Formula 18\.20 · ≥ 18\.2/.test(a.res), a.res.slice(0, 50));
  await type(o.page, t, ["399", "15", "7.1", "1.5"]); a = await card(o.page, t); ok("H12 18.17 is below 18.2", /Formula 18\.17 · < 18\.2/.test(a.res), a.res.slice(0, 50));
  ok("M05 no accuracy figures are shown on the Smith card", !/sensitivity|specificity/i.test(a.text), a.text.slice(-120));
  ok("M04 hint at 25 mm/s: 1.5 small boxes", /^1\.5 small boxes/.test(a.ph[3]), a.ph[3]); await o.ctx.close();
  const p = await run({ storage: G(10, 50), fast: F({}, { speed: 50 }) }); await calc(p.page); const b = await card(p.page, t); await p.ctx.close();
  ok("M04 hint at 50 mm/s: 3 small boxes", /^3 small boxes/.test(b.ph[3]), b.ph[3]);
  const q = await run({ fast: F({ rate: 90, L: { V4: lead(0, "u", "+", 12) }, fl: [440, 0, 0, 0, 0, 0, 0, 0, 0], pm: { qtc: "360 ms / 440 ms" } }) }); await calc(q.page); const c = await card(q.page, t); await q.ctx.close();
  ok("H13 printed '360 ms / 440 ms': QTc is filled in as 440, not 360", c.inp[0] === "440", c.inp[0]);
});
kase("M06", "calc", "QTc without a sex, shock index wording", async (ok) => {
  let o = await fresh(); await type(o.page, "QTc", ["455", "60"]); let a = await card(o.page, "QTc"); await o.ctx.close();
  ok("M06 QTc 455 with no sex chosen: both limits are shown, not 'prolonged' by the male limit", /Above the limit for men \(450 ms\), within the limit for women \(460 ms\)/.test(a.res), a.res.slice(0, 120));
  o = await fresh(30, "Female"); await type(o.page, "QTc", ["455", "60"]); a = await card(o.page, "QTc"); ok("M06 control: female, 455: within normal limits (460)", /Within normal limits \(limit 460 ms\)/.test(a.res), a.res.slice(0, 90));
  await type(o.page, "Shock index", ["80", "100"]); a = await card(o.page, "Shock index"); await o.ctx.close();
  ok("L01 shock index 0.80 is not called 'within the usual range (0.5–0.7)'", /0\.80/.test(a.res) && !/within the usual range/.test(a.res), a.res.slice(0, 90));
});

// ================================ wording that must agree with the answer ================================
kase("H14", "text", "Northern OMI with a flat T", async (ok) => {
  const m = (t) => ({ fast: F({ omi: ["Northern OMI"], L: { aVR: lead(0.5, "i", "-"), aVL: lead(1, "i"), II: lead(-0.5, t), V4: lead(-0.5, t) } }) }); const f = (r) => r.checks.find((c) => /Northern/.test(c)) || "";
  const a = await quick(m("f")); ok("flat T in the depressed leads: Northern OMI is not confirmed", !/SEEN/.test(f(a)), f(a).slice(0, 90));
  const b = await quick({ ...m("u"), thorough: m("u").fast }); ok("control: upright T, found by 2 reads: confirmed", /SEEN/.test(f(b)), f(b).slice(0, 90));
});
kase("H15", "text", "progress card wording", async (ok) => {
  const hold = { thorough: true }; const o = await h.open({ fast: F({ L: { V4: 1, V5: 1 }, fl: EROL }), hold }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(800); const r = await see(o.page); await o.ctx.close();
  ok("Consult at the cut-off, second read running: the card does not say 'The fast read says NO'", r.dec === "consult" && !/fast read says NO/.test(r.all) && /cut-off/.test(r.all), s(r));
});
kase("H16", "text", "unsafe tracing", async (ok) => {
  const r = await quick({ fast: F({}, { qa: [0, "Severe noise"] }) });
  ok("tracing not measurable, nothing found: 'Retake ECG', no routine NO text, triage says the same", r.big === "Retake ECG" && !/Transport to the nearest appropriate/.test(r.all) && /not good enough to rule out/.test(r.omni), s(r));
});
kase("H17", "text", "one missing lead", async (ok) => {
  let r = await quick({ fast: F({ L: { V5: null } }) }, 55);
  ok("V5 not in the photo: triage is amber 'INCOMPLETE' and the handover names V5", r.dec === "not_met" && /INCOMPLETE — 1 lead not in the photo/.test(r.omni) && !/green/.test(r.omniCls) && /11 leads shown · 1 lead missing \(V5\)/.test(r.hand), r.omni.slice(30, 90) + " | " + r.hand.slice(150, 230));
  r = await quick({ fast: F({}) }, 55); ok("control: all 12 leads: green, plain NO in the handover, no 'missing' note", /green/.test(r.omniCls) && /NOT met \(NO\)/.test(r.hand) && !/missing/.test(r.hand), r.omniCls + " | " + r.hand.slice(100, 190));
});
kase("H19", "text", "printed age on the other side of 40", async (ok) => {
  let r = await quick({ fast: F({ L: { V2: 2, V3: 2 }, pm: { age: "39", sex: "M" } }) }, 40);
  ok("entered 40, printout says 39 (the male cut-off changes): a warning is shown", /age 39 \(you entered 40\)/.test(r.all) && /cut-off/.test(r.all), s(r));
  r = await quick({ fast: F({ L: { V2: 2, V3: 2 }, pm: { age: "60", sex: "M" } }) }, 61); ok("control: 60 vs 61 (same cut-off): no warning", !/you entered 61/.test(r.all), "");
});
kase("H20", "text", "posterior pair counted once", async (ok) => {
  const r = await quick({ fast: F({ L: { V1: -1, V2: -1 } }, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }) });
  ok("V7+V8 with ST depression V1–V2: YES under (ii), and no line calls V7, V8 'not neighbouring'", r.dec === "met" && /Posterior/.test(r.crit) && !r.checks.some((c) => /not two neighbouring/.test(c)), r.checks.filter((c) => /\(iii\)/.test(c)).join());
});
kase("H21", "text", "rhythm notes", async (ok) => {
  const a = await quick({ fast: F({ fl: BRU, L: { V1: 2, V2: 3 } }) }), b = await quick({ fast: F({ rc: "paced", L: { V4: 2, V5: 2 } }) });
  ok("Brugada flag with a clear YES: the note no longer says 'not a STEMI'", a.dec === "met" && !/not a STEMI/.test(a.all) && /Brugada/.test(a.all), s(a));
  ok("paced rhythm with a narrow QRS and a standard YES: the note does not say the standard criteria don't apply", b.dec === "met" && !/Standard ST criteria don't apply/.test(b.all), s(b));
});
kase("H24", "text", "negated statements", async (ok) => {
  let r = await quick({ fast: F({ L: { II: 2, III: 2 }, pm: { interp: ["No evidence of left ventricular hypertrophy"] } }) }); ok("H24 'No evidence of left ventricular hypertrophy' does not add LVH", r.dec === "met", s(r));
  const a = await quick({ fast: F({ L: { V4: 1, V5: 1 } }, { qa: [1, "Clear, no noise or artifact"] }) }), b = await quick({ fast: F({ L: { V4: 1, V5: 1 } }, { qa: [1, "Clear"] }) });
  ok("H25 'Clear, no noise or artifact' is treated like 'Clear'", a.dec === b.dec && a.dec === "met", `${s(a)} / ${s(b)}`);
  r = await quick({ fast: F({ L: { V4: 1, V5: 1 } }, { qa: [1, "Baseline wander and noise in V4-V5"] }) }); ok("H25 control: real noise still makes a cut-off YES a Consult", r.dec === "consult", s(r));
});
kase("M07", "text", "explanations", async (ok) => {
  let r = await quick({ fast: F({ L: { V5: 2 } }), look: lookR({ V5: [2, 2] }) });
  ok("M07 one lead over its cut-off alone: NO, explained as 'no two neighbouring leads', not 'below thresholds'", r.dec === "not_met" && /V5 \+2 mm \(needs ≥1\) reaches its cut-off, but no two neighbouring leads do/.test(r.box) && !/are below this patient's thresholds/.test(r.box), r.box.slice(30, 200));
  const t = T(); const o = await run({ fast: F({ dx: "Normal ECG" }, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }), stjLoc: LOC, stjRead: table(t, t) }); r = await see(o.page); const hl = await o.page.evaluate(() => window.__headline()); await o.ctx.close();
  ok("M08 YES from V7/V8 with a reader headline 'Normal ECG': the header line is written from the result", r.dec === "met" && !/^Normal ECG/.test(hl.text) && /V7, V8/.test(hl.text) && /Normal ECG/.test(hl.note), JSON.stringify(hl).slice(0, 200));
});

// ================================ review log and usage ================================
kase("H23", "log", "review log", async (ok) => {
  const o = await run({ fast: F({ L: { II: 0.5, III: 0.5 } }), look: lookR({ II: [1.5, 1.5], III: [1.5, 1.5] }) }); await o.page.waitForTimeout(800); const r = await see(o.page); const L = (o.log.lessons || []).map((b) => b.verdict + ":" + ((b.entry || {}).decision || ""));
  ok("H23 first answer NO, second look makes it Consult: the same log entry is updated to Consult", r.dec === "consult" && L.join() === "log:not_met,update:consult", L.join());
  await reload(o.page); const id = await o.page.evaluate(() => (window.__last() || {})._logId || ""); await o.ctx.close();
  ok("M01 after the app is reopened the result still knows its log entry (review buttons work)", id === "log1", id);
  const p = await run({ fast: F({ L: { II: 2, III: 3, aVF: 2.5 } }) }); await p.page.waitForTimeout(800); const L2 = (p.log.lessons || []).map((b) => b.verdict + ":" + ((b.entry || {}).decision || "") + ":" + ((b.entry || {}).criterion || "").slice(0, 10)); await p.ctx.close();
  ok("H23 fast YES confirmed by the thorough read: one entry, updated by the thorough read (not two entries)", L2.filter((x) => /^log:/.test(x)).length === 1 && L2.some((x) => /^update:met:\[thorough\]/.test(x)), L2.join());
});
kase("M03", "log", "today's usage totals", async (ok) => {
  const f = await srv("usage.mjs", { APP_ACCESS_CODE: "team", ADMIN_CODE: "adm" }); const real = Date.now; let now = real();
  Date.now = () => (now += 20); const p = (dev, ev) => f(new Request("http://x/api/usage", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team" }, body: JSON.stringify({ dev, ev, name: "T", d: {} }) })).then((r) => r.status);
  await p("testdev01", "result"); for (let i = 0; i < 150; i++) await p("testdev02", i % 2 ? "open" : "photo");
  const g = await (await f(new Request("http://x/api/usage?view=1", { headers: { "x-admin-code": "adm" } }))).json(); Date.now = real;
  ok("151 events today: the totals count the whole day (2 phones, 1 reading), not only the newest 150", g.today.phones === 2 && g.today.results === 1 && g.today.events === 151, JSON.stringify(g.today));
});

const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: checks, calc, text, log."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 3;
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++]; try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\nhigh: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
