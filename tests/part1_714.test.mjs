// Tests for PART 1 of the fixes after the check of 2 Jan 2027 (qa/atc/2027-01-02-0530/report.md): the 2 Critical and 9 High
// findings in the versions 7.12 to 7.13.5, fixed in v7.14. Same IDs as the report. Each case repeats the steps that showed
// the bug and checks the FIXED behaviour; each has at least one check that fails on v7.13.5, close variants (other reply
// order, Double-check, an age / sex edit after the result, a value exactly at the cut-off) and a control that must stay as it is.
// Made-up data only: the synthetic picture and scripted AI answers. No real patient, no key, no internet.
//
// Usage: node tests/part1_714.test.mjs [app dir|.] [C1,A1,... | group]
//   groups: monitor (C1, C2), value (A1), pages (A3, A4), agree (A5), extra (C3), rhythm (C4), review (B1, B2), tap (D1),
//   rate (H07: sinus rhythm / sinus tachycardia and the 10/min rule), block (H38: is the bifascicular block called old)
//   One case at a time, at most 2 pages open at once (PAR=2 runs two cases at a time, PAGES=4 allows four pages per case).
//   Exit code 1 when a check fails.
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
// several independent readings, each in its own page, at most LIMIT pages at the same time (the results keep their order)
const LIMIT = Number(process.env.PAGES) || 2;
const all = async (...fns) => { const out = new Array(fns.length); let k = 0; await Promise.all(Array.from({ length: Math.min(LIMIT, fns.length) }, async () => { while (k < fns.length) { const i = k++; out[i] = await fns[i](); } })); return out; };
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
    ["Nonspecific ST elevation", "Anteroseptal infarct, age undetermined"], ["Inferior infarct, age undetermined"], ["Old inferior infarct"], ["ST elevation"], ["Anterior injury"], ["ST elevation, subacute anterior infarct"], ["ST elevation, probably early repolarization"], ["No STEMI"], ["STEMI, ruled out"]];
  const SOFT = [["ST elevation, inferior infarct, age undetermined"], ["ST elevation, old inferior infarct"], ["ST elevation, consider early repolarization, pericarditis, or injury"],
    // found by the fresh checker, 2 Jan 2027: the note was lost for these
    ["ST elevation, cannot rule out inferior injury"], ["ST elevation in leads V2-V4, consider anterior injury"], ["ST elevation in leads V2-V4,", "consider anterior injury"], ["ST elevation, anterior injury cannot be excluded"], ["ST elevation, prior anterior infarct"], ["ST elevation, healed inferior infarct"], ["ST elevation, anterior infarct (old)"]];
  // found by the fresh checker, 2 Jan 2027: these gave a plain NO without any warning
  HARD.push(["ST elevation in II, III, aVF, inferior injury"], ["ST elevation V2-V4, anterior injury"], ["ST elevation in inferior leads, consistent with injury"], ["ST elevation, marked, consistent with injury"], ["ST elevations, anterior injury"], ["ST elevation, inferior injury without reciprocal depression"], ["ST elevation, inferior injury no previous ECG"],
    ["ST elevation in V2, V3, V4,", "anterior injury"], ["ST elevation, old inferior infarct, anterior injury"], ["ST elevation, no inferior injury, anterior injury"], ["ST elevation, compared with previous ECG, anterior injury"]);
  const fh = await flags(HARD), fn2 = await flags(NONE), fs2 = await flags(SOFT);
  const wrong = (L, R, want) => L.map((l, i) => R[i] === want ? "" : l.join(" / ") + " = " + R[i]).filter(Boolean);
  ok(HARD.length + " wordings with a comma, a line break, a place word or \"consistent with\" are the monitor's STEMI statement", !wrong(HARD, fh, "HARD").length, wrong(HARD, fh, "HARD").join("; ") || "all");
  ok("control: " + NONE.length + " negated lines, old / age undetermined infarcts on their own line, and mimic lines are NOT a STEMI statement", !wrong(NONE, fn2, "-").length, wrong(NONE, fn2, "-").join("; ") || "none is");
  ok(SOFT.length + " wordings with a soft word (consider, cannot rule out) or an old infarct give the soft note only, never the STEMI statement", !wrong(SOFT, fs2, "soft").length, fs2.join(", "));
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

// ---------------------------------------------------------------------------------------------------------------------
// A1 · expandCompact: a value written with words ("2 mm approx", "1.5-2") was dropped: II and III +2 gave a plain NO
// ---------------------------------------------------------------------------------------------------------------------
const W = (a, b, x) => F({ L: { II: lead(a), III: lead(b) } }, x);
const unreadNote = (r) => r.warnings.find((w) => /no clear number/i.test(w)) || "";
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll("#report .lead")].map((e) => e.textContent.replace(/\s+/g, " ").trim()));
kase("A1", "value", "a lead value with words (\"2 mm approx\", \"1.5-2\") is read as that number; text that is not a number is never a plain NO", async (ok) => {
  const [a, b, c, d] = await all(
    () => quick(one(W("2 mm approx", "2 mm approx"))),
    () => quick(one(F({ L: { II: lead("2 mm (approx)"), III: lead("~2"), aVF: lead("approx. 2 mm") } }))),
    () => quick(one(W("2 mm STE", "1,5 mm"))),
    () => quick(one(W("1.5-2", "2–2.5"))));
  ok("II and III \"2 mm approx\": YES (i) inferior, II +2 and III +2", isYes(a) && a.J.II === 2 && a.J.III === 2 && /inferior/.test(a.crit), s(a) + " II " + a.J.II + " III " + a.J.III);
  ok("\"2 mm (approx)\", \"~2\", \"approx. 2 mm\": YES, each lead +2", isYes(b) && b.J.II === 2 && b.J.III === 2 && b.J.aVF === 2, s(b) + " " + [b.J.II, b.J.III, b.J.aVF]);
  ok("\"2 mm STE\" and \"1,5 mm\": YES, II +2 and III +1.5", isYes(c) && c.J.II === 2 && c.J.III === 1.5, s(c) + " " + [c.J.II, c.J.III]);
  ok("a range counts as its LOWER end: \"1.5-2\" = 1.5, \"2–2.5\" = 2 (YES)", isYes(d) && d.J.II === 1.5 && d.J.III === 2, s(d) + " " + [d.J.II, d.J.III]);
  // never rounded up: the lower end of the range decides at the cut-off; signs are kept
  const [e, f, g, k] = await all(
    () => quick(one(W("0.5-1", "1-1.5"))),
    () => quick(one(F({ L: { V2: lead("2-2.5"), V3: 2.5 } })), 30),
    () => quick(one(F({ L: { V2: lead("2.5-3"), V3: lead("2.5 mm approx") } })), 30, "Male", async (page) => { await setAge(page, 45); await quiet(page); }),
    () => quick(one(F({ L: { II: lead("−1"), III: lead("– 1"), aVF: lead("1 mm depression"), V5: lead("-1 to -1.5"), V6: lead("1.5-2 mm depression") } }))));
  ok("\"0.5-1\" is 0.5, not 1: II +0.5 beside III +1 is not a YES (Consult, borderline)", !isYes(e) && e.J.II === 0.5 && e.J.III === 1, s(e) + " " + [e.J.II, e.J.III]);
  ok("man of 30 (cut-off 2.5): V2 \"2-2.5\" is 2, below the cut-off: not a YES", !isYes(f) && f.J.V2 === 2, s(f) + " V2 " + f.J.V2);
  ok("exactly at the cut-off: man of 30, V2 \"2.5-3\" (= 2.5) and V3 \"2.5 mm approx\": YES; still YES after the age is changed to 45", isYes(g) && g.J.V2 === 2.5 && g.J.V3 === 2.5 && isYes(g.after), s(g) + " -> " + s(g.after));
  ok("the sign is kept: \"−1\", \"– 1\", \"1 mm depression\" = -1; a depression range is the end nearer to zero (\"-1 to -1.5\" = -1, \"1.5-2 mm depression\" = -1.5)", k.J.II === -1 && k.J.III === -1 && k.J.aVF === -1 && k.J.V5 === -1 && k.J.V6 === -1.5 && !isYes(k), [k.J.II, k.J.III, k.J.aVF, k.J.V5, k.J.V6].join(" "));
  // not readable: another unit, two numbers, no number
  const [m, n2, p, q] = await all(
    () => quick(one(W("unclear", 0)), 55, "Male", async (page) => { const t = await tiles(page); await setSex(page, "Female"); await quiet(page); return t; }),
    () => quick(one(W("0.2 mV", 2))),
    () => quick(one(W("1 2", "2 cm"))),
    () => quick(one(F({}, { xl: { V7: ["elevated", "u"], V8: [0, "u"] } }))));
  ok("II answered \"unclear\", all other leads 0: Consult 'A lead could not be read', not a plain NO", isConsult(m) && /could not be read/.test(m.crit) && !m.unread, s(m));
  ok("II is named as not readable (warning and lead tile), not as 'not in this photo'", /no clear number for II\b/.test(unreadNote(m)) && !m.warnings.some((w) => /not in this photo/i.test(w)) && (m.x || []).some((t) => /^II\s*not readable/.test(t)), short(unreadNote(m), 80) + " | tile: " + ((m.x || []).find((t) => /^II\s*not/.test(t)) || ""));
  ok("the same after the sex is changed: still Consult, II still named", isConsult(m.after) && /no clear number for II\b/.test(unreadNote(m.after)), s(m.after));
  ok("another unit (II \"0.2 mV\") beside III +2: Consult, II named as not readable, never read as 0.2 or 2", isConsult(n2) && n2.J.II === null && /could not be read/.test(n2.crit) && /no clear number for II\b/.test(unreadNote(n2)), s(n2) + " II " + n2.J.II);
  ok("two unrelated numbers (\"1 2\") and \"2 cm\": both leads not readable, Consult", isConsult(p) && p.J.II === null && p.J.III === null && /II, III/.test(unreadNote(p)), s(p));
  ok("an extra lead with text (V7 \"elevated\"): Consult, V7 named", isConsult(q) && /no clear number for V7\b/.test(unreadNote(q)), s(q) + " | " + short(unreadNote(q), 60));
  // both reply orders, Double-check, extra leads with words, the focused second look
  const [r1, r2, r3, r4] = await all(
    () => quick({ fast: W("2 mm approx", "2 mm approx"), thorough: W(2, 2) }),
    () => quick({ fast: W(2, 2), thorough: W("2 mm approx", "~2") }),
    () => quick(dbl(W("2 mm approx", "1.5-2"), W(2, 2), W(2, 2))),
    () => quick(dbl(W(2, 2), W("2 mm approx", "1.5-2"), W(2, 2))));
  ok("first read with words, second read with numbers: YES, 2 reads agree", isYes(r1) && r1.conf2, s(r1) + " | " + r1.sub);
  ok("other order (numbers first, words second): YES, 2 reads agree", isYes(r2) && r2.conf2, s(r2) + " | " + r2.sub);
  ok("Double-check, one reader with words: YES in both reply orders", isYes(r3) && isYes(r4), s(r3) + " / " + s(r4));
  const [x1, x2, x3, x4] = await all(
    () => quick(one(F({}, { xl: { V7: ["0,5", "u"], V8: ["0.5 approx", "u"] } }))),
    () => quick(dbl(W("unclear", 0), W("n/a", 0))),
    () => quick({ fast: W(0.5, 0.5), thorough: W(0.5, 0.5), look: { cal: 10, L: { II: { n: 3, j: "1.5 mm approx", q: "c", w: "" }, III: { n: 3, j: "1.5-2", q: "c", w: "" } } } }),
    () => quick({ fast: W(0.5, 0.5), thorough: W(0.5, 0.5), look: { cal: 10, L: { II: { n: 3, j: 0.5, q: "c", w: "" }, III: { n: 3, j: 0.5, q: "c", w: "" } } } }));
  ok("extra leads V7 \"0,5\" and V8 \"0.5 approx\": YES (iii), as with plain numbers", isYes(x1) && /\(iii\)/.test(x1.crit), s(x1));
  ok("Double-check, both readers without a number for II (\"unclear\", \"n/a\"): Consult, II named", isConsult(x2) && /no clear number for II\b/.test(unreadNote(x2)), s(x2));
  ok("focused second look answers \"1.5 mm approx\" and \"1.5-2\" for II and III after a first read of +0.5: its values are used (Consult, 'Second look found more ST elevation')", isConsult(x3) && /Second look found more ST elevation/.test(x3.crit), s(x3) + " | posts " + x3.posts);
  ok("control: the second look answers +0.5 for both: NO as before", isNo(x4), s(x4));
  // controls: what must stay as it is
  const [c1, c2, c3, c4] = await all(
    () => quick(one(W(2, 2))),
    () => quick(one(F({ L: { II: null, III: 0 } }))),
    () => quick(one(W("2 mm", "2.5 mm"))),
    () => quick(one(F({ L: { II: lead(null), III: 0 } }))));
  ok("control: plain numbers II 2, III 2: YES", isYes(c1), s(c1));
  ok("control: a lead that is really missing (null) keeps today's answer: NO with 'Leads not in this photo: II', no 'not readable'", isNo(c2) && c2.warnings.some((w) => /Leads not in this photo: II\b/.test(w)) && !unreadNote(c2), s(c2) + " | " + short(c2.warnings[0], 60));
  ok("control: \"2 mm\" and \"2.5 mm\" are read as before: YES", isYes(c3) && c3.J.II === 2 && c3.J.III === 2.5, s(c3));
  ok("control: a lead with an empty value (null inside its list) stays 'not in this photo'", isNo(c4) && !unreadNote(c4), s(c4));
});

// ---------------------------------------------------------------------------------------------------------------------
// A3, A4 · differentRecordings / settleReads: two pages of ONE ECG (confirmed in the photo review) became "no reading"
// ---------------------------------------------------------------------------------------------------------------------
// Two or three made-up photos: the synthetic picture drawn on canvases of different heights (so each is its own photo).
let fixtures;
async function pages(page, count) {
  if (!fixtures) {
    const encoded = await page.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/jpeg;base64," + b64; await img.decode();
      return [1000, 900, 800].map((height) => { const c = document.createElement("canvas"); c.width = 1200; c.height = height; const x = c.getContext("2d"); x.fillStyle = "#e8e8e8"; x.fillRect(0, 0, c.width, height); const hh = img.height * c.width / img.width; x.drawImage(img, 0, (height - hh) / 2, c.width, hh); return c.toDataURL("image/jpeg", 0.94).split(",")[1]; }); }, buf.toString("base64"));
    fixtures = encoded.map((data, i) => ({ name: "fixture-" + (i + 1) + ".jpg", mimeType: "image/jpeg", buffer: Buffer.from(data, "base64") }));
  }
  return fixtures.slice(0, count);
}
const LIMB = { rotation: 0, corners: null, speed: 25, gain: 10, layout: "s61", kind: "limb", date: "2027-01-01", time: "14:20", group: 1, quality: "ok" }, CHEST = { ...LIMB, kind: "chest" }, FULL = { ...LIMB, layout: "s34", kind: "full" };
const AUTO = { "eqg-layout": JSON.stringify({ brand: "LIFEPAK 15", id: "auto" }) };
// the answer of the online photo check (two checkers): fn(n) gives the answer for the n-th request, or a route action
const reviewRoute = async (page, answer) => { let n = 0; await page.route("**/api/read", async (route) => { const req = route.request(); let b = null; try { b = req.postDataJSON(); } catch {} if (req.method() !== "POST" || !b || b.photoReview !== true) return route.fallback(); n++; const a = typeof answer === "function" ? await answer(n, route) : answer; if (a === undefined) return; if (a === "abort") return route.abort(); if (a && a.status) return route.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body || { error: "x" }) }); await route.fulfill({ json: a }); }); return () => n; };
const sheetOpen = (page) => page.locator("#prSheet").waitFor({ state: "visible", timeout: 20000 });
// one reading of TWO photos through the real page: photo review answered as "same patient, limb page + chest page", confirmed by hand
async function multi(sc, age = 55, sex = "Male", fn, opt = {}) {
  const o = await h.open(Object.assign({}, PHONE, JSON.parse(JSON.stringify(sc)), { storage: Object.assign({}, AUTO, sc.storage || {}) })); const page = o.page; page.setDefaultTimeout(25000);
  try { await reviewRoute(page, { checked: 2, patient: "same", photos: opt.photos || [LIMB, CHEST] });
    await patient(page, age, sex); await page.setInputFiles("#fileInput", await pages(page, 2)); await ready(page); await page.click("#analyzeBtn");
    await sheetOpen(page); await page.locator("#prList .pr-photo").first().waitFor(); await page.locator("#prCheck").check(); await page.locator("#prUse").click();
    await page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 45000 }); await quiet(page);
    const r = await see(page); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean).join(","); r.err = o.log.errors; if (fn) { r.x = await fn(page, o.log); r.after = await see(page); } return r;
  } finally { await o.ctx.close(); }
}
const blockedTxt = (r) => { const i = String(r.all).indexOf("No reading was made"); return i < 0 ? "" : short(r.all.slice(i), 220); };
kase("A3", "pages", "two pages of one ECG: one read says \"pages combined\" (mi 0), the other does not say: the STEMI is not lost", async (ok) => {
  const YES2 = { II: 2, III: 2, aVF: 2 }, Y = (x) => F({ L: YES2 }, x);
  const [a, b, c, d] = await all(
    () => multi(one(Y({ mi: 0 }), Y())),
    () => multi(one(Y(), Y({ mi: 0 }))),
    () => multi(dbl(Y({ mi: 0 }), Y(), Y({ mi: 0 }))),
    () => multi(dbl(Y(), Y({ mi: 0 }), Y())));
  ok("first read mi 0, second read without mi: YES (i) inferior, 2 reads agree", isYes(a) && a.conf2 && /inferior/.test(a.crit), s(a) + " | " + a.sub);
  ok("other reply order (first read without mi, second read mi 0): YES", isYes(b) && b.conf2, s(b));
  ok("Double-check, reader 1 mi 0 and reader 2 without mi: YES", isYes(c), s(c));
  ok("Double-check, other order: YES", isYes(d), s(d));
  const [e, f, g, k] = await all(
    () => multi(one(Y({ mi: 0 }), Y({ mi: 1 })), 55, "Male", async (page) => { await setAge(page, 38); await quiet(page); }),
    () => multi(one(F({}, { mi: 0 }), F({}))),
    () => multi(dbl(Y({ mi: 1 }), Y({ mi: 2 }), Y({ mi: 1 }))),
    () => multi(one(Y({ mi: 1 }), F({}, { mi: 2 }))));
  ok("mi 0 and mi 1 are the same ECG: YES, and still YES after the age is changed to 38", isYes(e) && isYes(e.after), s(e) + " -> " + s(e.after));
  ok("control: the same with a photo read of all 0: NO", isNo(f), s(f));
  ok("control: Double-check readers that NAME different photos (1 and 2) are still stopped: no reading", !isYes(g) && /No reading was made/.test(g.all) && /different ECG recordings/.test(g.all), short(g.all, 90));
  ok("a stopped reading never hides the ST elevation: the leads II, III, aVF are named, with 'look at the paper now and call UMOC'", /II, III, aVF/.test(blockedTxt(g)) && /look at the paper now and call UMOC/.test(blockedTxt(g)), blockedTxt(g));
  // the fresh checker, 2 Jan 2027: the second read DID answer (nothing found on photo 2), so the YES must not stay as "did not finish" (see X1)
  ok("first read photo 1 (YES), second read measured photo 2 alone and found nothing: no YES, and not lost: II, III, aVF are named with 'call UMOC'", !isYes(k) && !isNo(k) && /II, III, aVF/.test(blockedTxt(k)) && /look at the paper now and call UMOC/.test(blockedTxt(k)), s(k) + " | " + blockedTxt(k));
});
kase("A4", "pages", "two pages of one ECG: \"mi\" 1 or a plain note in the serial changes no longer stops the reading", async (ok) => {
  const YES2 = { II: 2, III: 2, aVF: 2 }, Y = (x) => F({ L: YES2 }, x);
  const [a, b, c, d] = await all(
    () => multi(one(Y({ mi: 1 }))),
    () => multi(one(Y({ mi: 0, ser: ["no change between the two pages"] }))),
    () => multi(dbl(Y({ mi: 1 }), Y({ mi: 1 }), Y({ mi: 1 }))),
    () => multi(one(Y({ mi: 0 }), Y({ mi: 0, ser: ["pages 1 and 2 are one recording"] }))));
  ok("both reads say mi 1: YES (i) inferior, 2 reads agree", isYes(a) && a.conf2, s(a) + " | " + a.sub);
  ok("mi 0 with a plain note in 'ser' (\"no change between the two pages\"): YES", isYes(b) && b.conf2, s(b));
  ok("Double-check, both readers mi 1: YES", isYes(c), s(c));
  ok("the note only in the second read (\"pages 1 and 2 are one recording\"): YES, 2 reads agree", isYes(d) && d.conf2, s(d) + " | " + d.sub);
  const SER = ["ECG 2 (14:35) shows new ST elevation in II, III, aVF compared with ECG 1 (14:20)"];
  const [e, f, g, k] = await all(
    () => multi(one(Y({ mi: 2, ser: SER }))),
    () => multi(one(Y({ mi: 0 }), Y({ mi: 2, ser: SER }))),
    () => multi(one(F({}, { mi: 2, ser: SER }))),
    () => multi(one(Y({ mi: 0 })), 55, "Female", async (page) => { await setSex(page, "Male"); await quiet(page); }));
  ok("control: a read that names two recordings with their numbers and times (\"ECG 2 (14:35) ... ECG 1 (14:20)\") is still stopped", !isYes(e) && /No reading was made/.test(e.all) && /could not confirm one combined ECG/.test(e.all), short(e.all, 100));
  ok("and the stopped reading names the leads over the cut-off: II, III, aVF, look at the paper, call UMOC", /II, III, aVF/.test(blockedTxt(e)) && /look at the paper now and call UMOC/.test(blockedTxt(e)), blockedTxt(e));
  ok("the second read names two recordings after a first YES: the YES is not confirmed and not lost (still on screen as not double-checked, or stopped with the leads named)", !f.conf2 && (/II, III, aVF/.test(blockedTxt(f)) || (isYes(f) || isConsult(f)) && /not double-checked|could not be double-checked|second read did not finish/i.test(f.all + f.status)), s(f) + " | " + short(f.status, 90));
  ok("control: a stopped reading with nothing over the cut-off keeps the plain text (no leads named)", /No reading was made\. Select only the photos/.test(g.all), short(g.all, 120));
  ok("control: mi 0 in every read is YES as before, also after a sex change", isYes(k) && isYes(k.after), s(k) + " -> " + s(k.after));
  const m = await multi(one(Y({ mi: 2 })));
  ok("control: a read that says it measured photo 2 ALONE is still stopped, and the leads over the cut-off are named", !isYes(m) && /could not confirm one combined ECG/.test(m.all) && /II, III, aVF/.test(blockedTxt(m)), blockedTxt(m));
});

// ---------------------------------------------------------------------------------------------------------------------
// A5 · vsFast / _solid: two reads of the same STEMI on a noisy tracing were called a disagreement
// ---------------------------------------------------------------------------------------------------------------------
kase("X1", "pages", "the second read answers, but for the other recording: a YES it contradicts is not kept, and a NO it contradicts is not kept", async (ok) => {
  const YES2 = { II: 2, III: 2, aVF: 2 }, Y = (x) => F({ L: YES2 }, x), N = (x) => F({}, x);
  const [a, b, c, d, e] = await all(
    () => multi(one(Y({ mi: 1 }), N({ mi: 2 })), 55, "Female", async (page) => { await setSex(page, "Male"); await quiet(page); }),
    () => multi(dbl(Y({ mi: 1 }), Y({ mi: 1 }), N({ mi: 2 }))),
    () => multi(one(Y({ mi: 1 }), Y({ mi: 2 }))),
    () => multi(one(F({ omi: ["Wellens"] }, { mi: 1 }), Y({ mi: 2 }))),
    () => multi(one(Y({ mi: 1 }), N({ mi: 1 }))));
  const stopped = (r) => !isYes(r) && /No reading was made/.test(r.all) && /measured different recordings/.test(r.all) && /II, III, aVF/.test(blockedTxt(r)) && /call UMOC/.test(blockedTxt(r));
  ok("first read YES on page 1, second read measured photo 2 and found nothing: no YES; II, III, aVF named, call UMOC", stopped(a), s(a) + " | " + blockedTxt(a));
  ok("it is not called 'did not finish', and it stays like this after a sex change", !/didn't finish|did not finish/.test(a.all + a.status) && !isYes(a.after), short(a.status, 120) + " | " + s(a.after));
  ok("the same after a Double-check with two YES readers", stopped(b), s(b) + " | " + blockedTxt(b));
  ok("control: the second read measured photo 2 and is a YES too: the YES stays, 'not double-checked', because of another page", isYes(c) && !c.conf2 && /measured another page/.test(c.all), s(c));
  ok("a first read that is not a YES and a second read of photo 2 with a YES: the leads are named, never a plain NO", !/No activation criterion met/.test(d.crit) && (d.posts.includes("thorough") ? stopped(d) : true), d.posts + " | " + s(d) + " | " + blockedTxt(d));
  ok("control: both reads of page 1, YES and NO: Consult (reads disagree), as before", isConsult(e), s(e));
});
kase("X2", "pages", "two recordings described in words or with other time formats stop the reading; one time written twice does not", async (ok) => {
  const Y = (ser) => one(F({ L: { II: 2, III: 2, aVF: 2 } }, { mi: 0, ser: [ser] }));
  const TWO = ["Photo 1 printed 14.20, photo 2 printed 14.35", "First ECG normal. Second ECG shows ST elevation", "ECG at 1420 normal, ECG at 1435 ST elevation", "two different recordings of one patient"];
  const ONE = ["Both pages printed 14:20:05 (page 1) and 14:20 (page 2)", "one ECG on two pages, not two different recordings", "gain 10.00 mm/mV, speed 25 mm/s on both pages, printed 14:20", "printed 2026 on both pages, recorded at 14:20"];
  const R = await all(...TWO.concat(ONE).map((t) => () => multi(Y(t))));
  TWO.forEach((t, i) => ok("stopped, leads named: \"" + t + "\"", !isYes(R[i]) && /No reading was made/.test(R[i].all) && /II, III, aVF/.test(blockedTxt(R[i])), s(R[i])));
  ONE.forEach((t, i) => ok("read as one ECG: \"" + t + "\"", isYes(R[TWO.length + i]), s(R[TWO.length + i])));
});
kase("A5", "agree", "noisy tracing: two reads that both find the STEMI in the same territory agree (II+III and III+aVF)", async (ok) => {
  const R = (L, qa = NOISY) => F({ qa, L }), CLEAN = [1, ""];
  const A = { II: 2, III: 2, aVF: 1.5 }, B = { II: 1.5, III: 2, aVF: 2 };
  const [a, b, c, d] = await all(
    () => quick(one(R(A), R(B)), 55, "Male", async (page) => { await setSex(page, "Female"); await quiet(page); }),
    () => quick(one(R(B), R(A))),
    () => quick(one(R({ II: 2, III: 2, aVF: 1 }), R({ II: 1, III: 2, aVF: 2 }))),
    () => quick(one(R({ aVL: 2, V6: 3, V3: 2.5, V4: 2 }), R({ aVL: 1.5, V6: 3.5, V3: 3, V4: 2.5 })), 84));
  ok("read 1: II 2, III 2, aVF 1.5 · read 2: II 1.5, III 2, aVF 2: YES (i) inferior, 2 reads agree", isYes(a) && a.conf2 && /inferior/.test(a.crit), s(a) + " | " + a.sub);
  ok("the same after the sex is changed to Female: still YES", isYes(a.after), s(a.after));
  ok("other reply order: YES, 2 reads agree", isYes(b) && b.conf2, s(b));
  ok("third lead exactly at its cut-off (aVF 1 in read 1, II 1 in read 2): YES", isYes(c) && c.conf2, s(c));
  ok("man of 84, both reads have aVL, V6, V3, V4 over the cut-off (margin on different pairs): YES", isYes(d) && d.conf2, s(d));
  const [e, f, g, k] = await all(
    () => quick(dbl(R(A), R(B), R({ II: 2, III: 2, aVF: 2 }))),
    () => quick(dbl(R(B), R(A), R({ II: 2, III: 2, aVF: 2 }))),
    () => quick(one(R({ II: 2, III: 2 }), R({ V4: 2, V5: 2 }))),
    () => quick(one(R({ aVL: 2, V6: 2, V3: 2, V4: 1 }), R({ aVL: 0.5, V6: 0.5, V3: 3, V4: 2.5 })), 84));
  ok("Double-check, the two readers as above and a third read: YES in both reply orders", isYes(e) && isYes(f), s(e) + " / " + s(f));
  ok("control: two reads in DIFFERENT territories (inferior, then anterior / lateral) still disagree: Consult", isConsult(g) && /Reads disagree/.test(g.crit), s(g));
  ok("control: read 1 lateral (anterior only at the cut-off), read 2 anterior with no lateral ST elevation: Consult", isConsult(k) && /Reads disagree/.test(k.crit), s(k));
  const [m, n2, p, q] = await all(
    () => quick(one(R({ II: 1, III: 1 }), R({}))),
    () => quick(one(R({ II: 2, III: 2 }), R({}))),
    () => quick(dbl(R({ II: 2, III: 2 }), R({}), R({ II: 2, III: 2 }))),
    () => quick(one(R(A, CLEAN), R(B, CLEAN))));
  ok("control (not weakened): one read at the cut-off against one clear NO: Consult", isConsult(m), s(m));
  ok("control (not weakened): a clear YES against a clear NO: Consult 'Reads disagree on ST elevation'", isConsult(n2) && /Reads disagree/.test(n2.crit), s(n2));
  ok("control (not weakened): Double-check needs both readers: one reader YES, the other NO: Consult", isConsult(p), s(p));
  ok("control: the same two reads on a clean tracing: YES as before", isYes(q) && q.conf2, s(q));
  // the posterior leads: V7+V8 in one read, V8+V9 in the other (they share V8)
  const PX = (xl) => F({}, { xl });
  const [x1, x2, x3] = await all(
    () => quick(one(PX({ V7: [0.5, "u"], V8: [1.5, "u"], V9: [0, "u"] }), PX({ V7: [0, "u"], V8: [1.5, "u"], V9: [0.5, "u"] }))),
    () => quick(one(PX({ V7: [0, "u"], V8: [1.5, "u"], V9: [0.5, "u"] }), PX({ V7: [0.5, "u"], V8: [1.5, "u"], V9: [0, "u"] }))),
    () => quick(one(PX({ V7: [0.5, "u"], V8: [1.5, "u"] }), PX({ V3R: [1.5, "u"], V4R: [1.5, "u"] }))));
  ok("posterior leads: read 1 V7 +0.5 / V8 +1.5, read 2 V8 +1.5 / V9 +0.5: YES (iii) in both reply orders", isYes(x1) && isYes(x2) && /\(iii\)/.test(x1.crit), s(x1) + " / " + s(x2));
  ok("control: read 1 posterior (V7+V8), read 2 right-sided (V3R+V4R) only: still Consult 'Reads disagree'", isConsult(x3) && /Reads disagree/.test(x3.crit), s(x3));
});

// ---------------------------------------------------------------------------------------------------------------------
// C3 · evaluate: a photo of the extra leads only (V7–V9) with ST elevation gave "No reading. No lead could be read"
// ---------------------------------------------------------------------------------------------------------------------
kase("C3", "extra", "photo of the extra leads only: a met extra-lead criterion (V7+V8, V8+V9, V3R+V4R) gives its answer, box and text agree", async (ok) => {
  const X = (xl, keep, o) => F(Object.assign({ L: nul(keep) }, o || {}), { xl }), P3 = { V7: [1, "u"], V8: [1, "u"], V9: [1, "u"] };
  const sumLine = (page) => page.evaluate(() => (document.querySelector("#report .lsum") || {}).textContent || "");
  const [a, b, c, d] = await all(
    () => quick(one(X(P3)), 55, "Male", async (page) => ({ sum: await sumLine(page) })),
    () => quick(one(X({ V7: [0.5, "u"], V8: [0.5, "u"] }))),
    () => quick(one(X({ V3R: [1.5, "u"], V4R: [1.5, "u"] }))),
    () => quick(one(X({ V8: [1, "u"], V9: [1, "u"] }, { II: 0, III: 0 }))));
  ok("V7, V8, V9 +1 mm and no standard lead readable: YES, (iii) LCx occlusion, 2 reads agree", isYes(a) && /\(iii\) LCx occlusion/.test(a.crit) && a.conf2 && !a.unread, s(a) + " | " + a.sub);
  ok("box, sub-line and text agree: 'Activate STEMI pathway', nowhere 'No reading' / 'No lead could be read' / 'Retake the photo and analyze again'", /Activate STEMI pathway/.test(a.sub) && !/No reading|No lead could be read|Retake the photo and analyze again|None of the 12 leads could be read/.test(a.all), short(a.box, 120));
  ok("the missing standard leads are named: 'None of the 12 standard leads (I, II, III, aVR, aVL, aVF, V1–V6) could be read ... rests on the extra leads V7, V8, V9 only'", a.warnings.some((w) => /None of the 12 standard leads \(I, II, III, aVR, aVL, aVF, V1–V6\) could be read/.test(w) && /extra leads V7, V8, V9 only/.test(w)) && /None of the 12 standard leads/.test(a.all), short(a.warnings[0], 170));
  ok("the lead list says 'Extra leads V7, V8, V9 meet their cut-off (no standard lead could be read)', not 'No lead meets threshold'; the handover says YES (iii)", /Extra leads V7, V8, V9 meet their cut-off \(no standard lead could be read\)/.test(a.x.sum) && !/No lead meets threshold/.test(a.x.sum) && /YES, activate/.test(a.hand) && /V7 \+1/.test(a.hand), short(a.x.sum, 90));
  ok("exactly at the cut-off (V7 +0.5, V8 +0.5) on a clean tracing: YES (iii)", isYes(b) && /\(iii\)/.test(b.crit), s(b));
  ok("V3R +1.5 and V4R +1.5 only: YES, (iii) Right ventricular MI", isYes(c) && /Right ventricular MI/.test(c.crit), s(c));
  ok("V8 + V9 with only 2 standard leads readable (II 0, III 0): YES (iii), 'Only 2 of the 12 standard leads (II, III) could be read'", isYes(d) && d.warnings.some((w) => /Only 2 of the 12 standard leads \(II, III\) could be read/.test(w)), s(d) + " | " + short(d.warnings[0], 80));
  const [e, f, g, k] = await all(
    () => quick(dbl(X(P3), X(P3), X(P3))),
    () => quick(one(X(P3)), 55, "Male", async (page) => { await setAge(page, 12); await quiet(page); const mid = await see(page); await setAge(page, 61); await quiet(page); return { mid }; }),
    () => quick(one(X({ V8: [1, "u"] }))),
    () => quick(one(X({ V7: [1, "u"], V9: [1, "u"] }))));
  ok("Double-check on: YES (iii)", isYes(e) && /\(iii\)/.test(e.crit), s(e));
  ok("age changed to 12: Consult (under 16); changed to 61: YES (iii) again", isConsult(f.x.mid) && /Under 16/.test(f.x.mid.crit) && isYes(f.after) && /\(iii\)/.test(f.after.crit), s(f.x.mid) + " -> " + s(f.after));
  ok("control: ONE posterior lead alone (V8) is still Consult, not YES", isConsult(g) && /Possible posterior/.test(g.crit), s(g));
  ok("control: V7 and V9 (not neighbours) is still Consult", isConsult(k) && /Possible LCx/.test(k.crit), s(k));
  const [m, n2, p] = await all(
    () => quick(one(X({ V7: [0, "u"], V8: [0, "u"], V9: [0, "u"] }))),
    () => quick(one(F({ L: nul() }))),
    () => quick(one(F({ L: nul({ II: 2, III: 2 }) }))));
  ok("control: extra leads only and nothing met (V7–V9 all 0): 'No reading', never a NO", m.unread && /No reading/.test(m.big) && !isNo(m), s(m));
  ok("control: no lead at all: 'No reading' as before", n2.unread && /No reading/.test(n2.big), s(n2));
  ok("control (not changed in this part): only II and III readable, both +2: still 'No reading' with 'Possible ST elevation: II +2 mm ..., III +2 mm ... call UMOC now'", p.unread && /Possible ST elevation: II \+2 mm/.test(p.all) && /call UMOC now/.test(p.all), s(p));
});

// ---------------------------------------------------------------------------------------------------------------------
// C4 · reconcileRhythm: two reads name different rhythms and one is critical: the treatment lines disappeared
// ---------------------------------------------------------------------------------------------------------------------
kase("C4", "rhythm", "reads disagree on the rhythm and one is critical: the warning stays AND the treatment lines are shown under each rhythm name", async (ok) => {
  // the reader's own parameter line follows its rate / QRS fields
  const RH = (o = {}) => { const f = F(o); f.pa = f.pa.slice(); f.pa[0] = f.rate ? String(f.rate) : ""; f.pa[4] = String(f.qrs_ms); return f; };
  const VF = () => { const f = RH({ rc: "vf", L: nul() }); f.rate = null; f.pa[0] = ""; return f; };
  const BLOCK = () => RH({ rc: "complete_block", rate: 35 }), BRADY = (r = 36) => RH({ rc: "sinus_brady", rate: r }), VT = (r = 180) => RH({ rc: "vt_mono", rate: r, qrs_ms: 160 }), INF = { II: 2, III: 2, aVF: 2 };
  const card = (page) => page.evaluate(() => { const c = document.querySelector("#report .rhythm"); return c ? c.innerText.replace(/\n+/g, " | ") : ""; });
  const keep = (t) => /Rhythm readings disagree/.test(t) && /Check the rhythm on the monitor now/.test(t);
  const part = (t, name) => { const i = t.indexOf("If it is " + name); if (i < 0) return ""; const j = t.indexOf("If it is ", i + 5); return t.slice(i, j < 0 ? undefined : j); };
  const go = (sc, fn) => quick(sc, 60, "Male", async (page) => ({ card: await card(page), more: fn ? await fn(page) : null }));
  const [a, b, c, d] = await all(
    () => go(dbl(BLOCK(), BRADY(), RH())),
    () => go(dbl(BRADY(), BLOCK(), RH())),
    () => go({ fast: RH({ L: INF, rc: "complete_block", rate: 35 }), thorough: RH({ L: INF, rc: "sinus_brady", rate: 38 }) }, async (page) => { await setAge(page, 71); await quiet(page); return card(page); }),
    () => go(dbl(RH(), VF(), RH())));
  const A = a.x.card, B = b.x.card, C = c.x.card, D = d.x.card;
  ok("Double-check, complete block 35/min and sinus bradycardia 36/min: 'Rhythm readings disagree' and 'Check the rhythm on the monitor now' stay", keep(A) && /Complete AV block \/ Sinus bradycardia/.test(A), short(A, 150));
  ok("the complete block's lines are shown under its own name (transcutaneous pacing, epinephrine infusion, pads on)", /transcutaneous pacing/.test(part(A, "Complete (third-degree) AV block at ~35/min")) && /Epinephrine infusion/.test(part(A, "Complete (third-degree) AV block")) && /Pads on/.test(part(A, "Complete (third-degree) AV block")), short(part(A, "Complete (third-degree) AV block"), 170));
  ok("the severe bradycardia's lines are shown under ITS name (atropine 1 mg, look for causes), not mixed with the block's", /atropine 1 mg IV/.test(part(A, "Severe sinus bradycardia at ~36/min")) && /Look for causes/.test(part(A, "Severe sinus bradycardia")) && !/often fails in complete block/.test(part(A, "Severe sinus bradycardia")), short(part(A, "Severe sinus bradycardia"), 170));
  ok("other reply order: the warning and both sets of lines", keep(B) && !!part(B, "Complete (third-degree) AV block at ~35/min") && !!part(B, "Severe sinus bradycardia at ~36/min"), short(B, 120));
  ok("first read block 35, second read bradycardia 38 (with a YES): the warning and both sets of lines", isYes(c) && keep(C) && /transcutaneous pacing/.test(part(C, "Complete (third-degree) AV block at ~35/min")) && /atropine/.test(part(C, "Severe sinus bradycardia at ~38/min")), short(C, 120));
  ok("still there after the age is changed to 71", keep(c.x.more) && !!part(c.x.more, "Complete (third-degree) AV block") && !!part(c.x.more, "Severe sinus bradycardia"), short(c.x.more, 100));
  ok("sinus rhythm against ventricular fibrillation: the warning, and the VF lines under 'If it is Ventricular fibrillation' (CPR, defibrillate, epinephrine); no lines for sinus rhythm", keep(D) && /start CPR now, defibrillate/.test(part(D, "Ventricular fibrillation")) && /Epinephrine 1 mg/.test(part(D, "Ventricular fibrillation")) && !/If it is Sinus rhythm/.test(D), short(part(D, "Ventricular fibrillation"), 150));
  const [e, f, g, k] = await all(
    () => go({ fast: RH({ L: INF, rc: "vt_mono", rate: 180, qrs_ms: 160 }), thorough: RH({ L: INF }) }),
    () => go({ fast: RH({ L: INF }), thorough: RH({ L: INF, rc: "vt_mono", rate: 180, qrs_ms: 160 }) }),
    () => go(dbl(RH(), RH({ rc: "afib", rate: 140 }), RH())),
    () => go(dbl(VT(180), VT(184), RH())));
  const E = e.x.card, Fc = f.x.card, G = g.x.card, K = k.x.card;
  ok("first read VT 180/min, second read sinus: the earlier alert stays and the VT lines are shown (cardioversion, amiodarone)", /Earlier rhythm alert needs verification/.test(E) && /Check the rhythm on the monitor now/.test(E) && /synchronized cardioversion/.test(part(E, "Monomorphic ventricular tachycardia at ~180/min")), short(part(E, "Monomorphic ventricular tachycardia"), 130));
  ok("other order (sinus first, VT second): the warning and the VT lines", keep(Fc) && /amiodarone/.test(part(Fc, "Monomorphic ventricular tachycardia at ~180/min")), short(Fc, 110));
  ok("control: a disagreement with no critical rhythm (sinus / atrial fibrillation 140): the caution stays as it is, no treatment lines are added", /Rhythm readings disagree/.test(G) && /Rhythm: caution/.test(G) && !/If it is/.test(G), short(G, 150));
  ok("control: two readers that agree (VT 180 and 184/min): the usual VT card, no 'Rhythm readings disagree', no 'If it is'", /Monomorphic ventricular tachycardia/.test(K) && /synchronized cardioversion/.test(K) && !/Rhythm readings disagree|If it is/.test(K), short(K, 110));
});

// ---------------------------------------------------------------------------------------------------------------------
// B1, B2 · photo review: a failed online check left only "Try again"; glare from one checker blocked the photo
// ---------------------------------------------------------------------------------------------------------------------
const vis = (page, id) => page.evaluate((i) => { const e = document.getElementById(i); return !!e && !e.hidden && getComputedStyle(e).display !== "none"; }, id);
const txt = (page, id) => page.evaluate((i) => (document.getElementById(i) || {}).textContent || "", id);
const reads = (log) => log.posts.filter((p) => p.kind).length;
const photoNote = (r) => r.warnings.find((w) => /NOT checked online|used anyway/i.test(w)) || "";
const BLANK = { rotation: null, corners: null, speed: null, gain: null, layout: null, kind: "unknown", date: null, time: null, group: null, quality: "unknown" };
// a page with photos added and "Review photos" tapped; the online check answers as given
async function review(answer, { n = 1, storage = AUTO, sc } = {}) {
  const o = await h.open(Object.assign({}, PHONE, sc || { fast: F({ L: { II: 2, III: 2, aVF: 2 } }) }, { storage })); const page = o.page; page.setDefaultTimeout(25000);
  o.asked = await reviewRoute(page, answer); await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", n === 1 ? PHOTO : await pages(page, n)); await ready(page); await page.click("#analyzeBtn"); await sheetOpen(page); return o;
}
const paperByHand = async (page) => { await page.selectOption("#pr-layout", "s34"); await page.selectOption("#pr-speed", "25"); await page.selectOption("#pr-gain", "10"); };
const finish = async (page) => { await page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 45000 }); await quiet(page); return see(page); };
kase("B1", "review", "the online photo check fails, hangs or both checkers are down: 'Continue without the online check', by hand only", async (ok) => {
  // 1. the check answers with an error
  { const o = await review({ status: 500 }); const page = o.page;
    await page.waitForFunction(() => !document.getElementById("prProblem").hidden);
    ok("the check fails (error 500): the photo stays on screen, with 'Try again' AND a second button 'Continue without the online check'", await vis(page, "prRetry") && await vis(page, "prSkip") && /Continue without the online check/.test(await txt(page, "prSkip")) && await page.locator("#prOriginals img").count() === 1, await txt(page, "prProblem"));
    await page.waitForTimeout(1500);
    ok("never automatic: nothing is read while the crew has not chosen", reads(o.log) === 0 && !(await vis(page, "prUse")), reads(o.log) + " reads");
    await page.click("#prSkip"); await page.locator("#prList .pr-photo").first().waitFor();
    ok("after the tap: the photo is shown as it is, marked 'NOT checked online', and 'Confirm & analyze' is there but switched off", /NOT checked online/.test(await txt(page, "prIntro")) && await vis(page, "prUse") && await page.locator("#prUse").isDisabled() && !(await vis(page, "prSkip")), await txt(page, "prIntro"));
    ok("the sentence to tick names one patient, one ECG, layout, speed and gain", /ONE patient and ONE ECG/.test(await txt(page, "prCheckText")) && /layout, speed and gain are right/.test(await txt(page, "prCheckText")), await txt(page, "prCheckText"));
    ok("layout, speed and gain must be chosen by hand first: no tick box before that", !(await vis(page, "prConfirm")) && await page.locator("#prUse").isDisabled(), "tick box shown: " + await vis(page, "prConfirm"));
    await paperByHand(page);
    ok("with the paper settings chosen but the sentence not ticked: still switched off, nothing read", await vis(page, "prConfirm") && await page.locator("#prUse").isDisabled() && reads(o.log) === 0, reads(o.log) + " reads");
    await page.locator("#prCheck").check(); await page.click("#prUse"); const r = await finish(page);
    ok("ticked and confirmed: the reading starts and gives its answer (YES, inferior)", isYes(r) && /inferior/.test(r.crit), s(r));
    ok("a warning on the result says the photos were NOT checked online", /NOT checked online/.test(photoNote(r)) && /NOT checked online/.test(r.all), short(photoNote(r), 150));
    await setAge(page, 38); await quiet(page); const r2 = await see(page);
    ok("the warning is still there after the age is changed", /NOT checked online/.test(photoNote(r2)) && isYes(r2), s(r2));
    ok("the line under the photos says 'Not checked online'", /Not checked online/.test(await txt(page, "prSummary")), await txt(page, "prSummary"));
    await o.ctx.close(); }
  // 2. both checkers down (the server answers "checked: 0"), two photos, monitor layout set by hand in Settings
  { const o = await review({ checked: 0, patient: "unknown", photos: [BLANK, BLANK] }, { n: 2, storage: { "eqg-layout": JSON.stringify({ id: "s34" }) } }); const page = o.page;
    await page.waitForFunction(() => !document.getElementById("prProblem").hidden);
    ok("both checkers down, 2 photos: 'Continue without the online check' is offered at the first failure", await vis(page, "prSkip") && o.asked() === 1, "check asked " + o.asked() + " time(s)");
    await page.click("#prSkip"); await page.locator("#prList .pr-photo").nth(1).waitFor();
    ok("both photos are shown; the crew is asked 'Are these from the same ECG?' and cannot confirm before answering", await page.locator("#prList .pr-photo").count() === 2 && /Are these from the same ECG\?/.test(await txt(page, "prGroups")) && !(await vis(page, "prConfirm")), short(await txt(page, "prGroups"), 80));
    await page.locator('#prGroups .pr-choices button:text-is("Same ECG")').click(); await page.locator("#prCheck").check(); await page.click("#prUse"); const r = await finish(page);
    ok("answered 'Same ECG', ticked, confirmed: the reading runs and the result carries the 'NOT checked online' warning", !!r.dec && /NOT checked online/.test(photoNote(r)), s(r) + " | " + short(photoNote(r), 60));
    await o.ctx.close(); }
  // 3. the check hangs: offered after 8 seconds of waiting; 4. no connection; controls
  const [a, b, c, d] = await all(
    async () => { const o = await review(() => new Promise(() => {})); const page = o.page; await page.waitForTimeout(3500); const early = await vis(page, "prSkip");
      await page.waitForFunction(() => !document.getElementById("prSkip").hidden, null, { timeout: 15000 }); const at = parseInt(await txt(page, "prElapsed"), 10), n0 = reads(o.log);
      await page.click("#prSkip"); await page.locator("#prList .pr-photo").first().waitFor(); await paperByHand(page); await page.locator("#prCheck").check(); await page.click("#prUse"); const r = await finish(page); await o.ctx.close(); return { early, at, n0, r }; },
    async () => { const o = await review("abort"); const page = o.page; await page.waitForFunction(() => !document.getElementById("prProblem").hidden); const skip = await vis(page, "prSkip"), retry = await vis(page, "prRetry"), msg = await txt(page, "prProblem"); await o.ctx.close(); return { skip, retry, msg }; },
    async () => { const o = await review({ status: 401 }); const page = o.page; await page.waitForFunction(() => !document.getElementById("prProblem").hidden); const skip = await vis(page, "prSkip"), msg = await txt(page, "prProblem"); await o.ctx.close(); return { skip, msg }; },
    async () => { const o = await review({ checked: 2, patient: "same", photos: [FULL] }); const page = o.page; await page.locator("#prList .pr-photo").first().waitFor(); const skip = await vis(page, "prSkip"); await page.locator("#prCheck").check(); await page.click("#prUse"); const r = await finish(page); const sum = await txt(page, "prSummary"); await o.ctx.close(); return { skip, r, sum }; });
  ok("the check hangs: the button is not there after 3 s, and is offered after 8 s of waiting", !a.early && a.at >= 8 && a.at <= 12 && a.n0 === 0, "offered at " + a.at + " s");
  ok("continuing from the waiting screen works the same way: answer with the 'NOT checked online' warning", isYes(a.r) && /NOT checked online/.test(photoNote(a.r)), s(a.r));
  ok("no connection to the check: 'Try again' and 'Continue without the online check'", b.skip && b.retry, b.msg);
  ok("control: a wrong access code is not a reason to skip the check: no 'Continue without the online check'", !c.skip && /access code/i.test(c.msg), c.msg);
  ok("control: a check that works shows no such button, and its result has no 'not checked' warning", !d.skip && isYes(d.r) && !photoNote(d.r) && !/Not checked online/.test(d.sum), s(d.r) + " | " + d.sum);
});
kase("X3", "review", "'possible different patients' is remembered for these photos: a failed check afterwards does not open a way around it", async (ok) => {
  const L61 = { n: 2, storage: { "eqg-layout": JSON.stringify({ id: "s61" }) } }, conflict = { checked: 2, patient: "conflict", photos: [LIMB, CHEST] };
  const again = async (page) => { await page.keyboard.press("Escape"); await page.waitForTimeout(500); await page.click("#analyzeBtn"); await sheetOpen(page); await page.waitForFunction(() => !document.getElementById("prProblem").hidden || document.querySelector("#prList .pr-photo")); await page.waitForTimeout(300); };
  { let n = 0; const o = await review(() => ++n === 1 ? conflict : n === 2 ? { status: 503 } : { checked: 2, patient: "same", photos: [LIMB, CHEST] }, L61); const page = o.page;
    await page.waitForFunction(() => !document.getElementById("prProblem").hidden);
    ok("the check finds possible different patients: no way to go on", /different patients/.test(await txt(page, "prProblem")) && !(await vis(page, "prSkip")), await txt(page, "prProblem"));
    await again(page);
    // 7.15, decision D5: the answer of the online check is kept for the same photos for 10 minutes, also "possible different
    // patients". Opening the review again shows it again WITHOUT asking the check again; "Check again" asks it again.
    ok("cancel, analyze again: the kept 'different patients' answer is shown again without asking the check again; nothing to confirm, no 'Continue without the online check', and a 'Check again' button", o.asked() === 1 && !(await vis(page, "prSkip")) && /different patients/.test(await txt(page, "prProblem")) && await page.locator("#prUse").isDisabled() && !(await vis(page, "prConfirm")) && await vis(page, "prRetry") && /Check again/.test(await txt(page, "prRetry")), "asked " + o.asked() + " · " + await txt(page, "prProblem") + " · button: " + await txt(page, "prRetry"));
    await page.click("#prRetry"); await page.waitForFunction(() => { const b = document.getElementById("prRetry"); return !b.hidden && /Try again/.test(b.textContent) && !document.getElementById("prProblem").hidden; }); await page.waitForTimeout(300);
    ok("'Check again', and that check fails: 'Continue without the online check' is NOT offered, and the reason is shown", o.asked() === 2 && !(await vis(page, "prSkip")) && await vis(page, "prRetry") && /different patients/.test(await txt(page, "prProblem")) && reads(o.log) === 0, "asked " + o.asked() + " · " + await txt(page, "prProblem"));
    await page.click("#prRetry"); await page.locator("#prList .pr-photo").nth(1).waitFor();
    ok("control: a later check that says 'same patient' opens the normal way", !/different patients/.test(await txt(page, "prProblem")) && reads(o.log) === 0, await txt(page, "prIntro"));
    await o.ctx.close(); }
  { const o = await review({ checked: 2, patient: "conflict", photos: [Object.assign({}, LIMB, { quality: "glare" }), CHEST] }, L61); const page = o.page; await page.locator("#prList .pr-photo").nth(1).waitFor();
    ok("different patients and glare: no 'Use this photo anyway' button that does nothing", await page.locator("#prList .pr-anyway:visible").count() === 0, "buttons: " + await page.locator("#prList .pr-anyway:visible").count());
    await o.ctx.close(); }
});
kase("B2", "review", "glare / unreadable from the online check is a warning with 'Use this photo anyway' next to Retake; a patient conflict stays blocked", async (ok) => {
  const GLARE = { ...BLANK, quality: "glare" }, UNREAD = { ...BLANK, quality: "unreadable" };
  { const o = await review({ checked: 2, patient: "unknown", photos: [GLARE] }); const page = o.page; await page.locator("#prList .pr-photo").first().waitFor();
    const tools = await page.locator("#prList .pr-tools button:visible").allTextContents();
    ok("glare: the photo is shown with a warning, and 'Use this photo anyway' stands next to 'Retake'", tools.includes("Retake") && tools.includes("Use this photo anyway") && /Retake photo 1 \(glare/.test(await txt(page, "prProblem")) && /Use this photo anyway/.test(await txt(page, "prProblem")), tools.join(", ") + " | " + await txt(page, "prProblem"));
    ok("before the tap the photo cannot be confirmed", await page.locator("#prUse").isDisabled() && !(await vis(page, "prConfirm")) && reads(o.log) === 0, reads(o.log) + " reads");
    await page.click("#prList .pr-anyway");
    ok("after 'Use this photo anyway': the block is gone, the card says 'Used anyway', the paper settings and the tick are asked", !(await vis(page, "prProblem")) && /Used anyway \(glare/.test(await page.locator("#prList .pr-photo").first().innerText()) && await vis(page, "prPaper"), short(await page.locator("#prList .pr-photo").first().innerText(), 110));
    await paperByHand(page);
    ok("not ticked: 'Confirm & analyze' stays switched off", await page.locator("#prUse").isDisabled() && reads(o.log) === 0, reads(o.log) + " reads");
    await page.locator("#prCheck").check(); await page.click("#prUse"); const r = await finish(page);
    ok("ticked and confirmed: the reading runs (YES, inferior) and the result says the photo was used against the check", isYes(r) && /Photo 1: the online check said glare, and it was used anyway/.test(photoNote(r)), s(r) + " | " + short(photoNote(r), 90));
    await setSex(page, "Female"); await quiet(page); const r2 = await see(page);
    ok("the note is still there after the sex is changed", /used anyway/.test(photoNote(r2)), s(r2));
    await o.ctx.close(); }
  const [a, b, c, d] = await all(
    async () => { const o = await review({ checked: 2, patient: "unknown", photos: [LIMB, { ...UNREAD }] }, { n: 2, storage: { "eqg-layout": JSON.stringify({ id: "s61" }) } }); const page = o.page; await page.locator("#prList .pr-photo").nth(1).waitFor();
      const prob = await txt(page, "prProblem"), any = await page.locator("#prList .pr-anyway:visible").count(); await page.click("#prList .pr-anyway");
      await page.locator('#prGroups .pr-choices button:text-is("Same ECG")').click(); await page.locator("#prCheck").check(); await page.click("#prUse"); const r = await finish(page); await o.ctx.close(); return { prob, any, r }; },
    async () => { const o = await review({ checked: 1, patient: "unknown", photos: [GLARE] }); const page = o.page; await page.locator("#prList .pr-photo").first().waitFor(); const any = await page.locator("#prList .pr-anyway:visible").count(); await o.ctx.close(); return { any }; },
    async () => { const o = await review({ checked: 2, patient: "conflict", photos: [LIMB, CHEST] }, { n: 2, storage: { "eqg-layout": JSON.stringify({ id: "s61" }) } }); const page = o.page; await page.waitForFunction(() => !document.getElementById("prProblem").hidden);
      const prob = await txt(page, "prProblem"), any = await page.locator("#prList .pr-anyway:visible").count(), skip = await vis(page, "prSkip"), dis = await page.locator("#prUse").isDisabled(), conf = await vis(page, "prConfirm"), n = reads(o.log); await o.ctx.close(); return { prob, any, skip, dis, conf, n }; },
    async () => { const o = await review({ checked: 2, patient: "same", photos: [FULL] }); const page = o.page; await page.locator("#prList .pr-photo").first().waitFor(); const any = await page.locator("#prList .pr-anyway").count(), tools = await page.locator("#prList .pr-tools button:visible").allTextContents(); await o.ctx.close(); return { any, tools }; });
  ok("2 photos, photo 2 'unreadable': only that photo has 'Use this photo anyway' and the message names photo 2", a.any === 1 && /Retake photo 2 \(not readable in the online check\), or tap “Use this photo anyway”/.test(a.prob), a.prob);
  ok("used anyway, 'Same ECG', ticked, confirmed: the reading runs and the result names photo 2", !!a.r.dec && /Photo 2: the online check said not readable, and it was used anyway/.test(photoNote(a.r)), s(a.r) + " | " + short(photoNote(a.r), 80));
  ok("glare seen while only ONE checker answered: the same warning with 'Use this photo anyway'", b.any === 1, b.any + " button");
  ok("control: a patient conflict seen by the checkers stays blocked: no 'Use this photo anyway', no 'Continue without the online check', nothing to confirm, nothing read", /different patients/i.test(c.prob) && c.any === 0 && !c.skip && c.dis && !c.conf && c.n === 0, c.prob);
  ok("control: a photo the check calls ok has no 'Use this photo anyway' button", d.any === 0 && d.tools.includes("Retake"), d.tools.join(", "));
});

// ---------------------------------------------------------------------------------------------------------------------
// D1 · a double tap on "Confirm & analyze" landed on the bottom bar: the Pathway page "STEMI PPCI criteria met" opened
// ---------------------------------------------------------------------------------------------------------------------
const shownPage = (page) => page.evaluate(() => { const sec = [...document.querySelectorAll("section[id^='page-']")].find((x) => !x.hidden); return sec ? sec.id.replace("page-", "") : ""; });
// two real touch taps on the same spot, gap ms apart; gives the spot
const tap2 = async (page, sel, gap) => { await page.locator(sel).scrollIntoViewIfNeeded(); const bx = await page.locator(sel).boundingBox(), x = Math.round(bx.x + bx.width / 2), y = Math.round(bx.y + bx.height / 2); await page.touchscreen.tap(x, y); await page.waitForTimeout(gap); await page.touchscreen.tap(x, y); return [x, y]; };
const touchPage = async (vp, answer, fast) => { const o = await h.open({ fast: fast || F({}), viewport: vp, storage: AUTO, context: { hasTouch: true, isMobile: true } }); const page = o.page; page.setDefaultTimeout(25000);
  await reviewRoute(page, answer || { checked: 2, patient: "same", photos: [FULL] }); await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", PHOTO); await ready(page); return o; };
kase("D1", "tap", "double tap on 'Confirm & analyze': the second tap no longer lands on the bottom bar; one reading, the answer on screen", async (ok) => {
  const one2 = async (vp, gap) => { const o = await touchPage(vp); const page = o.page;
    await page.tap("#analyzeBtn"); await sheetOpen(page); await page.locator("#prList .pr-photo").first().waitFor(); await page.check("#prCheck");
    const under = await page.evaluate(() => { const b = document.getElementById("prUse").getBoundingClientRect(); document.getElementById("prSheet").style.visibility = "hidden"; document.getElementById("scrim").style.visibility = "hidden"; const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); document.getElementById("prSheet").style.visibility = ""; document.getElementById("scrim").style.visibility = ""; const n = e && e.closest("[data-go]"); return n ? n.getAttribute("data-go") : (e ? e.tagName : ""); });
    await tap2(page, "#prUse", gap); await page.waitForTimeout(700); const soon = await shownPage(page);
    await page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 40000 }); await quiet(page);
    const r = await see(page), pg = await shownPage(page), n = reads(o.log);
    // the first tap of a new action works
    await page.waitForTimeout(700); await page.tap('nav [data-go="criteria"]'); await page.waitForTimeout(300); const nav = await shownPage(page);
    await o.ctx.close(); return { under, soon, pg, r, n, nav }; };
  const [a, b] = await all(() => one2({ width: 360, height: 780 }, 250), () => one2({ width: 412, height: 915 }, 150));
  ok("360 px, two taps 250 ms apart on 'Confirm & analyze' (a bottom-bar button lies under it): the Analyze page stays, not the Pathway page", a.soon === "analyze" && a.pg === "analyze", "under the button: " + a.under + " · page shown: " + a.soon + " / " + a.pg);
  ok("one reading was started, and its answer (NO) is on screen", a.n === 1 && isNo(a.r) && a.r.shown, a.n + " read · " + s(a.r));
  ok("412 px, two taps 150 ms apart: the Analyze page stays, one reading, the answer on screen", b.soon === "analyze" && b.pg === "analyze" && b.n === 1 && isNo(b.r), "page: " + b.pg + " · " + b.n + " read · " + s(b.r));
  ok("the first tap of a new action after that works (bottom bar: Criteria opens)", a.nav === "criteria" && b.nav === "criteria", a.nav + " / " + b.nav);
  // other pop-ups: the sex sheet (second tap would hit what is under the option), and the 600 ms limit itself
  const o = await touchPage({ width: 390, height: 844 }); const page = o.page;
  await page.tap("#sexBtn"); await page.waitForSelector("#sexSheet:not([hidden])"); await tap2(page, '#sexSheet [data-sex="Female"]', 200); await page.waitForTimeout(500);
  const p1 = await shownPage(page), sheets1 = await page.evaluate(() => [...document.querySelectorAll(".sheet")].filter((x) => !x.hidden).map((x) => x.id).join(","));
  ok("double tap on an option of the sex pop-up: the value is set, the page stays, no other pop-up or page opens", await page.evaluate(() => document.getElementById("sex").value) === "Female" && p1 === "analyze" && !sheets1, "page " + p1 + " · open pop-ups: " + (sheets1 || "none"));
  // only a second tap on the SAME SPOT is ignored: a quick tap somewhere else is a new action and works at once
  await page.tap("#sexBtn"); await page.waitForSelector("#sexSheet:not([hidden])"); await page.tap('#sexSheet [data-sex="Male"]'); await page.waitForTimeout(100); await page.tap('nav [data-go="pathway"]'); await page.waitForTimeout(300); const early = await shownPage(page);
  ok("a quick tap somewhere else (bottom bar, 100 ms after a pop-up closed) works at once", early === "pathway", "page: " + early);
  await page.tap('nav [data-go="analyze"]'); await page.waitForTimeout(200);
  // a pop-up that opens right after another one closed is not blocked (taps INSIDE an open pop-up always work)
  await page.tap("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.tap('#keypad button:text-is("Clear")'); await page.tap('#keypad button:text-is("6")'); await page.tap('#keypad button:text-is("1")'); await page.tap("#ageDone"); await page.waitForTimeout(150);
  ok("control: taps inside an open pop-up work at once (age keypad: 6, 1, Done gives 61)", await page.evaluate(() => document.getElementById("age").value) === "61", await page.evaluate(() => document.getElementById("age").value));
  // control: a single tap flow is unchanged, and a double tap on "Analyze ECG" (no pop-up) starts ONE reading
  await o.ctx.close();
  const o2 = await h.open({ fast: F({}), viewport: { width: 390, height: 844 }, context: { hasTouch: true, isMobile: true } }); await patient(o2.page, 55, "Male"); await o2.page.setInputFiles("#fileInput", PHOTO); await ready(o2.page);
  await tap2(o2.page, "#analyzeBtn", 200); await done(o2.page); await quiet(o2.page); const r2 = await see(o2.page), n2 = reads(o2.log), pg2 = await shownPage(o2.page); await o2.ctx.close();
  ok("control: double tap on 'Analyze ECG' (one photo, no review pop-up): one reading, answer on the Analyze page", n2 === 1 && isNo(r2) && pg2 === "analyze", n2 + " read · " + s(r2));
});

// ---------------------------------------------------------------------------------------------------------------------
// H07 (high.test.mjs) · sinus rhythm 72/min then sinus tachycardia 126/min was shown as "Rhythm readings disagree"
// ---------------------------------------------------------------------------------------------------------------------
kase("H07", "rate", "sinus rhythm and sinus tachycardia are one rhythm at another rate; rates disagree only when they differ by more than 10/min", async (ok) => {
  const RT = (o = {}, x = {}) => { const f = F(o, x); f.pa = f.pa.slice(); if (!x.pa) { f.pa[0] = f.rate ? String(f.rate) : ""; f.pa[4] = String(f.qrs_ms); } return f; };
  const L = { V2: lead(0, "i"), V3: lead(0, "i") };   // T inversion V2–V3: the first read asks for a second read
  const rh = (page) => page.evaluate(() => { const d = window.__last(), r = d._rhythm || {}; const c = document.querySelector("#report .rhythm"); return { title: r.title || "", level: r.level || "", clash: d._rateClash || null, rc: d._rhythmClash || "", card: c ? c.innerText.replace(/\n+/g, " | ") : "", all: document.getElementById("report").innerText, hand: window.__handover() }; });
  const go = (sc) => quick(sc, 60, "Male", rh);
  const SIN = (r) => RT({ L, rate: r }), TACH = (r) => RT({ L, rc: "sinus_tach", rate: r });
  const [a, b, c, d] = await all(
    () => go({ fast: SIN(72), thorough: TACH(126) }), () => go({ fast: TACH(126), thorough: SIN(72) }),
    () => go({ fast: SIN(116), thorough: TACH(126) }), () => go({ fast: TACH(126), thorough: SIN(116) }));
  ok("first read sinus 72/min, second read sinus tachycardia 126/min: the alert is 'Sinus tachycardia at ~126/min', not 'Rhythm readings disagree'", a.posts === "fast,thorough" && a.x.title === "Sinus tachycardia at ~126/min" && !a.x.rc && !/Rhythm readings disagree|Readers disagree/.test(a.x.all), a.x.title + " | reads " + a.posts);
  ok("the two rates (more than 10/min apart) are still named: 'Rates disagree (72 and 126/min). Check rate.'", /Rates disagree \(72 and 126\/min\)/.test(a.x.all) && JSON.stringify(a.x.clash) === "[72,126]", JSON.stringify(a.x.clash));
  ok("other reply order (126 first, 72 second): the same alert with the higher rate", b.x.title === "Sinus tachycardia at ~126/min" && !b.x.rc && /Rates disagree \(72 and 126\/min\)/.test(b.x.all), b.x.title);
  ok("116 then 126 (exactly 10/min apart): no disagreement, nothing withheld, alert 'Sinus tachycardia at ~126/min', handover 'Sinus tachycardia 126/min'", c.x.clash === null && !c.x.rc && !/Rates disagree|Rhythm readings disagree/.test(c.x.all) && c.x.title === "Sinus tachycardia at ~126/min" && /Rhythm: Sinus tachycardia 126\/min/.test(c.x.hand), c.x.title + " | " + (c.x.hand.match(/Rhythm: [^·]*/) || [""])[0]);
  ok("other reply order (126 then 116): the same, the higher rate is used", d.x.clash === null && !d.x.rc && !/Rates disagree|Rhythm readings disagree/.test(d.x.all) && d.x.title === "Sinus tachycardia at ~126/min", d.x.title);
  const [e, f, g, k] = await all(
    () => go(dbl(SIN(116), TACH(126), SIN(116))), () => go(dbl(TACH(126), SIN(116), SIN(116))),
    () => go(one(RT({ rate: 98, pm: { hr: "102" } }))),
    () => go({ fast: SIN(115), thorough: TACH(126) }));
  ok("Double-check, 116 and 126 in both reply orders: no disagreement, 'Sinus tachycardia at ~126/min'", [e, f].every((r) => !r.x.rc && r.x.clash === null && !/Rates disagree|Rhythm readings disagree/.test(r.x.all) && /126\/min/.test(r.x.title)), e.x.title + " / " + f.x.title);
  ok("inside ONE reply: 98/min counted, 102 printed by the monitor: no 'Rates disagree' text", g.x.clash === null && !/Rates disagree/.test(g.x.all + g.x.hand) && /98\/min/.test(g.x.hand), (g.x.hand.match(/Rhythm: [^·]*/) || [""])[0]);
  ok("control: 115 then 126 (11/min apart) is still a rate disagreement: 'Rates disagree (115 and 126/min)'", /Rates disagree \(115 and 126\/min\)/.test(k.x.all) && /126/.test(k.x.title) && !k.x.rc, k.x.title);
  const [m, n2, p, q] = await all(
    () => go(dbl(RT({ rate: 72 }), RT({ rc: "afib", rate: 140 }), RT({ rate: 72 }))),
    () => go({ fast: RT({ L, rate: 72 }), thorough: RT({ L, rc: "vt_mono", rate: 180, qrs_ms: 160 }) }),
    () => go(dbl(RT({ rc: "svt", rate: 148 }), RT({ rc: "svt", rate: 152 }), RT({ rc: "svt", rate: 150 }))),
    () => go(dbl(RT({ rate: 72 }), RT({ rc: "complete_block", rate: 35 }), RT({ rate: 72 }))));
  ok("control: sinus rhythm against atrial fibrillation 140/min is still 'Rhythm readings disagree'", m.x.title === "Rhythm readings disagree" && /Atrial fibrillation \/ Sinus rhythm/.test(m.x.rc), m.x.title + " (" + m.x.rc + ")");
  ok("control: sinus rhythm against VT (a critical rhythm) is still 'Rhythm readings disagree', critical", n2.x.title === "Rhythm readings disagree" && n2.x.level === "critical", n2.x.title + " " + n2.x.level);
  ok("control: a small difference that changes the alert is kept: SVT 148 and 152/min (150 is the limit) stays critical with 'Rates disagree (148 and 152/min)'", p.x.level === "critical" && /Rates disagree \(148 and 152\/min\)/.test(p.x.all), p.x.title + " " + p.x.level);
  ok("control: sinus rhythm against complete AV block: 'Rhythm readings disagree', with the block's treatment lines", q.x.title === "Rhythm readings disagree" && /If it is Complete \(third-degree\) AV block/.test(q.x.card), short(q.x.card, 120));
});

// ---------------------------------------------------------------------------------------------------------------------
// H38.a (recheck3) · "Bifascicular block, old inferior infarct": the word "old" belongs to the infarct, not to the block
// ---------------------------------------------------------------------------------------------------------------------
kase("H38", "block", "monitor line \"Bifascicular block, old inferior infarct\": the block is not called old (unchanged)", async (ok) => {
  const BIF = (interp) => F({ bbb: "bifascicular", qrs_ms: 150, pm: { interp } });
  const oldLine = (r) => r.checks.find((c) => /unchanged from an earlier ECG/.test(c)) || "";
  const listed = (r) => /Bifascicular block — onset unknown/.test(r.all);
  const [a, b, c, d] = await all(
    () => quick(one(BIF(["Bifascicular block, old inferior infarct"])), 60, "Male", async (page) => { await setAge(page, 44); await quiet(page); }),
    () => quick(dbl(BIF([]), BIF(["Bifascicular block, old inferior infarct"]), BIF([]))),
    () => quick(one(BIF(["Bifascicular block, not previously seen"]))),
    () => quick(one(BIF(["Old inferior infarct", "Bifascicular block"]))));
  ok("ONE line \"Bifascicular block, old inferior infarct\": Consult, the block is listed as 'Bifascicular block — onset unknown', no 'unchanged from an earlier ECG' line", isConsult(a) && listed(a) && !oldLine(a), s(a) + " | listed: " + listed(a) + " | " + short(oldLine(a), 60));
  ok("the same after the age is changed to 44", isConsult(a.after) && listed(a.after) && !oldLine(a.after), s(a.after));
  ok("Double-check, the line copied by reader 2 only: the block is listed, not called unchanged", isConsult(b) && listed(b) && !oldLine(b), s(b));
  ok("\"Bifascicular block, not previously seen\": listed as onset unknown, not called unchanged", isConsult(c) && listed(c) && !oldLine(c), s(c));
  ok("two lines (\"Old inferior infarct\" / \"Bifascicular block\"): listed, not called unchanged", isConsult(d) && listed(d) && !oldLine(d), s(d));
  const [e, f] = await all(
    () => quick(one(BIF(["Bifascicular block, old"]))),
    () => quick(one(BIF(["Bifascicular block unchanged from prior ECG"]))));
  ok("control: \"Bifascicular block, old\" (nothing after 'old') still means an old block: the 'unchanged from an earlier ECG' line, not listed as onset unknown", !!oldLine(e) && !listed(e) && !isNo(e), s(e) + " | " + short(oldLine(e), 70));
  ok("control: \"Bifascicular block unchanged from prior ECG\" is an unchanged block as before", !!oldLine(f) && !listed(f) && !isNo(f), s(f));
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE));
  const U = [["Bifascicular block, old inferior infarct", false], ["Bifascicular block, old anterior infarct", false], ["Bifascicular block, known ischaemic heart disease", false], ["Bifascicular block, chronic lung disease pattern", false], ["Bifascicular block, not previously seen", false], ["New bifascicular block", false], ["Bifascicular block", false],
    ["Bifascicular block, old", true], ["Bifascicular block (old)", true], ["Old bifascicular block", true], ["Bifascicular block, unchanged", true], ["Bifascicular block is known", true], ["Bifascicular block, previously seen", true], ["No change in bifascicular block", true], ["Bifascicular block unchanged from prior ECG", true]];
  const got = await o.page.evaluate((L2) => L2.map(([l]) => { const m = window.__monFlags({ printed: { interpretation: [l] } }); return !!(m && m.bifUnchanged); }), U); await o.ctx.close();
  const wrong = U.map(([l, want], i) => got[i] === want ? "" : l + " = " + got[i]).filter(Boolean);
  ok("15 wordings: 'old / known / chronic' followed by another word is not an old block (7); the block itself called old / unchanged / known still is (8)", !wrong.length, wrong.join("; ") || "all as expected");
});

// CASES-END
const GROUPS = [...new Set(cases.map((c) => c.group))];
const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: " + GROUPS.join(", ") + "."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 1, secs = {};
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++], t0 = Date.now(); try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } secs[c.id] = Math.round((Date.now() - t0) / 1000); } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title + " · " + secs[c.id] + " s"); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\npart1_714: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
