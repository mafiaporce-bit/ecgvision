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
  const NEG = [["Not consistent with STEMI"], ["No evidence of STEMI"], ["STEMI: negative"], ["STEMI: no"], ["STEMI - negative"], ["STEMI negative"], ["STEMI: none"], ["Inconsistent with STEMI"], ["Not consistent with acute STEMI"], ["Not consistent with ST elevation MI"], ["ST elevation MI: negative"], ["No STEMI"], ["STEMI criteria not met"]];
  const HARD = [["STEMI"], ["No previous ECG. STEMI"], ["No previous ECG, STEMI"], ["STEMI, no previous ECG"], ["STEMI: no previous ECG for comparison"], ["*** STEMI ***", "No previous ECG"], ["STEMI: yes"], ["STEMI: positive"], ["*** MEETS ST ELEVATION MI CRITERIA ***"], ["Consistent with STEMI"], ["Not consistent with pericarditis, STEMI"]];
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
  ok("rhythm read 'paced' and the only width is \"<120\": narrow, not treated as paced: YES (i)", isYes(e), s(e) + " | " + qrsOf(e));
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
