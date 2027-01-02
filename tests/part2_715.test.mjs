// Tests for PART 2 of the fixes after the check of 2 Jan 2027 (qa/atc/2027-01-02-0530/report.md, Medium and Low, and item 4 of
// qa/atc/2027-01-02-1020/report.md), fixed in v7.15. Same IDs as the reports (REC = item 4, two recordings described in words;
// FOOT = the version line on the Analyze page). Each case repeats the steps that showed the bug and checks the FIXED behaviour;
// each has at least one check that fails on v7.14, and controls that must stay as they are.
// Made-up data only: the synthetic picture and scripted AI answers. No real patient, no key, no internet.
//
// Usage: node tests/part2_715.test.mjs [app dir|.] [A6,C6,... | group]
//   groups: monitor (A6, C6, A8, C8), pages (REC), numbers (A9, A10), rhythm (C5, C9), table (C7), texts (B7, B8, D9, D11),
//   review (B3, B4, B5, D2, D5, D6, X4), camera (D7), small (B6, C10, FOOT, D10, D8)
//   One case at a time, at most 2 pages open at once. Exit code 1 when a check fails.
import fs from "node:fs"; import path from "node:path";
import { start, report, lead, LEADS, PHOTO, ROOT, reviewAnswer, reviewPhoto } from "./harness.mjs";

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
const MON = (lines2, L = {}) => F({ L, pm: { interp: lines2 } });
const flags = async (list) => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const r = await o.page.evaluate((S) => S.map((l) => { const m = window.__monFlags({ printed: { interpretation: l } }); return m && m.stemi ? (m.stemi.hard ? "HARD" : "soft") : "-"; }), list); await o.ctx.close(); return r; };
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

// ---------------------------------------------------------------------------------------------------------------------
// GROUP 1 · the monitor's own wording (monFlags) and two recordings described in words (serialNamed)
// ---------------------------------------------------------------------------------------------------------------------
const INF = { II: 2, III: 2, aVF: 2 };
const mon = async (list) => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const r = await o.page.evaluate((S) => S.map((l) => { const m = window.__monFlags({ printed: { interpretation: l } }) || {}; const f = (x) => x ? (x.hard ? "HARD" : "soft") : "-"; return { normal: !!m.normal, stemi: f(m.stemi), ami: f(m.acuteMI) }; }), list); await o.ctx.close(); return r; };
const wrongOf = (L, R, fn) => L.map((l, i) => fn(R[i]) ? "" : l.join(" / ") + " = " + JSON.stringify(R[i])).filter(Boolean);
kase("A6", "monitor", "monitor prints \"Probably normal ECG\": it counts as the monitor's Normal ECG again (a photo YES becomes Consult)", async (ok) => {
  const [a, b, c, d] = await all(
    () => quick(one(MON(["Sinus rhythm", "Probably normal ECG"], INF)), 55, "Male", async (page) => { await setAge(page, 38); await quiet(page); }),
    () => quick(one(MON(["Normal ECG, probable"], INF))),
    () => quick(one(MON(["Probably normal ECG"]))),
    () => quick(dbl(F({ L: INF }), MON(["Probably normal ECG"], INF), F({ L: INF }))));
  ok("\"Probably normal ECG\" + photo read II 2, III 2, aVF 2: Consult, 'The monitor's own analysis says Normal ECG'", isConsult(a) && /monitor's own analysis says Normal ECG/i.test(a.crit) && a.mon === "normal", s(a));
  ok("the same after the age is changed to 38", isConsult(a.after) && a.after.mon === "normal", s(a.after));
  ok("control: \"Normal ECG, probable\" + the same photo read: Consult as before", isConsult(b) && b.mon === "normal", s(b));
  ok("control: \"Probably normal ECG\" + photo read all 0: plain NO", isNo(c) && !c.mon, s(c));
  ok("Double-check, the line copied by reader 2 only: Consult", isConsult(d) && d.mon === "normal", s(d));
  const [e, f, g] = await all(
    () => quick(one(MON(["Borderline ECG"], INF))),
    () => quick(one(MON(["Sinus bradycardia", "Otherwise normal ECG"], INF))),
    () => quick(one(MON(["Abnormal ECG"], INF))));
  ok("control: \"Borderline ECG\", \"Otherwise normal ECG\" and \"Abnormal ECG\" are not normal: the photo YES stays YES", isYes(e) && isYes(f) && isYes(g), s(e) + " / " + s(f) + " / " + s(g));
  const [p1, p2] = await all(() => quick(one(MON(["Sinus rhythm", "Possibly normal ECG"], INF))), () => quick(one(MON(["Possible normal ECG"]))));
  ok("\"Possibly normal ECG\" + the same photo read: Consult, 'The monitor's own analysis says Normal ECG' (as in v7.11)", isConsult(p1) && p1.mon === "normal", s(p1));
  ok("control: \"Possible normal ECG\" + photo read all 0: plain NO", isNo(p2) && !p2.mon, s(p2));
  const YES = [["Probably normal ECG"], ["Sinus rhythm", "Probably normal ECG"], ["Probable normal ECG"], ["Normal ECG, probable"], ["Normal ECG"], ["** Probably normal ECG **"], ["Possibly normal ECG"], ["Possible normal ECG"], ["Sinus rhythm", "Possibly normal ECG"]];
  const NOT = [["Borderline ECG"], ["Otherwise normal ECG"], ["Abnormal ECG"], ["Probably abnormal ECG"], ["Not a normal ECG"], ["Borderline, probably normal ECG"], ["Probably normal ECG", "Abnormal ECG"], ["Not possibly normal ECG"], ["Not probably normal ECG"], ["Possibly abnormal ECG"], ["Borderline, possibly normal ECG"]];
  const ry = await mon(YES), rn = await mon(NOT);
  ok(YES.length + " wordings are the monitor's \"normal\"", !wrongOf(YES, ry, (x) => x.normal).length, wrongOf(YES, ry, (x) => x.normal).join("; ") || "all");
  ok("control: " + NOT.length + " wordings (borderline, otherwise normal, abnormal, negated) are NOT normal", !wrongOf(NOT, rn, (x) => !x.normal).length, wrongOf(NOT, rn, (x) => !x.normal).join("; ") || "none is");
});
kase("C6", "monitor", "monitor prints \"Not consistent with STEMI\" / \"STEMI: negative\": negated, not the monitor's STEMI statement", async (ok) => {
  const [a, b, c, d] = await all(
    () => quick(one(MON(["Sinus rhythm", "Not consistent with STEMI"])), 55, "Male", async (page) => { await setSex(page, "Female"); await quiet(page); }),
    () => quick(one(MON(["STEMI: negative"]))),
    () => quick(one(MON(["No previous ECG. STEMI"]))),
    () => quick(one(MON(["STEMI: no previous ECG for comparison"]))));
  ok("\"Not consistent with STEMI\" + photo read all 0: plain NO, no monitor warning", isNo(a) && !a.mon && !/monitor's own analysis reports/i.test(a.all), s(a) + " mon=" + a.mon);
  ok("the same after the sex is changed", isNo(a.after) && !a.after.mon, s(a.after));
  ok("\"STEMI: negative\" + photo read all 0: plain NO", isNo(b) && !b.mon, s(b));
  ok("control: \"No previous ECG. STEMI\" stays the monitor's STEMI statement: Consult", isConsult(c) && c.mon === "stemi", s(c));
  ok("control: \"STEMI: no previous ECG for comparison\" stays a statement: Consult", isConsult(d) && d.mon === "stemi", s(d));
  const NEG = [["Not consistent with STEMI"], ["No evidence of STEMI"], ["STEMI: negative"], ["STEMI - negative"], ["STEMI negative"], ["STEMI: none"], ["Inconsistent with STEMI"], ["Not consistent with acute STEMI"], ["Not consistent with ST elevation MI"], ["ST elevation MI: negative"], ["No STEMI"], ["STEMI criteria not met"]];
  const HARD = [["STEMI"], ["No previous ECG. STEMI"], ["No previous ECG, STEMI"], ["STEMI, no previous ECG"], ["STEMI: no previous ECG for comparison"], ["*** STEMI ***", "No previous ECG"], ["STEMI: yes"], ["STEMI: positive"], ["*** MEETS ST ELEVATION MI CRITERIA ***"], ["Consistent with STEMI"], ["Not consistent with pericarditis, STEMI"],
    // found by the fresh checker, 2 Jan 2027: a bare "no" at the end can be a cut line, so it does not cancel a STEMI statement
    ["STEMI: no"], ["STEMI, no"], ["Anterior STEMI - no"], ["MEETS ST ELEVATION MI CRITERIA: NO"], ["STEMI: No. of leads 3"]];
  const rn = await mon(NEG), rh = await mon(HARD);
  ok(NEG.length + " negated wordings are NOT a STEMI statement", !wrongOf(NEG, rn, (x) => x.stemi === "-").length, wrongOf(NEG, rn, (x) => x.stemi === "-").join("; ") || "none is");
  ok("control: " + HARD.length + " wordings stay the monitor's STEMI statement (a \"no\" that belongs to another finding does not negate it)", !wrongOf(HARD, rh, (x) => x.stemi === "HARD").length, wrongOf(HARD, rh, (x) => x.stemi === "HARD").join("; ") || "all");
});
kase("A8", "monitor", "monitor prints \"Acute MI not suspected\": negated; \"Acute MI suspected\" stays a hard statement", async (ok) => {
  const [a, b, c, d] = await all(
    () => quick(one(MON(["Sinus rhythm", "Acute MI not suspected"])), 55, "Male", async (page) => { await setAge(page, 44); await quiet(page); }),
    () => quick(one(MON(["Acute MI suspected"]))),
    () => quick(one(MON(["*** ACUTE MI SUSPECTED ***"]))),
    () => quick(dbl(F({}), MON(["Acute MI not suspected"]))));
  ok("\"Acute MI not suspected\" + photo read all 0: plain NO, no monitor warning", isNo(a) && !a.mon, s(a) + " mon=" + a.mon);
  ok("the same after the age is changed to 44", isNo(a.after) && !a.after.mon, s(a.after));
  ok("control: \"Acute MI suspected\" + photo read all 0: Consult, 'The monitor's own analysis reports acute MI'", isConsult(b) && /reports acute MI/.test(b.crit), s(b));
  ok("control: \"*** ACUTE MI SUSPECTED ***\": Consult", isConsult(c), s(c));
  ok("Double-check, \"Acute MI not suspected\" copied by reader 2 only: plain NO", isNo(d) && !d.mon, s(d));
  // "not excluded" / "cannot be ruled out" leave it open: the soft note, so a NO is never shown without mentioning it
  const note = (r) => r.warnings.find((w) => /monitor's statement mentions/i.test(w)) || "";
  const [m1, m2, m3, m4] = await all(
    () => quick(one(MON(["Sinus rhythm", "Acute MI cannot be ruled out"])), 55, "Male", async (page) => { await setSex(page, "Female"); await quiet(page); }),
    () => quick(one(MON(["Acute MI not excluded"]))),
    () => quick(one(MON(["Cannot rule out STEMI"]))),
    () => quick(one(MON(["Acute MI cannot be excluded"], INF))));
  ok("\"Acute MI cannot be ruled out\" + photo read all 0: NO with the note 'The monitor's statement mentions ... look at those leads on the paper'", isNo(m1) && /look at those leads on the paper/.test(note(m1)) && /Acute MI cannot be ruled out/.test(note(m1)) && m1.mon === "stemi_soft", s(m1) + " | " + short(note(m1), 110));
  ok("the note is on screen, and still there after the sex is changed", /The monitor's statement mentions/.test(m1.all) && /look at those leads/.test(note(m1.after)), short(note(m1.after), 80));
  ok("\"Acute MI not excluded\": the same note", isNo(m2) && /Acute MI not excluded/.test(note(m2)), s(m2) + " | " + short(note(m2), 90));
  ok("\"Cannot rule out STEMI\": the same note", isNo(m3) && /Cannot rule out STEMI/.test(note(m3)), s(m3) + " | " + short(note(m3), 90));
  ok("control: \"Acute MI cannot be excluded\" beside a photo read of II 2, III 2, aVF 2: YES as before", isYes(m4), s(m4));
  const SOFT = [["Acute MI not excluded"], ["Acute MI cannot be ruled out"], ["Acute MI cannot be excluded"], ["Acute MI can not be ruled out"], ["Cannot rule out acute MI"], ["Cannot rule out STEMI"], ["STEMI cannot be ruled out"], ["Cannot exclude STEMI"], ["Acute inferior MI cannot be ruled out"], ["STEMI not excluded"]];
  const rs = await mon(SOFT), softOf = (x) => x.ami === "soft" || x.stemi === "soft", hardOf = (x) => x.ami === "HARD" || x.stemi === "HARD";
  ok(SOFT.length + " wordings that leave it open are the soft note: not dropped, and never the hard statement", !wrongOf(SOFT, rs, (x) => softOf(x) && !hardOf(x)).length, wrongOf(SOFT, rs, (x) => softOf(x) && !hardOf(x)).join("; ") || "all soft");
  const NEG = [["Acute MI not suspected"], ["Acute MI is not suspected"], ["Acute MI, not suspected"], ["Acute inferior MI not suspected"], ["No acute MI suspected"], ["Acute MI unlikely"], ["Acute MI ruled out"], ["Acute MI excluded"], ["STEMI ruled out"]];
  const HARD = [["Acute MI suspected"], ["*** ACUTE MI SUSPECTED ***"], ["Acute MI"], ["Acute MI suspected, not confirmed"], ["Acute inferior MI"], ["No previous ECG. Acute MI suspected"]];
  const rn = await mon(NEG), rh = await mon(HARD);
  ok(NEG.length + " negated wordings are NOT an acute MI statement", !wrongOf(NEG, rn, (x) => x.ami === "-" && x.stemi === "-").length, wrongOf(NEG, rn, (x) => x.ami === "-" && x.stemi === "-").join("; ") || "none is");
  ok("control: " + HARD.length + " wordings stay a hard acute MI statement", !wrongOf(HARD, rh, (x) => x.ami === "HARD").length, wrongOf(HARD, rh, (x) => x.ami === "HARD").join("; ") || "all");
});
kase("C8", "monitor", "the photo read reports \"RBBB + LAFB\" and the monitor prints \"Bifascicular block\": no warning that the photo read missed the block", async (ok) => {
  const B = (bbb, interp) => F({ bbb, qrs_ms: 140, pm: { interp } });
  const missed = (r) => r.warnings.concat([r.all]).some((w) => /which the photo read did not report as a block/.test(w));
  const [a, b, c, d] = await all(
    () => quick(one(B("RBBB + LAFB", ["Sinus rhythm", "Bifascicular block, unchanged from previous ECG"])), 60, "Male", async (page) => { await setAge(page, 44); await quiet(page); }),
    () => quick(one(B("RBBB + LAFB", ["Bifascicular block"]))),
    () => quick(one(B("none", ["Bifascicular block"]))),
    () => quick(one(B("RBBB + LAFB", []))));
  ok("photo read \"RBBB + LAFB\", monitor \"Bifascicular block, unchanged from previous ECG\": no 'the photo read did not report as a block' warning", !missed(a) && isConsult(a), s(a) + " | " + short(a.warnings.find((w) => /did not report/.test(w)) || "no such warning", 80));
  ok("the answer is as without the monitor line: Consult, (vi) RBBB; the handover names the reader's own words \"RBBB + LAFB\"", a.crit === d.crit && a.dec === d.dec && /RBBB \+ LAFB/.test(a.hand), s(a) + " | " + (a.hand.match(/QRS[^·|]*/) || [""])[0]);
  ok("the same after the age is changed to 44", !missed(a.after) && isConsult(a.after), s(a.after));
  ok("photo read \"RBBB + LAFB\", monitor \"Bifascicular block\": no such warning, Consult", !missed(b) && isConsult(b), s(b));
  ok("control: the photo read reports NO block and the monitor prints \"Bifascicular block\": the warning stays, Consult", missed(c) && isConsult(c), s(c));
});
const serial = async (list) => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const r = await o.page.evaluate((S) => S.map((t) => typeof window.__serialNamed === "function" ? window.__serialNamed(t) : null), list); await o.ctx.close(); return r; };
kase("REC", "pages", "two recordings described in words (\"Image 2 is a later recording\", two dates, pre / post treatment) stop the reading; one strip's start and end time does not", async (ok) => {
  const Y = (ser) => one(F({ L: INF }, { mi: 0, ser: [ser] }));
  const TWO = ["Image 2 is a later recording; new ST elevation compared with image 1", "Page 2 was recorded 20 minutes after page 1", "Pre-treatment and post-treatment ECGs: ST elevation resolved", "Two ECGs taken on 01/01 and 02/01", "Serial ECGs: the previous one showed no ST elevation"];
  const ONE = ["Printed 14:20 on page 1, rhythm strip runs 14:20 to 14:21", "First page shows leads I-aVF, second page V1-V6", "Page 1 printed 14:20, page 2 printed 14:21"];
  const R = await all(...TWO.concat(ONE).map((t) => () => multi(Y(t))));
  TWO.forEach((t, i) => ok("stopped, leads named, call UMOC: \"" + t + "\"", !isYes(R[i]) && /No reading was made/.test(R[i].all) && /II, III, aVF/.test(blockedTxt(R[i])) && /call UMOC/.test(blockedTxt(R[i])), s(R[i])));
  ONE.forEach((t, i) => ok("read as one ECG (YES): \"" + t + "\"", isYes(R[TWO.length + i]), s(R[TWO.length + i])));
  const k = await multi(one(F({}, { mi: 0, ser: [TWO[0]] })));
  ok("control: a stopped reading with nothing over the cut-off names no leads", /No reading was made\. Select only the photos/.test(k.all), short(k.all, 110));
  const STOP = TWO.concat(["Image 2 is a later recording of the same patient; new inferior ST elevation compared with image 1", "Photo 1 is an earlier ECG", "Recorded 2 hours before ECG 1", "pre- and post-treatment ECGs", "Pre-PCI ECG and post-PCI ECG", "ECG dated 2027-01-01 and ECG dated 2027-01-02", "Recording A 09:05, recording B 09:25", "Photo 1 printed 14:20, photo 2 printed 14:21", "ECG 1 14:20, ECG 2 14:21", "strip runs 14:20 to 14:35", "printed 23:50 and 00:10",
    "Photo 1 printed 14.20, photo 2 printed 14.35", "First ECG normal. Second ECG shows ST elevation", "ECG at 1420 normal, ECG at 1435 ST elevation", "two different recordings of one patient", "The earlier tracing is normal; the repeat tracing shows ST elevation"]);
  const GO = ONE.concat(["runs 14:20 to 14:21", "strip 14:20-14:22", "printed 23:59, second page 00:00", "Page 2 printed 1 minute after page 1", "Both pages printed 14:20:05 (page 1) and 14:20 (page 2)", "one ECG on two pages, not two different recordings", "gain 10.00 mm/mV, speed 25 mm/s on both pages, printed 14:20", "printed 2026 on both pages, recorded at 14:20", "No change between the two pages",
    "Page 1 limb leads, page 2 chest leads, same recording 14:20", "PR 0.16 s, QT 0.40 s, calibration 10.00 mm/mV, speed 25.00 mm/s on both pages", "Initial 12-lead ECG, 2 pages, recorded at 0905", "12-lead ECG 1 of 1", "Earlier ECG not available for comparison", "pages 1 and 2 are one recording", "Image 2 is not a later recording: same ECG, second page", "Page 1/2 and page 2/2 of one ECG",
    "DOB 01/02/1960, recorded 01/01/2027", "Recorded 01/01/2027 14:20, both pages dated 01/01/2027", "QT/QTc 400/420, axis 45/60/30", "No previous ECG for comparison", "Serial ECGs not available", ""]);
  const rs = await serial(STOP), rg = await serial(GO);
  const ws = STOP.filter((t, i) => rs[i] !== true), wg = GO.filter((t, i) => rg[i] !== false);
  ok(STOP.length + " wordings that describe two recordings are seen as two recordings", !ws.length, ws.join("; ") || "all");
  ok("control: " + GO.length + " notes about ONE recording (two pages, one strip's start and end, times at most 2 minutes apart, a date of birth) are one ECG", !wg.length, wg.join("; ") || "all");
});

// ---------------------------------------------------------------------------------------------------------------------
// GROUP 2 · numbers, rhythm, texts
// ---------------------------------------------------------------------------------------------------------------------
// the reader's own parameter line: pa[0] rate, pa[4] QRS text
const PAQ = (o, q, x) => F(o, Object.assign({ pa: [String(o.rate || 72), "regular", "present", "150", q, "400/420", "normal"] }, x || {}));
const RHY = (o = {}, x = {}) => { const f = F(o, x); f.pa = f.pa.slice(); f.pa[0] = f.rate ? String(f.rate) : ""; f.pa[4] = String(f.qrs_ms); return f; };
const qrsOf = (r) => ((r.hand || "").match(/QRS[^·,]*/) || [""])[0].trim();
const wct = (r) => !!(r.rhythm && r.rhythm.notes.some((n) => /Wide-complex tachycardia/.test(n)));
kase("Y3", "numbers", "'not less than 120 ms' is 120 or more, never under 120", async (ok) => {
  const R = await all(...["not less than 120 ms", "no less than 120", "not under 120 ms"].map((t) => () => quick(one(PAQ({ L: INF }, t, { qrs_ms: "", fl: [0, 0, 0, 0, 0, 0, 1, 0, 0] })))), ...["not less than 120 ms", "not under 120 ms"].map((t) => () => quick(one(PAQ({ rc: "paced", L: INF }, t, { qrs_ms: "" })))));
  R.forEach((r, i) => ok("pacing, II / III / aVF +2, width only as a negated limit (" + (i + 1) + "): Consult, not YES, and not shown as 'under 120'", isConsult(r) && /paced/.test(r.crit) && !/under/.test(qrsOf(r)), s(r) + " | " + qrsOf(r)));
});
kase("Y4", "review", "'possible different patients' arrives AFTER Confirm: the reading or its result is taken down", async (ok) => {
  const L61 = { "eqg-layout": JSON.stringify({ id: "s61" }) }, conflict = { checked: 2, patient: "conflict", photos: [LIMB, CHEST] }, same = { checked: 2, patient: "same", photos: [LIMB, CHEST] };
  const late = async (answer, when) => { let release; const gate = new Promise((r) => { release = r; }); let n = 0; const o = await openReview({ fast: F({ L: INF }) }, async () => { if (++n === 1) { await gate; return answer; } return { status: 503 }; }, (page) => pages(page, 2), L61); const page = o.page;
    try { await page.waitForFunction(() => !document.getElementById("prSkip").hidden, null, { timeout: 20000 }); await page.click("#prSkip"); await page.locator("#prList .pr-photo").nth(1).waitFor();
      await page.locator('#prGroups .pr-choices button:text-is("Same ECG")').click(); await page.locator("#prCheck").check(); await page.click("#prUse");
      if (when === "after") { await done(page); await quiet(page); } else await page.waitForTimeout(150);
      const before = await see(page); release(); await page.waitForTimeout(3500); const a = await see(page), x = { before, a, btn: await txt(page, "analyzeBtn"), thumbs: await page.locator("#thumbs .thumb").count(), age: await page.evaluate(() => document.getElementById("age").value) };
      if (answer === conflict) { await page.click("#analyzeBtn"); await sheetOpen(page); await page.waitForFunction(() => !document.getElementById("prProblem").hidden); x.prob = await txt(page, "prProblem"); x.skip = await vis(page, "prSkip"); x.use = await page.locator("#prUse").isDisabled(); }
      return x; } finally { release(); await o.ctx.close(); } };
  const [a, b, c] = await all(() => late(conflict, "during"), () => late(conflict, "after"), () => late(same, "after"));
  { let release; const gate = new Promise((r) => { release = r; }); const o = await openReview({ fast: F({ L: INF }) }, async () => { await gate; return conflict; }, (page) => pages(page, 2), L61); const page = o.page;
    try { await page.waitForFunction(() => !document.getElementById("prSkip").hidden, null, { timeout: 20000 }); await page.click("#prSkip"); await page.locator("#prList .pr-photo").nth(1).waitFor();
      await page.locator('#prGroups .pr-choices button:text-is("Same ECG")').click(); await page.locator("#prCheck").check(); await page.click("#prUse"); await done(page); await quiet(page);
      await page.evaluate(() => document.getElementById("clearBtn").click()); await page.waitForTimeout(200); const bar1 = await vis(page, "undoBar"); release(); await page.waitForTimeout(1500); const bar2 = await vis(page, "undoBar");
      ok("New patient, then the late 'different patients' answer: the Undo bar goes away, so that result cannot come back", bar1 && !bar2, "bar before: " + bar1 + " · after: " + bar2);
    } finally { release(); await o.ctx.close(); } }
  ok("during the reading: no result, the message names possible different patients, both photos still there", !a.a.shown && /different patients/.test(a.a.status) && a.thumbs === 2, a.a.status);
  ok("after the result (YES): the result is taken down, the message is shown", isYes(b.before) && !b.a.shown && /different patients/.test(b.a.status) && b.thumbs === 2, s(b.before) + " -> " + b.a.status);
  ok("the review is needed again and is blocked: no way to go on with the same photos", /Review photos/.test(b.btn) && /different patients/.test(b.prob) && !b.skip && b.use, b.btn + " | " + b.prob);
  ok("control: the late answer is 'same patient': the result stays", isYes(c.a) && c.a.shown, s(c.a));
});
kase("Y1", "table", "app closed and opened again while the printed-table check runs: the check is asked again, no plain NO without it", async (ok) => {
  const STJ = { I: -0.5, II: 2.0, III: 2.5, aVR: -0.75, aVL: -1.5, aVF: 2.25, V1: 0.0, V2: 0.2, V3: 0.1, V4: 0.0, V5: 0.0, V6: 0.0 };
  const LOC = { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, READ = { stj: STJ, found: true, read: 12, agree: 12, a: STJ, b: STJ, same: false, errs: [] };
  let rel; const hold = new Promise((r) => { rel = r; });
  const o = await h.open({ fast: F({}), holdStj: hold, stjLoc: LOC, stjRead: READ }); const page = o.page;
  await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", PHOTO); await ready(page); await page.click("#analyzeBtn"); await done(page); await page.waitForTimeout(1500);
  const a = await see(page); await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => window.__last && window.__last() && !document.getElementById("report").hidden, null, { timeout: 15000 }); await page.waitForTimeout(1500);
  const b = await see(page); rel(); await page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && d.stemi.decision === "met" && !document.getElementById("report").hidden; }, null, { timeout: 30000 }).catch(() => {}); await quiet(page); const c = await see(page); await o.ctx.close();
  ok("control: before closing, 'Checking…' and not NO", /Checking/.test(a.big), a.big);
  ok("after opening again the table is still being checked: 'Checking…', not NO", /Checking/.test(b.big), b.big);
  ok("the table answers with II 2, III 2.5, aVF 2.25: YES", isYes(c), s(c));
  const o2 = await h.open({ fast: F({}) }); await o2.page.route("**/api/read", async (route) => { const r = route.request(); let j = null; try { j = r.postDataJSON(); } catch (e) {} if (r.method() === "POST" && j && j.stj) return route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"x"}' }); return route.fallback(); });
  await patient(o2.page, 55, "Male"); await o2.page.setInputFiles("#fileInput", PHOTO); await ready(o2.page); await o2.page.click("#analyzeBtn"); await done(o2.page); await quiet(o2.page); const d = await see(o2.page); await o2.ctx.close();
  ok("the table check fails (503): the NO says that the printed STJ table was not checked", isNo(d) && /check of the printed STJ table got no answer/.test(d.all), s(d));
  const e = await quick(one(F({}))); ok("control: the check answered 'no table': no such note", isNo(e) && !/got no answer/.test(e.all), s(e));
});
kase("Y2", "monitor", "two recordings in words: more wordings stop, and dates, paper settings or the time of the pain do not", async (ok) => {
  const o = await h.open({ fast: F({}) }); const q = (L) => o.page.evaluate((L) => L.map((t) => window.__serialNamed(t)), L);
  const TWO = ["Image 2 was recorded an hour later", "the two tracings are 15 min apart", "Dates 01-01-2027 and 02-01-2027", "1.1.2027 and 2.1.2027", "Two recordings", "Repeat ECG shows evolution", "01/01 and 02/01", "Photo 1 printed 14.20, photo 2 printed 14.35", "The photos show different recordings", "Photo 2 was recorded the next day", "Photo 2 is from a different time", "One ECG is from yesterday", "ECG before and after GTN"];
  const ONE = ["12/12 leads visible, recorded 02/01/2027", "10/12 leads readable; dated 02/01", "Paper 25/10, recorded 02/01/2027", "Age 65 (12/03/1961). Recorded 02/01/2027", "recorded 14:20, printed 14:25", "Symptom onset 13:00, ECG 14:20", "Repeat ECG advised in 15 min", "one recording on two pages", "not two recordings", "rate 75, 10.00 mm/mV, 25 mm/s", "no previous ECG", "0.5-1.5 mm in both pages", "Repeat ECG is recommended", "Pain started 30 minutes later than the call", "Pain onset 20 minutes apart from call", "Recorded 02.01.2027 14:20, speed 25.0 mm/s", "not different recordings"];
  const a = await q(TWO), b = await q(ONE); await o.ctx.close();
  ok(TWO.length + " texts about two recordings are noticed", a.every(Boolean), TWO.filter((t, i) => !a[i]).join("; ") || "all");
  ok("control: " + ONE.length + " texts about one recording are not", !b.some(Boolean), ONE.filter((t, i) => b[i]).join("; ") || "none");
});
kase("A9", "numbers", "a QRS width written as \"<120 ms\" is under 120, not 120: it no longer switches on \"wide QRS\" or \"paced\"", async (ok) => {
  const [a, b, c, d] = await all(
    () => quick(one(PAQ({ rc: "paced", qrs_ms: 100, L: INF }, "narrow (<120 ms)")), 55, "Male", async (page) => { await setAge(page, 38); await quiet(page); }),
    () => quick(one(PAQ({ rc: "svt", rate: 170, qrs_ms: 90 }, "<120 ms"))),
    () => quick(one(PAQ({ rc: "svt", rate: 170 }, "<120 ms", { qrs_ms: "<120 ms" }))),
    () => quick(one(PAQ({ rc: "svt", rate: 170 }, ">120 ms", { qrs_ms: ">120 ms" }))));
  ok("rhythm read 'paced', QRS 100 ms and the text \"narrow (<120 ms)\", II / III / aVF +2: the QRS is narrow, so the standard criteria apply: YES (i) inferior", isYes(a) && /inferior/.test(a.crit), s(a));
  ok("no 'QRS widths disagree (100 and 120 ms)': the handover says QRS 100 ms; the same after the age is changed", qrsOf(a) === "QRS 100 ms" && !/QRS widths disagree/.test(a.all + a.hand) && isYes(a.after), qrsOf(a) + " -> " + s(a.after));
  ok("SVT 170/min, QRS 90 ms and the text \"<120 ms\": no 'Wide-complex tachycardia: treat as VT' note, no width disagreement", !wct(b) && !/QRS widths disagree/.test(b.all + b.hand) && qrsOf(b) === "QRS 90 ms", qrsOf(b) + " | notes: " + short((b.rhythm || { notes: [] }).notes.join(" / "), 90));
  ok("the only width is \"<120 ms\": narrow, no wide-complex note; it is shown as 'QRS under 120 ms', not as a measured 120", !wct(c) && qrsOf(c) === "QRS under 120 ms", qrsOf(c));
  ok("control: the only width is \">120 ms\": wide, the 'Wide-complex tachycardia' note stays; shown as 'QRS over 120 ms'", wct(d) && qrsOf(d) === "QRS over 120 ms", qrsOf(d));
  const [e, f, g, k] = await all(
    () => quick(one(PAQ({ rc: "paced", L: INF }, "<120", { qrs_ms: "" }))),
    () => quick(one(PAQ({ rc: "paced", qrs_ms: 120, L: INF }, "120 ms"))),
    () => quick(one(PAQ({ rc: "paced", qrs_ms: 140, L: INF }, "<120 ms"))),
    () => quick(one(PAQ({ rc: "svt", rate: 170, qrs_ms: 90 }, "124 ms"))));
  // coordinator, 2 Jan 2027: the text alone is not a measurement, so the pacing rule stays (Consult, as in v7.14)
  ok("rhythm read 'paced' and the only width is the text \"<120\": not a measured width, so still treated as paced: Consult (v)", isConsult(e) && /paced/.test(e.crit), s(e) + " | " + qrsOf(e));
  ok("control: exactly \"120 ms\" is still wide: 'paced' rhythm, Consult (v)", isConsult(f) && /paced/.test(f.crit), s(f));
  ok("control: a MEASURED 140 ms beside the text \"<120 ms\": the two disagree, the wider one is used: Consult (v) paced, 'QRS widths disagree'", isConsult(g) && /paced/.test(g.crit) && /QRS widths disagree/.test(g.hand), s(g) + " | " + qrsOf(g));
  ok("control: QRS 90 ms beside a plain \"124 ms\": still 'QRS widths disagree (90 and 124 ms)' with the wide-complex note", wct(k) && /QRS widths disagree \(90 and 124 ms\)/.test(k.hand), qrsOf(k));
});
// a reading with the crew's device setting (ICD / Pacemaker) chosen before Analyze
async function withDevice(dev, sc, age = 55, sex = "Male") {
  const o = await h.open(Object.assign({}, PHONE, JSON.parse(JSON.stringify(sc))));
  try { await patient(o.page, age, sex); if (dev) await o.page.evaluate((d) => document.querySelector('.devchip[data-dev="' + d + '"]').click(), dev);
    await o.page.setInputFiles("#fileInput", PHOTO); await ready(o.page); await o.page.click("#analyzeBtn"); await done(o.page); await quiet(o.page);
    const r = await see(o.page); r.dev = await o.page.evaluate(() => window.__last()._device || ""); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean).join(","); return r;
  } finally { await o.ctx.close(); }
}
kase("A10", "numbers", "ICD set by the crew, one read says VT and the other sinus rhythm: the answer is the same in both reply orders", async (ok) => {
  const VT = () => RHY({ L: INF, rc: "vt_mono", rate: 140, qrs_ms: 160 }), SN = () => RHY({ L: INF, rc: "sinus", rate: 140, qrs_ms: 90 }), SW = () => RHY({ L: INF, rc: "sinus", rate: 140, qrs_ms: 160 });
  const [a, b, c, d] = await all(
    () => withDevice("ICD", dbl(VT(), SN(), VT())), () => withDevice("ICD", dbl(SN(), VT(), VT())),
    () => withDevice("ICD", { fast: VT(), thorough: SN() }), () => withDevice("ICD", { fast: SN(), thorough: VT() }));
  ok("Double-check, reader 1 VT (QRS 160), reader 2 sinus (QRS 90), ICD: Consult (the device rule is applied by the QRS width), not a YES", isConsult(a) && /ICD reported and the QRS is wide/.test(a.dev), s(a) + " | " + short(a.dev, 60));
  ok("other reply order (sinus first, VT second): the same answer and the same reason", isConsult(b) && b.crit === a.crit && short(b.dev, 40) === short(a.dev, 40), s(b) + " | " + short(b.dev, 60));
  ok("first read VT, second read sinus: Consult", isConsult(c), s(c) + " | " + short(c.dev, 60));
  ok("other order (first read sinus, second read VT): Consult too, not a YES", isConsult(d) && /ICD reported and the QRS is wide/.test(d.dev), s(d) + " | " + short(d.dev, 60));
  ok("in all four the rhythm alert says that the readings disagree (or that the earlier alert needs checking)", [a, b, c, d].every((r) => r.rhythm && /Rhythm readings disagree|Earlier rhythm alert needs verification/.test(r.rhythm.title)), [a, b, c, d].map((r) => r.rhythm && r.rhythm.title).join(" / "));
  const [e, f, g, k] = await all(
    () => withDevice("ICD", one(VT())), () => withDevice("ICD", one(SW())),
    () => withDevice("", dbl(VT(), SN(), VT())), () => withDevice("", dbl(SN(), VT(), VT())));
  ok("control: both reads say VT, ICD: 'This rhythm needs its own treatment', the device setting is not applied (YES as before)", isYes(e) && /needs its own treatment/.test(e.dev), s(e) + " | " + short(e.dev, 60));
  ok("control: both reads say sinus rhythm with a wide QRS, ICD: treated as paced, Consult (v)", isConsult(f) && /paced/.test(f.crit), s(f));
  ok("control: no device set: both reply orders give the same answer as before (YES)", isYes(g) && isYes(k), s(g) + " / " + s(k));
});
const hl = (page) => page.evaluate(() => { const x = window.__headline(); const e = document.querySelector("#report .r"); return { text: x.text, note: x.note || "", screen: e ? e.textContent : "" }; });
kase("C5", "rhythm", "the reads name different rhythms: the headline names both, not one of them", async (ok) => {
  const go = (sc) => quick(sc, 60, "Male", hl);
  const AF = () => RHY({ rc: "afib", rate: 140, dx: "atrial fibrillation with rapid ventricular response, no significant ST deviation" }), SIN = () => RHY({});
  const [a, b, c, d] = await all(
    () => go(dbl(SIN(), AF(), SIN())), () => go(dbl(AF(), SIN(), SIN())),
    () => go({ fast: RHY({ L: INF, rc: "complete_block", rate: 35, dx: "complete heart block" }), thorough: RHY({ L: INF, rc: "sinus_brady", rate: 38, dx: "sinus bradycardia" }) }),
    () => go(dbl(SIN(), SIN(), SIN())));
  const both = (t, x, y) => /Rhythm readings disagree/.test(t) && t.includes(x) && t.includes(y);
  ok("Double-check, sinus rhythm and atrial fibrillation 140/min: the alert says 'Rhythm readings disagree', and the headline names both rhythms", a.rhythm.title === "Rhythm readings disagree" && both(a.x.text, "Atrial fibrillation", "Sinus rhythm") && both(a.x.screen, "Atrial fibrillation", "Sinus rhythm"), short(a.x.screen, 150));
  ok("the one read's own wording is still there, marked as one read's wording, with a note to check the monitor", /One read's wording/.test(a.x.text) && /check the rhythm on the monitor/.test(a.x.note), short(a.x.note, 120));
  ok("other reply order: both rhythms are named", both(b.x.text, "Atrial fibrillation", "Sinus rhythm"), short(b.x.text, 130));
  ok("first read complete block, second read sinus bradycardia, with a YES: the headline written from the numbers names both rhythms", isYes(c) && both(c.x.text, "Complete AV block", "Sinus bradycardia"), short(c.x.text, 150));
  ok("control: two readers that agree: the reader's own wording, no 'disagree'", !/disagree/i.test(d.x.text) && /sinus rhythm/i.test(d.x.text), short(d.x.text, 90));
});
kase("C9", "rhythm", "handover text when the rates disagree: 'Rates disagree: 88 or 112/min, check the monitor'", async (ok) => {
  const [a, b, c] = await all(
    () => quick(one(RHY({ rc: "afib", rate: 88, pm: { hr: "112" } }))),
    () => quick({ fast: RHY({ L: { V2: lead(0, "i"), V3: lead(0, "i") }, rate: 72 }), thorough: RHY({ L: { V2: lead(0, "i"), V3: lead(0, "i") }, rc: "sinus_tach", rate: 126 }) }),
    () => quick(one(RHY({ rc: "afib", rate: 88 }))));
  const rh = (r) => (r.hand.match(/Rhythm: .*?(?= · J-points)/) || [""])[0];
  ok("AF, 88/min counted and 112 printed by the monitor: the handover says 'Rhythm: Atrial fibrillation, QRS 90 ms · Rates disagree: 88 or 112/min, check the monitor'", /Rhythm: Atrial fibrillation, QRS 90 ms · Rates disagree: 88 or 112\/min, check the monitor/.test(a.hand), rh(a));
  ok("no 'Rates disagree (...). Check rate.' in the middle of the rhythm text (between the rhythm and the QRS)", !/Rates disagree \(/.test(a.hand) && !/Check rate/.test(a.hand), rh(a));
  ok("the result on screen still names the two rates (88 and 112/min)", /Rates disagree \(88 and 112\/min\)/.test(a.all), short((a.rhythm || { notes: [] }).notes.join(" / "), 80));
  ok("two reads, 72 and 126/min: 'Rates disagree: 72 or 126/min, check the monitor'", /Rates disagree: 72 or 126\/min, check the monitor/.test(b.hand), rh(b));
  ok("control: one rate only: 'Rhythm: Atrial fibrillation 88/min, QRS 90 ms', no 'Rates disagree'", /Rhythm: Atrial fibrillation 88\/min, QRS 90 ms/.test(c.hand) && !/Rates disagree/.test(c.hand), rh(c));
});
kase("C7", "table", "no plain NO while the printed STJ table check is still running: 'Checking…' until it has answered", async (ok) => {
  let release; const hold = new Promise((r) => { release = r; });
  const o = await h.open(Object.assign({ fast: F({}), holdStj: hold }, PHONE)); const page = o.page;
  try { await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", PHOTO); await ready(page); await page.click("#analyzeBtn");
    await page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && !document.getElementById("report").hidden && document.getElementById("stopBtn").hidden; }, null, { timeout: 40000 }); await page.waitForTimeout(1500);
    const a = await see(page), late = await page.evaluate(() => (window.__last()._late || []).join(","));
    ok("the reading is there and the printed-table check has not answered yet: the box says 'Checking…', not NO", /Checking/.test(a.big) && !/^NO/.test(a.big) && late === "stj", a.big + " | late: " + late);
    ok("the line under it says that the printed STJ table is still being checked; the handover says PENDING, not 'NOT met (NO)'", /printed STJ table is still being checked/.test(a.sub) && /PENDING/.test(a.hand) && !/NOT met \(NO\)/.test(a.hand), a.sub);
    ok("no 'Manage per working diagnosis' advice while it is checking", !/Manage per working diagnosis\. Transport/.test(a.box), short(a.box, 120));
    release(); await page.waitForFunction(() => /^NO/.test((document.querySelector("#report .stemi .a") || {}).textContent || ""), null, { timeout: 30000 }).catch(() => {}); await quiet(page);
    const b = await see(page);
    ok("the check answers (no table in the photo): the NO appears", isNo(b) && /NOT met \(NO\)/.test(b.hand), s(b));
  } finally { release(); await o.ctx.close(); }
  const [c, d] = await all(
    () => quick(one(F({}))),
    async () => { let rel; const hd = new Promise((r) => { rel = r; }); const o2 = await h.open(Object.assign({ fast: F({ L: INF }), holdStj: hd }, PHONE));
      try { await patient(o2.page, 55, "Male"); await o2.page.setInputFiles("#fileInput", PHOTO); await ready(o2.page); await o2.page.click("#analyzeBtn"); await done(o2.page); await quiet(o2.page); return await see(o2.page); } finally { rel(); await o2.ctx.close(); } });
  ok("control: the check answers in time: NO at once", isNo(c), s(c));
  ok("control: a YES is not held back by the printed-table check (it goes through its second read as before)", isYes(d), s(d));
});
const statusOf = (page) => page.evaluate(() => (document.getElementById("status") || {}).textContent || "");
const btnOf = (page) => page.evaluate(() => (document.querySelector("#analyzeBtn .ab-main") || {}).textContent || "");
kase("B7", "texts", "status texts name the button that is on screen (\"Review photos\" or \"Analyze ECG\")", async (ok) => {
  // one photo is read; then a second photo is added: the result is removed and the button becomes "Review photos"
  { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const page = o.page;
    await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", PHOTO); await ready(page); const b0 = await btnOf(page), s0 = await statusOf(page);
    ok("control: one photo, layout set: the button is 'Analyze ECG' and the status says 'Tap Analyze ECG'", b0 === "Analyze ECG" && /Tap Analyze ECG/.test(s0), b0 + " | " + s0);
    await page.click("#analyzeBtn"); await done(page); await quiet(page);
    await page.setInputFiles("#fileInput", (await pages(page, 2)).slice(1)); await page.waitForTimeout(1500); await ready(page);
    const b1 = await btnOf(page), s1 = await statusOf(page);
    ok("a second photo is added after the result: the button is 'Review photos' and the status names it ('Tap Review photos'), not 'Analyze ECG'", b1 === "Review photos" && /Review photos/.test(s1) && !/Analyze ECG/.test(s1), b1 + " | " + s1);
    await o.ctx.close(); }
  // the app is closed and opened again with two photos
  { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const page = o.page;
    await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", await pages(page, 2)); await ready(page); await page.waitForTimeout(1200);
    await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await ready(page); await page.waitForTimeout(800);
    const b2 = await btnOf(page), s2 = await statusOf(page);
    ok("two photos, app closed and opened again: 'Your patient is back ... Tap Review photos.'", b2 === "Review photos" && /Your patient is back/.test(s2) && /Tap Review photos/.test(s2), b2 + " | " + s2);
    await o.ctx.close(); }
});
kase("B8", "texts", "a result saved by an older version, two photos: the status says the app was updated, not that the settings changed", async (ok) => {
  // as on a phone that read two pages with v7.11: the layout set by hand (6×1, two pages), and no photo review saved with the photos
  const o = await h.open(Object.assign({ fast: F({ L: INF }) }, PHONE, { storage: { "eqg-layout": JSON.stringify({ id: "s61" }) } })); const page = o.page; page.setDefaultTimeout(25000);
  try { await reviewRoute(page, { checked: 2, patient: "same", photos: [LIMB, CHEST] });
    await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", await pages(page, 2)); await ready(page); await page.click("#analyzeBtn");
    await sheetOpen(page); await page.locator("#prList .pr-photo").first().waitFor(); await page.locator("#prCheck").check(); await page.locator("#prUse").click();
    const r = await finish(page); await page.waitForTimeout(800);
    ok("control: two pages read, result on screen (YES)", isYes(r), s(r));
    // the saved result is marked as made by an older version of the app
    const had = await page.evaluate(async () => { const o2 = JSON.parse(localStorage.getItem("eqg-sess") || "{}"); if (!o2.report) return false; o2.report.v = "7.11"; localStorage.setItem("eqg-sess", JSON.stringify(o2));
      const db = await new Promise((res, rej) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const rec = await new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get("photos"); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
      if (!rec) return false; delete rec.review; await new Promise((res) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(rec, "photos"); t.oncomplete = res; t.onerror = res; }); db.close(); return true; });
    await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1500);
    const st = await statusOf(page), shown = await page.evaluate(() => !document.getElementById("report").hidden), n = await page.locator("#thumbs img").count();
    ok("reopened: the old result is not shown, the photos are still there", had && !shown && n === 2, "saved: " + had + " · result shown: " + shown + " · photos: " + n);
    ok("the status gives the right reason: 'The app was updated. Your photos are still here ...', not 'Paper or layout settings changed'", /The app was updated/.test(st) && !/settings changed/.test(st), st);
  } finally { await o.ctx.close(); }
  // controls: the same version keeps its result; an older version with ONE photo gave the right reason before and still does
  const o3 = await h.open(Object.assign({ fast: F({ L: INF }) }, PHONE)); const p3 = o3.page;
  try { await patient(p3, 55, "Male"); await p3.setInputFiles("#fileInput", PHOTO); await ready(p3); await p3.click("#analyzeBtn"); await done(p3); await quiet(p3); await p3.waitForTimeout(800);
    await p3.reload({ waitUntil: "load" }); await p3.waitForFunction(() => typeof window.__last === "function"); await p3.waitForTimeout(1500);
    const st3 = await statusOf(p3), shown3 = await p3.evaluate(() => !document.getElementById("report").hidden);
    ok("control: same version, app closed and opened again: the result is back ('Your last result is back')", shown3 && /Your last result is back/.test(st3), st3);
    await p3.evaluate(() => { const o2 = JSON.parse(localStorage.getItem("eqg-sess") || "{}"); o2.report.v = "7.11"; localStorage.setItem("eqg-sess", JSON.stringify(o2)); });
    await p3.reload({ waitUntil: "load" }); await p3.waitForFunction(() => typeof window.__last === "function"); await p3.waitForTimeout(1500);
    const st4 = await statusOf(p3);
    ok("control: an older version's result with ONE photo: 'The app was updated ...' as before", /The app was updated/.test(st4), st4);
  } finally { await o3.ctx.close(); }
});
kase("D9", "texts", "a setup error of the reading service: plain words and what to do, no technical text for the crew", async (ok) => {
  const fail = async (body, storage) => { const o = await h.open(Object.assign({ fast: F({}), jobError: { kind: "fast", body } }, PHONE, storage ? { storage } : {})); try { await patient(o.page, 55, "Male"); await o.page.setInputFiles("#fileInput", PHOTO); await ready(o.page); await o.page.click("#analyzeBtn");
      await o.page.waitForFunction(() => document.getElementById("stopBtn").hidden && /err/.test(document.getElementById("status").className), null, { timeout: 40000 }); return await statusOf(o.page); } finally { await o.ctx.close(); } };
  const TECH = /ANTHROPIC_API_KEY|Netlify|platform\.claude\.com|GitHub|CLAUDE_MODEL|CLAUDE_EFFORT|read\.js|deploy/;
  const [a, b, c, d] = await all(
    () => fail({ error: "upstream", http: 401, detail: "invalid x-api-key" }),
    () => fail({ error: "upstream", http: 404, detail: "model: claude-x not found" }),
    () => fail({ error: "upstream", http: 401, detail: "invalid x-api-key" }, { "eqg-isadmin": "1" }),
    () => fail({ error: "upstream", http: 529, detail: "overloaded" }));
  ok("the key is rejected (401): 'The reading service is not working ... Use the paper ECG and the protocol, and call UMOC ... Tell the app owner: error 401'", /reading service is not working/.test(a) && /Use the paper ECG and the protocol/.test(a) && /call UMOC/.test(a) && /Tell the app owner: error 401/.test(a), a);
  ok("no technical words for the crew (API key, Netlify, platform.claude.com, deploy)", !TECH.test(a) && !/API key/i.test(a), short(a, 200));
  ok("model not available (404): the same plain text with its own code, no 'CLAUDE_MODEL in Netlify'", /reading service is not working/.test(b) && /error 404/.test(b) && !TECH.test(b), b);
  ok("on a phone where an admin signed in, the technical reason is added after 'Details:'", /reading service is not working/.test(c) && /Details: API key rejected \(401\)/.test(c), short(c, 260));
  ok("control: a busy service (529) keeps its own plain text: 'The AI service is busy. Wait a minute and try again.'", d === "The AI service is busy. Wait a minute and try again.", d);
  const e = await fail({ error: "too_long" });
  ok("an answer that was cut short: 'Tap Analyze ECG again', no 'lower CLAUDE_EFFORT in Netlify'", /Tap Analyze ECG again/.test(e) && !TECH.test(e), e);
});
kase("D11", "texts", "text that was cut off with '…' on a small phone is shown in full (paper settings under the monitor name, the short line of a folded card)", async (ok) => {
  const clipped = (page) => page.evaluate(() => [...document.querySelectorAll("#laySub, #report .card.fold .fsub")].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => (e.id || e.className) + ": " + e.textContent.trim()));
  const run = async (vp) => { const o = await h.open(Object.assign({ fast: F({ L: INF }) }, { viewport: vp, storage: AUTO })); const page = o.page; page.setDefaultTimeout(25000);
    try { await reviewRoute(page, { checked: 2, patient: "same", photos: [LIMB, CHEST] }); const c0 = await clipped(page), t0 = await txt(page, "laySub");
      await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", await pages(page, 2)); await ready(page); await page.click("#analyzeBtn");
      await sheetOpen(page); await page.locator("#prList .pr-photo").first().waitFor(); await page.locator("#prCheck").check(); await page.locator("#prUse").click(); await finish(page);
      const c1 = await clipped(page), t1 = await txt(page, "laySub"), wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      return { c0, t0, c1, t1, wide }; } finally { await o.ctx.close(); } };
  const [a, b] = await all(() => run({ width: 360, height: 780 }), () => run({ width: 320, height: 640 }));
  ok("360 px, monitor chosen: 'Auto · Read settings from printout' is not cut", a.t0 === "Auto · Read settings from printout" && !a.c0.length, a.c0.join(" | ") || "in full");
  ok("360 px, after a two-page reading: the paper line '2 pages · Standard 6×1 · 25 mm/s · 10 mm/mV' and the folded cards' short lines are not cut", /2 pages · Standard 6×1 · 25 mm\/s · 10 mm\/mV/.test(a.t1) && !a.c1.length, a.c1.join(" | ") || "in full");
  ok("320 px: the same, and the page does not scroll sideways", !b.c0.length && !b.c1.length && !b.wide, b.c0.concat(b.c1).join(" | ") || "in full");
});

// ---------------------------------------------------------------------------------------------------------------------
// GROUP 3 · photo review and camera
// ---------------------------------------------------------------------------------------------------------------------
// a made-up photo with a black square in its TOP-LEFT corner, so a turn can be seen (1200 x 900, landscape)
let markedFile;
async function marked(page, tag = "") {
  if (!markedFile) { const data = await page.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/jpeg;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = 1200; c.height = 900; const x = c.getContext("2d"); x.fillStyle = "#e8e8e8"; x.fillRect(0, 0, 1200, 900); const hh = img.height * 1200 / img.width; x.drawImage(img, 0, (900 - hh) / 2, 1200, hh); x.fillStyle = "#000"; x.fillRect(0, 0, 170, 170); return c.toDataURL("image/jpeg", 0.94).split(",")[1]; }, buf.toString("base64")); markedFile = Buffer.from(data, "base64"); }
  return { name: "marked" + tag + ".jpg", mimeType: "image/jpeg", buffer: markedFile };
}
// where is the black square, and is the picture wide or tall? src = a data URL, or the first thumbnail when empty
const look = (page, b64) => page.evaluate(async (d) => { let img = document.querySelector("#thumbs img"); if (d) { img = new Image(); img.src = "data:image/jpeg;base64," + d; await img.decode(); } else if (!img.complete || !img.naturalWidth) await new Promise((res) => { img.addEventListener("load", res, { once: true }); setTimeout(res, 3000); }); const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const k = Math.round(Math.min(w, h) * 0.05), dark = (px, py) => { const p = x.getImageData(px, py, 1, 1).data; return p[0] + p[1] + p[2] < 200; }; const at = [["TL", k, k], ["TR", w - k, k], ["BR", w - k, h - k], ["BL", k, h - k]].filter(([n, px, py]) => dark(px, py)).map((a) => a[0]).join("+");
  return (w > h ? "wide" : "tall") + " " + (at || "none"); }, b64 || "");
// every request to the stand-in server, in order: uploads (with the key the server gave), reads (with the key they use), deletes
function watch(page) { const net = []; page.on("request", (r) => { if (!/\/api\/read/.test(r.url())) return; const m = r.method(); if (m === "DELETE") { net.push({ del: true, url: r.url() }); return; } if (m !== "POST") return; let b = null; try { b = r.postDataJSON(); } catch (e) {} if (!b) return;
    if (b.upload) { const e = { upload: true, n: (b.images || []).length, first: (b.images || [{}])[0].data, key: null }; net.push(e); r.response().then((x) => x && x.json()).then((j) => { e.key = j && j.img; }).catch(() => {}); } else if (typeof b.prompt === "string") net.push({ read: true, img: b.img || null }); }); return net; }
const ups = (net) => net.filter((e) => e.upload), rds = (net) => net.filter((e) => e.read);
const openReview = async (sc, answer, files, storage = AUTO) => { const o = await h.open(Object.assign({}, PHONE, sc || { fast: F({ L: INF }) }, { storage })); const page = o.page; page.setDefaultTimeout(25000); o.net = watch(page); o.asked = await reviewRoute(page, answer);
  await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", typeof files === "function" ? await files(page) : files || await marked(page)); await ready(page); await page.click("#analyzeBtn"); await sheetOpen(page); return o; };
const cards = (page) => page.locator("#prList .pr-photo").first().waitFor();
const confirmRead = async (page) => { await page.locator("#prCheck").check(); await page.click("#prUse"); return finish(page); };
const turnOnce = async (page, n = 0) => { const before = await page.locator("#prList .pr-photo img").nth(n).getAttribute("src"); await page.locator("#prList .pr-turn").nth(n).click(); await page.waitForFunction(([i, b]) => { const im = document.querySelectorAll("#prList .pr-photo img")[i]; return im && im.getAttribute("src") !== b && !document.getElementById("prUse").hidden; }, [n, before]); await page.waitForTimeout(250); };
const ONE_OK = { checked: 2, patient: "unknown", photos: [FULL] };
kase("B3", "review", "Turn in the review: the photo that is READ is turned the same way (a full-size turned copy of the original)", async (ok) => {
  const run = async (steps, answer = ONE_OK) => { const o = await openReview(null, answer); const page = o.page; try { await cards(page); const intro = await txt(page, "prIntro"); await steps(page); const card = await page.locator("#prList .pr-photo").first().innerText(); const r = await confirmRead(page);
      const up = ups(o.net).pop(), thumb = await look(page), sent = up ? await look(page, up.first) : "", sum = await txt(page, "prSummary"), fp = await page.evaluate(() => JSON.stringify(window.__last()._h || null));
      // the app is closed and opened again: the turned photo and its result come back together
      await page.waitForTimeout(900); await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1500);
      const back = { thumb: await page.locator("#thumbs img").count() ? await look(page) : "", shown: await page.evaluate(() => !document.getElementById("report").hidden), fp: await page.evaluate(() => { const d = window.__last(); return d ? JSON.stringify(d._h || null) : ""; }) };
      return { intro, card, r, thumb, sent, sum, fp, back, uploads: ups(o.net).length, err: o.log.errors }; } finally { await o.ctx.close(); } };
  const [a, b] = await all(() => run(async (page) => { await turnOnce(page); }), () => run(async () => {}));
  ok("control: no Turn: the original is read (wide, square top-left), on the thumbnail and in the upload", b.thumb === "wide TL" && b.sent === "wide TL" && isYes(b.r), "thumbnail " + b.thumb + " · sent " + b.sent);
  ok("one tap on Turn: the photo that is sent to the reader is turned a quarter to the right (tall, square top-right)", a.sent === "tall TR" && isYes(a.r), "sent " + a.sent);
  ok("the photo in the list (thumbnail) is the turned one too, full size", a.thumb === "tall TR", "thumbnail " + a.thumb);
  ok("the card says that the turned photo will be read, and the line under the photos says 'Turned by hand (Photo 1)'", /Turned by hand · the turned photo will be read/.test(a.card) && /Turned by hand \(Photo 1\)/.test(a.sum), short(a.card, 90) + " | " + a.sum);
  ok("the sentence in the review says it: 'the original photo is read. If you tap Turn, the turned photo is read', no longer 'Analysis uses the original photo'", /original photo is read\. If you tap Turn, the turned photo is read/.test(a.intro) && !/Analysis uses the original photo/.test(a.intro), a.intro);
  ok("the result belongs to the turned photo: its fingerprint differs from the read of the original", a.fp !== b.fp && a.fp !== "null" && b.fp !== "null", a.fp.slice(0, 24) + " / " + b.fp.slice(0, 24));
  ok("app closed and opened again: the turned photo and its result are back together (same fingerprint)", a.back.thumb === "tall TR" && a.back.shown && a.back.fp === a.fp, "thumbnail " + a.back.thumb + " · result shown " + a.back.shown);
  const [c, d, e] = await all(
    () => run(async (page) => { for (let i = 0; i < 4; i++) await turnOnce(page); }),
    () => run(async (page) => { await turnOnce(page); await turnOnce(page); }),
    () => run(async (page) => { await turnOnce(page); await page.locator('#prList .pr-tools button:text-is("Show original")').click(); await page.waitForTimeout(300); }));
  ok("four taps on Turn (back to the start): the original is read", c.sent === "wide TL" && c.thumb === "wide TL", "sent " + c.sent);
  ok("two taps: upside down (wide, square bottom-right) is what is read", d.sent === "wide BR" && d.thumb === "wide BR", "sent " + d.sent);
  ok("Turn, then 'Show original': the original is read", e.sent === "wide TL", "sent " + e.sent);
  // the online check itself suggests a quarter turn (preview only); one tap on Turn is added to that turn
  const ROT = { checked: 2, patient: "unknown", photos: [{ ...FULL, rotation: 90 }] };
  const [f, g] = await all(() => run(async () => {}, ROT), () => run(async (page) => { await turnOnce(page); }, ROT));
  ok("control: the check turns the PREVIEW by 90° and the crew does not tap Turn: the original is read, as before", f.sent === "wide TL", "sent " + f.sent);
  ok("the check's preview is turned 90° and the crew taps Turn once more: the photo read is turned by both (upside down)", g.sent === "wide BR", "sent " + g.sent);
  ok("no script errors", ![a, b, c, d, e, f, g].some((x) => x.err.length), [a, b, c, d, e, f, g].map((x) => x.err.length).join(","));
});
kase("B4", "review", "the crew picks an ECG as the latest and the printed times show that another one is later: a clear warning with both times", async (ok) => {
  const T = (time, group) => ({ ...FULL, time, group }), two = { checked: 2, patient: "same", photos: [T("10:00", 1), T("10:20", 2)] };
  const twoPages = (page) => pages(page, 2);
  const o = await openReview({ fast: F({}) }, two, twoPages); const page = o.page;
  try { await page.locator("#prList .pr-photo").nth(1).waitFor();
    const sug = await page.inputValue("#prLatest"), w0 = await page.locator("#prGroups .pr-older").count();
    ok("control: the app suggests the ECG with the later printed time (photo 2, 10:20) and shows no warning", sug === "1" && w0 === 0, "suggested option " + sug + " · warnings " + w0);
    await page.selectOption("#prLatest", "0"); const w = await page.locator("#prGroups .pr-older").innerText().catch(() => "");
    ok("the crew picks photo 1 (10:00): a warning names both times and says it is EARLIER", /Photo 1/.test(w) && /10:00/.test(w) && /EARLIER/.test(w) && /Photo 2/.test(w) && /10:20/.test(w), w);
    ok("they may go on: after the tick 'Confirm & analyze' works", (await page.locator("#prCheck").check(), await page.locator("#prUse").isEnabled()), "enabled");
    await page.click("#prUse"); const r = await finish(page); const nt = r.warnings.find((x) => /chosen as the latest by hand/.test(x)) || "";
    ok("the result says that the ECG was chosen by hand against the printed times (both times)", /10:00/.test(nt) && /10:20/.test(nt) && /chosen as the latest by hand/.test(r.all), short(nt, 170));
  } finally { await o.ctx.close(); }
  const o2 = await openReview({ fast: F({}) }, two, twoPages); const p2 = o2.page;
  try { await p2.locator("#prList .pr-photo").nth(1).waitFor(); await p2.selectOption("#prLatest", "0"); await p2.selectOption("#prLatest", "1");
    ok("control: back to the suggested ECG: the warning is gone", await p2.locator("#prGroups .pr-older").count() === 0, "warnings " + await p2.locator("#prGroups .pr-older").count());
    const r2 = await confirmRead(p2); ok("control: its result has no such note", !r2.warnings.some((x) => /chosen as the latest by hand/.test(x)), s(r2));
  } finally { await o2.ctx.close(); }
});
// the server file itself, with stand-in checkers (no network): what the photo review answers when ONE checker is down
async function serverReview(a, b, count = 1) {
  const os = await import("node:os"), url = await import("node:url");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eqg-p2-")); fs.cpSync(path.join(ROOT, "tests/stubs/blobs"), path.join(tmp, "node_modules/@netlify/blobs"), { recursive: true });
  fs.copyFileSync(path.join(APP || ROOT, "netlify/edge-functions/read.js"), path.join(tmp, "read.mjs"));
  const env = { APP_ACCESS_CODE: "team", ANTHROPIC_API_KEY: "stand-in", CLAUDE_MODEL: "main", CLAUDE_ORIENT_MODEL: "fast" }, keepNet = globalThis.Netlify, keepFetch = globalThis.fetch, replies = { fast: a, main: b };
  globalThis.Netlify = { env: { get: (k) => env[k] } };
  globalThis.fetch = async (u, init) => { const body = JSON.parse(init.body), r = replies[body.model]; if (r === false) return new Response("down", { status: 503 }); return Response.json({ content: [{ type: "text", text: JSON.stringify(r) }] }); };
  try { const edge = (await import(url.pathToFileURL(path.join(tmp, "read.mjs")).href)).default;
    const imgs = ["AAAA", "BBBB"].slice(0, count).map((data) => ({ media_type: "image/jpeg", data }));
    const r = await edge(new Request("http://app.test/api/read", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team" }, body: JSON.stringify({ photoReview: true, images: imgs }) }));
    const ver = await edge(new Request("http://app.test/api/read?ver=1", { method: "GET" })).then((x) => x.json()).catch(() => ({}));
    return { status: r.status, data: await r.json(), ver: ver.v };
  } finally { globalThis.Netlify = keepNet; globalThis.fetch = keepFetch; }
}
const CHK = (o = {}) => ({ patient: "unknown", photos: [Object.assign({ photo: 1, rotation: 0, corners: [[0.06, 0.08], [0.88, 0.06], [0.94, 0.81], [0.09, 0.91]], speed: 25, gain: 10, layout: "s34", kind: "full", date: "2027-01-01", time: "14:20", group: 1, quality: "ok" }, o)] });
kase("B5", "review", "only ONE online checker answered: its layout, speed and gain are filled in, marked 'one check only'; the tick is still needed", async (ok) => {
  const sv = await serverReview(CHK(), false), sv2 = await serverReview(CHK(), CHK()), sv3 = await serverReview(false, CHK({ speed: 50, gain: 20, layout: "s62" })), sv4 = await serverReview(CHK({ quality: "glare" }), false), sv5 = await serverReview(CHK({ speed: 33 }), false);
  const p1 = (sv.data.photos || [{}])[0];
  ok("server: one checker down: 'checked' is 1, nothing is given as an agreed value, and the one checker's paper is passed on as 'one'", sv.status === 200 && sv.data.checked === 1 && p1.layout === null && p1.speed === null && p1.gain === null && JSON.stringify(p1.one) === JSON.stringify({ speed: 25, gain: 10, layout: "s34" }), JSON.stringify(p1.one));
  ok("server: the other checker alone works the same way (50 mm/s, 20 mm/mV, 6×2)", JSON.stringify((sv3.data.photos || [{}])[0].one) === JSON.stringify({ speed: 50, gain: 20, layout: "s62" }), JSON.stringify((sv3.data.photos || [{}])[0].one));
  ok("server control: both checkers answered: no 'one' field, agreed values as before", sv2.data.checked === 2 && !("one" in sv2.data.photos[0]) && sv2.data.photos[0].layout === "s34", JSON.stringify(sv2.data.photos[0]).slice(0, 80));
  const sv6 = await serverReview(CHK({ quality: "blur" }), false);
  ok("server control: the one checker calls the photo glare or blurred: nothing is passed on; a value that is not allowed is left out", !("one" in sv4.data.photos[0]) && !("one" in sv6.data.photos[0]) && sv5.data.photos[0].one.speed === null && sv5.data.photos[0].one.gain === 10, JSON.stringify(sv4.data.photos[0].one) + " / " + JSON.stringify(sv6.data.photos[0].one) + " / " + JSON.stringify(sv5.data.photos[0].one));
  const ONE = (one, n = 1) => ({ checked: 1, patient: "unknown", photos: Array.from({ length: n }, () => Object.assign({}, BLANK, one ? { one } : {})) });
  const paperOf = (page) => page.evaluate(() => ["layout", "speed", "gain"].map((k) => (document.getElementById("pr-" + k) || {}).value || "").join(","));
  { const o = await openReview(null, ONE({ layout: "s34", speed: 25, gain: 10 }), PHOTO); const page = o.page;
    try { await cards(page); const pv = await paperOf(page), pt = await page.locator("#prPaper").innerText();
      ok("app: layout, speed and gain are filled in from the one check (3×4, 25 mm/s, 10 mm/mV)", pv === "s34,25,10", pv);
      ok("they are marked: 'One check only: compare the layout, speed and gain with the printout', and the settings are open", /One check only: compare the layout, speed and gain with the printout/.test(pt) && /one check only/.test(pt) && await page.locator("#prPaper details").evaluate((d) => d.open), short(pt, 130));
      ok("the tick is still needed: 'Confirm & analyze' is switched off, nothing is read", await vis(page, "prConfirm") && await page.locator("#prUse").isDisabled() && rds(o.net).length === 0, "reads " + rds(o.net).length);
      const r = await confirmRead(page); const nt = r.warnings.find((w) => /Only one online check answered/.test(w)) || "";
      ok("ticked and confirmed: the reading runs (YES), and the result says the paper settings came from ONE check", isYes(r) && /came from ONE check/.test(nt) && /Only one online check answered/.test(r.all), s(r) + " | " + short(nt, 110));
    } finally { await o.ctx.close(); } }
  const [a, b, c] = await all(
    async () => { const o = await openReview(null, ONE(null), PHOTO); try { await cards(o.page); return { pv: await paperOf(o.page), pt: await o.page.locator("#prPaper").innerText(), conf: await vis(o.page, "prConfirm") }; } finally { await o.ctx.close(); } },
    async () => { const o = await openReview(null, ONE({ layout: "s61", speed: 25, gain: 10 }, 2), (page) => pages(page, 2)); try { await o.page.locator("#prList .pr-photo").nth(1).waitFor(); return { intro: await txt(o.page, "prIntro"), groups: await txt(o.page, "prGroups") }; } finally { await o.ctx.close(); } },
    async () => { const o = await openReview(null, ONE({ layout: "s34", speed: 25, gain: 10 }), PHOTO); try { await cards(o.page); await o.page.selectOption("#pr-gain", "20"); await o.page.waitForTimeout(200); const pv = await paperOf(o.page); const r = await confirmRead(o.page); return { pv, r, gain: await o.page.evaluate(() => (window.__last()._paper || {}).gain) }; } finally { await o.ctx.close(); } });
  ok("control: an older server (no 'one' field): the fields are empty and chosen by hand as before, nothing to tick yet", a.pv === ",," && !a.conf && !/One check only/.test(a.pt), a.pv + " | " + short(a.pt, 60));
  ok("two photos, one checker: 'Patient match unverified' stays, and the crew is still asked 'Are these from the same ECG?'", /Patient match unverified/.test(b.intro) && /Are these from the same ECG\?/.test(b.groups), b.intro);
  ok("the crew can correct a value (gain 20): the reading uses the crew's value", c.pv === "s34,25,20" && c.gain === 20, c.pv + " · gain used " + c.gain);
});
kase("D2", "review", "the photo upload starts while the review is open; nothing is read before Confirm; Cancel drops it; Turn uploads again", async (ok) => {
  const waitUps = (page, net, n, ms = 15000) => page.waitForFunction(() => true).then(async () => { const t0 = Date.now(); while (Date.now() - t0 < ms && !(ups(net).length >= n && ups(net)[n - 1].key)) await page.waitForTimeout(150); return ups(net).length; });
  { const o = await openReview(null, ONE_OK); const page = o.page;
    try { await cards(page); const n1 = await waitUps(page, o.net, 1); await page.waitForTimeout(1200);
      ok("the review is open and not confirmed: the photo is uploaded already (1 upload)", n1 === 1 && !!ups(o.net)[0].key, n1 + " upload(s)");
      ok("nothing is READ before Confirm: no reading request, no lead check, no printed-table check", rds(o.net).length === 0 && !o.log.posts.some((p) => p.leads || p.stj || p.prompt), "reads " + rds(o.net).length + " · other requests: " + o.log.posts.filter((p) => !p.upload && !p.photoReview).length);
      const r = await confirmRead(page);
      ok("Confirm: the reading starts with the photo that was uploaded during the review (no second upload)", isYes(r) && ups(o.net).length === 1 && rds(o.net).length >= 1 && rds(o.net)[0].img === ups(o.net)[0].key, ups(o.net).length + " upload(s) · read uses " + rds(o.net)[0].img + " / uploaded " + ups(o.net)[0].key);
    } finally { await o.ctx.close(); } }
  { const o = await openReview(null, ONE_OK); const page = o.page;
    try { await cards(page); await waitUps(page, o.net, 1); const k1 = ups(o.net)[0].key; await page.click("#prCancel"); await page.waitForTimeout(900);
      ok("Cancel: that upload is dropped (the server is told to delete it)", o.net.some((e) => e.del && e.url.includes("img=" + encodeURIComponent(k1))), o.net.filter((e) => e.del).map((e) => e.url.split("?")[1]).join(" ") || "no delete request");
      ok("nothing was read, and the button still says 'Review photos'", rds(o.net).length === 0 && await btnOf(page) === "Review photos", await btnOf(page));
      await page.click("#analyzeBtn"); await sheetOpen(page); await cards(page); await waitUps(page, o.net, 2); await turnOnce(page); await waitUps(page, o.net, 3);
      const u = ups(o.net), a2 = await look(page, u[1].first), a3 = await look(page, u[2].first);
      ok("review opened again: uploaded again; after Turn the turned photo is uploaded (the upload of the unturned one is dropped)", u.length === 3 && a2 === "wide TL" && a3 === "tall TR" && o.net.some((e) => e.del && e.url.includes(encodeURIComponent(u[1].key))), a2 + " then " + a3);
      const r = await confirmRead(page);
      ok("Confirm: the reading uses exactly the turned upload, no further upload", isYes(r) && ups(o.net).length === 3 && rds(o.net)[0].img === u[2].key, ups(o.net).length + " uploads · read uses " + rds(o.net)[0].img + " / turned upload " + u[2].key);
    } finally { await o.ctx.close(); } }
  // two ECGs: the suggested latest one is uploaded; when the crew picks the other one, that one is uploaded instead
  { const T = (time, group) => ({ ...FULL, time, group }); const o = await openReview({ fast: F({}) }, { checked: 2, patient: "same", photos: [T("10:00", 1), T("10:20", 2)] }, async (page) => [await marked(page, "-a"), (await pages(page, 1))[0]]); const page = o.page;
    try { await page.locator("#prList .pr-photo").nth(1).waitFor(); await waitUps(page, o.net, 1); const first = await look(page, ups(o.net)[0].first);
      await page.selectOption("#prLatest", "0"); await waitUps(page, o.net, 2); const second = await look(page, ups(o.net)[1].first);
      ok("two ECGs: the suggested latest (photo 2) is uploaded; the crew picks photo 1: photo 1 is uploaded instead", ups(o.net)[0].n === ups(o.net)[1].n && /none/.test(first) && second === "wide TL", "first upload: " + first + " · second: " + second);
      const r = await confirmRead(page);
      ok("the reading uses the upload of the ECG that was picked", rds(o.net).length >= 1 && rds(o.net)[0].img === ups(o.net)[1].key && ups(o.net).length === 2, "read uses " + rds(o.net)[0].img + " / " + ups(o.net)[1].key);
    } finally { await o.ctx.close(); } }
  // a patient conflict: nothing is uploaded; New patient during the review drops the upload
  const [c, d] = await all(
    async () => { const o = await openReview(null, { checked: 2, patient: "conflict", photos: [LIMB, CHEST] }, (page) => pages(page, 2), { "eqg-layout": JSON.stringify({ id: "s61" }) }); try { await o.page.waitForFunction(() => !document.getElementById("prProblem").hidden); await o.page.waitForTimeout(2500); return ups(o.net).length; } finally { await o.ctx.close(); } },
    async () => { const o = await openReview(null, ONE_OK); try { await cards(o.page); await waitUps(o.page, o.net, 1); const k = ups(o.net)[0].key; await o.page.keyboard.press("Escape"); await o.page.waitForTimeout(300); await o.page.evaluate(() => document.getElementById("clearBtn").click()); await o.page.waitForTimeout(900); return { del: o.net.some((e) => e.del && e.url.includes(encodeURIComponent(k))), thumbs: await o.page.locator("#thumbs img").count() }; } finally { await o.ctx.close(); } });
  ok("control: the check finds possible different patients: nothing is uploaded", c === 0, c + " upload(s)");
  ok("the review is closed and New patient is tapped: the upload is dropped, the photos are gone", d.del && d.thumbs === 0, "deleted " + d.del + " · photos " + d.thumbs);
});
const reopen = async (page) => { await page.click("#prCancel"); await page.waitForTimeout(600); await page.click("#analyzeBtn"); await sheetOpen(page); await page.waitForFunction(() => !document.getElementById("prProblem").hidden || document.querySelector("#prList .pr-photo")); await page.waitForTimeout(300); };
const retake = async (page, n, file) => { const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.locator("#prList .pr-retake").nth(n).click()]); await fc.setFiles(file); await page.waitForTimeout(400); await page.waitForFunction(() => !document.getElementById("prProblem").hidden || (document.querySelector("#prList .pr-photo") && !document.getElementById("prUse").hidden) || !document.getElementById("prRetry").hidden); await page.waitForTimeout(300); };
kase("D5", "review", "the online check's answer is kept for the same photos for 10 minutes: opening the review again after Back does not ask again", async (ok) => {
  { const o = await openReview(null, ONE_OK); const page = o.page;
    try { await cards(page); const n1 = o.asked(); await reopen(page); const n2 = o.asked(), shown = await page.locator("#prList .pr-photo").count();
      ok("review opened, closed and opened again with the same photo: the check is asked once, and the photo card is shown again", n1 === 1 && n2 === 1 && shown === 1, "asked " + n1 + " then " + n2 + " · cards " + shown);
      await page.keyboard.press("Escape"); await page.waitForTimeout(600); await page.click("#analyzeBtn"); await sheetOpen(page); await cards(page);
      ok("the same after the phone's Back / Escape", o.asked() === 1, "asked " + o.asked());
      await retake(page, 0, (await pages(page, 1))[0]);
      ok("Retake (another photo): the check is asked again", o.asked() === 2, "asked " + o.asked());
      await page.evaluate(() => { const n = Date.now.bind(Date); Date.now = () => n() + 11 * 60000; }); await reopen(page);
      ok("after more than 10 minutes: asked again", o.asked() === 3, "asked " + o.asked());
      await page.click("#prCancel"); await page.waitForTimeout(400); await setAge(page, 61); await page.click("#analyzeBtn"); await sheetOpen(page); await cards(page);
      ok("another age (not the same patient details): asked again", o.asked() === 4, "asked " + o.asked());
      const r = await confirmRead(page); ok("control: the review still ends in a reading", !!r.dec, s(r));
    } finally { await o.ctx.close(); } }
  { let n = 0; const o = await openReview(null, () => ++n === 1 ? { checked: 2, patient: "conflict", photos: [LIMB, CHEST] } : { checked: 2, patient: "same", photos: [LIMB, CHEST] }, (page) => pages(page, 2), { "eqg-layout": JSON.stringify({ id: "s61" }) }); const page = o.page;
    try { await page.waitForFunction(() => !document.getElementById("prProblem").hidden); await reopen(page);
      ok("a 'possible different patients' answer is kept too: shown again without asking", o.asked() === 1 && /different patients/.test(await txt(page, "prProblem")) && await page.locator("#prUse").isDisabled(), "asked " + o.asked() + " · " + await txt(page, "prProblem"));
      ok("the kept answer can be checked again by hand: a button 'Check again', and still no 'Continue without the online check'", await vis(page, "prRetry") && /Check again/.test(await txt(page, "prRetry")) && !(await vis(page, "prSkip")), await txt(page, "prRetry"));
      await page.click("#prRetry"); await page.locator("#prList .pr-photo").nth(1).waitFor();
      ok("'Check again' asks the online check again (now: same patient, the normal way is open)", o.asked() === 2 && !/different patients/.test(await txt(page, "prProblem")), "asked " + o.asked());
      await page.click("#prCancel"); await page.waitForTimeout(400); await page.evaluate(() => document.getElementById("clearBtn").click()); await page.waitForTimeout(500);
      await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", await pages(page, 2)); await ready(page); await page.click("#analyzeBtn"); await sheetOpen(page); await page.locator("#prList .pr-photo").nth(1).waitFor();
      ok("New patient, photos added again: the check is asked again (an answer is never carried to another patient)", o.asked() === 3, "asked " + o.asked());
    } finally { await o.ctx.close(); } }
});
kase("D6", "review", "a result that is a stop ('different patients', 'different recordings') is on screen without scrolling", async (ok) => {
  const where = (page, sel) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(), nav = document.querySelector("nav.bottom").getBoundingClientRect(); return { top: Math.round(r.top), nav: Math.round(nav.top), vh: innerHeight }; }, sel);
  const run = async (fast, sel, vp) => { const o = await h.open({ fast, viewport: vp, storage: AUTO }); const page = o.page; page.setDefaultTimeout(25000);
    try { await reviewRoute(page, { checked: 2, patient: "same", photos: [LIMB, CHEST] }); await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", await pages(page, 2)); await ready(page);
      await page.evaluate(() => document.getElementById("analyzeBtn").scrollIntoView({ block: "center" })); await page.click("#analyzeBtn"); await sheetOpen(page); await page.locator("#prList .pr-photo").first().waitFor(); await page.locator("#prCheck").check(); await page.locator("#prUse").click();
      await page.waitForFunction((q) => !!document.querySelector(q) && document.getElementById("stopBtn").hidden, sel, { timeout: 45000 }); await page.waitForTimeout(2500);
      return { w: await where(page, sel), t: await page.evaluate((q) => document.querySelector(q).innerText.replace(/\s+/g, " ").slice(0, 90), sel) }; } finally { await o.ctx.close(); } };
  const MIX = Object.assign(F({}), { same: 0, same_why: "Two different ID numbers" }), SER = F({ L: INF }, { mi: 2, ser: ["ECG 2 (14:35) shows new ST elevation compared with ECG 1 (14:20)"] });
  const [a, b, c] = await all(() => run(MIX, "#report .pt-block", { width: 360, height: 780 }), () => run(MIX, "#report .pt-block", { width: 412, height: 915 }), () => run(SER, "#report .card", { width: 360, height: 780 }));
  const seen = (x) => x.w && x.w.top >= 0 && x.w.top < x.w.nav - 60;
  ok("360 px: 'Photos appear to be from different patients' starts above the bottom bar, without scrolling", seen(a) && /different patients/.test(a.t), JSON.stringify(a.w) + " " + a.t);
  ok("412 px: the same", seen(b), JSON.stringify(b.w));
  ok("a reading that was stopped for two different recordings ('No reading was made ...') is on screen too", seen(c) && /No reading was made/.test(c.t), JSON.stringify(c.w) + " " + c.t);
});
kase("D7", "camera", "Back in the camera guide with pages taken: the app asks 'Keep photos / Discard' in its own pop-up; nothing is lost by itself", async (ok) => {
  const start2 = async () => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE, { storage: { "eqg-layout": JSON.stringify({ id: "s61", brand: "corpuls" }) } })); const page = o.page; page.setDefaultTimeout(20000); o.dialogs = 0; page.on("dialog", (d) => { o.dialogs++; d.dismiss().catch(() => {}); });
    await page.waitForTimeout(600); await setAge(page, 55); if (await page.locator("#sexSheet").isVisible()) { await page.click('#sexSheet [data-sex="Male"]'); await page.waitForTimeout(700); } else await setSex(page, "Male");
    await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new Error("no camera in the test"); }; });
    await page.click("#camBtn"); await page.waitForSelector("#camAsk:not([hidden])"); return o; };
  const shot = async (page, f) => { await page.setInputFiles("#camPick", f); await page.waitForSelector("#camPv:not([hidden])"); };
  const back = async (page) => { await page.goBack({ waitUntil: "commit", timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500); };
  const st = (page) => page.evaluate(() => { const g = (i) => { const e = document.getElementById(i); return !!e && !e.hidden; }; return { cam: g("camOv"), ask: g("camLeave"), pv: g("camPv"), text: (document.getElementById("clText") || {}).textContent || "", thumbs: document.querySelectorAll("#thumbs .thumb").length }; });
  { const o = await start2(); const page = o.page;
    try { const two = await pages(page, 2); await shot(page, two[0]); await page.click("#camNext"); await page.waitForSelector("#camAsk:not([hidden])"); await shot(page, two[1]);
      await back(page); const a = await st(page);
      ok("Back on the preview of page 2 of 2: the camera stays open and the app's own pop-up asks (no browser dialog)", a.cam && a.ask && o.dialogs === 0 && /2 photos/.test(a.text), JSON.stringify(a).slice(0, 170));
      ok("the pop-up has the two buttons 'Keep photos' and 'Discard'", (await page.locator("#camLeave button").allTextContents()).join("|") === "Keep photos|Discard", (await page.locator("#camLeave button").allTextContents()).join("|"));
      await page.click("#clKeep"); const b = await st(page);
      ok("'Keep photos': the pop-up closes and the crew is where they were (preview of page 2)", b.cam && !b.ask && b.pv, JSON.stringify(b).slice(0, 90));
      await page.click("#camNext"); await page.waitForSelector("#camRev:not([hidden])"); await page.click("#camUse"); await page.waitForTimeout(800); const c = await st(page);
      ok("both pages are still there: 'Use these photos' adds 2 photos", !c.cam && c.thumbs === 2, "photos " + c.thumbs);
    } finally { await o.ctx.close(); } }
  const [d, e] = await all(
    async () => { const o = await start2(); try { const two = await pages(o.page, 2); await shot(o.page, two[0]); await back(o.page); const q = await st(o.page); await o.page.click("#clDrop"); await o.page.waitForTimeout(300); return { q, after: await st(o.page) }; } finally { await o.ctx.close(); } },
    async () => { const o = await start2(); try { await back(o.page); return await st(o.page); } finally { await o.ctx.close(); } });
  ok("one page taken, Back, 'Discard': the camera closes and no photo is kept", d.q.ask && /1 photo\b/.test(d.q.text) && !d.after.cam && d.after.thumbs === 0, JSON.stringify(d.after).slice(0, 80));
  ok("control: Back with no page taken closes the camera at once, no question", !e.cam && !e.ask, JSON.stringify(e).slice(0, 80));
});
kase("X4", "review", "after 'possible different patients': a Retake and a failed check open no way around it; a conflict answer that comes late, before Confirm, counts", async (ok) => {
  const L61 = { "eqg-layout": JSON.stringify({ id: "s61" }) }, conflict = { checked: 2, patient: "conflict", photos: [LIMB, CHEST] }, same = { checked: 2, patient: "same", photos: [LIMB, CHEST] };
  { let n = 0; const o = await openReview(null, () => ++n === 1 ? conflict : n === 2 ? { status: 503 } : same, (page) => pages(page, 2), L61); const page = o.page;
    try { await page.waitForFunction(() => !document.getElementById("prProblem").hidden);
      await retake(page, 0, (await pages(page, 3))[2]);
      ok("different patients, then Retake of photo 1, and the new check fails: 'Continue without the online check' is NOT offered (photo 2 of that conflict is still there)", o.asked() === 2 && !(await vis(page, "prSkip")) && await vis(page, "prRetry") && /different patients/.test(await txt(page, "prProblem")), await txt(page, "prProblem"));
      await page.click("#prRetry"); await page.locator("#prList .pr-photo").nth(1).waitFor();
      ok("control: the next check answers 'same patient': the normal way is open", !/different patients/.test(await txt(page, "prProblem")) && await vis(page, "prUse"), await txt(page, "prIntro"));
    } finally { await o.ctx.close(); } }
  // the check is slow: the crew goes on without it after 8 s, then the answer arrives
  const late = async (answer) => { let release; const gate2 = new Promise((r) => { release = r; }); const o = await openReview(null, async () => { await gate2; return answer; }, (page) => pages(page, 2), L61); const page = o.page;
    try { await page.waitForFunction(() => !document.getElementById("prSkip").hidden, null, { timeout: 20000 }); await page.click("#prSkip"); await page.locator("#prList .pr-photo").nth(1).waitFor();
      await page.locator('#prGroups .pr-choices button:text-is("Same ECG")').click(); const before = { conf: await vis(page, "prConfirm"), intro: await txt(page, "prIntro") };
      release(); await page.waitForTimeout(2500);
      const x = { before, prob: await txt(page, "prProblem"), probVis: await vis(page, "prProblem"), conf: await vis(page, "prConfirm"), dis: await page.locator("#prUse").isDisabled(), skip: await vis(page, "prSkip"), reads: rds(o.net).length, ups: ups(o.net).length };
      if (!x.dis || x.conf) { await page.locator("#prCheck").check().catch(() => {}); x.canGo = await page.locator("#prUse").isEnabled(); }
      return x; } finally { release(); await o.ctx.close(); } };
  const [a, b] = await all(() => late(conflict), () => late(same));
  ok("the crew goes on without the check ('NOT checked online', nothing to stop them)", /NOT checked online/.test(a.before.intro) && a.before.conf, a.before.intro.slice(0, 70));
  ok("the check then answers 'possible different patients', before Confirm: the review is blocked (message shown, nothing to tick, Confirm off)", a.probVis && /different patients/.test(a.prob) && !a.conf && a.dis && !a.skip && a.reads === 0, a.prob + " · tick shown: " + a.conf + " · Confirm off: " + a.dis);
  ok("control: the late answer is 'same patient': the review by hand stays as it was and can be confirmed", !/different patients/.test(b.prob) && b.conf && b.canGo === true, "problem: '" + b.prob + "' · can confirm: " + b.canGo);
  // one photo left: there is nothing it could conflict with
  { let n = 0; const o = await openReview(null, () => ++n === 1 ? conflict : { status: 503 }, (page) => pages(page, 2), { "eqg-layout": JSON.stringify({ id: "s61", brand: "corpuls" }) }); const page = o.page;
    try { await page.waitForFunction(() => !document.getElementById("prProblem").hidden); await page.click("#prCancel"); await page.waitForTimeout(400);
      await page.locator("#thumbs .thumb button:text-is('Remove')").first().click(); await page.waitForTimeout(500); await ready(page); await page.click("#analyzeBtn"); await sheetOpen(page); await page.waitForFunction(() => !document.getElementById("prProblem").hidden);
      ok("control: the crew removes one of the two photos (one photo left) and the check fails: 'Continue without the online check' is offered", await vis(page, "prSkip"), await txt(page, "prProblem"));
    } finally { await o.ctx.close(); } }
});

// ---------------------------------------------------------------------------------------------------------------------
// GROUP 4 · small ones
// ---------------------------------------------------------------------------------------------------------------------
kase("B6", "small", "server file: its version number is raised to 7.0; the app still needs 6.8 only", async (ok) => {
  const sv = await serverReview(CHK(), CHK()), html = fs.readFileSync(path.join(APP || ROOT, "index.html"), "utf8");
  ok("the server answers version 7.0 (before: 6.9 for two different files)", sv.ver === "7.0", "version " + sv.ver);
  ok("the app still asks for server 6.8 or newer (SRV_NEED is not raised)", /const SRV_NEED="6\.8"/.test(html), (html.match(/const SRV_NEED="[^"]*"/) || [""])[0]);
  const o = await h.open(Object.assign({ fast: F({}), ver: "6.9" }, PHONE));
  try { await o.page.waitForTimeout(1500); const st = await statusOf(o.page), all = await o.page.evaluate(() => document.body.innerText);
    ok("control: a phone that still talks to the 6.9 server shows no 'server files are older' warning", !/server files are older/i.test(st + all), short(st, 80));
  } finally { await o.ctx.close(); }
});
kase("C10", "small", "each result starts with a short red 'TESTING ONLY' line, in the same red block as the warning (one block, not two)", async (ok) => {
  const red = (page) => page.evaluate(() => { const a = [...document.querySelectorAll("#report .testonly")]; return { n: a.length, text: a.map((e) => e.innerText.replace(/\s+/g, " ")).join(" || "), first: !!a[0] && (() => { const box = document.querySelector("#report .stemi, #report .pt-block, #report .card"); return !box || !!(a[0].compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING); })(), head: a[0] && a[0].firstElementChild ? a[0].firstElementChild.tagName + ":" + a[0].firstElementChild.textContent : "" }; });
  const [a, b, c] = await all(
    () => quick(one(F({})), 55, "Male", red), () => quick(one(F({ L: INF })), 55, "Male", red),
    () => quick(one(F({ L: nul() })), 55, "Male", red));
  ok("NO result: one red block at the top of the result, above the answer box; it starts with 'TESTING ONLY' and goes on with 'Do not act on this answer'", a.x.n === 1 && a.x.first && a.x.head === "B:TESTING ONLY" && /^TESTING ONLY Do not act on this answer\. It can be wrong\./.test(a.x.text), a.x.text);
  ok("YES result: the same one block", b.x.n === 1 && b.x.first && /^TESTING ONLY Do not act on this answer/.test(b.x.text) && isYes(b), b.x.n + " block · " + short(b.x.text, 60));
  ok("'No reading' result: the same one block", c.x.n === 1 && /^TESTING ONLY Do not act/.test(c.x.text), c.x.n + " block · " + short(c.x.text, 60));
  const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const top = await o.page.evaluate(() => { const e = document.querySelector("#page-analyze [data-testonly]"); return e ? e.innerText.replace(/\s+/g, " ").slice(0, 60) : ""; }); await o.ctx.close();
  ok("control: the red 'TESTING ONLY' notice at the top of the Analyze page is still there", /^TESTING ONLY Do not use this app's answers/.test(top), top);
});
kase("FOOT", "small", "the Analyze page shows one small line at the bottom: app version, protocol version, 'not yet signed off'", async (ok) => {
  const o = await h.open({ fast: F({}), viewport: { width: 360, height: 780 } }); const page = o.page;
  try { const f = await page.evaluate(() => { const e = document.getElementById("verLine"); if (!e) return null; const sec = document.getElementById("page-analyze"), r = e.getBoundingClientRect(); return { text: e.textContent, inPage: sec.contains(e), last: sec.lastElementChild === e, shown: r.width > 0 && r.height > 0, cut: e.scrollWidth > e.clientWidth + 1, size: parseFloat(getComputedStyle(e).fontSize), lines: Math.round(r.height / parseFloat(getComputedStyle(e).lineHeight)), ver: (document.body.innerHTML.match(/APP_VERSION="([^"]+)"/) || [])[1] }; });
    ok("the line is there, at the end of the Analyze page", !!f && f.inPage && f.last && f.shown, f ? f.text : "no such line");
    ok("it names the app version, the protocol version (V1.0 – 03/2025) and 'not yet signed off'", !!f && new RegExp("App v" + String(f.ver).replace(".", "\\.")).test(f.text) && /Protocol V1\.0 – 03\/2025/.test(f.text) && /not yet signed off/.test(f.text), f ? f.text : "");
    ok("it is ONE small line of text at 360 px (under 13 px), not cut off", !!f && f.size < 13 && !f.cut && f.lines === 1, f ? f.size + " px · " + f.lines + " line(s)" : "");
    await page.evaluate(() => window.goPage("criteria")); await page.waitForTimeout(300);
    ok("control: it belongs to the Analyze page only (not shown on the Criteria page)", await page.evaluate(() => { const e = document.getElementById("verLine"); return !!e && e.getClientRects().length === 0; }), "hidden on Criteria");
  } finally { await o.ctx.close(); }
});
kase("D8", "small", "New patient: a bar 'Cleared · Undo' for 6 seconds; Undo brings back that patient only, and only onto an empty page", async (ok) => {
  const state = (page) => page.evaluate(() => { const d = window.__last && window.__last(); const bar = document.getElementById("undoBar"); return { age: document.getElementById("age").value, sex: document.getElementById("sex").value, thumbs: document.querySelectorAll("#thumbs .thumb").length, shown: !document.getElementById("report").hidden, dec: d && d.stemi ? d.stemi.decision : "", rid: d ? d._rid : "", h: d ? JSON.stringify(d._h || null) : "", pt: d && d._pt ? d._pt.age + d._pt.sex : "", bar: !!bar && !bar.hidden, barText: bar ? bar.innerText.replace(/\s+/g, " ") : "", sheet: [...document.querySelectorAll(".sheet")].filter((x) => !x.hidden).length, status: document.getElementById("status").textContent }; });
  const newPt = async (page) => { await page.evaluate(() => document.getElementById("clearBtn").click()); await page.waitForTimeout(350); };
  const readOne = async (page, age, sex, file) => { await patient(page, age, sex); await page.setInputFiles("#fileInput", file || PHOTO); await ready(page); await page.click("#analyzeBtn"); await done(page); await quiet(page); await page.waitForTimeout(700); };
  { const o = await h.open(Object.assign({ q: { fast: [F({ L: INF }), F({})] }, fast: F({}), thorough: F({ L: INF }) }, PHONE)); const page = o.page; let dialogs = 0; page.on("dialog", (d) => { dialogs++; d.dismiss().catch(() => {}); });
    try { await readOne(page, 55, "Male"); const a = await state(page);
      await newPt(page); const b = await state(page);
      ok("New patient: everything is cleared at once, no question (no pop-up, no browser dialog)", b.age === "" && b.sex === "" && b.thumbs === 0 && !b.shown && b.sheet === 0 && dialogs === 0, JSON.stringify({ age: b.age, thumbs: b.thumbs, shown: b.shown }));
      ok("a small bar 'Cleared · Undo' is shown", b.bar && /^Cleared Undo$/.test(b.barText), b.barText);
      await page.click("#undoBtn"); await page.waitForFunction(() => !document.getElementById("report").hidden, null, { timeout: 15000 }).catch(() => {}); await quiet(page); const c = await state(page);
      ok("Undo: age, sex, the photo and the result of that patient are back (YES, same read number, same photo fingerprint)", c.age === "55" && c.sex === "Male" && c.thumbs === 1 && c.shown && c.dec === "met" && a.dec === "met" && c.rid === a.rid && c.h === a.h && c.pt === "55Male", JSON.stringify({ age: c.age, sex: c.sex, thumbs: c.thumbs, dec: c.dec, rid: c.rid }));
      ok("the bar is gone and the status says the patient is back", !c.bar && /The patient is back/.test(c.status), c.status);
      // a second patient; Undo after New patient brings back THIS one, never the first
      await newPt(page); await page.waitForTimeout(200); await readOne(page, 30, "Female", (await pages(page, 1))[0]); const d = await state(page);
      await newPt(page); await page.click("#undoBtn"); await page.waitForFunction(() => !document.getElementById("report").hidden, null, { timeout: 15000 }).catch(() => {}); await quiet(page); const e = await state(page);
      ok("second patient (30 F, another photo, NO), New patient, Undo: the SECOND patient is back, not the first", e.age === "30" && e.sex === "Female" && e.dec === "not_met" && e.rid === d.rid && e.h === d.h && e.h !== a.h && e.pt === "30Female", JSON.stringify({ age: e.age, dec: e.dec, same: e.rid === d.rid }));
      // the bar goes away by itself
      await newPt(page); const f1 = await state(page); await page.waitForTimeout(6500); const f2 = await state(page);
      ok("the bar disappears after 6 seconds, and then nothing can be brought back", f1.bar && !f2.bar && f2.thumbs === 0 && !f2.shown, "bar at once: " + f1.bar + " · after 6.5 s: " + f2.bar);
    } finally { await o.ctx.close(); } }
  // Undo never puts two patients together: it does nothing once something of a new patient is on the page
  const [g, k, m] = await all(
    async () => { const o = await h.open(Object.assign({ fast: F({ L: INF }) }, PHONE)); const page = o.page; try { await readOne(page, 55, "Male"); await newPt(page); await setAge(page, 40); const bar = (await state(page)).bar; await page.evaluate(() => document.getElementById("undoBtn").click()); await page.waitForTimeout(1500); return { bar, st: await state(page) }; } finally { await o.ctx.close(); } },
    async () => { const o = await h.open(Object.assign({ fast: F({ L: INF }) }, PHONE)); const page = o.page; try { await readOne(page, 55, "Male"); await newPt(page); await patient(page, 40, "Female"); await page.setInputFiles("#fileInput", (await pages(page, 1))[0]); await page.waitForTimeout(600); const bar = (await state(page)).bar; await page.evaluate(() => document.getElementById("undoBtn").click()); await page.waitForTimeout(1500); return { bar, st: await state(page) }; } finally { await o.ctx.close(); } },
    async () => { const o = await h.open(Object.assign({ fast: F({}) }, PHONE)); const page = o.page; try { await patient(page, 55, "Male"); await page.evaluate(() => { const b = document.getElementById("clearBtn"); b.hidden = false; b.click(); }); await page.waitForTimeout(400); return await state(page); } finally { await o.ctx.close(); } });
  ok("New patient, then the age of the next patient (40) is entered: the bar is gone; Undo does nothing (age stays 40, no photo, no result)", !g.bar && g.st.age === "40" && g.st.thumbs === 0 && !g.st.shown, JSON.stringify({ bar: g.bar, age: g.st.age, thumbs: g.st.thumbs, shown: g.st.shown }));
  ok("New patient, then a photo of the next patient is added: the bar is gone; Undo does nothing (one photo, 40 F, no old result)", !k.bar && k.st.age === "40" && k.st.sex === "Female" && k.st.thumbs === 1 && !k.st.shown, JSON.stringify({ bar: k.bar, age: k.st.age, thumbs: k.st.thumbs, shown: k.st.shown }));
  ok("control: New patient with no photo and no result on the page: no bar", !m.bar && m.age === "", "bar " + m.bar);
});
kase("D10", "small", "320 px wide with large text (130 %): the page does not scroll sideways", async (ok) => {
  const run = async (fast) => { const o = await h.open({ fast, viewport: { width: 320, height: 640 } }); const page = o.page;
    try { await page.addStyleTag({ content: "html{font-size:130% !important}body{font-size:1rem !important}body,button,input,select,textarea{font-family:'DejaVu Sans',Inter,sans-serif !important}" });
      const home = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await patient(page, 55, "Male"); await page.setInputFiles("#fileInput", PHOTO); await ready(page); await page.click("#analyzeBtn"); await done(page); await quiet(page); await page.waitForTimeout(600);
      const r = await page.evaluate(() => { const box = document.querySelector("#report .stemi"), rv = document.querySelector("#report .rv-btns"); return { over: document.documentElement.scrollWidth - innerWidth, boxRight: box ? Math.round(box.getBoundingClientRect().right) : 0, screen: innerWidth, rv: rv ? rv.scrollWidth - rv.clientWidth : 0, big: (document.querySelector("#report .stemi .a") || {}).textContent || "" }; });
      const pagesOver = []; for (const pg of ["criteria", "enhanced", "omi", "bbb", "rhythms", "pathway", "learning"]) { await page.evaluate((p) => window.goPage(p), pg); await page.waitForTimeout(150); const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 0) pagesOver.push(pg + " +" + ov); }
      return { home, r, pagesOver }; } finally { await o.ctx.close(); } };
  const [a, b, c] = await all(() => run(F({ L: nul(), vis: [] })), () => run(F({ L: INF, rc: "afib", rate: 88, pm: { hr: "112" } })), () => run(F({})));
  ok("'No reading' result: the page is as wide as the screen (before: 324 px on a 320 px screen), the answer box ends inside the screen", a.r.over <= 0 && a.r.boxRight <= a.r.screen && /No reading/.test(a.r.big), JSON.stringify(a.r));
  ok("YES result with a rate disagreement: no sideways scrolling", b.r.over <= 0 && b.r.boxRight <= b.r.screen && /YES/.test(b.r.big), JSON.stringify(b.r));
  ok("NO result: no sideways scrolling, and the two review buttons stay inside their card", c.r.over <= 0 && c.r.rv <= 1, JSON.stringify(c.r));
  ok("control: the empty Analyze page and the seven reference pages do not scroll sideways either", a.home <= 0 && !a.pagesOver.length && !c.pagesOver.length, "home +" + a.home + " · " + (a.pagesOver.join(", ") || "no page wider"));
});

// CASES-END
const GROUPS = [...new Set(cases.map((c) => c.group))];
const pick = cases.filter((c) => !WANT.length || WANT.includes(c.id) || WANT.includes(c.group));
if (!pick.length) { console.log("No case matches '" + WANT.join(",") + "'. Cases: " + cases.map((c) => c.id).join(", ") + ". Groups: " + GROUPS.join(", ") + "."); await h.close(); process.exit(2); }
let i = 0; const PAR = Number(process.env.PAR) || 1, secs = {};
await Promise.all(Array.from({ length: PAR }, async () => { while (i < pick.length) { const c = pick[i++], t0 = Date.now(); try { await c.fn(mk(c.id)); } catch (e) { mk(c.id)("the test ran to the end", false, String((e && e.message) || e).split("\n")[0]); } secs[c.id] = Math.round((Date.now() - t0) / 1000); } }));
pick.forEach((c) => { console.log("\n# " + c.id + " · " + c.title + " · " + secs[c.id] + " s"); (lines[c.id] || []).forEach((l) => console.log(l)); });
await h.close();
console.log("\npart2_715: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
