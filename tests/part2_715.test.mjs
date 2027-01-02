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
