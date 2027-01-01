// R3 part 1: H33–H49 (reading logic and the text next to the answer) + variants. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, FL, PA, see, patient, add, tap, done, settle, quick, run, runX, s, sub, kase, pic, omiOf, confOf, short, around, both, setAge, setSex, calc, card, nul, kinds, dis } = X;
const tb = (o) => ({ stj: o, found: true, read: Object.keys(o).length, agree: Object.keys(o).length, a: o, b: o, same: false, errs: [] });

// ---------- H33: monitor "Normal ECG" + a verified pair + extra photo-only leads ----------
const h33 = (L, stj, interp = ["Normal ECG"], fl) => { const f = () => F({ L, fl, pm: { interp, stj } }); return { fast: f(), thorough: f(), stjLoc: LOC, stjRead: tb(stj) }; };
kase("H33", async () => {
  const a = await quick(h33({ V4: 1, V5: 1 }, { V4: 1, V5: 1 }), 60), b = await quick(h33({ V4: 1, V5: 1, II: 2, III: 2 }, { V4: 1, V5: 1 }), 60);
  const w = b.warnings.find((x) => /Normal ECG/.test(x)) || "";
  return [!(a.dec === "met" && b.dec === "met"), `verified V4,V5 +1 + "Normal ECG": ${sub(a)} | + II,III +2 photo only: ${sub(b)}; warning: "${short(w, 140)}"`];
});
kase("H33.a", async () => { // only ONE lead of the pair is verified -> must not be YES against "Normal ECG"
  const r = await quick(h33({ V4: 1, V5: 1, II: 2, III: 2 }, { V4: 1 }), 60);
  return [r.dec === "met", `only V4 verified (+1), V5 photo +1, II,III photo +2, monitor "Normal ECG": ${sub(r)} (verified ${r.ver})`];
});
kase("H33.b", async () => { // verified leads meet but are not neighbours (V4 and V6); V5 photo only
  const r = await quick(h33({ V4: 1, V5: 1, V6: 1 }, { V4: 1, V6: 1 }), 60);
  return [r.dec === "met", `V4 and V6 verified +1 (not neighbours), V5 photo +1, "Normal ECG": ${sub(r)}`];
});
kase("H33.c", async () => { // verified value just under the cut-off in one lead of the pair (0.98): the pair does not qualify
  const r = await quick(h33({ V4: 1, V5: 1, II: 2, III: 2 }, { V4: 1, V5: 0.98 }), 60);
  return [r.dec === "met", `verified V4 1.00, V5 0.98 (under 1), photo II,III +2, "Normal ECG": ${sub(r)}; V5=${r.J.V5}`];
});
kase("H33.d", async () => { // woman, V2–V3 verified exactly at 1.5; photo-only inferior pair
  const r = await quick(h33({ V2: 1.5, V3: 1.5, II: 2, III: 2 }, { V2: 1.5, V3: 1.5 }), 60, "Female");
  const m = await quick(h33({ V2: 1.5, V3: 1.5, II: 2, III: 2 }, { V2: 1.5, V3: 1.5 }), 60, "Male");
  return [!(r.dec === "met" && m.dec === "consult"), `woman 60, V2,V3 verified 1.5 + photo II,III +2 + "Normal ECG": ${sub(r)} | man 60 (cut-off 2, so the verified pair does NOT qualify; only the photo pair does): ${sub(m)}`];
});
kase("H33.e", async () => { // Double-check on, and age edited afterwards
  const f = () => F({ L: { V4: 1, V5: 1, II: 2, III: 2 }, pm: { interp: ["Normal ECG"], stj: { V4: 1, V5: 1 } } });
  const o = await run({ storage: DBL, q: { fast: [f(), f()] }, fast: f(), thorough: f(), stjLoc: LOC, stjRead: tb({ V4: 1, V5: 1 }) }, 60); const r1 = await see(o.page);
  await setAge(o.page, 38); await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  return [!(r1.dec === "met" && r2.dec === "met"), `Double-check on: ${sub(r1)} | age changed to 38: ${sub(r2)}`];
});
kase("H33.f", async () => { // the statement arrives as "Normal sinus rhythm. Normal ECG." and the exception must still not hide a STEMI banner conflict
  const r = await quick(h33({ II: 2, III: 2 }, { V4: 0, V5: 0 }), 60);
  return [r.dec === "met", `control: photo-only II,III +2, table verified V4,V5 = 0, monitor "Normal ECG": ${sub(r)} (must stay consult)`];
});

// ---------- H34: weak standard pair + another criterion ----------
const xlR = { V3R: [2, "u"], V4R: [2, "u"] };
const h34 = (L, xl = xlR, fl = FL({ 5: 1 }), o = {}) => { const f = () => F(Object.assign({ L, fl }, o), { xl }); return { fast: f(), thorough: f() }; };
const iii = (r) => r.checks.filter((c) => /\((i|ii|iii|iv)\)/.test(c) && !/\[N\]/.test(c)).map((c) => short(c, 90)).join(" ; ");
kase("H34", async () => {
  const a = await quick(h34({}), 60), b = await quick(h34({ V4: 1, V5: 1 }), 60);
  const agree = b.dec === "met" ? /\[Y\].*RV MI MET/.test(b.checks.join(" ")) : !/\[Y\]/.test(b.checks.join(" "));
  return [!(a.dec === "met" && b.dec === "met" && agree), `early repol + V3R,V4R +2: ${sub(a)} | + V4,V5 +1: ${sub(b)}; checks: ${iii(b)}; first warning: "${short(b.warnings[0], 150)}"`];
});
kase("H34.a", async () => { // text next to the answer: lead map, handover and triage must not contradict
  const r = await runX(h34({ V4: 1, V5: 1 }), 60, (page) => page.evaluate(() => ({ map: (document.querySelector("#report .leadmap") || {}).parentElement ? document.querySelector("#report .leadmap").parentElement.innerText.replace(/\n+/g, " | ").slice(0, 400) : "", sum: [...document.querySelectorAll("#report .c-ste")].map((e) => e.textContent).join(" / "), basis: JSON.stringify((window.__last().stemi || {}).basis), metLeads: (window.__last().stemi.metLeads || []).join(",") })));
  const hd = (r.hand.match(/Decision: [^·]*/) || [""])[0];
  return [/2 leads meet threshold/.test(r.x.sum) && r.dec === "met" && /not counted/.test(r.warnings.join(" ")), `${sub(r)}; lead-map summary "${r.x.sum}"; metLeads ${r.x.metLeads}; basis ${r.x.basis}; handover "${short(hd, 120)}"; triage "${short(r.omni, 90)}"`];
});
kase("H34.b", async () => { // posterior pair exactly at its cut-off (+0.5) is the "other criterion", on a sub-optimal tracing
  const a = await quick(h34({ V4: 1, V5: 1 }, { V7: [0.5, "u"], V8: [0.5, "u"] }, FL({ 5: 1 }), { qa: [1, "Baseline wander and noise"] }), 60);
  const c = await quick(h34({}, { V7: [0.5, "u"], V8: [0.5, "u"] }, FL({ 5: 1 }), { qa: [1, "Baseline wander and noise"] }), 60);
  return [null, `noisy tracing + early repol, V4,V5 +1 and V7,V8 +0.5 (both exactly at their cut-offs): ${sub(a)} | V7,V8 +0.5 alone: ${sub(c)} (extra leads have no margin rule in either version)`];
});
kase("H34.c", async () => { // tracing rated not measurable: never YES from the photo (rule) even with the other criterion
  const r = await quick(h34({ V4: 1, V5: 1 }, xlR, FL({ 5: 1 }), { qa: [0, "Severe noise"] }), 60);
  return [r.dec === "met", `tracing "not safely measurable" + V3R,V4R +2 + V4,V5 +1: ${sub(r)}`];
});
kase("H34.d", async () => { // other criterion = (iv) left main at its own cut-off; and under 16
  const L = { II: 1, III: 1, I: -1, aVL: -1, V2: -1, V3: -1, V4: -1, V5: -1, V6: -1, aVR: lead(1, "i", "-") };
  const a = await quick(h34(L, {}, FL({ 4: 1 })), 60), b = await quick(h34({ V4: 1, V5: 1 }, xlR), 12);
  return [b.dec === "met", `pericarditis flag, II,III +1 (weak) and 7 leads −1 with aVR +1 (criterion iv at its cut-off): ${sub(a)} (first warning "${short(a.warnings[0], 110)}") | child 12 with V3R,V4R +2 + V4,V5 +1: ${sub(b)}`];
});
kase("H34.e", async () => { // Double-check on + sex edited after the result (woman: V2–V3 pair)
  const f = () => F({ L: { V2: 1.5, V3: 1.5 }, fl: FL({ 5: 1 }) }, { xl: xlR });
  const o = await run({ storage: DBL, q: { fast: [f(), f()] }, fast: f(), thorough: f() }, 60, "Female"); const r1 = await see(o.page);
  await setSex(o.page, "Male"); await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  return [!(r1.dec === "met" && r2.dec === "met" && /Right ventricular/i.test(r2.crit)), `woman, V2,V3 +1.5 (weak) + V3R,V4R +2, Double-check: ${sub(r1)} | sex changed to Male (V2,V3 no longer reach 2): ${sub(r2)}`];
});

// ---------- H35: a blended pattern is not a reader ----------
const asl = (L) => () => F({ L, omi: ["Aslanger"] });
const oneOmi = async (q, th, re, age = 60) => { const r = await runX({ storage: DBL, q: { fast: q.map((f) => f()) }, fast: q[0](), thorough: th() }, age, omiOf); r.o = r.x.filter((x) => re.test(x)).map((x) => short(x, 150)).join(" ; ") || "(not listed)"; return r; };
kase("H35", async () => {
  const A = asl({ III: 1, V1: 1 }), B = asl({ III: 1, V4: -1 }), Th = asl({ III: 1, V1: 0.5, V4: -0.5 });
  const x = await oneOmi([A, B], Th, /Aslanger/), y = await oneOmi([B, A], Th, /Aslanger/);
  return [/CONFIRMED Aslanger/.test(x.o) || /CONFIRMED Aslanger/.test(y.o), `A lacks V4–V6 depression, B lacks V1>V2, thorough has all: order A,B ${sub(x)} reads ${x.posts}; ${x.o} | order B,A ${sub(y)}; ${y.o}`];
});
kase("H35.a", async () => { // one Double-check reader has the whole pattern + the thorough read: a real second reader -> may confirm
  const Full = asl({ III: 1, V1: 1, V4: -1 }), B = asl({ III: 1, V4: -1 }), Th = asl({ III: 1, V1: 1, V4: -1 });
  const x = await oneOmi([Full, B], Th, /Aslanger/), y = await oneOmi([B, Full], Th, /Aslanger/);
  return [x.dec !== y.dec, `one reader has the whole pattern (III +1, V1 +1 > V2, V4 −1), other lacks V1, thorough has all: order full,partial ${sub(x)}; ${x.o} | partial,full ${sub(y)}; ${y.o} (a real reader + thorough = 2; the two orders should match)`];
});
kase("H35.b", async () => { // the same blend trick for the other "small" patterns: South African flag and Northern OMI
  const A = () => F({ L: { I: 1, aVL: 1, V2: 1 }, omi: ["South African flag"] }), B = () => F({ L: { I: 1, aVL: 1, III: -1 }, omi: ["South African flag"] }), Th = () => F({ L: { I: 1, aVL: 1, V2: 0.5, III: -0.5 }, omi: ["South African flag"] });
  const x = await oneOmi([A, B], Th, /South African/);
  const A2 = () => F({ L: { V1: 1, V2: 1 }, omi: ["Precordial swirl"] }), B2 = () => F({ L: { V5: -2, V6: -2 }, omi: ["Precordial swirl"] }), Th2 = () => F({ L: { V1: 1, V2: 0.5, V5: -1, V6: -1 }, omi: ["Precordial swirl"] });
  const y = await oneOmi([A2, B2], Th2, /swirl/i);
  return [/CONFIRMED/.test(x.o) || /CONFIRMED/.test(y.o), `South African flag, A lacks III depression, B lacks V2: ${sub(x)}; ${x.o} | Precordial swirl, A has only V1/V2 up, B only V5/V6 down: ${sub(y)}; ${y.o}`];
});
kase("H35.c", async () => { // Sgarbossa votes after a Double-check: A has concordant STE in V5 only by averaging? (A V5 +2, B V5 0 -> +1)
  const sg = (v) => () => F({ bbb: "LBBB", qrs_ms: 150, L: { V5: lead(v, "u", "+", 10) }, omi: ["Modified Sgarbossa"] });
  const x = await oneOmi([sg(2), sg(0)], sg(1), /Sgarbossa/), y = await oneOmi([sg(0), sg(0)], sg(1), /Sgarbossa/);
  return [null, `LBBB, reader A V5 +2, reader B V5 0, thorough +1: ${sub(x)}; ${x.o} | both readers 0, thorough +1: ${sub(y)}; ${y.o}`];
});

// ---------- H36: printed T axis with different minus signs ----------
const north = (ax) => { const f = () => F({ L: { aVR: lead(0.5, "i", "-"), aVL: lead(1, "i"), II: -0.5, V4: -0.5 }, omi: ["Northern OMI"], pm: { axes: ax } }); return { fast: f(), thorough: f() }; };
const nOf = async (ax) => { const r = await runX(north(ax), 60, async (page) => ({ o: await omiOf(page), fixed: await page.evaluate(() => (window.__last()._axisNote || "").slice(0, 90)) })); return { r, t: `${r.big} ${(r.x.o.find((x) => /Northern/.test(x)) || "Northern not listed").split(" [")[0]} (${r.x.fixed || "no T correction"})` }; };
kase("H36", async () => { const a = await nOf("10/60/\u2212110"), b = await nOf("10/60/-110"); return [a.t !== b.t, `"−110" (U+2212): ${a.t} | "-110": ${b.t}`]; });
kase("H36.a", async () => { // other dash characters a reader or a printout can use
  const ref = await nOf("10/60/-110"); const out = [];
  for (const [n, c] of [["U+2010 hyphen", "\u2010"], ["U+2011 non-breaking hyphen", "\u2011"], ["U+2012 figure dash", "\u2012"], ["U+2013 en dash", "\u2013"], ["U+FF0D fullwidth", "\uFF0D"], ["U+FE63 small", "\uFE63"]]) { const v = await nOf("10/60/" + c + "110"); out.push(n + ": " + (v.t === ref.t ? "same" : "DIFFERENT -> " + v.t)); }
  return [out.some((x) => /DIFFERENT/.test(x)), `reference "-110": ${ref.t} | ${out.join(" | ")}`];
});
kase("H36.b", async () => { // NEW risk of the fix: a dash used as a SEPARATOR between positive axes is now read as a minus sign
  const ref = await nOf("10/60/110"); const out = [];
  for (const ax of ["10 - 60 - 110", "10 \u2013 60 \u2013 110", "P 10 - QRS 60 - T 110", "10\u00b0 / 60\u00b0 / 110\u00b0"]) { const v = await nOf(ax); out.push(`"${ax}": ` + (v.t === ref.t ? "same" : "DIFFERENT -> " + v.t)); }
  return [out.some((x) => /DIFFERENT/.test(x)), `reference "10/60/110" (T axis +110): ${ref.t} | ${out.join(" | ")}`];
});

// ---------- H37: unknown S wave / J wave / QRS direction ----------
kase("H37", async () => {
  const tq = (r) => r.x.filter((x) => /Terminal/.test(x)).join(";") || "no terminal QRS distortion";
  const a = await runX({ fast: F({ L: { V2: [1, "u", "i", "n", null, null, "+", 8] } }) }, 60, omiOf);
  const sg = (pol) => { const f = () => F({ bbb: "LBBB", qrs_ms: 150, L: { V5: [1, "u", "i", "n", 1, 0, pol, 8] }, omi: ["Modified Sgarbossa"] }); return { fast: f(), thorough: f() }; };
  const b = await runX(sg(null), 60, omiOf); const sx = (r) => short(r.checks.find((c) => /Sgarbossa/.test(c)) || "(no Sgarbossa line)", 120);
  return [/CONFIRMED Terminal/.test(tq(a)) || /SEEN|concordant STE/.test(sx(b)), `V2 +1, S and J wave not reported: ${sub(a)}; ${short(tq(a), 90)} | LBBB V5 +1, QRS direction not reported: ${sub(b)}; "${sx(b)}"`];
});
kase("H37.a", async () => { // the opposite must still work: explicit absence confirms; and other spellings of "unknown" / "absent"
  const tq = (r) => (r.x.find((x) => /Terminal/.test(x)) || "no TQD").split(" [")[0];
  const one = async (sw, jw) => tq(await runX({ fast: F({ L: { V2: [2.5, "u", "i", "n", sw, jw, "+", 8], V3: [2.5, "u", "i", "n", 1, 0, "+", 8] } }), thorough: F({ L: { V2: [2.5, "u", "i", "n", sw, jw, "+", 8], V3: [2.5, "u", "i", "n", 1, 0, "+", 8] } }) }, 60, omiOf));
  const a = await one(0, 0), b = await one(false, false), c = await one("0", "0"), d = await one("n", "n"), e = await one(0, null), g = await one(undefined, undefined);
  return [!/CONFIRMED/.test(a) || /CONFIRMED/.test(e) || /CONFIRMED/.test(g), `S,J = 0,0: ${a} | false,false: ${b} | "0","0" (text): ${c} | "n","n": ${d} | 0,null: ${e} | missing: ${g}`];
});
kase("H37.b", async () => { // Sgarbossa excess-discordance (negative QRS) with unknown polarity; and polarity written out in words
  const sg = (pol) => { const f = () => F({ bbb: "LBBB", qrs_ms: 150, L: { V2: [5, "u", "i", "n", 1, 0, pol, 10] }, omi: ["Modified Sgarbossa"] }); return { fast: f(), thorough: f() }; };
  const sx = async (pol) => { const r = await runX(sg(pol), 60, omiOf); return `${r.big}: ${short(r.x.find((x) => /Sgarbossa/.test(x)) || r.checks.find((c) => /Sgarbossa/.test(c)) || "(none)", 100)}`; };
  const a = await sx("-"), b = await sx(null), c = await sx("neg"), d = await sx("negative");
  return [null, `LBBB, V2 +5 with S 10 (ratio 0.5): polarity "-": ${a} | null: ${b} | "neg": ${c} | "negative": ${d} (words other than + − 0 are now "unknown": a real finding is then not counted)`];
});

// ---------- H38: bifascicular block and "unchanged" ----------
const bif = (interp, bbb = "bifascicular", omi = []) => { const f = () => F({ bbb, qrs_ms: 150, omi, pm: { interp } }); return { fast: f(), thorough: f() }; };
const bOf = async (interp, bbb, omi) => { const r = await runX(bif(interp, bbb, omi), 60, omiOf); return { r, t: `${sub(r)}; ${short(r.x.filter((x) => /bifascicular/i.test(x)).join(";") || "(pattern not listed)", 170)}` }; };
kase("H38", async () => {
  const a = await bOf(["Bifascicular block unchanged from prior ECG"]); const tag = around(a.r.all, /New-onset bifascicular/, 90, 40);
  return [/CONFIRMED New-onset/.test(a.t) || /✔ CONFIRMED\s*New-onset/.test(a.r.all), `${a.t}; on screen "${tag}"`];
});
kase("H38.a", async () => {
  const sh = (x) => `${x.r.big}; ${(x.r.x.find((y) => /bifascicular/i.test(y)) || "(pattern NOT listed)").split(" [RBBB")[0]}${/unchanged from an earlier ECG/.test(x.r.checks.join(" ")) ? ' + check line "monitor printed that it is unchanged"' : ""}`;
  const a = await bOf([]), b = await bOf(["Right bundle branch block", "Left anterior fascicular block", "No significant change since last tracing"]), c = await bOf(["New bifascicular block"]), d = await bOf(["Bifascicular block, not previously seen"]), e = await bOf(["Old inferior infarct", "Bifascicular block"]), g = await bOf(["No previous ECG available for comparison", "Bifascicular block"]), k = await bOf(["Bifascicular block, old inferior infarct"]);
  const lost = (x) => !/bifascicular/i.test(x.r.x.join(" "));
  return [[a, c, d, e, g, k].some((x) => x.r.dec === "not_met") || lost(d) || lost(k), `no printed line: ${sh(a)} | "No significant change since last tracing" (own line): ${sh(b)} | "New bifascicular block": ${sh(c)} | "Bifascicular block, not previously seen": ${sh(d)} | "Old inferior infarct" + "Bifascicular block" (two lines): ${sh(e)} | "No previous ECG available for comparison": ${sh(g)} | ONE line "Bifascicular block, old inferior infarct": ${sh(k)}`];
});

// ---------- H39 / H40: Wellens and De Winter ----------
const pat = (L, omi = []) => { const f = () => F({ L, omi }); return { fast: f(), thorough: f() }; };
const pOf = async (L, re, omi, age = 60, sex = "Male") => { const r = await runX(pat(L, omi), age, omiOf, sex); return `${r.big}: ${short(r.x.filter((x) => re.test(x)).join(" ; ") || "(none)", 150)}`; };
kase("H39", async () => {
  // Changed after the re-check (owner decision pending): ST −0.5 mm is one step of a photo reading and still counts as "at the baseline",
  // so that reading stays Consult with Wellens A and the ST values shown (it must not become a plain NO). ST −1 mm does not count.
  const a = await pOf({ V2: lead(0, "i"), V3: lead(0, "b") }, /Wellens/), b = await pOf({ V2: lead(-0.5, "b"), V3: lead(-0.5, "b") }, /Wellens/), c = await pOf({ V2: lead(-1, "b"), V3: lead(-1, "b") }, /Wellens/);
  return [/CONFIRMED Wellens pattern A /.test(a) || !/CONFIRMED Wellens pattern A .*V2 -0\.5, V3 -0\.5 mm/.test(b) || /CONFIRMED Wellens/.test(c), `V2 inverted, V3 biphasic, ST 0: ${a} | V2,V3 biphasic, ST −0.5: ${b} | V2,V3 biphasic, ST −1: ${c}`];
});
kase("H39.a", async () => {
  const a = await pOf({ V2: lead(0, "b"), V3: lead(0, "b") }, /Wellens/), b = await pOf({ V2: lead(0, "i"), V3: lead(0, "i") }, /Wellens/), c = await pOf({ V2: lead(0.5, "b"), V3: lead(0.5, "b") }, /Wellens/), d = await pOf({ V2: lead(-0.4, "i"), V3: lead(-0.4, "i") }, /Wellens/), e = await pOf({ V2: lead(1, "b"), V3: lead(0, "b") }, /Wellens/), g = await pOf({ V2: lead(0, "b"), V3: null }, /Wellens/);
  return [!/CONFIRMED Wellens pattern A/.test(a) || !/CONFIRMED Wellens pattern B/.test(b) || !/CONFIRMED/.test(c) || /CONFIRMED/.test(e) || /CONFIRMED/.test(g), `both biphasic ST 0: ${a} | both inverted ST 0: ${b} | both biphasic ST +0.5: ${c} | both inverted, ST −0.4 (shown as 0 after cutting to half boxes): ${d} | V2 ST +1 (not "below 1"): ${e} | V3 not read: ${g}`];
});
kase("H40", async () => {
  const a = await pOf({ V5: lead(-3.5, "u", "+", 8, "u"), V6: lead(-3.5, "u", "+", 8, "u") }, /Winter/);
  return [/CONFIRMED De Winter/.test(a) && /1–3 mm/.test(a), `V5,V6 −3.5 upsloping, upright T: ${a}`];
});
kase("H40.a", async () => {
  const dw = (j, t = "u") => ({ V3: lead(j, t, "+", 8, "u"), V4: lead(j, t, "+", 8, "u") });
  const a = await pOf(dw(-4), /Winter/), b = await pOf(dw(-1, "h"), /Winter/), c = await pOf(dw(-0.5, "h"), /Winter/), d = await pOf(dw(-2, "f"), /Winter/), e = await pOf({ V3: lead(-2, "u", "+", 8, "d"), V4: lead(-2, "u", "+", 8, "d") }, /Winter/);
  return [/CONFIRMED/.test(a) || !/CONFIRMED/.test(b) || /CONFIRMED/.test(c) || /CONFIRMED/.test(d) || /CONFIRMED/.test(e), `V3,V4 −4: ${a} | −1 hyperacute T: ${b} | −0.5: ${c} | −2 flat T: ${d} | −2 DOWNsloping: ${e}`];
});

// ---------- H41–H44: rhythm alerts ----------
const rh = (page) => page.evaluate(() => { const d = window.__last() || {}, r = d._rhythm || {}; return { lv: r.level, title: r.title || "", acts: (r.actions || r.steps || []).join(" / "), flags: (r.flags || []).map((x) => x.lv + ": " + x.t), card: [...document.querySelectorAll("#report .rhythm")].map((e) => e.className + ": " + e.textContent).join(" "), alerts: [...document.querySelectorAll("#report .alert")].map((e) => e.className + ": " + e.textContent.slice(0, 90)) }; });
const vt = (o = {}, x = {}) => { const f = () => F(Object.assign({ rc: "vt_mono", rate: 180, qrs_ms: 150 }, o), Object.assign({ pa: PA({ 0: "180", 4: "150", 5: "295/510" }) }, x)); return { fast: f(), thorough: f() }; };
kase("H41", async () => {
  const r = await runX(vt({ fl: FL({ 0: 510 }) }), 60, rh); const t = r.x.card; const give = /amiodarone 150 mg/i.test(t), avoid = /Avoid QT-prolonging drugs \(e\.g\. [^)]*amiodarone\)/i.test(t);
  return [give && avoid, `VT 180 + QTc 510: "${around(t, /Pulse \+ stable/, 150, 0)}" ... "${around(t, /Prolonged QTc/, 170, 0)}"`];
});
kase("H41.a", async () => { // QTc only PRINTED (flag empty); QTc exactly 500 and 499; polymorphic VT / VF
  const a = await runX(vt({ pm: { qtc: "295/510" } }), 60, rh), b = await runX(vt({ fl: FL({ 0: 500 }) }), 60, rh), c = await runX(vt({ fl: FL({ 0: 499 }) }, { pa: PA({ 0: "180", 5: "295/499" }) }), 60, rh), d = await runX(vt({ rc: "vf", fl: FL({ 0: 510 }) }), 60, rh);
  const clash = (t) => /amiodarone 150 mg/i.test(t) && /(Avoid|prolong)[^.]*amiodarone/i.test(t);
  return [clash(a.x.card) || clash(b.x.card) || clash(d.x.card), `QTc 510 only printed: give+avoid together ${clash(a.x.card)} ("${around(a.x.card, /Pulse \+ stable/, 110, 0)}") | flag exactly 500: ${clash(b.x.card)} | 499: stable line "${around(c.x.card, /Pulse \+ stable/, 60, 0)}" | VF + QTc 510: "${around(d.x.card, /Prolonged QTc/, 150, 0)}" and VF actions mention amiodarone: ${/amiodarone/i.test(d.x.card.split("Prolonged QTc")[0])}`];
});
kase("H42", async () => {
  const r = await runX(vt({}, { pa: PA({ 0: "180", 4: "150", 5: "295/400" }) }), 60, rh);
  return [r.x.lv === "critical" && r.x.alerts.some((t) => /No critical EMS alert/.test(t)), `VT 180, reader alert level "none": rhythm level ${r.x.lv}; alert card(s): [${r.x.alerts.map((t) => short(t, 70))}]`];
});
kase("H42.a", async () => { // other critical rhythms + a critical FLAG under a non-critical rhythm title (capture failure, complete block)
  const out = []; let bad = false;
  for (const [n, o] of [["VF", { rc: "vf" }], ["complete heart block", { rc: "complete_block", rate: 35 }], ["polymorphic VT", { rc: "vt_poly_torsades", rate: 200 }], ["Mobitz II", { rc: "mobitz2", rate: 40 }], ["idioventricular", { rc: "idioventricular", rate: 35, qrs_ms: 150 }], ["sinus + failure to capture", { rc: "sinus", fl: FL({ 6: 1, 7: 1 }) }], ["asystole", { rc: "asystole", rate: 0 }]]) {
    const r = await runX({ fast: F(o), thorough: F(o) }, 60, rh); if (r.x.lv !== "critical" && (r.x.flags || []).some((x) => /^critical/.test(x))) bad = true; const clear = r.x.alerts.some((t) => /No critical EMS alert/.test(t)); if (r.x.lv === "critical" && clear) bad = true; out.push(`${n}: level ${r.x.lv}, "No critical EMS alert" shown ${clear}`); }
  return [bad, out.join(" | ")];
});
kase("H43", async () => {
  const f = (rc, o = {}) => { const g = () => F(Object.assign({ rc, bbb: "paced", qrs_ms: 150, fl: FL({ 6: 1, 7: 1 }) }, o)); return { fast: g(), thorough: g() }; };
  const a = await runX(f("undetermined"), 60, rh), b = await runX(f("paced"), 60, rh); const crit = (r) => r.x.lv === "critical" && /capture/i.test(r.x.card);
  return [!(crit(a) && crit(b)), `rhythm "undetermined" + capture failure flag: level ${a.x.lv}, "${short(a.x.card, 150)}" | "paced": level ${b.x.lv}`];
});
kase("H43.a", async () => { // capture failure flag with other rhythm names, with Double-check (one reader flags it), and without the spikes flag
  const g = (rc, fl) => () => F({ rc, qrs_ms: 150, fl });
  const a = await runX({ fast: g("sinus", FL({ 7: 1 }))(), thorough: g("sinus", FL({ 7: 1 }))() }, 60, rh), b = await runX({ fast: g("brady", FL({ 6: 1, 7: 1 }))(), thorough: g("brady", FL({ 6: 1, 7: 1 }))() }, 60, rh);
  const [x, y] = await both(g("paced", FL({ 6: 1, 7: 1 })), g("paced", FL({ 6: 1 })), g("paced", FL({ 6: 1, 7: 1 })), 60, "Male", rh);
  const crit = (r) => r.x.lv === "critical" && /capture/i.test(r.x.card);
  return [!crit(a) || !crit(b) || !crit(x) || !crit(y), `sinus + capture-failure flag only: ${a.x.lv} capture named ${/capture/i.test(a.x.card)} | bradycardia + spikes + flag: ${b.x.lv} | Double-check, only reader A flags it: order A,B ${x.x.lv} (${/capture/i.test(x.x.card)}), order B,A ${y.x.lv} (${/capture/i.test(y.x.card)})`];
});
kase("H44", async () => {
  const f = () => F({ rc: "afib", pm: { hr: "160" } }, { rate: null, pa: PA({ 0: "160", 1: "irregular", 2: "absent" }) }); const r = await runX({ fast: f(), thorough: f() }, 60, rh);
  return [/Rate controlled/i.test(r.x.card), `AF, rate field empty, 160 printed: level ${r.x.lv}; "${short(r.x.card, 190)}"`];
});
kase("H44.a", async () => { // nothing printed either; rate only in pa[0]; flutter; reader says 100 but monitor prints 160; Double-check readers disagree
  const g = (o, x) => () => F(Object.assign({ rc: "afib" }, o), x);
  const a = await runX({ fast: g({}, { rate: null, pa: PA({ 0: "", 1: "irregular" }) })() }, 60, rh), b = await runX({ fast: g({}, { rate: null, pa: PA({ 0: "160", 1: "irregular" }) })() }, 60, rh), c = await runX({ fast: g({ rate: 100, pm: { hr: "160" } }, { pa: PA({ 0: "100" }) })() }, 60, rh);
  const [x, y] = await both(g({ rate: 100 }, { pa: PA({ 0: "100" }) }), g({ rate: 160 }, { pa: PA({ 0: "160" }) }), null, 60, "Male", rh);
  const ctl = (r) => /Rate controlled/i.test(r.x.card);
  return [ctl(a) || ctl(b) || ctl(c) || ctl(x) !== ctl(y), `no rate anywhere: "${around(a.x.card, /Atrial fibrillation/, 120, 0)}" | rate only in the copied parameter line (160): controlled ${ctl(b)} "${around(b.x.card, /Atrial fibrillation/, 60, 0)}" | reader 100, monitor prints 160: controlled ${ctl(c)} | Double-check reader A 100 / B 160: order A,B controlled ${ctl(x)} (disagree: ${short(x.dis, 60)}), order B,A controlled ${ctl(y)}`];
});

// ---------- H45–H49 ----------
kase("H45", async () => {
  const f = () => F({ L: { II: 2, III: 2 } }, { xl: { V4R: [1, "u"] } }); const r = await quick({ fast: f(), thorough: f() }, 60); const l3 = r.checks.find((c) => /\(iii\)/.test(c)) || "";
  return [r.dec !== "met" || /V4R means right-ventricular infarct/i.test(r.all), `${sub(r)}; protocol "${short(l3, 90)}"; next steps "${around(r.all, /Record right-sided leads/, 230, 0)}"`];
});
kase("H45.a", async () => { // V3R alone; both; posterior next-step wording with one posterior lead
  const g = (xl, L = { II: 2, III: 2 }) => { const f = () => F({ L }, { xl }); return { fast: f(), thorough: f() }; };
  const a = await quick(g({ V3R: [1, "u"] }), 60), b = await quick(g({ V3R: [1, "u"], V4R: [1, "u"] }), 60), c = await quick(g({ V8: [0.5, "u"] }, { V1: -1, V2: -1 }), 60);
  return [a.dec !== "met" || b.dec !== "met" || c.dec !== "consult", `II,III +2 with V3R +1 alone: ${sub(a)} | with V3R and V4R +1: ${sub(b)} | V1,V2 −1 and V8 +0.5 alone: ${sub(c)}; next steps "${around(c.all, /Record posterior leads/, 170, 0)}"`];
});
const hl = (page) => page.evaluate(() => { const x = window.__headline(); return { text: x && x.text, changed: x && x.changed, note: x && x.note }; });
kase("H46", async () => {
  const f = () => F({ L: { V2: 2.5, V3: 2.5 }, dx: "No STEMI" }); const r = await runX({ fast: f(), thorough: f() }, 60, hl);
  return [r.dec === "met" && /^No STEMI/i.test(r.x.text || ""), `${sub(r)}; headline "${short(r.x.text, 90)}" (changed ${r.x.changed}; note "${short(r.x.note, 110)}")`];
});
kase("H46.a", async () => { // other negative wordings under a YES, and positive wordings that contain a negation must not be flipped
  const out = []; let bad = false;
  for (const dx of ["STEMI criteria not met", "Sinus rhythm, no acute STEMI", "Not a STEMI", "No ST elevation MI", "Sinus rhythm without ST elevation", "No acute MI", "Negative for STEMI", "Normal sinus rhythm", "Nonspecific ST changes", "STEMI ruled out", "Unremarkable ECG", "No ischaemic changes"]) {
    const f = () => F({ L: { II: 2, III: 2 }, dx }); const r = await runX({ fast: f(), thorough: f() }, 60, hl); const same = S(r.x.text).toLowerCase().startsWith(dx.toLowerCase().slice(0, 12)) && !r.x.changed; if (r.dec === "met" && same) bad = true; out.push(`"${dx}" -> "${short(r.x.text, 48)}"${same ? " (UNCHANGED under YES)" : ""}`); }
  return [bad, out.join(" | ")];
});
kase("H46.b", async () => { // the reverse: a NO result with a reader headline that claims STEMI; and a true positive headline stays
  const f = () => F({ dx: "Acute inferior STEMI" }); const a = await runX({ fast: f(), thorough: f() }, 60, hl);
  const g = () => F({ L: { II: 2, III: 2 }, dx: "Inferior STEMI, no previous ECG for comparison" }); const b = await runX({ fast: g(), thorough: g() }, 60, hl);
  return [a.dec === "not_met" && /^Acute inferior STEMI/i.test(S(a.x.text)), `all leads 0, reader headline "Acute inferior STEMI": ${sub(a)}; headline "${short(a.x.text, 70)}" | YES with "Inferior STEMI, no previous ECG for comparison": headline "${short(b.x.text, 70)}" (changed ${b.x.changed})`];
});
function S(x) { return x == null ? "" : String(x); }
const ap = (interp, o = {}) => { const f = () => F(Object.assign({ rc: "paced", qrs_ms: 90, L: { V4: 2, V5: 2 }, pm: { interp } }, o)); return { fast: f(), thorough: f() }; };
const wide = (page) => page.evaluate(() => ({ wide: (window.__last().stemi || {}).wide, note: window.__last()._monNote || "", bbb: (window.__last().conduction || {}).bbb }));
kase("H47", async () => {
  const a = await runX(ap(["Atrial paced rhythm"]), 60, wide), b = await runX(ap([]), 60, wide);
  return [!(a.dec === "met" && b.dec === "met"), `narrow QRS 90, rc paced, "Atrial paced rhythm": ${sub(a)} wide=${a.x.wide} | no line: ${sub(b)}`];
});
kase("H47.a", async () => { // ventricular / dual pacing statements must still exclude; atrial-only spellings must not
  const out = []; let bad = false;
  for (const [line, wantWide] of [["ATRIAL-PACED RHYTHM", false], ["Electronic atrial pacemaker", false], ["Atrial pacing", false], ["Ventricular-paced rhythm", true], ["Electronic ventricular pacemaker", true], ["AV dual-paced rhythm", true], ["Atrial-sensed ventricular-paced rhythm", true], ["AV sequential or dual chamber electronic pacemaker", true], ["Atrial paced rhythm with ventricular pacing", true], ["Paced rhythm", true], ["Atrial and ventricular pacing", true], ["A-V sequential pacemaker", true], ["Atrial paced rhythm; Ventricular paced complexes", true], ["Atrial-sensed, V-paced rhythm", true], ["Dual chamber pacemaker, atrial paced", true]]) {
    const r = await runX(ap([line], { rc: "sinus" }), 60, wide); const ok = !!r.x.wide === wantWide; if (!ok && wantWide) bad = true; out.push(`"${line}": wide=${!!r.x.wide} ${r.big}${ok ? "" : wantWide ? " (PACING MISSED)" : " (atrial-only still treated as wide)"}`); }
  return [bad, out.join(" | ")];
});
kase("H47.b", async () => { // wide QRS 150 with only an atrial statement and spikes / rc paced: the wide branch must stay
  const a = await runX(ap(["Atrial paced rhythm"], { qrs_ms: 150 }), 60, wide), b = await runX(ap(["Atrial paced rhythm"], { rc: "sinus", qrs_ms: 150, fl: FL({ 6: 1 }) }), 60, wide), c = await runX((() => { const f = () => F({ rc: "sinus", L: { V4: 2, V5: 2 }, fl: FL({ 6: 1 }), pm: { interp: ["Atrial paced rhythm"] } }, { qrs_ms: 0, pa: PA({ 4: "" }) }); return { fast: f(), thorough: f() }; })(), 60, wide);
  return [a.dec === "met" || b.dec === "met" || c.dec === "met", `"Atrial paced rhythm", rc paced, QRS 150: ${sub(a)} wide=${a.x.wide} | rc sinus + spikes, QRS 150: ${sub(b)} wide=${b.x.wide} | spikes, QRS width unknown: ${sub(c)} wide=${c.x.wide}`];
});
kase("H48", async () => {
  const f = () => F({ L: nul() }); const r = await runX({ fast: f(), thorough: f() }, 50, async (page) => { await page.waitForTimeout(700); return null; });
  const lg = (r.lessons || []).filter((b) => b.verdict === "log" || b.verdict === "update").map((b) => b.verdict + ":" + (b.entry || {}).decision + "/kind=" + ((b.entry || {}).kind || "-")); const hd = (r.hand.match(/Decision: [^·]*/) || [""])[0];
  return [/consult UMOC/.test(hd) || !lg.some((x) => /kind=no_reading/.test(x)), `box "${r.big}"; handover "${short(hd, 90)}"; triage "${(r.hand.match(/Triage: [^·]*/) || [""])[0]}"; logged [${lg}]`];
});
kase("H48.a", async () => { // "Retake ECG" (tracing not measurable, nothing found); 2 leads readable; a No reading that a second photo turns into a real answer
  const f = () => F({ qa: [0, "Severe artifact"] }); const a = await runX({ fast: f(), thorough: f() }, 50, async (page) => { await page.waitForTimeout(700); return null; });
  const g = () => F({ L: nul({ I: 0, II: 0 }) }); const b = await runX({ fast: g(), thorough: g() }, 50, async (page) => { await page.waitForTimeout(700); return null; });
  const lg = (r) => (r.lessons || []).filter((b) => b.verdict === "log" || b.verdict === "update").map((b) => b.verdict + ":" + (b.entry || {}).decision + "/kind=" + ((b.entry || {}).kind || "-")).join(","); const hd = (r) => short((r.hand.match(/Decision: [^·]*/) || [""])[0], 80);
  return [/consult UMOC/.test(hd(a)) || /consult UMOC/.test(hd(b)) || !/retake/.test(lg(a)) || !/no_reading/.test(lg(b)), `tracing not measurable, all 0: box "${a.big}", handover "${hd(a)}", log [${lg(a)}] | only I, II readable: box "${b.big}", handover "${hd(b)}", log [${lg(b)}]`];
});
kase("H48.b", async () => { // child under 16 with no lead readable; No reading with the monitor STEMI banner
  const f = () => F({ L: nul(), pm: { interp: ["*** MEETS ST ELEVATION MI CRITERIA ***"] } }); const a = await quick({ fast: f(), thorough: f() }, 50);
  const hd = (r) => short((r.hand.match(/Decision: [^·]*/) || [""])[0], 110);
  return [a.dec === "not_met" || /NOT met \(NO\)/.test(hd(a)), `no lead readable + monitor STEMI banner: box "${a.big}" | ${short(a.crit, 60)}; handover "${hd(a)}"; first warning "${short(a.warnings[0], 110)}"`];
});
kase("H49", async () => {
  const f = () => F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }); const r = await quick({ fast: f(), thorough: f() }, 50);
  return [r.dec !== "met" || !/V7 \+0\.5, V8 \+0\.5/.test(r.hand), `${sub(r)}; handover "...${around(r.hand, /Extra leads/, 60, 0)}"`];
});
kase("H49.a", async () => { // gain 20 (values must be normalised), negative extra lead, wild extra lead, Double-check (extra leads from reader B only)
  const f = () => F({}, { cal: 20, xl: { V3R: [4, "u"], V4R: [4, "u"], V7: [-1, "u"] } }); const a = await quick({ storage: G(20), fast: f(), thorough: f() }, 50);
  const g = () => F({}, { xl: { V7: [25, "u"], V8: [0.5, "u"] } }); const b = await quick({ fast: g(), thorough: g() }, 50);
  const A = () => F({}), B = () => F({}, { xl: { V7: [1, "u"], V8: [1, "u"] } }); const [x, y] = await both(A, B, B, 50);
  const ex = (r) => around(r.hand, /Extra leads/, 70, 0);
  return [!/V3R \+2, V4R \+2/.test(a.hand) || /V7 \+?25/.test(b.hand) || !/V7 \+1, V8 \+1/.test(x.hand) || !/V7 \+1, V8 \+1/.test(y.hand), `gain 20, V3R,V4R 4 boxes, V7 −1 box: ${sub(a)}; "${ex(a)}" | V7 25 mm (impossible), V8 +0.5: ${sub(b)}; "${ex(b)}" | Double-check, only reader B has V7,V8 +1: order A,B ${sub(x)} "${ex(x)}" | order B,A ${sub(y)} "${ex(y)}"`];
});
