// Second ChatGPT report (95 findings on v7.6): the 23 Critical ones, repeated on the current app.
// Each case returns [true = still there, false = not there any more, null = cannot tell] and what was seen. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, table, LOC, G, DBL, FULL, see, patient, add, tap, done, settle, quick, s, kase, go, front, wait, setGain, pic, nudge, newPatient, setAge, idle } = X;
const EROL = () => [null, 0, 0, 0, 0, 1, 0, 0, 0], SPIKE = () => [null, 0, 0, 0, 0, 0, 1, 0, 0];
const last = (page, f) => page.evaluate(f);
const clearAge = async (page) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); await page.click("#ageDone"); await page.waitForTimeout(400); };
const reopen = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1200); };
const waitShown = async (page, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const ok = await page.evaluate(() => { const d = window.__last && window.__last(); return !!(d && d.stemi) && document.getElementById("stopBtn").hidden; }); if (ok) break; await page.waitForTimeout(400); } await page.waitForTimeout(2500); };

kase("C28", async () => {
  const hold = { fast: true }; const o = await h.open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) });
  let relA, relB; const gA = new Promise((r) => { relA = r; }), gB = new Promise((r) => { relB = r; });
  await front(o.page, async (route, body, n) => { if (n === 1) { await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } if (n === 2) await gA; if (n === 3) await gB; return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(600); await tap(o.page); await idle(o.page); await o.page.waitForTimeout(500);
  await newPatient(o.page); await o.page.evaluate(() => { const c = document.getElementById("dblChk"); if (c.checked) c.click(); });
  await patient(o.page, 35, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(900); await tap(o.page); await o.page.waitForTimeout(800);
  relA(); await o.page.waitForTimeout(700); relB(); await o.page.waitForTimeout(1500);
  const pend = await o.page.evaluate(() => { try { return JSON.stringify((JSON.parse(localStorage.getItem("eqg-sess") || "{}").pend || {}).ids || []); } catch (e) { return "?"; } });
  await reopen(o.page); hold.fast = false; await waitShown(o.page); const r = await see(o.page); await o.ctx.close();
  return [r.shown && r.J.II === 0 && r.dec === "not_met", `B (female 35) shows: ${s(r)} II=${r.J.II}; saved job ids ${pend}; status ${r.status.slice(0, 70)}`];
});
kase("C29", async () => {
  const hold = { fast: true }; const o = await h.open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}) });
  await front(o.page, async (route, body, n) => { if (n === 2) await new Promise(() => {}); return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); const r = await see(o.page); const dbl = await last(o.page, () => !!(window.__last() || {})._double); await o.ctx.close();
  return [r.shown && r.dec === "not_met" && !dbl && !/double.?check[^.]{0,60}(incomplete|not finish|only one|one of)/i.test(r.all + r.status), `${s(r)}; two readers used: ${dbl}; status: ${r.status.slice(0, 90)}`];
});
kase("C30", async () => {
  const hold = { fast: true }; const o = await h.open({ hold, fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }) });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await o.page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").delete("photos"); tx.oncomplete = () => res(); }; r.onerror = () => res(); }));
  await reopen(o.page); hold.fast = false; await waitShown(o.page); const r = await see(o.page); const kinds = o.log.posts.map((p) => p.kind).filter(Boolean); await o.ctx.close();
  return [r.big === "YES" && !/not double-checked|could not be double|no photo/i.test(r.all + r.hand), `${s(r)}; photos on screen ${r.thumbs}; reads ${kinds}; handover: ${(r.hand.match(/Decision: [^·]*/) || [""])[0]}`];
});
kase("C31", async () => {
  const o = await h.open({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }), hold: { thorough: true } });
  await front(o.page, async (route, body, n) => { if (n === 3) { await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r1 = await see(o.page);
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(500); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(2500);
  const r2 = await see(o.page); await nudge(o.page); const r3 = await see(o.page); await o.ctx.close();
  const hd = (r) => (r.hand.match(/Decision: [^·]*/) || [""])[0];
  const bad2 = r2.big === "Possible STEMI" && /YES, activate/.test(r2.hand) && !/NOT double-checked/.test(r2.hand), bad3 = r3.big === "YES" && !/not double-checked/i.test(r3.all);
  return [bad2 || bad3, `before: ${r1.big} | after failed re-read: box '${r2.big}' handover '${hd(r2)}' | after opening the sex list: box '${r3.big}' '${r3.sub}' handover '${hd(r3)}'`];
});
kase("C32", async () => {
  const hold = { fast: true }; const o = await h.open({ hold, fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(1500); await clearAge(o.page); hold.fast = false; await o.page.waitForTimeout(9000);
  const r = await see(o.page); await o.ctx.close();
  return [r.shown && r.dec === "met", `age now '${r.age}'; shown ${r.shown}: ${s(r)}; handover ${(r.hand.match(/Patient [^·]*/) || [""])[0]}; status ${r.status.slice(0, 80)}`];
});
kase("C33", async () => {
  const mk = () => ({ fast: F({ L: { II: 1, III: 1 } }, { cal: null }), thorough: F({ L: { II: 1, III: 1 } }, { cal: null }), look: { cal: 20, L: { II: { j: 1, n: 2 }, III: { j: 1, n: 2 } } } });
  const o = await h.open(Object.assign(mk(), { storage: G(20) })); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page);
  await setGain(o.page, 10); await setAge(o.page, 55); await o.page.waitForTimeout(800); const r2 = await see(o.page); await o.ctx.close();
  const c = await quick(mk(), 55);
  return [r2.shown && r2.dec === "not_met" && r2.J.II === 0.5 && c.dec !== "not_met", `gain 20: ${s(r1)} II=${r1.J.II} | after changing gain to 10: shown ${r2.shown} ${s(r2)} II=${r2.J.II}; status ${r2.status.slice(0, 70)} | fresh read at gain 10: ${s(c)} II=${c.J.II}`];
});
kase("C34", async () => {
  const th = (g) => { const f = FULL({ L: { II: 1, III: 1 } }); f.calibration = { visible: false, mm_per_mv: g, paper_speed: "25 mm/s" }; return f; };
  const a = await quick({ fast: F({ omi: ["Wellens"] }), thorough: th(20) }, 55), b = await quick({ fast: F({ omi: ["Wellens"] }), thorough: th(10) }, 55);
  return [a.J.II !== b.J.II || a.dec !== b.dec, `pulse not seen, reader's guess 20: ${s(a)} II=${a.J.II} | guess 10: ${s(b)} II=${b.J.II} (crew setting is 10 in both)`];
});
kase("C36", async () => {
  const a = await quick({ fast: F({ bbb: "LAFB", qrs_ms: 130, pm: { interp: ["Right bundle branch block"] } }) }, 60), b = await quick({ fast: F({ qrs_ms: 130, pm: { interp: ["Right bundle branch block"] } }) }, 60);
  return [a.dec === "not_met" && b.dec === "consult", `reader says LAFB + monitor prints RBBB: ${s(a)} | reader says none: ${s(b)}`];
});
kase("C37", async () => {
  const t = T({ V4: 2, V5: 2 }); const A = (x = {}) => F(Object.assign({ qrs_ms: 132, L: { V4: 2, V5: 2 } }, x));
  const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), thorough: A(), stjLoc: LOC, stjRead: table(t, t) });
  const x = await quick(m([A(), A({ fl: SPIKE() })]), 60), y = await quick(m([A({ fl: SPIKE() }), A()]), 60);
  const x2 = await quick(m([A({ bbb: "LAFB" }), A({ bbb: "LBBB" })]), 60), y2 = await quick(m([A({ bbb: "LBBB" }), A({ bbb: "LAFB" })]), 60);
  return [x.dec !== y.dec || x2.dec !== y2.dec || x.dec === "met" || x2.dec === "met", `spikes seen by reader 2 only: ${s(x)} | by reader 1 only: ${s(y)} || LBBB from reader 2: ${s(x2)} | from reader 1: ${s(y2)}`];
});
kase("C38", async () => {
  const f = (st) => F({ L: { V4: 1, V5: 1 }, fl: EROL(), pm: st ? { stj: st } : {} });
  const a = await quick({ fast: f(T({ V4: 1.5, V5: 1.5 })), thorough: f(T({ V4: 1.5, V5: 1.5 })), stjLoc: { img: -1 } }, 60), a2 = await quick({ fast: f({ V4: 1.5, V5: 1.5 }), thorough: f({ V4: 1.5, V5: 1.5 }), stjLoc: { img: -1 } }, 60), b = await quick({ fast: f(), thorough: f(), stjLoc: { img: -1 } }, 60);
  return [(a.dec === "met" || a2.dec === "met") && b.dec !== "met", `unconfirmed printed copy +1.50 (12 rows): ${s(a)} verified ${a.ver} | (2 rows): ${s(a2)} verified ${a2.ver} | no printed copy: ${s(b)}`];
});
kase("C39", async () => {
  const a = await quick({ fast: F({ L: { II: 0.5, III: 0.5 }, omi: ["Wellens"] }), thorough: F({ L: { II: 1, III: 1 } }) }, 60), b = await quick({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 0.5, III: 0.5 }, omi: ["Wellens"] }) }, 60);
  return [a.big === "YES" && !/not double-checked|reads disagree/i.test(a.all), `fast +0.5 then thorough +1: ${s(a)} '${a.sub}' | fast +1 then thorough +0.5: ${s(b)}`];
});
kase("C40", async () => {
  const lk = (j) => ({ cal: 10, L: { V4: { n: 2, b: [1, 1], j, q: "c", w: "" }, V5: { n: 2, b: [1, 1], j, q: "c", w: "" } } });
  const a = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(0.5) }, 60), b = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk(1) }, 60);
  return [a.dec === "not_met" && b.dec !== "not_met", `second look says median 0.5 but beats [1,1]: ${s(a)} | median 1: ${s(b)}`];
});
kase("C41", async () => {
  const f = (q) => { const x = F({ L: { V4: 2, V5: 2 }, fl: SPIKE(), pm: { qrs: "150" } }); x.pa[4] = "150"; x.qrs_ms = q; return x; };
  const a = await quick({ fast: f(null), thorough: f(null) }, 60), b = await quick({ fast: f(150), thorough: f(150) }, 60);
  return [a.dec === "met" && b.dec === "consult", `spikes, QRS field empty but 150 ms printed twice: ${s(a)} | QRS field 150: ${s(b)}`];
});
kase("C42", async () => {
  const a = await quick({ fast: F({}, { xl: { V3R: [21, "u"], V4R: [21, "u"] } }) }, 60), b = await quick({ fast: F({ L: { V5: 21 } }) }, 60);
  return [a.dec === "not_met" && !/V3R|V4R|believable|20 mm/i.test(a.warnings.join(" ") + a.box), `V3R, V4R +21 mm: ${s(a)} warnings ${a.warnings.length} | V5 +21: ${s(b)}`];
});
kase("C43", async () => {
  const two = (v) => ({ stj: { II: v, III: v }, found: true, read: 2, agree: 2, a: { II: v, III: v }, b: { II: v, III: v }, same: false, errs: [] });
  const A = (st) => ({ fast: F({ L: { II: 1, III: 1 }, pm: st ? { stj: st } : {} }), thorough: F({ L: { II: 1, III: 1 }, pm: st ? { stj: st } : {} }), stjLoc: LOC, stjRead: two(1) });
  const a = await quick(A(T()), 60), a0 = await quick(A(null), 60);
  const tb = { I: 0, II: 1, III: 1, aVR: -0.5, aVL: -0.5, aVF: 1, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 };
  const B = (st) => ({ fast: F({ pm: st ? { stj: st } : {} }), thorough: F({ pm: st ? { stj: st } : {} }), stjLoc: LOC, stjRead: two(0) });
  const b = await quick(B(tb), 60), b0 = await quick(B(null), 60);
  return [a.dec !== a0.dec || b.dec !== b0.dec, `A (II, III +1 confirmed by 2 readers) with an unconfirmed table of zeros: ${s(a)} II=${a.J.II} | without it: ${s(a0)} || B (II, III 0 confirmed) with an unconfirmed table saying +1: ${s(b)} II=${b.J.II} | without it: ${s(b0)}`];
});
kase("C44", async () => {
  const A = () => F({ L: { V4: 1, V5: 1 }, pm: { stj: T() } }), B = () => F({ L: { V4: 1, V5: 1 }, pm: { stj: T({ V4: 1, V5: 1 }) } });
  const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), thorough: F({ L: { V4: 1, V5: 1 } }), stjLoc: { img: -1 } });
  const x = await quick(m([A(), B()]), 60), y = await quick(m([B(), A()]), 60);
  return [x.dec !== y.dec, `reader with printed zeros first: ${s(x)} | reader with printed +1 first: ${s(y)}`];
});
kase("C45", async () => {
  const o = await h.open({ fast: F({ L: { V2: 2, V3: 2 } }), thorough: F({ L: { V2: 2, V3: 2 } }) });
  await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(1200); const r1 = await see(o.page);
  await o.ctx.addInitScript(() => { const orig = IDBObjectStore.prototype.get; window.__idbGate = new Promise((r) => { window.__idbGo = r; });
    IDBObjectStore.prototype.get = function (key) { const req = orig.call(this, key); if (key !== "photos") return req; const fake = {}; req.onsuccess = () => { window.__idbGate.then(() => { fake.result = req.result; if (fake.onsuccess) fake.onsuccess({ target: fake }); }); }; req.onerror = () => { if (fake.onerror) fake.onerror({ target: fake }); }; return fake; }; });
  await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function"); await o.page.waitForTimeout(1000);
  const ageBack = await o.page.evaluate(() => document.getElementById("age").value); await setAge(o.page, 35); await o.page.evaluate(() => window.__idbGo()); await o.page.waitForTimeout(3500);
  const r2 = await see(o.page); await o.ctx.close();
  return [r2.shown && r2.dec === "met" && r2.age === "35", `saved: ${s(r1)} (age 45) | reopened, age back '${ageBack}', changed to 35 before the photos loaded: shown ${r2.shown} ${s(r2)} '${r2.sub}' photos ${r2.thumbs}`];
});
kase("C47", async () => {
  const t2 = T({ V4: 2, V5: 2 }), t0 = T(); const late = async (sc, age) => { let rel; sc.holdStj = new Promise((r) => { rel = r; }); const o = await h.open(sc); await patient(o.page, age, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 16000); const before = await see(o.page); rel(); await o.page.waitForTimeout(6000); const after = await see(o.page); await o.ctx.close(); return [before, after]; };
  const [a1, a2] = await late({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, 60), ac = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, 60);
  const [b1, b2] = await late({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 } }), stjLoc: LOC, stjRead: table(t0, t0) }, 60), bc = await quick({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 } }), stjLoc: LOC, stjRead: table(t0, t0) }, 60);
  const warned = (r) => /printed|STJ|table/i.test(r.warnings.join(" "));
  return [(a2.dec !== ac.dec && !warned(a2)) || (b2.dec !== bc.dec && !warned(b2)), `A flat photo, table +2 arrives late: ${s(a1)} -> ${s(a2)} (warned ${warned(a2)}) | on time: ${s(ac)} || B photo +2, table 0 arrives late: ${s(b1)} -> ${s(b2)} (warned ${warned(b2)}) | on time: ${s(bc)}`];
});
kase("C48", async () => {
  const L10 = LEADS.filter((k) => k !== "V4" && k !== "V5"); const sc = () => ({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 } }) });
  const o = await h.open(sc()); let rel; const g = new Promise((r) => { rel = r; });
  await front(o.page, async (route, body) => { if (body.leads) { await g; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ leads: L10, a: L10, b: L10, errs: [] }) }); return true; } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 20000); const r1 = await see(o.page); rel(); await o.page.waitForTimeout(6000); const r2 = await see(o.page); await o.ctx.close();
  const c = await quick(Object.assign(sc(), { leads: { leads: L10, a: L10, b: L10, errs: [] } }), 60);
  return [r2.dec === "met" && c.dec !== "met", `lead check held: ${s(r1)} '${r1.sub}' | after it answered late (V4, V5 not in the photo): ${s(r2)} '${r2.sub}' | same answer on time: ${s(c)}`];
});
kase("C49", async () => {
  const A = (cal) => F({ L: { V1: 0.5, V5: -0.5 }, omi: ["Precordial swirl"] }, { cal }); const m = (cal) => ({ storage: Object.assign({}, DBL, G(5)), q: { fast: [A(cal), A(cal)] }, fast: A(cal), thorough: F({}, { cal }) });
  const x = await quick(m(null), 60), y = await quick(m(5), 60);
  const S2 = (cal) => F({ bbb: "LBBB", qrs_ms: 150, L: { V5: [0.5, "u", "i", "n", 1, 0, "+", 4] }, omi: ["Modified Sgarbossa"] }, { cal }); const m2 = (cal) => ({ storage: Object.assign({}, DBL, G(5)), q: { fast: [S2(cal), S2(cal)] }, fast: S2(cal), thorough: S2(cal) });
  const x2 = await quick(m2(null), 60), y2 = await quick(m2(5), 60); const sg = (r) => (r.checks.find((c) => /Sgarbossa/.test(c)) || "").slice(0, 60);
  return [x.dec !== y.dec || sg(x2) !== sg(y2), `swirl, pulse not seen (crew gain 5): ${s(x)} V1=${x.J.V1} | pulse seen 5: ${s(y)} V1=${y.J.V1} || Sgarbossa: '${sg(x2)}' | '${sg(y2)}'`];
});
kase("C50", async () => {
  const f = (v) => F({ L: { II: 2, III: 2 }, vis: v }); const low = ["I", "ii", "iii", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
  const a = await quick({ fast: f(low), thorough: f(low) }, 60), b = await quick({ fast: f(LEADS), thorough: f(LEADS) }, 60);
  return [a.dec !== b.dec, `lead list with lowercase ii, iii: ${s(a)} II=${a.J.II} | uppercase: ${s(b)}`];
});
await go();
