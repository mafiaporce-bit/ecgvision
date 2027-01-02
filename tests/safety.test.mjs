// Safety tests added with v7.5 (HB run 2026-12-31): one test for every bug that was fixed, so it cannot come back.
// Made-up data only: scripted AI answers and the synthetic picture. No key, no internet, no patient data.
// Usage: node tests/safety.test.mjs [app dir|.] [group name | "=exact group name"]
import { openArchivedScores } from "./archived-scores.mjs";
import { start, report, lead, LEADS } from "./harness.mjs";

const APP = process.argv[2] && process.argv[2] !== "." ? process.argv[2] : undefined;
const FILTER = process.argv[3] || "";
let bad = 0, n = 0, ran = 0;
const check = (name, ok, detail) => { n++; if (!ok) bad++; console.log((ok ? "  PASS  " : "  FAIL  ") + name + (!ok && detail !== undefined ? "  ->  " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400) : "")); };
const h = await start(APP);
const groups = [];
const group = (name, fn) => groups.push([name, fn]);

// One scripted reading: open the page, analyze, wait for the background work, return what the medic sees.
const F = (o = {}, x = {}) => { const f = report(o); if (x.cal !== undefined) f.cal = x.cal; if (x.xl) f.xl = x.xl; return f; };
const see = (page) => page.evaluate(() => {
  const d = window.__last(), st = d.stemi || {}; const J = {}; ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].forEach((k) => { J[k] = typeof st.J === "function" ? st.J(k) : null; });
  const q = (s) => (document.querySelector(s) || {}).textContent || "";
  const boxes = {}; document.querySelectorAll("#report .leadmap .lead").forEach((b) => { boxes[b.querySelector("b").textContent] = b.className + " | " + b.innerText.replace(/\n/g, " "); });
  return { decision: st.decision, criterion: st.criterion || "", reasoning: st.reasoning || "", J, big: q("#report .stemi .a"), sub: q("#report .stemi .dz-sub"), box: q("#report .stemi"), omni: q("#report .omni .a"),
    checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), warnings: st.warnings || [], boxes, chips: q("#report .lsum"), status: q("#status"), actions: ((document.querySelector('#report [data-fold="actions"]') || {}).textContent || ""), all: q("#report") };
});
async function read(sc, age = "60", sex = "Male", after) {
  const o = await h.open(Object.assign({ viewport: { width: 390, height: 844 } }, sc));
  await h.analyze(o.page, age, sex); await h.settle(o.page, 9000);
  if (after) await after(o.page, o);
  const r = await see(o.page); r.errors = o.log.errors; r.posts = o.log.posts; await o.ctx.close(); return r;
}
const setAge = async (page, a) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); for (const c of a) await page.click(`#keypad button:text-is("${c}")`); await page.click("#ageDone"); await page.waitForTimeout(400); };

// ---------------------------------------------------------------------------------------------------------------
group("rounding", async () => {
  // F1: a photo value must never be rounded UP to a cut-off.
  let r = await read({ fast: F({ L: { II: 1.5, III: 1.5, aVF: 1.5 } }, { cal: 20 }) });
  check("gain 20 mm/mV, 1.5 boxes (= 0.75 mm) in II, III, aVF is NOT a YES", r.decision !== "met" && r.big !== "YES", r);
  check("  0.75 mm is shown as 0.5 mm, not as 1 mm", r.J.II === 0.5 && r.J.III === 0.5 && r.J.aVF === 0.5, r.J);
  r = await read({ fast: F({ L: { V2: 2.3, V3: 2.3 } }) }, "39");
  check("man of 39, V2 and V3 2.3 mm (needs 2.5) is NOT a YES", r.decision !== "met", r.decision + " " + r.criterion);
  check("  2.3 mm is shown as 2 mm and gives 'consult' (borderline), not NO", r.J.V2 === 2 && r.decision === "consult", r.J);
  r = await read({ fast: F({ L: { II: 2, III: 2, aVF: 2 } }, { cal: 20 }) });
  check("gain 20 mm/mV, 2 boxes (= exactly 1 mm) in II, III, aVF still IS met", r.decision === "met" && r.J.II === 1, r);
  r = await read({ fast: F({ L: { II: 1, III: 1 } }) });
  check("standard gain, 1 mm in II and III still IS met (nothing changed for normal readings)", r.decision === "met", r.decision);
  r = await read({ fast: F({ L: { II: 2.9, III: 2.9, V5: -0.9, V6: -0.9 } }) });
  check("values are cut down, not up, on both sides of the baseline (2.9 -> 2.5, -0.9 -> -0.5)", r.J.II === 2.5 && r.J.V5 === -0.5, r.J);
  r = await read({ fast: F({ L: { II: 99, III: 99, aVF: 99 } }) });
  check("an impossible value (99 mm) is not used: no YES, and not a plain NO either", r.decision === "consult" && r.J.II === null && !/\+99/.test(r.all), r.decision + " " + r.criterion);
});

group("wide-qrs-and-lvh", async () => {
  // F3: criterion (iv) must not activate with LBBB / paced rhythm / LVH.
  let r = await read({ fast: F({ bbb: "LBBB", qrs_ms: 150, L: { V1: lead(2, "u", "-", 12), V2: lead(3, "u", "-", 20), V3: lead(3, "u", "-", 20), I: -1, II: -1, aVL: -1, aVF: -1, V5: -1.5, V6: -1.5 } }) });
  check("LBBB with ST depression in 6 leads and ST elevation in V1 is NOT a YES", r.decision === "consult", r.decision + " " + r.criterion);
  r = await read({ fast: F({ lvh: 1, L: { I: -1, II: -1, aVL: -1, V4: -1, V5: -1.5, V6: -1.5, V1: 1 } }) });
  check("LVH with ST depression in 6 leads and ST elevation in V1 is NOT a YES", r.decision === "consult", r.decision + " " + r.criterion);
  r = await read({ fast: F({ L: { I: -1, II: -1, aVL: -1, V4: -1, V5: -1.5, V6: -1.5, aVR: lead(1, "i", "-"), V1: 1 } }) });
  check("the same picture WITHOUT LBBB or LVH still meets criterion (iv)", r.decision === "met" && /\(iv\)/.test(r.criterion), r.decision + " " + r.criterion);
  // F9: a paced rhythm is found from the rhythm read / pacing spikes, not only from the "bbb" field.
  r = await read({ fast: F({ rc: "paced", bbb: "none", qrs_ms: 160, fl: [null, 0, 0, 0, 0, 0, 1, 0, 0], L: { II: 2, III: 2, aVF: 2 } }) });
  check("paced rhythm (bbb field says none) with ST elevation is NOT a YES by the standard rule", r.decision === "consult" && r.checks.some((c) => /LBBB \/ paced/.test(c)), r.decision + " " + r.criterion);
  r = await read({ fast: F({ rc: "undetermined", bbb: "IVCD", qrs_ms: 160, fl: [null, 0, 0, 0, 0, 0, 1, 0, 0], L: { II: 2, III: 2, aVF: 2 } }) });
  check("pacing spikes with a wide QRS (IVCD) are treated as paced: NOT a YES", r.decision === "consult", r.decision + " " + r.criterion);
  r = await read({ fast: F({ rc: "sinus", bbb: "none", qrs_ms: 90, fl: [null, 0, 0, 0, 0, 0, 1, 0, 0], L: { II: 2, III: 2, aVF: 2 } }) });
  check("pacing spikes with a NARROW QRS (atrial pacing) keep the standard rule: still met", r.decision === "met", r.decision + " " + r.criterion);
  r = await read({ fast: F({ rc: "paced", bbb: "none", qrs_ms: 90, fl: [null, 0, 0, 0, 0, 0, 1, 0, 0], L: { II: 2, III: 3, aVF: 2.5 } }) });
  check("rhythm 'paced' with a NARROW QRS (90 ms, atrial pacing) keeps the standard rule: clear inferior STEMI is still YES", r.decision === "met", r.decision + " " + r.criterion);
  r = await read({ fast: F({ rc: "sinus", bbb: "RBBB", qrs_ms: 130, fl: [null, 0, 0, 0, 0, 0, 1, 0, 0], L: { II: 2, III: 3, aVF: 2.5 } }) });
  check("RBBB with a pacing-spike flag is not turned into 'paced': clear inferior STEMI is still YES", r.decision === "met", r.decision + " " + r.criterion);
  // A5: with LVH the lead boxes must not say "meets threshold" in red while the decision says the thresholds are not valid.
  r = await read({ fast: F({ lvh: 1, L: { V5: 2, V6: 2 } }) });
  check("LVH: decision is consult", r.decision === "consult", r.decision);
  check("LVH: lead boxes over the cut-off are amber 'LVH: not valid', not red", !/\bste\b/.test(r.boxes.V5) && /LVH: not valid/.test(r.boxes.V5), r.boxes.V5);
  check("LVH: the count line does not say 'leads meet threshold'", !/meets? threshold/.test(r.chips.replace("No lead meets threshold", "")) && /LVH/.test(r.chips), r.chips);
  // F7 / F8: a mimic at the cut-off is not a clean YES, and the Protocol check says the same as the decision.
  r = await read({ fast: F({ fl: [null, 0, 1, 0, 0, 0, 0, 0, 0], L: { V1: 2, V2: 2 } }) });
  check("Brugada pattern with V1/V2 at the cut-off is consult, not YES", r.decision === "consult", r.decision + " " + r.criterion);
  r = await read({ fast: F({ fl: [null, 0, 0, 0, 0, 1, 0, 0, 0], L: { V2: 2, V3: 2 } }) });
  check("early repolarisation at the cut-off: consult, and no line still says '(i) Standard STEMI MET'", r.decision === "consult" && !r.checks.some((c) => /^\[Y\] \(i\)/.test(c)) && !/No activation criterion is met/.test(r.all), r.checks.filter((c) => /\(i\)/.test(c)));
});

group("missing-and-extra-leads", async () => {
  // F4: a lead meets the cut-off and its neighbour is not in the photo.
  let r = await read({ fast: F({ L: { V2: 2.5, V4: 2, V3: null } }) });
  check("V2 and V4 elevated with V3 not in the photo is NOT a plain NO", r.decision === "consult" && /not in the photo/.test(r.criterion), r.decision + " " + r.criterion);
  r = await read({ fast: F({ L: { V2: 0, V4: 0, V3: null } }) });
  check("one lead missing with nothing elevated beside it stays not met", r.decision === "not_met", r.decision + " " + r.criterion);
  // F5: ST depression V1-V3 with inverted T.
  r = await read({ fast: F({ L: { V1: lead(-2, "i"), V2: lead(-2, "i"), V3: lead(-2, "i") } }) });
  check("ST depression of 2 mm in V1-V3 with inverted T is NOT a plain NO", r.decision === "consult" && r.big !== "NO", r.decision + " " + r.criterion);
  check("  and it is not called a Wellens pattern (Wellens has a level ST)", !/Wellens pattern [AB]: V2/.test(r.all) || !/CONFIRMED\s*Wellens/.test(r.all), "");
  // F6: right-sided and posterior leads need two neighbouring leads.
  r = await read({ fast: F({}, { xl: { V4R: [1, "u"] } }) });
  check("ST elevation in V4R alone (no V3R) is consult, not YES", r.decision === "consult" && /right ventricular/i.test(r.criterion), r.decision + " " + r.criterion);
  r = await read({ fast: F({}, { xl: { V3R: [1, "u"], V4R: [1, "u"] } }) });
  check("ST elevation in V3R and V4R still meets criterion (iii)", r.decision === "met" && /Right ventricular/.test(r.criterion), r.decision + " " + r.criterion);
  r = await read({ fast: F({}, { xl: { V7: [0.5, "u"], V8: [0, "u"], V9: [0.5, "u"] } }) });
  check("ST elevation in V7 and V9 with V8 flat is consult, not YES", r.decision === "consult" && /LCx/.test(r.criterion), r.decision + " " + r.criterion);
  r = await read({ fast: F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }) });
  check("ST elevation in V7 and V8 still meets criterion (iii) LCx", r.decision === "met" && /LCx/.test(r.criterion), r.decision + " " + r.criterion);
  r = await read({ fast: F({ L: { V1: -1, V2: -1.5, V3: -1 } }, { xl: { V8: [0.5, "u"], V9: [1, "u"] } }) });
  check("ST depression V1-V3 (upright T) with V8 and V9 elevated still meets criterion (ii) posterior", r.decision === "met" && /Posterior/.test(r.criterion), r.decision + " " + r.criterion);
  // C2: nothing readable is "no reading", never NO.
  r = await read({ fast: F({ dx: "acute inferior STEMI", L: Object.fromEntries(LEADS.map((k) => [k, null])) }) });
  check("an answer with no readable lead shows 'No reading', never NO", r.big === "No reading" && r.decision === "consult" && !/Transport to the nearest appropriate facility/.test(r.box), r.big + " | " + r.sub);
  check("  the triage line says the tracing is not good enough to rule out", /not good enough to rule out/.test(r.omni), r.omni);
  check("  the 'No reading' screen has no 'meets threshold' line, no all-crosses Protocol check and low confidence", /could not be read/.test(r.chips) && !r.checks.some((c) => /^\[N\]/.test(c)), r.chips + " | " + r.checks.join(" / ").slice(0, 200));
  r = await read({ fast: F({ L: Object.fromEntries(LEADS.map((k) => [k, k === "I" || k === "II" ? 0 : null])) }) });
  check("only 2 leads readable is also 'No reading', not NO", r.big === "No reading" && !/Transport to the nearest appropriate facility/.test(r.box), r.big + " | " + r.sub);
  r = await read({ fast: F({ L: Object.fromEntries(LEADS.map((k) => [k, null])) }, { xl: { V7: [1, "u"], V8: [1, "u"], V9: [1, "u"] } }) });
  check("a photo of only V7-V9 with ST elevation still shows the met criterion (iii), not 'No reading'", r.decision === "met" && r.big === "YES" && /LCx/.test(r.criterion), r.big + " | " + r.criterion);
  r = await read({ fast: F({ L: { V4: null, V5: null, V6: null } }) });
  check("an incomplete NO (3 leads missing) asks for the missing page and does not say 'Transport to the nearest facility'", r.big === "NO" && /incomplete/.test(r.sub) && !/Transport to the nearest appropriate facility/.test(r.box), r.sub + " | " + r.box.slice(0, 200));
});

group("omi-pattern", async () => {
  // F2: a confirmed OMI pattern is never shown as a plain NO.
  const hyper = { L: { V2: lead(0.5, "h"), V3: lead(0.5, "h"), V4: lead(0.5, "h") }, omi: ["Hyperacute T-wave"], dx: "sinus rhythm, hyperacute T waves V2-V4" };
  let r = await read({ fast: F(hyper) });
  check("confirmed OMI pattern (hyperacute T V2-V4): the big answer is 'Consult UMOC', not NO", r.big === "Consult UMOC" && r.decision === "consult" && /^OMI pattern seen/.test(r.criterion), r.big + " | " + r.criterion);
  check("  the triage line still says CODE OMI and the handover does not say NO", /CODE OMI/.test(r.omni), r.omni);
  check("  the second (thorough) read was still started to double-check it", r.posts.some((p) => p.kind === "thorough"), r.posts.map((p) => p.kind || "").join(","));
  r = await read({ fast: F({ omi: ["Wellens pattern A"], dx: "sinus rhythm" }) });
  check("an OMI pattern that was only named (not confirmed) stays NO, but the NO box itself points to it", r.decision === "not_met" && /possible OMI pattern was seen/i.test(r.box) && !/Transport to the nearest appropriate facility/.test(r.box), r.box.slice(0, 300));
  r = await read({ fast: F({}) });
  check("a normal reading is still a plain NO with the usual text", r.big === "NO" && /Transport to the nearest appropriate facility/.test(r.box), r.box.slice(0, 200));
});

group("recheck-and-pending", async () => {
  const STEMI = () => F({ L: { II: 2, III: 3, aVF: 2.5, I: -1, aVL: -1 }, dx: "sinus rhythm, inferior ST elevation" }), NORMAL = () => F({});
  // C1: a consult that came from two reads disagreeing must survive tapping Sex / Age again.
  let o = await h.open({ viewport: { width: 390, height: 844 }, fast: STEMI(), thorough: NORMAL() });
  await h.analyze(o.page, "60", "Male"); await h.settle(o.page, 12000);
  let r = await see(o.page);
  check("fast read YES + thorough read NO gives 'consult' (reads disagree)", r.decision === "consult" && /disagree/i.test(r.criterion), r.decision + " " + r.criterion);
  await o.page.click("#sexBtn"); await o.page.waitForTimeout(250); await o.page.keyboard.press("Escape"); await o.page.waitForTimeout(400);
  r = await see(o.page);
  check("  tapping Sex and closing it does NOT turn that consult into NO", r.decision === "consult" && r.big !== "NO" && /disagree/i.test(r.criterion), r.big + " | " + r.criterion);
  await setAge(o.page, "60"); r = await see(o.page);
  check("  Age -> Done with the same age does NOT turn it into NO", r.decision === "consult" && r.big !== "NO", r.big + " | " + r.criterion);
  await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function" && window.__last() && window.__last().stemi, null, { timeout: 20000 }).catch(() => {});
  await o.page.waitForTimeout(800);
  const back = await o.page.evaluate(() => !!(window.__last() && window.__last().stemi));
  if (back) { await o.page.click("#sexBtn"); await o.page.waitForTimeout(250); await o.page.keyboard.press("Escape"); await o.page.waitForTimeout(400); r = await see(o.page); }
  check("  after the app is reopened and Sex is tapped, it is still not NO", !back || (r.decision === "consult" && r.big !== "NO"), r.big + " | " + r.criterion);
  await o.ctx.close();

  // A1: a YES that only appears because the age was changed goes through the second read like any photo YES.
  o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({ L: { V2: 2, V3: 2 } }), thorough: NORMAL() });
  await h.analyze(o.page, "35", "Male"); await h.settle(o.page, 9000);
  r = await see(o.page);
  check("man of 35 with V2/V3 2 mm: consult (borderline), no YES", r.decision === "consult", r.decision + " " + r.criterion);
  const before = o.log.posts.filter((p) => p.kind === "thorough").length;
  await setAge(o.page, "45");
  const mid = await see(o.page);
  check("  age changed to 45: the page does NOT show a plain, unchecked YES", mid.big !== "YES" || /not double-checked/.test(mid.box), mid.big + " | " + mid.sub);
  await h.settle(o.page, 12000); r = await see(o.page);
  check("  a second read was started for the new YES", o.log.posts.filter((p) => p.kind === "thorough").length > before, o.log.posts.map((p) => p.kind || "").join(","));
  check("  the second read did not see it, so the final answer is consult, not YES", r.decision === "consult" && r.big !== "YES", r.big + " | " + r.criterion);
  await o.ctx.close();

  // N1: the decision after an age change is what comes back when the app is reopened.
  o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
  await h.analyze(o.page, "40", "Male"); await h.settle(o.page, 12000); r = await see(o.page);
  check("man of 40 with V2/V3 2 mm: YES confirmed by 2 reads", r.big === "YES", r.big + " | " + r.sub);
  await setAge(o.page, "39"); await o.page.waitForTimeout(600); r = await see(o.page);
  check("  age corrected to 39 (needs 2.5): consult", r.decision === "consult" && r.big !== "YES", r.big + " | " + r.criterion);
  await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function" && window.__last() && window.__last().stemi, null, { timeout: 20000 }).catch(() => {});
  await o.page.waitForTimeout(1500); r = await see(o.page);
  const ageNow = await o.page.evaluate(() => document.getElementById("age").value);
  check("  app reopened: it is still consult for age 39 (the old YES does not come back)", ageNow === "39" && r.decision === "consult" && r.big !== "YES", ageNow + " | " + r.big + " | " + r.criterion);
  await o.ctx.close();

  // N5: a YES whose second read failed is judged once, at once: same answer before and after tapping Sex.
  o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({ L: { II: 1, III: 1, aVF: 1 } }), jobError: { kind: "thorough", body: { error: "upstream", http: 429 } } });
  await h.analyze(o.page, "60", "Male"); await h.settle(o.page, 12000); r = await see(o.page);
  const first = r.decision + " | " + r.big;
  await o.page.click("#sexBtn"); await o.page.waitForTimeout(250); await o.page.keyboard.press("Escape"); await o.page.waitForTimeout(500); const r2 = await see(o.page);
  check("YES exactly at the cut-off whose second read failed: the answer is the same before and after tapping Sex", first === r2.decision + " | " + r2.big && r.decision === "consult", first + "  ->  " + r2.decision + " | " + r2.big);
  await o.ctx.close();
  o = await h.open({ viewport: { width: 390, height: 844 }, fast: STEMI(), jobError: { kind: "thorough", body: { error: "upstream", http: 429 } } });
  await h.analyze(o.page, "60", "Male"); await h.settle(o.page, 12000); r = await see(o.page);
  check("clear STEMI whose second read failed stays YES, marked as not double-checked, and the status line says so", r.big === "YES" && /not double-checked/.test(r.box) && /did not finish/.test(r.status), r.big + " | " + r.status);
  await o.ctx.close();

  // A3: while a photo YES is still being confirmed, nothing on the page may already say YES.
  o = await h.open({ viewport: { width: 390, height: 844 }, fast: STEMI(), thorough: STEMI() });
  await o.page.route("**/api/read?id=*", async (route) => { const u = route.request().url(); if (/job0*[1-9a-z]/.test(u) && !o.hold) { await new Promise((res) => setTimeout(res, 300)); } return route.fallback(); });
  await h.analyze(o.page, "60", "Male");
  const pend = await o.page.evaluate(() => { const q = (s) => (document.querySelector(s) || {}).textContent || ""; return { big: q("#report .stemi .a"), call: q("#report .stemi a.call"), actions: ((document.querySelector('#report [data-fold="actions"]') || {}).textContent || ""), hand: typeof window.__handover === "function" ? window.__handover() : "" }; });
  if (pend.big === "Possible STEMI") {
    check("while 'Possible STEMI' is being confirmed, the call button does not say 'STEMI Pathway Activation' yet", !/STEMI Pathway Activation/.test(pend.call), pend.call);
    check("  the Field actions are the consult list, not the activation list yet", !/STEMI Pathway Activation/.test(pend.actions) && /second read is confirming/.test(pend.actions), pend.actions.slice(0, 300));
    check("  the handover line says POSSIBLE STEMI, not 'MET (YES, activate)'", /POSSIBLE STEMI/.test(pend.hand) && !/YES, activate/.test(pend.hand), pend.hand.slice(0, 260));
  } else check("the pending state was seen (needed for this test)", false, pend.big);
  await h.settle(o.page, 12000); r = await see(o.page);
  check("  once both reads agree it becomes YES, confirmed by 2 reads, with the activation steps", r.big === "YES" && /2 reads agree on ST findings/.test(r.sub) && /STEMI Pathway Activation/.test(r.actions), r.big + " | " + r.sub);
  await o.ctx.close();

  // A4: the handover line of an incomplete NO says it is incomplete.
  o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({ L: { V4: null, V5: null, V6: null } }) });
  await h.analyze(o.page, "60", "Male"); await h.settle(o.page, 9000);
  const hand = await o.page.evaluate(() => window.__handover());
  check("handover of a NO with 3 leads missing says INCOMPLETE and names the leads", /INCOMPLETE/.test(hand) && /V4, V5, V6/.test(hand), hand.slice(0, 300));
  await o.ctx.close();
});

group("popups", async () => {
  // A2: closing the access-code pop-up by tapping outside or with Escape must not leave the app stuck on "Analyzing".
  for (const how of ["tap outside", "Escape"]) {
    const o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({}), storage: { "eqg-code": "" } });
    await o.page.evaluate(() => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = "60"; S.value = "Male"; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); });
    await o.page.setInputFiles("#fileInput", (await import("./harness.mjs")).PHOTO);
    await o.page.waitForTimeout(600);
    // the code pop-up may open already for the upload; close it the normal way first so Analyze can be tapped
    if (await o.page.evaluate(() => !document.getElementById("codeSheet").hidden)) { await o.page.keyboard.press("Escape"); await o.page.waitForTimeout(300); }
    await o.page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 15000 }).catch(() => {});
    await o.page.click("#analyzeBtn"); await o.page.waitForSelector("#codeSheet:not([hidden])", { timeout: 8000 }).catch(() => {});
    const open = await o.page.evaluate(() => !document.getElementById("codeSheet").hidden);
    if (how === "Escape") await o.page.keyboard.press("Escape"); else await o.page.mouse.click(195, 40);
    await o.page.waitForTimeout(1500);
    const st = await o.page.evaluate(() => ({ sheet: !document.getElementById("codeSheet").hidden, btn: document.getElementById("analyzeBtn").disabled, stop: !document.getElementById("stopBtn").hidden, status: document.getElementById("status").textContent }));
    check("access-code pop-up closed by " + how + ": the app is not left 'Analyzing' (Analyze can be tapped again)", open && !st.sheet && !st.btn && !st.stop && !/Sending photo|Analyzing/i.test(st.status), st);
    await o.ctx.close();
  }
  // C9: a second pop-up closes the first one, so no pop-up is left behind without its dim layer.
  const o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({}) });
  await o.page.evaluate(() => { document.getElementById("settingsBtn").click(); });
  await o.page.waitForTimeout(200);
  await o.page.evaluate(() => { document.getElementById("ageBtn").click(); }); await o.page.waitForTimeout(300);
  const two = await o.page.evaluate(() => [...document.querySelectorAll(".sheet")].filter((x) => !x.hidden).map((x) => x.id));
  check("opening a second pop-up closes the first (never two at once)", two.length === 1 && two[0] === "ageSheet", two);
  await o.page.keyboard.press("Escape"); await o.page.waitForTimeout(250);
  const none = await o.page.evaluate(() => ({ open: [...document.querySelectorAll(".sheet")].filter((x) => !x.hidden).map((x) => x.id), scrim: !document.getElementById("scrim").hidden }));
  check("  after closing it nothing is left open", none.open.length === 0 && !none.scrim, none);
  await o.ctx.close();
});

group("testing-notice", async () => {
  // 7.13.5: the owner asked for the red notice on Analyze again until this version has been checked. The report and handover keep their warnings.
  const o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({}) });
  check("the Analyze page starts with the red TESTING ONLY notice, with the UMOC number", await o.page.evaluate(() => {
    const n = document.getElementById("page-analyze").firstElementChild;
    return n.matches(".testonly[data-testonly]") && /TESTING ONLY/.test(n.innerText) && /Do not use this app's answers for patient decisions/.test(n.innerText) &&
      !!n.querySelector('a[href="tel:+97125048555"]') && getComputedStyle(n).backgroundColor === "rgb(168, 28, 47)" && n.getBoundingClientRect().height > 60;
  }));
  check("the patient controls follow the notice and are not covered by it", await o.page.evaluate(() => {
    const n = document.querySelector("#page-analyze > .testonly"), t = document.querySelector("#page-analyze > .toprow"), a = document.getElementById("ageBtn").getBoundingClientRect();
    return n.nextElementSibling === t && t.getBoundingClientRect().top >= n.getBoundingClientRect().bottom && !!document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2).closest("#ageBtn");
  }));
  check("the UMOC quick action is visible and unobstructed", await o.page.evaluate(() => {
    const a = document.querySelector('.qa a[href="tel:+97125048555"]'), r = a.getBoundingClientRect();
    return r.height > 0 && /UMOC/.test(a.innerText) && a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }));
  await h.analyze(o.page, "60", "Male"); await h.settle(o.page, 6000);
  // 7.15 (C10): the heading that 7.13 took away is back, in the same single warning block
  check("every result shows the warning, in one block with the TESTING ONLY heading", await o.page.evaluate(() => {
    const n = document.querySelector("#report > .testonly");
    return !!n && n.getBoundingClientRect().height > 0 && /^TESTING ONLY/.test(n.innerText.trim()) && document.querySelectorAll("#report .testonly").length === 1 &&
      /Do not act on this answer[.] It can be wrong[.]/.test(n.innerText) && /call UMOC/.test(n.innerText);
  }));
  check("the handover line says it is a testing version", /TESTING VERSION/.test(await o.page.evaluate(() => window.__handover())));
  await openArchivedScores(o.page); await o.page.waitForTimeout(300);
  check("the calculators show the notice", await o.page.evaluate(() => { const n = document.querySelector("#page-calc > .testonly"); return !!n && n.getBoundingClientRect().height > 40; }));
  await o.ctx.close();
});

group("photo-messages", async () => {
  // A8 / C6: the "maximum photos" message must stay visible; A7 / C7: the status goes back when the last photo is removed.
  const hm = await import("./harness.mjs"), photoBuf = (await import("node:fs")).readFileSync(hm.PHOTO);
  const o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({}) });
  await o.page.evaluate(() => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = "60"; S.value = "Male"; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); });
  await o.page.setInputFiles("#fileInput", [1, 2, 3, 4, 5, 6].map((i) => ({ name: "ecg" + i + ".jpg", mimeType: "image/jpeg", buffer: photoBuf })));
  await o.page.waitForTimeout(1500);
  const st = await o.page.evaluate(() => ({ n: document.querySelectorAll("#thumbs .thumb").length, status: document.getElementById("status").textContent }));
  check("6 photos chosen: 5 are kept and the 'Maximum 5 photos' message stays on screen", st.n === 5 && /Maximum 5 photos/.test(st.status), st);
  for (let i = 0; i < 5; i++) { await o.page.click("#thumbs .thumb button:not(.rot)"); await o.page.waitForTimeout(120); }
  const st2 = await o.page.evaluate(() => ({ n: document.querySelectorAll("#thumbs .thumb").length, status: document.getElementById("status").textContent, dis: document.getElementById("analyzeBtn").disabled }));
  check("all photos removed: the status no longer says 'Tap Analyze ECG'", st2.n === 0 && st2.dis && !/Tap Analyze ECG/.test(st2.status) && /Add an ECG image/.test(st2.status), st2);
  await o.ctx.close();
});

group("calculators", async () => {
  const calc = async (sc, age = "30", sex = "Male") => { const o = await h.open(Object.assign({ viewport: { width: 390, height: 844 } }, sc)); await h.analyze(o.page, age, sex); await h.settle(o.page, 6000); await openArchivedScores(o.page); await o.page.waitForTimeout(400); return o; };
  const cardOf = (page, title) => page.evaluate((t) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); if (!c) return null;
    return { text: c.innerText, res: (c.querySelector(".cres b") || {}).textContent || "", pre: c.querySelectorAll(".cpre").length, pressed: [...c.querySelectorAll(".cq")].map((q) => { const b = q.querySelector('button[aria-pressed="true"]'); return q.querySelector(".lbl").firstChild.textContent.slice(0, 14) + "=" + (b ? b.firstChild.textContent : "-"); }) }; }, title);
  // B1: Sgarbossa must not be pre-filled POSITIVE from a reading without LBBB or pacing.
  let o = await calc({ fast: F({ L: { V5: 1 } }) });
  let c = await cardOf(o.page, "Modified Sgarbossa");
  check("normal conduction with V5 +1 mm: the Sgarbossa card is NOT shown as POSITIVE", c && !/POSITIVE/.test(c.res), c && c.res);
  check("  nothing in it is pre-filled 'from this reading', and it says the score does not apply", c && c.pre === 0 && /does not apply/.test(c.text), c && c.text.slice(0, 260));
  // B6: criterion 3 from typed numbers.
  const type = async (st, sw) => { await o.page.evaluate(([a, b]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes("Modified Sgarbossa")); const q = c.querySelectorAll(".cq"); q[0].querySelectorAll("button")[0].click(); q[1].querySelectorAll("button")[0].click(); const i = c.querySelectorAll("input"); i[0].value = a; i[0].dispatchEvent(new Event("input", { bubbles: true })); i[1].value = b; i[1].dispatchEvent(new Event("input", { bubbles: true })); }, [st, sw]); return cardOf(o.page, "Modified Sgarbossa"); };
  c = await type("0.5", "2"); check("ST 0.5 mm over S 2 mm is NOT positive (ST must be at least 1 mm)", /Negative/.test(c.res), c.res);
  c = await type("3", "10"); check("ST 3 mm over S 10 mm (ratio 0.30) is positive", /POSITIVE/.test(c.res), c.res);
  c = await type("3", "-10"); check("S depth typed as -10 is read as 10 (still positive, ratio 0.30)", /POSITIVE/.test(c.res) && /0\.30/.test(c.text), c.res);
  c = await type("2", "10"); check("ST 2 mm over S 10 mm (ratio 0.20) is negative", /Negative/.test(c.res), c.res);
  await o.ctx.close();
  o = await calc({ fast: F({ bbb: "LBBB", qrs_ms: 150, omi: ["modified Sgarbossa"], L: { V5: lead(1, "u", "+", 10), V1: lead(3, "u", "-", 20), V2: lead(4, "u", "-", 25) } }) }, "60");
  c = await cardOf(o.page, "Modified Sgarbossa");
  check("LBBB with concordant ST elevation in V5: the Sgarbossa card IS pre-filled and positive", c && c.pre > 0 && /POSITIVE/.test(c.res), c && c.res + " pre " + c.pre);
  // B2: HEART "ECG" points.
  c = await cardOf(o.page, "HEART score");
  await o.ctx.close();
  const ecgPts = async (sc, age) => { const o2 = await calc(sc, age); const v = await o2.page.evaluate(() => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes("HEART score")); const q = [...c.querySelectorAll(".cq")].find((x) => /^ECG/.test(x.querySelector(".lbl").textContent)); const b = q && q.querySelector('button[aria-pressed="true"]'); const s = b && b.querySelector("small"); return s ? s.textContent : "none"; }); await o2.ctx.close(); return v; };
  check("HEART: a normal reading (aVR -1 mm, as normal) gives ECG +0", (await ecgPts({ fast: F({ L: { aVR: lead(-1, "i", "-") } }) })) === "+0", "");
  check("HEART: V2/V3 +1 mm in a young man (normal, below his cut-off) gives ECG +0", (await ecgPts({ fast: F({ L: { V2: 1, V3: 1 } }) })) === "+0", "");
  check("HEART: LBBB gives ECG +1", (await ecgPts({ fast: F({ bbb: "LBBB", qrs_ms: 150, L: { V1: lead(3, "u", "-", 20), V5: lead(-1, "i", "+", 10) } }) }, "60")) === "+1", "");
  check("HEART: LVH gives ECG +1", (await ecgPts({ fast: F({ lvh: 1, L: { V5: -1, V6: -1 } }) }, "60")) === "+1", "");
  check("HEART: ST depression of 1 mm in V5 and V6 (no LBBB / LVH) gives ECG +2", (await ecgPts({ fast: F({ L: { V5: -1, V6: -1 } }) }, "60")) === "+2", "");
  check("HEART: a STEMI reading gives ECG +2", (await ecgPts({ fast: F({ L: { II: 2, III: 2, aVF: 2 } }) }, "60")) === "+2", "");
  // B8 / B9: calculators refuse values no patient can have; D3: a pop-up fits a landscape screen.
  o = await calc({ fast: F({}) }, "60");
  const num = (title, vals) => o.page.evaluate(([t, vs]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); const i = c.querySelectorAll("input"); vs.forEach((v, k) => { i[k].value = v; i[k].dispatchEvent(new Event("input", { bubbles: true })); }); return c.querySelector(".cres").innerText; }, [title, vals]);
  let t = await num("QTc", ["0.4", "70"]); check("QTc: QT typed as 0.4 is refused with a hint (not 'QTc 0 ms, within normal limits')", /Check the numbers/.test(t) && !/normal/.test(t), t);
  t = await num("QTc", ["400", "60"]); check("QTc: QT 400 at 60/min still gives 400 ms", /QTc 400 ms/.test(t), t);
  t = await num("Shock index", ["100000", "100"]); check("Shock index: heart rate 100000 is refused", /Check the numbers/.test(t), t);
  t = await num("Shock index", ["100", "100"]); check("Shock index: 100 / 100 = 1.00 is called high, not borderline", /1\.00/.test(t) && /≥ 1\.0/.test(t), t);
  await o.page.evaluate(() => window.goPage("analyze")); await o.page.setViewportSize({ width: 844, height: 390 }); await o.page.click("#ageBtn"); await o.page.waitForTimeout(350);
  const box = await o.page.evaluate(() => { const r = document.getElementById("ageSheet").getBoundingClientRect(); return { top: r.top, h: r.height, vh: innerHeight }; });
  check("landscape phone: the age keypad pop-up stays inside the screen (its top is not cut off)", box.top >= -1 && box.h <= box.vh + 1, box);
  await o.ctx.close();
});

group("upload-and-fonts", async () => {
  // G4: an upload that stops moving is ended with the normal "check your signal" message; there is no fixed 2-minute cut.
  const fs = await import("node:fs"), path = await import("node:path"), hm = await import("./harness.mjs");
  const src = fs.readFileSync(path.join(APP || hm.ROOT, "index.html"), "utf8");
  check("the fixed 2-minute upload cut-off is gone (a slow but moving upload may finish)", !/x\.timeout=120000/.test(src) && /UP_IDLE_MS=45000/.test(src));
  check("the font list cannot hold up the page (loaded as a non-blocking sheet)", /fonts\.googleapis\.com[^>]*media="print" onload="this\.media='all'"/.test(src) && !/<link href="https:\/\/fonts\.googleapis\.com[^>]*rel="stylesheet">\s*<style>/.test(src));
  const o = await h.open({ viewport: { width: 390, height: 844 }, fast: F({}) });
  await o.page.clock.install();
  await o.page.route("**/api/read", async (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || "{}"); } catch {} if (b.upload) return; return route.fallback(); }); // the upload never gets an answer
  await o.page.evaluate(() => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = "60"; S.value = "Male"; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); });
  await o.page.setInputFiles("#fileInput", hm.PHOTO);
  for (let i = 0; i < 20; i++) { await o.page.clock.runFor(500); await o.page.waitForTimeout(60); }
  const t1 = await o.page.evaluate(() => document.getElementById("upTxt").textContent);
  check("10 seconds into a stalled upload it is still shown as uploading", /Uploading|Preparing/.test(t1), t1);
  for (let i = 0; i < 12; i++) { await o.page.clock.runFor(5000); await o.page.waitForTimeout(60); }
  const t2 = await o.page.evaluate(() => ({ t: document.getElementById("upTxt").textContent, n: document.getElementById("upNote").textContent, hidden: document.getElementById("upBar").hidden }));
  check("after about a minute with nothing moving it ends with 'Upload didn't finish · check your signal'", /didn't finish/.test(t2.t) && /signal/.test(t2.n), t2);
  await o.ctx.close();
});

for (const [name, fn] of groups) {
  if (FILTER && (FILTER.startsWith("=") ? name !== FILTER.slice(1) : !name.includes(FILTER))) continue;
  ran++; console.log("\n# " + name);
  try { await fn(); } catch (e) { check(name + ": the test itself ran to the end", false, String(e && e.stack || e)); }
}
await h.close();
if (!ran) { console.log("No test group matches '" + FILTER + "'. Groups: " + groups.map((g) => g[0]).join(", ")); process.exit(2); }
console.log("\nsafety: " + (n - bad) + " of " + n + " checks passed");
process.exit(bad ? 1 : 0);
