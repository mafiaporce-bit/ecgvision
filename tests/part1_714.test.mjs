// Tests for PART 1 of the fixes after the check of 2 Jan 2027 (qa/atc/2027-01-02-0530/report.md): the 2 Critical and 9 High
// findings in the versions 7.12 to 7.13.5, fixed in v7.14. Same IDs as the report. Each case repeats the steps that showed
// the bug and checks the FIXED behaviour; each has at least one check that fails on v7.13.5, close variants (other reply
// order, Double-check, an age / sex edit after the result, a value exactly at the cut-off) and a control that must stay as it is.
// Made-up data only: the synthetic picture and scripted AI answers. No real patient, no key, no internet.
//
// Usage: node tests/part1_714.test.mjs [app dir|.] [C1,A1,... | group]
//   groups: monitor (C1, C2), value (A1), pages (A3, A4), agree (A5), extra (C3), rhythm (C4), review (B1, B2), tap (D1)
//   PAR=2 runs two cases at a time (default 2). Exit code 1 when a check fails.
import fs from "node:fs"; import path from "node:path";
import { start, report, lead, LEADS, PHOTO, ROOT } from "./harness.mjs";

const APP = process.argv[2] && process.argv[2] !== "." ? process.argv[2] : undefined;
const WANT = (process.argv[3] || "").split(",").map((x) => x.trim()).filter(Boolean);
const h = await start(APP);
const buf = fs.readFileSync(PHOTO);
const F = (o = {}, x = {}) => { const f = report(o); for (const k of Object.keys(x)) f[k] = x[k]; return f; };
const nul = (keep = {}) => Object.fromEntries(LEADS.map((k) => [k, k in keep ? keep[k] : null]));
const DBL = { "eqg-dbl": "1" }, PHONE = { viewport: { width: 390, height: 844 } };
const NOISY = [1, "baseline wander and noise"];

const see = (page) => page.evaluate(() => { const d = window.__last && window.__last(), st = (d && d.stemi) || {}; const q = (s) => (document.querySelector(s) || {}).textContent || ""; const J = {}; if (typeof st.J === "function") ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].forEach((k) => { J[k] = st.J(k); });
  const rep = document.getElementById("report"), shown = !rep.hidden; const rh = d && d._rhythm;
  return { dec: shown ? st.decision : undefined, big: shown ? q("#report .stemi .a") : "", sub: q("#report .stemi .dz-sub"), crit: shown ? st.criterion || "" : "", why: q("#report .stemi .dz-why"), J, box: q("#report .stemi"), all: shown ? rep.innerText : "", status: q("#status"),
    checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), warnings: st.warnings || [], shown, mode: d && d._mode, mon: st._mon || "", conf2: !!(d && d._confirmedYes), unread: !!st.unreadable, missing: st.missing || [],
    rhythm: rh ? { level: rh.level, title: rh.title, actions: rh.actions || [], notes: rh.notes || [] } : null, hand: d && shown && window.__handover ? window.__handover() : "" }; });
const patient = (page, age, sex) => page.evaluate(([a, s]) => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = a; S.value = s; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); try { syncPick(); } catch (e) {} try { gate(); } catch (e) {} }, [String(age), sex]);
const ready = (page) => page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
const done = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 40000 });
// wait until nothing runs any more (no read, no second read, no second look) and the screen is the same for 1.2 s
async function quiet(page, ms = 40000) {
  const t0 = Date.now(); let last = "", since = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await page.evaluate(() => { const d = window.__last && window.__last(); const q = (x) => (document.querySelector(x) || {}).textContent || ""; return JSON.stringify([d && d._mode, d && d.stemi && d.stemi.decision, !!(d && d._look && d._look.pending), document.getElementById("bgCard") ? 1 : 0, q("#report .stemi .a"), document.getElementById("stopBtn").hidden]); });
    const a = JSON.parse(s), busy = !a[1] || a[2] || a[3] || !a[5] || /Checking|Possible STEMI/.test(a[4]);
    if (s !== last) { last = s; since = Date.now(); }
    if (!busy && Date.now() - since >= 1200) return true;
    await page.waitForTimeout(200);
  }
  return false;
}
const setAge = async (page, a) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); for (const c of String(a)) await page.click(`#keypad button:text-is("${c}")`); await page.click("#ageDone"); await page.waitForTimeout(900); };
const setSex = async (page, s) => { await page.click("#sexBtn"); await page.waitForTimeout(150); await page.click(`#sexSheet [data-sex="${s}"]`); await page.waitForTimeout(900); };
// one scripted reading through the real page, to its end. fn(page, log) runs before the page is closed.
async function quick(sc, age = 55, sex = "Male", fn, files) {
  const o = await h.open(Object.assign({}, PHONE, JSON.parse(JSON.stringify(sc))));
  try { await patient(o.page, age, sex); await o.page.setInputFiles("#fileInput", files || PHOTO); await ready(o.page); await o.page.click("#analyzeBtn"); await done(o.page); await quiet(o.page);
    const r = await see(o.page); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean).join(","); r.err = o.log.errors; if (fn) { r.x = await fn(o.page, o.log); r.after = await see(o.page); } return r;
  } finally { await o.ctx.close(); }
}
const one = (f, t) => ({ fast: f, thorough: t || f });
// Double-check: the two first readers in the order they are asked (a, b), and the third (thorough) read
const dbl = (a, b, t) => ({ storage: DBL, q: { fast: [a, b] }, fast: a, thorough: t || a });
const all = (...fns) => Promise.all(fns.map((f) => f()));
const s = (r) => `${r.big || "(no result)"} | ${r.crit}`.slice(0, 110);
const short = (t, n = 130) => String(t == null ? "" : t).replace(/\s+/g, " ").slice(0, n);
const isYes = (r) => r.dec === "met", isNo = (r) => r.dec === "not_met" && /^NO/.test(r.big), isConsult = (r) => r.dec === "consult";

const cases = [], lines = {}; let n = 0, bad = 0;
const kase = (id, group, title, fn) => cases.push({ id, group, title, fn });
const mk = (id) => (name, cond, got) => { n++; if (!cond) bad++; (lines[id] = lines[id] || []).push((cond ? "  ok    " : "  FAIL  ") + name + (got !== undefined ? "   [" + short(got, 200) + "]" : "")); };

// ---------------------------------------------------------------------------------------------------------------------
// C1 (= A2) and C2 · monFlags: "ST elevation, anterior injury" was no longer read as the monitor's own STEMI statement
// ---------------------------------------------------------------------------------------------------------------------
const MON = (lines2, L = {}) => F({ L, pm: { interp: lines2 } });
const flags = async (list) => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const r = await o.page.evaluate((S) => S.map((l) => { const m = window.__monFlags({ printed: { interpretation: l } }); return m && m.stemi ? (m.stemi.hard ? "HARD" : "soft") : "-"; }), list); await o.ctx.close(); return r; };
kase("C1", "monitor", "monitor prints \"ST elevation, anterior injury\", the photo read finds nothing: Consult, not a plain NO", async (ok) => {
  const INF = { II: 2, III: 2, aVF: 2 };
  const [a, b, c, d] = await all(
    () => quick(one(MON(["Sinus rhythm", "ST elevation, anterior injury", "Abnormal ECG"]))),
    () => quick(one(MON(["ST elevation, consistent with acute injury"]))),
    () => quick(one(MON(["Sinus rhythm", "ST elevation", "inferior injury"]))),
    () => quick(one(MON(["Marked ST elevation, inferior injury"])), 55, "Male", async (page) => { await setAge(page, 38); await quiet(page); }));
  ok("\"ST elevation, anterior injury\" + photo read all 0: Consult, 'The monitor's own analysis reports STEMI'", isConsult(a) && /monitor's own analysis reports STEMI/i.test(a.crit) && a.mon === "stemi", s(a));
  ok("the box tells the crew to look at the paper and call UMOC; the monitor's line is quoted", /ST elevation, anterior injury/.test(a.all) && /check the paper and call UMOC/i.test(a.all), short(a.warnings[0]));
  ok("\"ST elevation, consistent with acute injury\": Consult", isConsult(b) && b.mon === "stemi", s(b));
  ok("the statement over two lines (\"ST elevation\" / \"inferior injury\"): Consult", isConsult(c) && c.mon === "stemi", s(c));
  ok("\"Marked ST elevation, inferior injury\": Consult, and still Consult after the age is changed to 38", isConsult(d) && isConsult(d.after) && d.after.mon === "stemi", s(d) + " -> " + s(d.after));
  // Double-check: only ONE of the two readers copied the monitor's line; both reply orders
  const plain = F({}), withLine = MON(["ST elevation, anterior injury"]);
  const [e, f, g, k] = await all(
    () => quick(dbl(withLine, plain)), () => quick(dbl(plain, withLine)),
    () => quick(one(MON(["ST elevation, anterior injury"], INF))),
    () => quick(one(MON(["*** MEETS ST ELEVATION MI CRITERIA ***"]))));
  ok("Double-check, the line copied by reader 1 only: Consult", isConsult(e) && e.mon === "stemi", s(e));
  ok("Double-check, the line copied by reader 2 only (other reply order): Consult", isConsult(f) && f.mon === "stemi", s(f));
  ok("control: the same line with a photo read of II 2, III 2, aVF 2 stays YES", isYes(g), s(g));
  ok("control: \"*** MEETS ST ELEVATION MI CRITERIA ***\" + photo read all 0 is Consult as before", isConsult(k) && k.mon === "stemi", s(k));
  // wordings, through the page's own reader of the statement
  const HARD = [["ST elevation, anterior injury"], ["ST elevation, inferior injury"], ["Marked ST elevation, anterior injury"], ["ST elevation, consistent with injury"], ["ST elevation, consistent with acute injury"], ["Anterior ST elevation, injury"], ["ST elevation, inferolateral infarct"], ["ST elevation,", "inferior injury"], ["Sinus rhythm", "ST elevation", "consistent with acute injury"],
    ["ST elevation inferior injury"], ["ST elevation consistent with injury"], ["*** MEETS ST", "ELEVATION MI CRITERIA ***"], ["STEMI"], ["ST elevation MI"]];
  const NONE = [["No ST elevation, anterior injury"], ["ST elevation, no injury"], ["ST elevation, not consistent with injury"], ["ST elevation, injury ruled out"], ["ST elevation, anterior injury unlikely"], ["ST elevation", "Inferior infarct, age undetermined"], ["ST elevation", "Old anterior infarct"], ["ST elevation", "Inferior infarct, old"],
    ["Nonspecific ST elevation", "Anteroseptal infarct, age undetermined"], ["Inferior infarct, age undetermined"], ["Old inferior infarct"], ["ST elevation"], ["Anterior injury"], ["ST elevation, subacute anterior infarct"], ["ST elevation, probably early repolarization"], ["ST elevation, consider early repolarization, pericarditis, or injury"], ["No STEMI"], ["STEMI, ruled out"]];
  const SOFT = [["ST elevation, inferior infarct, age undetermined"], ["ST elevation, old inferior infarct"]];
  const fh = await flags(HARD), fn2 = await flags(NONE), fs2 = await flags(SOFT);
  const wrong = (L, R, want) => L.map((l, i) => R[i] === want ? "" : l.join(" / ") + " = " + R[i]).filter(Boolean);
  ok(HARD.length + " wordings with a comma, a line break, a place word or \"consistent with\" are the monitor's STEMI statement", !wrong(HARD, fh, "HARD").length, wrong(HARD, fh, "HARD").join("; ") || "all");
  ok("control: " + NONE.length + " negated lines, old / age undetermined infarcts on their own line, and mimic lines are NOT a STEMI statement", !wrong(NONE, fn2, "-").length, wrong(NONE, fn2, "-").join("; ") || "none is");
  ok("\"ST elevation, inferior infarct, age undetermined\" and \"ST elevation, old inferior infarct\" give the soft note only, never the STEMI statement", !wrong(SOFT, fs2, "soft").length, fs2.join(", "));
});
kase("C2", "monitor", "monitor prints \"ST elevation, consider inferior injury\": the note to look at those leads is back", async (ok) => {
  const note = (r) => r.warnings.find((w) => /monitor's statement mentions/i.test(w)) || "";
  const [a, b, c, d] = await all(
    () => quick(one(MON(["ST elevation, consider inferior injury"]))),
    () => quick(one(MON(["ST elevation, possible anterior injury"])), 55, "Female", async (page) => { await setSex(page, "Male"); await quiet(page); }),
    () => quick(dbl(F({}), MON(["ST elevation, probable inferior infarct"]))),
    () => quick(one(MON(["No ST elevation, inferior injury"]))));
  ok("\"ST elevation, consider inferior injury\" + photo read all 0: NO with the note 'look at those leads on the paper'", isNo(a) && /look at those leads on the paper/.test(note(a)) && /consider inferior injury/.test(note(a)) && a.mon === "stemi_soft", s(a) + " | " + short(note(a), 110));
  ok("the note is on screen in the result", /The monitor's statement mentions/.test(a.all), short(note(a), 90));
  ok("\"ST elevation, possible anterior injury\": the note, also after the sex is changed", /look at those leads/.test(note(b)) && /look at those leads/.test(note(b.after)) && isNo(b.after), s(b.after));
  ok("Double-check, \"ST elevation, probable inferior infarct\" copied by reader 2 only: the note", /look at those leads/.test(note(c)) && !isConsult(c), s(c));
  ok("control: \"No ST elevation, inferior injury\": plain NO, no monitor note", isNo(d) && !note(d) && !d.mon, s(d) + " mon=" + d.mon);
  const f = await flags([["ST elevation, consider inferior injury"], ["ST elevation, possible anterior injury"], ["ST elevation, probable inferior infarct"], ["ST elevation, probably injury"], ["ST elevation", "consider anterior injury"], ["Minimal ST elevation, anterior injury"], ["ST elevation consider anterior injury or acute infarct"]]);
  ok("7 wordings with consider / possible / probable / minimal are the soft note, never the STEMI statement", f.every((x) => x === "soft"), f.join(", "));
});

// CASES-END
const GROUPS = [...new Set(cases.map((c) => c.group))];
const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: " + GROUPS.join(", ") + "."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 2, secs = {};
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++], t0 = Date.now(); try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } secs[c.id] = Math.round((Date.now() - t0) / 1000); } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title + " · " + secs[c.id] + " s"); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\npart1_714: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
