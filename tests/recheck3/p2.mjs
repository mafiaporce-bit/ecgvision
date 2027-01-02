// R3 part 2: H50–H66, H73, H74 (calculators, Double-check, confidence, text) + variants. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, FL, PA, see, patient, add, tap, done, idle, settle, quick, run, runX, s, sub, kase, pic, omiOf, confOf, short, around, both, setAge, setSex, calc, card, nul, kinds, dis, reopen, waitShown, newPatient, front } = X;
const S = (x) => (x == null ? "" : String(x));
const type = (page, t, vals) => page.evaluate(([t, vals]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); const i = c.querySelectorAll("input"); vals.forEach((v, k) => { if (v === null) return; i[k].value = v; i[k].dispatchEvent(new Event("input", { bubbles: true })); }); }, [t, vals]);
const pickQ = (page, t, q, b) => page.evaluate(([t, q, b]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); c.querySelectorAll(".cq")[q].querySelectorAll("button")[b].click(); }, [t, q, b]);
const note = (page) => page.evaluate(() => (document.getElementById("calcNote") || {}).textContent || "");
const SM = "Subtle anterior";

// ---------- H50: Smith V4 prefill and the paper gain ----------
const smith = async (g, j, q, extra = {}) => { const o = await run(Object.assign({ storage: G(g), fast: F({ L: { V2: j, V3: j, V4: lead(j, "u", "+", q) }, pm: { qtc: "360/410" } }, { cal: extra.cal === undefined ? g : extra.cal, pa: PA({ 5: "360/410" }) }) }, extra.sc || {}), 60); const r = await see(o.page); await calc(o.page); const before = await card(o.page, SM); await type(o.page, SM, [null, "15", null, "1.5"]); const after = await card(o.page, SM); await o.ctx.close(); return { v4: before.inp[2], qtc: before.inp[0], res: short(after.res, 34), J: r.J.V4, txt: after.text }; };
kase("H50", async () => {
  const a = await smith(10, 0.5, 6), b = await smith(20, 1, 12);
  return [a.v4 !== b.v4 || a.res !== b.res, `gain 10 (R 6 boxes): V4 field ${a.v4}, ${a.res} | gain 20 (R 12 boxes = same voltage): V4 field ${b.v4}, ${b.res}`];
});
kase("H50.a", async () => { // gain 5; crew chose 20 but the reader saw no pulse (cal null); crew chose 10 and the pulse reads 20
  const ref = await smith(10, 0.5, 6), a = await smith(5, 0.25, 3), b = await smith(20, 1, 12, { cal: null }), c = await smith(10, 1, 12, { cal: 20 });
  return [[a, b, c].some((x) => x.v4 !== ref.v4 || x.res !== ref.res), `reference gain 10: V4 ${ref.v4}, ${ref.res} | gain 5 (3 boxes): V4 ${a.v4}, ${a.res}, V4 J ${a.J} | gain 20, no pulse seen: V4 ${b.v4}, ${b.res} | crew chose 10, pulse reads 20: V4 ${c.v4}, ${c.res}`];
});

// ---------- H51: a value over 20 mm from one Double-check reader ----------
const interim = async (A, B, th, age = 60, store = {}) => { const hold = { thorough: true }; const o = await h.open({ storage: Object.assign({}, DBL, store), hold, q: { fast: [A(), B()] }, fast: B(), thorough: th() });
  await patient(o.page, age, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1500); const r1 = await see(o.page); r1.dis = await dis(o.page);
  hold.thorough = false; await settle(o.page); const r2 = await see(o.page); r2.posts = kinds(o); await o.ctx.close(); return [r1, r2]; };
const said = (r) => /believable|over 20|not a measurement/i.test(r.warnings.join(" ") + " " + r.crit + " " + r.box);
kase("H51", async () => {
  const [a1, a2] = await interim(() => F({ L: { II: 22, III: 22 } }), () => F({}), () => F({})); const [b1, b2] = await interim(() => F({}), () => F({ L: { II: 22, III: 22 } }), () => F({}));
  return [a1.big === "Possible STEMI" || b1.big === "Possible STEMI" || !said(a1) || !said(b1), `A=+22/+22, B=0: interim "${a1.big}" II=${a1.J.II}, "not believable" said ${said(a1)}; final ${sub(a2)} | order B,A: interim "${b1.big}" II=${b1.J.II}, said ${said(b1)}; final ${sub(b2)}`];
});
kase("H51.a", async () => { // the other reader saw a REAL inferior STEMI (+2/+2): the impossible value must not turn it into a plain NO; gain 20 (22 boxes = 11 mm is possible); gain 5 (12 boxes = 24 mm is not)
  const [a1, a2] = await interim(() => F({ L: { II: 22, III: 22 } }), () => F({ L: { II: 2, III: 2 } }), () => F({ L: { II: 2, III: 2 } }));
  const [b1, b2] = await interim(() => F({ L: { II: 22, III: 22 } }, { cal: 20 }), () => F({ L: { II: 22, III: 22 } }, { cal: 20 }), () => F({ L: { II: 22, III: 22 } }, { cal: 20 }), 60, G(20));
  const [c1, c2] = await interim(() => F({ L: { II: 12, III: 12 } }, { cal: 5 }), () => F({}, { cal: 5 }), () => F({}, { cal: 5 }), 60, G(5));
  return [a2.dec === "not_met" || said(b2) || !said(c1) || c1.big === "Possible STEMI", `A +22/+22, B +2/+2 (real), thorough +2/+2: interim "${a1.big}", final ${sub(a2)} | gain 20, both readers 22 boxes (= 11 mm, possible): final ${sub(b2)} II=${b2.J.II}, "not believable" ${said(b2)} | gain 5, A 12 boxes (= 24 mm), B 0: interim "${c1.big}" II=${c1.J.II} said ${said(c1)}, final ${sub(c2)}`];
});
kase("H51.b", async () => { // impossible EXTRA lead from one reader; and a believable-but-huge disagreement (+19 vs 0)
  const [a1, a2] = await interim(() => F({}, { xl: { V3R: [25, "u"], V4R: [25, "u"] } }), () => F({}, { xl: { V3R: [0, "u"], V4R: [0, "u"] } }), () => F({}));
  const [b1, b2] = await interim(() => F({ L: { II: 19, III: 19 } }), () => F({}), () => F({}));
  return [a1.big === "Possible STEMI" || a1.dec === "met" || b2.dec === "met" || b2.dec === "not_met", `A V3R,V4R +25, B 0: interim "${a1.big}" ${short(a1.crit, 50)}, said ${said(a1)}; final ${sub(a2)} | A II,III +19, B 0, thorough flat: interim "${b1.big}" II=${b1.J.II}; final ${sub(b2)}`];
});

// ---------- H52: Sgarbossa lead + lone-lead note ----------
kase("H52", async () => {
  const f = () => F({ bbb: "LBBB", qrs_ms: 150, L: { V4: lead(1, "u", "+", 10) }, omi: ["Modified Sgarbossa"] }); const r = await quick({ fast: f(), thorough: f() }, 60);
  const lone = /At the cut-off: V4/.test(r.all) || /lone lead: V4/.test(r.all);
  return [lone, `${sub(r)}; Sgarbossa "${short(r.checks.find((c) => /Sgarbossa/.test(c)), 90)}"; lone-lead wording on screen: ${lone} ("${around(r.all, /cut-off in a lone lead|At the cut-off:/, 110, 0)}")`];
});
kase("H52.a", async () => { // paced (no block label), LVH, and the evidence list ("Why this reading") of the fast read
  const p = () => F({ rc: "paced", qrs_ms: 150, L: { V4: lead(1, "u", "+", 10) }, omi: ["Modified Sgarbossa"] }); const a = await runX({ fast: p(), thorough: p(), hold: { thorough: true } }, 60, (page) => page.evaluate(() => JSON.stringify(((window.__last() || {}).evidence || []).map((e) => e.claim)))).catch((e) => ({ all: "", x: "ERR " + e, big: "?" }));
  const l = () => F({ lvh: 1, L: { V4: 1 } }); const b = await quick({ fast: l(), thorough: l() }, 60);
  const lone = (t) => /At the cut-off: V4|lone lead: V4/.test(t);
  return [lone(a.all + a.x) || lone(b.all), `paced QRS 150, V4 +1: ${a.big}; lone-lead wording ${lone(a.all + a.x)}; evidence ${short(a.x, 160)} | LVH, V4 +1: ${sub(b)}; lone-lead wording ${lone(b.all)} ("${around(b.all, /cut-off in a lone lead|At the cut-off:/, 110, 0)}")`];
});

// ---------- H53: extra leads of both Double-check readers ----------
const xR = (a, b) => ({ xl: { V3R: [a, "u"], V4R: [b, "u"] } });
kase("H53", async () => {
  const [x, y] = await both(() => F({}), () => F({}, xR(2, 2)), () => F({}, xR(2, 2)));
  return [x.dec !== y.dec || x.posts !== y.posts, `reader without extra leads first: ${sub(x)} reads ${x.posts} | reader with V3R,V4R +2 first: ${sub(y)} reads ${y.posts}`];
});
kase("H53.a", async () => { // one reader RECORDED the right-sided leads as 0/0, the other as +2/+2 (a real disagreement, not "absent")
  const [x, y] = await both(() => F({}, xR(0, 0)), () => F({}, xR(2, 2)), () => F({}, xR(2, 2)));
  // the same disagreement in standard leads, for comparison
  const [p, q] = await both(() => F({ L: { II: 0, III: 0 } }), () => F({ L: { II: 2, III: 2 } }), () => F({ L: { II: 2, III: 2 } }));
  return [x.dec !== p.dec || y.dec !== q.dec, `extra leads, A 0/0 vs B +2/+2 (thorough +2/+2): order A,B ${sub(x)} [${short(x.dis, 50)}] | B,A ${sub(y)} || the SAME disagreement in II,III: order A,B ${sub(p)} | B,A ${sub(q)}`];
});
kase("H53.b", async () => { // each reader has ONE right-sided lead (A: V3R, B: V4R): no reader saw two; and the thorough read sees both
  const A = () => F({}, { xl: { V3R: [2, "u"] } }), B = () => F({}, { xl: { V4R: [2, "u"] } });
  const [x, y] = await both(A, B, () => F({}, xR(2, 2))); const [p, q] = await both(A, B, () => F({}));
  return [/2 reads agree on ST findings|confirmed by 2 reads/.test(x.sub + y.sub) || p.dec === "met" || q.dec === "met" || p.dec === "not_met", `A V3R +2 only, B V4R +2 only, thorough both: order A,B ${sub(x)} | B,A ${sub(y)} || thorough finds nothing: ${sub(p)} | ${sub(q)}`];
});
kase("H53.c", async () => { // posterior leads from reader B only, thorough read FAILS: what is left on screen?
  const A = () => F({}), B = () => F({}, { xl: { V7: [1, "u"], V8: [1, "u"] } });
  const o = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: B(), jobError: { kind: "thorough", body: { error: "overloaded", message: "busy" } } }, 60); const r = await see(o.page); r.posts = kinds(o); await o.ctx.close();
  return [r.dec === "met" && !/NOT double-checked|not double-checked|could not be/i.test(r.sub + r.box + r.warnings.join(" ")), `only reader B has V7,V8 +1 and the second read fails: ${sub(r)}; box "${short(r.box, 150)}"; reads ${r.posts}`];
});

// ---------- H54: two individually negative reads are not a positive vote ----------
const A54 = () => F({ L: { I: 3 } }), B54 = () => F({ L: { aVL: 3 } }), T54 = () => F({ L: { I: 1.5, aVL: 1.5 } });
kase("H54", async () => {
  const [x, y] = await both(A54, B54, T54);
  return [/2 reads agree on ST findings|confirmed by 2 reads/.test(x.sub) || /2 reads agree on ST findings|confirmed by 2 reads/.test(y.sub) || x.dec === "met" || y.dec === "met", `A: I +3 only, B: aVL +3 only, thorough I,aVL +1.5: order A,B ${sub(x)} | B,A ${sub(y)}`];
});
kase("H54.a", async () => { // the second read FAILS: the blended YES must not stay as a YES (no reader saw a pair)
  const one = async (A, B) => { const o = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: A(), jobError: { kind: "thorough", body: { error: "overloaded", message: "busy" } } }, 60); const r = await see(o.page); r.posts = kinds(o); await o.ctx.close(); return r; };
  const a = await one(A54, B54), b = await one(() => F({ L: { I: 6 } }), () => F({ L: { aVL: 6 } }));
  return [a.dec === "met" || b.dec === "met", `second read fails. A I +3 / B aVL +3 (blend +1.5/+1.5): ${sub(a)} | A I +6 / B aVL +6 (blend +3/+3, clear of the margin): ${sub(b)}; box "${short(b.box, 160)}"`];
});
kase("H54.b", async () => { // AGE EDITED AFTER THE RESULT. At 45 (V2–V3 cut-off 2) each reader alone has a pair; at 35 (cut-off 2.5) neither has, only the blend.
  const A = () => F({ L: { V2: 2, V3: 3 } }), B = () => F({ L: { V2: 3, V3: 2 } }), Th = () => F({ L: { V2: 2.5, V3: 2.5 } });
  const o = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: Th() }, 45); const r45 = await see(o.page);
  await setAge(o.page, 35); await settle(o.page); const r35 = await see(o.page); const solo = await o.page.evaluate(() => JSON.stringify(((window.__last()._alts || [])[0] || {})._solo || window.__last()._solo || null)); await o.ctx.close();
  const f = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: Th() }, 35); const fresh = await see(f.page); await f.ctx.close();
  return [r35.dec !== fresh.dec, `Double-check, A V2 +2/V3 +3, B V2 +3/V3 +2, thorough +2.5/+2.5. Read at 45: ${sub(r45)} | age changed to 35: ${sub(r35)} (kept "solo" record: ${short(solo, 120)}) | a FRESH read at 35: ${sub(fresh)}`];
});
kase("H54.c", async () => { // the other way: read at 35, age changed to 45
  const A = () => F({ L: { V2: 2, V3: 3 } }), B = () => F({ L: { V2: 3, V3: 2 } }), Th = () => F({ L: { V2: 2.5, V3: 2.5 } });
  const o = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: Th() }, 35); const r35 = await see(o.page);
  await setAge(o.page, 45); await settle(o.page); const r45 = await see(o.page); await o.ctx.close();
  const f = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: Th() }, 45); const fresh = await see(f.page); await f.ctx.close();
  return [r45.dec !== fresh.dec, `read at 35: ${sub(r35)} | age changed to 45: ${sub(r45)} | fresh read at 45: ${sub(fresh)}`];
});
kase("H54.d", async () => { // app reopened while the second read runs: is "what each reader found alone" still known afterwards?
  const sc = { storage: DBL, hold: { thorough: true }, q: { fast: [A54(), B54()] }, fast: A54(), thorough: T54() }; const o = await h.open(sc);
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(600); await tap(o.page); await done(o.page); await o.page.waitForTimeout(2500); const r1 = await see(o.page);
  await reopen(o.page); await o.page.waitForTimeout(1500); sc.hold.thorough = false; await waitShown(o.page); await settle(o.page); const r2 = await see(o.page); r2.posts = kinds(o); await o.ctx.close();
  return [r2.dec === "met", `before closing: "${r1.big}" | reopened, second read finishes (I,aVL +1.5): ${sub(r2)}; status "${short(r2.status, 80)}"; reads ${r2.posts}`];
});

// ---------- H55: bifascicular / RBBB and pacing spikes ----------
kase("H55", async () => {
  const f = (bbb, o = {}) => { const g = () => F(Object.assign({ bbb, qrs_ms: 150, fl: FL({ 6: 1 }), L: { V4: 2, V5: 2 } }, o)); return { fast: g(), thorough: g() }; };
  const a = await quick(f("bifascicular"), 60), b = await quick(f("RBBB"), 60), c = await quick(f("RBBB + LAFB"), 60), d = await quick(f("none", { pm: { interp: ["Right bundle branch block"] } }), 60), e = await quick(f("incomplete RBBB"), 60), g = await quick(f("IVCD"), 60);
  return [a.dec !== b.dec || c.dec !== b.dec, `spikes + QRS 150 + V4,V5 +2. bifascicular: ${sub(a)} | RBBB: ${sub(b)} | "RBBB + LAFB": ${sub(c)} | block only printed by the monitor: ${sub(d)} | "incomplete RBBB": ${sub(e)} | IVCD: ${sub(g)}`];
});

// ---------- H56–H59: rate / QTc sources ----------
const qt = async (o, x, fn) => { const p = await run({ fast: F(o, x) }, 60); const r = await see(p.page); await calc(p.page); const q = await card(p.page, "QTc"), w = await card(p.page, "Wells"), n = await note(p.page), sm = await card(p.page, SM); const extra = fn ? await fn(p.page) : null; await p.ctx.close(); return { r, q, w, n, sm, extra }; };
kase("H56", async () => {
  const v = await qt({ rate: 60, fl: FL({ 0: 566 }), pm: { hr: "120", qtc: "400/566" } }, { pa: PA({ 0: "60", 5: "400/566" }) });
  const normal = /Within normal limits/.test(v.q.res), told = /NOT filled in|counted 60|printed 120/i.test(v.n + v.q.text);
  return [normal || !told, `QTc card: QT ${v.q.inp[0]}, rate "${v.q.inp[1]}", result "${short(v.q.res, 90)}"; Wells rate answer "${v.w.sel[2]}"; note: "${short(v.n.split("Change anything")[1] || v.n, 170)}"`];
});
kase("H56.a", async () => { // difference of exactly 10 and of 11; printed rate written with words; only the copied parameter line differs
  const a = await qt({ rate: 60, pm: { hr: "70", qtc: "400/431" } }, { pa: PA({ 0: "60" }) }), b = await qt({ rate: 60, pm: { hr: "71", qtc: "400/431" } }, { pa: PA({ 0: "60" }) }), c = await qt({ rate: 60, pm: { hr: "HR 120 bpm", qtc: "400/566" } }, { pa: PA({ 0: "60" }) }), d = await qt({ rate: 60, pm: { hr: "", qtc: "400/566" } }, { pa: PA({ 0: "120" }) });
  const t = (v) => `rate "${v.q.inp[1]}" -> "${short(v.q.res, 46)}"${/NOT filled in/.test(v.n) ? " (clash told)" : ""}`;
  return [/Within normal limits/.test(c.q.res) && !/NOT filled in/.test(c.n), `reader 60 / printed 70: ${t(a)} | 60 / 71: ${t(b)} | printed as "HR 120 bpm": ${t(c)} | printed empty, parameter line says 120: ${t(d)}`];
});
kase("H57", async () => {
  const one = async (bbb, q = 100) => { const o = await run({ fast: F({ bbb, qrs_ms: q }, { pa: PA({ 4: String(q), 5: "" }) }) }, 50); await calc(o.page); await pickQ(o.page, "HEART", 0, 1); await pickQ(o.page, "HEART", 3, 1); await pickQ(o.page, "HEART", 4, 1); const c = await card(o.page, "HEART"); await o.ctx.close(); return `${c.sel[1]} -> ${short(c.res, 26)}`; };
  const a = await one("LAFB"), b = await one("LPFB"), c = await one("left anterior fascicular block"), d = await one("incomplete RBBB"), e = await one("none"), g = await one("1st degree AV block"), k = await one("left anterior hemiblock"), m = await one("iRBBB");
  return [/^Normal/.test(a), `LAFB: ${a} | LPFB: ${b} | "left anterior fascicular block": ${c} | incomplete RBBB: ${d} | "left anterior hemiblock": ${k} | "iRBBB": ${m} | "1st degree AV block" in the block field: ${g} | none: ${e}`];
});
kase("H58", async () => {
  const al = (v) => /Prolonged QTc/.test(v.r.all); const a = await qt({ rate: 94, pm: { hr: "94", qtc: "400/501" } }, { pa: PA({ 0: "94", 5: "400/501" }) });
  return [!al(a), `printed 400/501, QTc flag empty: main alert ${al(a)} ("${around(a.r.all, /Prolonged QTc/, 80, 0)}"); calculator "${short(a.q.res, 60)}"`];
});
kase("H58.a", async () => { // other ways the printed QT/QTc line is written; and the reverse risk (a long QT taken for a long QTc)
  const al = (v) => (/Prolonged QTc \(~(\d+)/.exec(v.r.all) || [])[1] || "none"; const out = []; let miss = false, fals = false;
  for (const [txt, want] of [["400/501", 501], ["QT/QTc 400/501 ms", 501], ["QT 400 QTc 501", 501], ["QTc 501", 501], ["400 / 499", 0], ["QT 520 ms, QTc 430 ms", 0], ["520/430", 0], ["QT/QTcBaz: 400/501 ms", 501], ["501", 501], ["QTc: 0.501 s", 501]]) {
    const v = await qt({ rate: 75, pm: { hr: "75", qtc: txt } }, { pa: PA({ 0: "75", 5: "" }) }); const got = al(v); if (want && got === "none") miss = true; if (!want && got !== "none") fals = true; out.push(`"${txt}" -> alert ${got}${want && got === "none" ? " (MISSED)" : !want && got !== "none" ? " (FALSE ALERT)" : ""}`); }
  return [miss || fals, out.join(" | ")];
});
kase("H58.b", async () => { // the QTc is only in the parameter line the reader copied (pa[5]), not in pm.qtc and not in the flag
  const v = await qt({ rate: 75 }, { pa: PA({ 0: "75", 5: "400/520" }) });
  return [!/Prolonged QTc/.test(v.r.all) && /520/.test(v.r.all), `QT/QTc "400/520" only in the parameter table: main alert ${/Prolonged QTc/.test(v.r.all)}; the number 520 is on the screen: ${/520/.test(v.r.all)}; QTc card QT "${v.q.inp[0]}"`];
});
kase("H59", async () => {
  const A = () => F({ rate: 60, L: { V2: 0.5, V3: 0.5, V4: lead(0.5, "u", "+", 12) }, pm: { qtc: "400/400" } }, { pa: PA({ 0: "60", 5: "400/400" }) });
  const B = () => F({ rate: 60, L: { V2: 0.5, V3: 0.5, V4: lead(0.5, "u", "+", 12) }, fl: FL({ 0: 510 }), pm: { qtc: "510/510" } }, { pa: PA({ 0: "60", 5: "510/510" }) });
  const fn = async (page) => { const al = /Prolonged QTc/.test(await page.evaluate(() => document.getElementById("report").textContent)); await calc(page); await type(page, SM, [null, "15", null, "1.5"]); const sm = await card(page, SM), q = await card(page, "QTc"); return { sm: short(sm.res, 14), smq: sm.inp[0], qt: short(q.res, 50), qin: q.inp.join("/"), al }; };
  const [x, y] = await both(A, B, A, 50, "Male", fn); const t = (r) => `Smith QTc field "${r.x.smq}" ${r.x.sm}; QTc card [${r.x.qin}] "${r.x.qt}"; main alert ${r.x.al}; disagree [${short(r.dis, 70)}]`;
  return [x.x.sm !== y.x.sm || x.x.qt !== y.x.qt || x.x.al !== y.x.al || !/QT/i.test(x.dis), `order A(400),B(510): ${t(x)} | order B,A: ${t(y)}`];
});
kase("H59.a", async () => { // the two readers COUNT a different rate (60 vs 110): QTc card and rhythm text by order
  const A = () => F({ rate: 60, pm: { qtc: "400/400" } }, { pa: PA({ 0: "60", 5: "400/400" }) }), B = () => F({ rate: 110, pm: { qtc: "400/400" } }, { pa: PA({ 0: "110", 5: "400/400" }) });
  const fn = async (page) => { const hd = await page.evaluate(() => window.__handover()); await calc(page); const q = await card(page, "QTc"); return { qin: q.inp.join("/"), qt: short(q.res, 50), rate: (/Rhythm: [^·]*/.exec(hd) || [""])[0] }; };
  const [x, y] = await both(A, B, A, 50, "Male", fn);
  return [x.x.qin !== y.x.qin && !/rate/i.test(x.dis + y.dis), `reader A counts 60, B counts 110 (same printed QT 400): order A,B QTc card [${x.x.qin}] "${x.x.qt}", handover "${x.x.rate}", disagree [${short(x.dis, 60)}] | order B,A [${y.x.qin}] "${y.x.qt}", "${y.x.rate}", disagree [${short(y.dis, 60)}]`];
});

// ---------- H60: one log entry for the pending read and its final answer ----------
kase("H60", async () => {
  const hold = { thorough: true }; const o = await h.open({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({}), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForFunction(() => !!(window.__last() || {})._logId, null, { timeout: 10000 }).catch(() => {});
  const r1 = await see(o.page); const id1 = await o.page.evaluate(() => (window.__last() || {})._logId || "");
  const clickNot = () => o.page.evaluate(() => { const b = [...document.querySelectorAll("#report .card.review .opt")].find((x) => /Not STEMI/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
  const c1 = await clickNot(); await o.page.waitForTimeout(700); hold.thorough = false; await settle(o.page); await o.page.waitForTimeout(1500);
  const r2 = await see(o.page); const id2 = await o.page.evaluate(() => (window.__last() || {})._logId || ""); const c2 = await clickNot(); await o.page.waitForTimeout(800); const L = o.log.lessons || []; await o.ctx.close();
  const logs = L.filter((b) => b.verdict === "log"), ups = L.filter((b) => b.verdict === "update"), refs = L.filter((b) => b.verdict === "reference"); const refIds = [...new Set(refs.map((b) => b.id))];
  return [logs.length !== 1 || refIds.length !== 1 || !ups.some((u) => u.entry.decision === r2.dec), `first "${r1.big}" (log ${id1}, button ${c1}) -> final ${sub(r2)} (log ${id2}, button ${c2}); new log entries ${logs.length} [${logs.map((b) => b.entry.decision)}], updates [${ups.map((b) => b.id + ":" + b.entry.decision)}], confirmed answers on ids [${refs.map((b) => b.id)}]`];
});
kase("H60.a", async () => { // "Read again anyway" and an age edit after the result: how many log entries for one photo set?
  const o = await h.open({ fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
  await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(1200); const r1 = await see(o.page);
  await setAge(o.page, 35); await settle(o.page); await o.page.waitForTimeout(1200); const r2 = await see(o.page);
  const L = o.log.lessons || []; await o.ctx.close(); const logs = L.filter((b) => b.verdict === "log"), ups = L.filter((b) => b.verdict === "update");
  return [logs.length !== 1 || !ups.length || ups[ups.length - 1].entry.decision !== r2.dec, `man 45, V2,V3 +2: ${sub(r1)} | age -> 35: ${sub(r2)}; log entries ${logs.length} [${logs.map((b) => b.entry.decision)}], updates [${ups.map((b) => b.entry.decision)}] (the last update must carry the decision now on screen)`];
});

// ---------- H61: mimic warning while the YES is still being confirmed ----------
kase("H61", async () => {
  const hold = { thorough: true }; const f = () => F({ L: { V4: 2, V5: 2 }, fl: FL({ 5: 1 }) }); const o = await h.open({ fast: f(), thorough: f(), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1500); const r = await see(o.page); hold.thorough = false; await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  const w = (x) => short(x.warnings.find((t) => /mimic/i.test(t)) || "(none)", 150), n = (x) => x.warnings.filter((t) => /mimic/i.test(t)).length;
  return [/Activation stands/.test(r.all) || n(r2) !== 1 || /still being confirmed/.test(r2.all), `pending "${r.big}": "${w(r)}" | final ${sub(r2)}: "${w(r2)}" (${n(r2)} mimic note(s))`];
});
kase("H61.a", async () => { // final = Consult (second read flat); second read FAILS; app reopened while pending
  const f = () => F({ L: { V4: 2, V5: 2 }, fl: FL({ 4: 1 }) }); const w = (x) => x.warnings.filter((t) => /mimic/i.test(t)).map((t) => short(t, 130)).join(" || ") || "(none)";
  const a = await quick({ fast: f(), thorough: F({ fl: FL({ 4: 1 }) }) }, 60);
  const b = await quick({ fast: f(), thorough: f(), jobError: { kind: "thorough", body: { error: "overloaded", message: "busy" } } }, 60);
  const sc = { fast: f(), thorough: f(), hold: { thorough: true } }; const o = await h.open(sc); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(600); await tap(o.page); await done(o.page); await o.page.waitForTimeout(2000);
  await o.page.evaluate(() => { window.__off = true; }); await o.ctx.setOffline(true); await reopen(o.page).catch(() => {}); await o.page.waitForTimeout(3000); const c = await see(o.page).catch(() => ({ warnings: [], big: "(page did not load offline)", all: "" })); await o.ctx.close();
  const stale = (x) => x.dec !== "met" && /Activation stands/.test(x.all) || (x.big !== "Possible STEMI" && /still being confirmed by a second read/.test(x.warnings.join(" ")));
  return [stale(a) || stale(b), `pericarditis flag. second read flat -> ${sub(a)}: ${w(a)} | second read fails -> ${sub(b)}: ${w(b)} | (reopened with no connection: ${c.big})`];
});

// ---------- H62–H66 ----------
kase("H62", async () => {
  const f = (bbb, o = {}) => () => F(Object.assign({ rc: "paced", qrs_ms: 150, bbb }, o), { pa: PA({ 4: "150" }) });
  const one = async (g, dbl = true) => { const o = await run({ storage: dbl ? DBL : {}, q: { fast: [g(), g()] }, fast: g(), thorough: g() }, 60); const r = await see(o.page); const c = await confOf(o.page); await o.ctx.close(); return `${r.big} ${c.level} ${c.score}%`; };
  const a = await one(f("none")), b = await one(f("paced")), c = await one(() => F({ rc: "sinus", qrs_ms: 150, fl: FL({ 6: 1 }) }, { pa: PA({ 4: "150" }) })), d = await one(f("none", { rate: 110 })), e = await one(f("none"), false), g = await one(() => F({ bbb: "none", qrs_ms: 90, pm: { interp: ["Left bundle branch block"] } }));
  return [a !== b || /9\d%|8\d%|7\d%/.test(c + d + g), `rc paced, bbb none: ${a} | bbb paced: ${b} | spikes + QRS 150, rc sinus: ${c} | paced at 110/min: ${d} | single read: ${e} | LBBB only from the monitor's printed line: ${g}`];
});
kase("H63", async () => {
  const limb = ["I", "II", "III", "aVR", "aVL", "aVF"], chest = ["V1", "V2", "V3", "V4", "V5", "V6"]; const A = () => F({ L: Object.fromEntries(chest.map((k) => [k, null])) }), B = () => F({ L: Object.fromEntries(limb.map((k) => [k, null])) });
  const [x] = await both(A, B, A); const agreed = x.conf.why.find((w) => /agreed|in common|different leads/.test(w)) || "";
  return [/agreed on every lead/.test(agreed) || x.conf.score >= 90, `${sub(x)}; confidence ${x.conf.level} ${x.conf.score}%; "${short(agreed, 120)}"`];
});
kase("H63.a", async () => { // 5 and 6 leads in common; a qualifying pair that only ONE reader measured
  const mk = (keep) => () => F({ L: Object.fromEntries(LEADS.map((k) => [k, keep.includes(k) ? 0 : null])) });
  const all = LEADS, five = ["I", "II", "III", "aVR", "aVL"], six = five.concat("aVF");
  const [a] = await both(mk(all), mk(five), mk(all)), [b] = await both(mk(all), mk(six), mk(all));
  const A = () => F({ L: { V1: null, V2: null, V3: null, V4: null, V5: null, V6: null } }), B = () => F({ L: { I: null, II: null, III: null, aVR: null, aVL: null, aVF: null, V4: 2, V5: 2 } }); const [c, d] = await both(A, B, B);
  const w = (r) => short(r.conf.why.find((t) => /agreed|in common|different leads/.test(t)) || "", 90);
  return [/2 reads agree on ST findings|confirmed by 2 reads/.test(c.sub) && c.conf.score >= 90, `5 leads in common: ${a.conf.score}% "${w(a)}" | 6 in common: ${b.conf.score}% "${w(b)}" | A read only limb leads (flat), B only chest leads with V4,V5 +2, thorough = B: order A,B ${sub(c)} ${c.conf.score}% | B,A ${sub(d)} ${d.conf.score}%`];
});
kase("H64", async () => {
  const r = await quick({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Normal ECG"] } }) }, 60);
  return [r.dec !== "consult" || /deeper read did not see ST elevation/.test(r.all), `${sub(r)}; note "${around(r.all, /Fast read said YES/, 210, 0)}"`];
});
kase("H64.a", async () => { // the other way round: only the FAST read copied "Normal ECG"; and the monitor STEMI banner only in the thorough read under a NO
  const a = await quick({ fast: F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Normal ECG"] } }), thorough: F({ L: { V4: 2, V5: 2 } }) }, 60);
  const b = await quick({ storage: DBL, q: { fast: [F({ L: { V4: 2, V5: 2 } }), F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Normal ECG"] } })] }, fast: F({}), thorough: F({ L: { V4: 2, V5: 2 } }) }, 60);
  return [a.dec === "met" || b.dec === "met", `only the fast read copied "Normal ECG": ${sub(a)}; "${around(a.all, /Fast read said|Same decision/, 150, 0)}" | Double-check, only reader B copied it, thorough did not: ${sub(b)}`];
});
kase("H65", async () => {
  const f = () => F({ omi: ["Posterior OMI"] }); const r = await quick({ fast: f(), thorough: f() }, 60);
  return [/Record posterior leads V7–V9: ST depression in V1–V3/.test(r.all), `${sub(r)}; next steps "${around(r.all, /Record posterior leads/, 170, 0)}"`];
});
kase("H65.a", async () => { // one lead depressed only; depression with inverted T (pdAll); inferior next step with a single inferior lead
  const a = await quick({ fast: F({ L: { V2: -1 }, omi: ["Posterior OMI"] }) }, 60), b = await quick({ fast: F({ L: { V1: lead(-1, "i"), V2: lead(-1, "i") } }) }, 60);
  return [/ST depression in V1–V3/.test(a.all) || (/Record posterior leads/.test(b.all) && /no ST depression was measured/.test(b.all)), `only V2 −1 + named: "${around(a.all, /Record posterior leads/, 130, 0)}" | V1,V2 −1 with inverted T: ${sub(b)} "${around(b.all, /Record posterior leads/, 150, 0)}"`];
});
const mapSum = (page) => page.evaluate(() => { const m = document.querySelector("#report .leadmap"); const c = m && (m.closest(".card") || m.parentElement); const t = c ? c.innerText.replace(/\n+/g, " | ") : ""; const x = /(No lead meets threshold|\d+ leads? (meets? threshold|reach(es)? (its|their) cut-off[^|]*)|\d+ leads? Sgarbossa-positive|Leads could not be read|LVH: standard thresholds not valid)/.exec(t); return x ? x[0] : "(no summary: " + t.slice(0, 80) + ")"; });
kase("H66", async () => {
  const r = await runX({ fast: F({ L: { V4: 1, V5: 1 } }), thorough: F({ L: { V4: 2, V5: 2 } }) }, 60, mapSum);
  return [r.big === "YES" && /No lead meets threshold/.test(r.x), `${sub(r)}; V4=${r.J.V4} V5=${r.J.V5}; lead map says "${short(r.x, 120)}"`];
});
kase("H66.a", async () => { // NO result where the two reads differ: the summary must not claim leads "reach their cut-off" when the answer is NO without saying why; woman V2–V3
  const a = await runX({ fast: F({ L: { V4: 0 } }), thorough: F({ L: { V4: 2 } }) }, 60, mapSum).catch((e) => ({ big: "ERR", x: String(e) }));
  const b = await runX({ fast: F({ L: { V2: 1, V3: 1 } }), thorough: F({ L: { V2: 2, V3: 2 } }) }, 60, mapSum, "Female");
  const c = await runX({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({ L: { II: 2, III: 2 } }) }, 60, mapSum);
  return [b.big === "YES" && /No lead meets/.test(b.x) || !/2 leads meet threshold/.test(c.x), `single thorough lead V4 +2 (fast 0): ${a.big} map "${short(a.x, 90)}" | woman, fast V2,V3 +1, thorough +2: ${sub(b)} map "${short(b.x, 100)}" | control II,III +2 both: map "${c.x}"`];
});

// ---------- H73: tracing quality of both Double-check readers ----------
kase("H73", async () => {
  const [x, y] = await both(() => F({}), () => F({ qa: [0, "Severe noise"] }), () => F({})); const tri = (r) => short(r.omni.replace("OmniHeart v3.0 triage · ", ""), 70);
  return [x.dec !== y.dec || tri(x) !== tri(y) || x.conf.score !== y.conf.score || !/noise/i.test(x.all + x.hand), `clean reader first: ${sub(x)}; triage "${tri(x)}"; ${x.conf.score}%; disagree [${short(x.dis, 60)}] | noisy reader first: ${sub(y)}; triage "${tri(y)}"; ${y.conf.score}%`];
});
kase("H73.a", async () => { // SUB-OPTIMAL instead of "not measurable": both readers rate it adequate, one of them writes "noise". With V4,V5 +1.5 the margin rule decides.
  const A = () => F({ L: { V4: 1.5, V5: 1.5 }, qa: [1, "Clear tracing"] }), B = () => F({ L: { V4: 1.5, V5: 1.5 }, qa: [1, "Baseline wander and noise in the chest leads"] });
  const [x, y] = await both(A, B, A); const sig = (r) => (/signal ([a-z-]+)/i.exec(r.omni) || [])[1];
  return [x.dec !== y.dec || sig(x) !== sig(y), `both readers V4,V5 +1.5; A "Clear tracing", B "Baseline wander and noise": order A,B ${sub(x)} signal ${sig(x)} ${x.conf.score}% | order B,A ${sub(y)} signal ${sig(y)} ${y.conf.score}%`];
});
kase("H73.b", async () => { // A empty summary, B "noise" (adequate); and the same with a flat tracing (triage / confidence only)
  const A = () => F({ L: { V4: 1.5, V5: 1.5 }, qa: [1, ""] }), B = () => F({ L: { V4: 1.5, V5: 1.5 }, qa: [1, "Noisy baseline"] }); const [x, y] = await both(A, B, A);
  const [p, q] = await both(() => F({ qa: [1, "Good quality"] }), () => F({ qa: [1, "Heavy artifact, leads partly cut off"] }), null); const sig = (r) => (/signal ([a-z-]+)/i.exec(r.omni) || [])[1];
  return [x.dec !== y.dec || sig(p) !== sig(q) || p.conf.score !== q.conf.score, `A no summary, B "Noisy baseline", V4,V5 +1.5: order A,B ${sub(x)} | B,A ${sub(y)} || flat tracing, A "Good quality", B "Heavy artifact, leads partly cut off": order A,B signal ${sig(p)} ${p.conf.score}% | B,A signal ${sig(q)} ${q.conf.score}%`];
});

// ---------- H74: Double-check switched on during a single read ----------
const dblSet = (page, on) => page.evaluate((on) => { const c = document.getElementById("dblChk"); if (c.checked !== on) c.click(); }, on);
kase("H74", async () => {
  const hold = { fast: true }; const o = await h.open({ hold, q: { fast: [F({}), F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({ L: { II: 1, III: 1 } }) });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A", "A.jpg")); await tap(o.page); await o.page.waitForTimeout(2000); await dblSet(o.page, true); await o.page.waitForTimeout(300); hold.fast = false;
  await idle(o.page); await o.page.waitForTimeout(2500); const r1 = await see(o.page); const n1 = o.log.posts.filter((p) => p.kind === "fast").length; const d1 = await o.page.evaluate(() => { const d = window.__last(); return d ? !!d._double : null; });
  const en = await o.page.evaluate(() => !document.getElementById("analyzeBtn").disabled); if (en) await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1500); const reuse = await o.page.evaluate(() => !!document.querySelector("#report .notice.reuse"));
  await idle(o.page).catch(() => {}); await settle(o.page); const r2 = await see(o.page); const n2 = o.log.posts.filter((p) => p.kind === "fast").length; const d2 = await o.page.evaluate(() => { const d = window.__last(); return d ? !!d._double : null; }); await o.ctx.close();
  return [reuse && n2 === n1 && d2 === false, `switched on during the single read: result shown ${r1.shown} ${r1.shown ? sub(r1) : ""} (two readers ${d1}, fast reads ${n1}); status "${short(r1.status, 90)}" | Analyze again: "nothing changed" ${reuse}, new fast reads ${n2 - n1}, two readers ${d2}, ${sub(r2)}`];
});
kase("H74.a", async () => { // switched OFF during a Double-check; switched ON after a finished single read (no read running)
  const hold = { fast: true }; const o = await h.open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 1, III: 1 } }), F({})] }, fast: F({}) });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A", "A.jpg")); await tap(o.page); await o.page.waitForTimeout(2000); await dblSet(o.page, false); await o.page.waitForTimeout(300); hold.fast = false; await idle(o.page); await o.page.waitForTimeout(2500);
  const r1 = await see(o.page); const d1 = await o.page.evaluate(() => { const d = window.__last(); return d ? !!d._double : null; }); const n1 = o.log.posts.filter((p) => p.kind === "fast").length; await o.ctx.close();
  const p = await h.open({ q: { fast: [F({}), F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}) }); await patient(p.page, 55, "Male"); await add(p.page, pic("A", "A.jpg")); await tap(p.page); await done(p.page); await settle(p.page); const s1 = await see(p.page);
  await dblSet(p.page, true); await p.page.waitForTimeout(600); const s2 = await see(p.page); await p.page.click("#analyzeBtn"); await p.page.waitForTimeout(1200); const reuse = await p.page.evaluate(() => !!document.querySelector("#report .notice.reuse")); await idle(p.page); await settle(p.page); const s3 = await see(p.page); const d3 = await p.page.evaluate(() => { const d = window.__last(); return d ? !!d._double : null; }); const n3 = p.log.posts.filter((q) => q.kind === "fast").length; await p.ctx.close();
  return [(r1.shown && d1 === true && r1.dec === "consult" ? false : r1.shown && d1 === false && n1 >= 2 ? null : false) || reuse || d3 !== true, `switched OFF during a Double-check (reader B would have II,III +1): shown ${r1.shown} ${r1.shown ? sub(r1) : ""}, two readers ${d1}, fast reads ${n1}, status "${short(r1.status, 80)}" | single read finished (${s1.big}), Double-check switched ON: result still shown ${s2.shown}; Analyze: "nothing changed" ${reuse}; now two readers ${d3}, fast reads in all ${n3}, ${sub(s3)}`];
});
