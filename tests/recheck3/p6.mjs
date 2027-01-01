// R3 part 6: extra attacks and "new problem" checks that do not belong to one finding. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, FL, PA, see, patient, add, tap, done, idle, settle, quick, run, runX, s, sub, kase, pic, omiOf, confOf, short, around, both, setAge, setSex, clearAge, nul, kinds, dis, reopen, waitShown, newPatient, front } = X;
// H73.c: one of the two Double-check readers rates the tracing "not safely measurable", both see II,III +3, the second read is clean
kase("H73.c", async () => {
  const A = () => F({ L: { II: 3, III: 3 } }), B = () => F({ L: { II: 3, III: 3 }, qa: [0, "Severe noise, baseline cannot be placed"] });
  const [x, y] = await both(A, B, A); const told = (r) => /not (be )?(safely )?measur|noise|one reader/i.test(r.warnings.join(" ") + " " + r.omni + " " + r.hand + " " + r.conf.why.join(" "));
  return [(x.dec === "met" && !told(x)) || (y.dec === "met" && !told(y)) || x.dec !== y.dec, `reader B: "not safely measurable", both readers and the second read II,III +3: order A,B ${sub(x)}, the unsafe rating is still named anywhere ${told(x)} | order B,A ${sub(y)}, named ${told(y)}`];
});
// H73.d: the same, but the second read ALSO rates it not measurable
kase("H73.d", async () => {
  const A = () => F({ L: { II: 3, III: 3 } }), B = () => F({ L: { II: 3, III: 3 }, qa: [0, "Severe noise"] }); const [x, y] = await both(A, B, B);
  return [x.dec === "met" || y.dec === "met", `second read also "not safely measurable": order A,B ${sub(x)} | B,A ${sub(y)}`];
});
// N.1: a printed-table check that answers LATE while the age is empty, or while there is no connection
kase("N.1", async () => {
  const t = T({ V4: 2, V5: 2 }); const mk = async () => { let rel; const gate = new Promise((r) => { rel = r; }); const o = await h.open({ fast: F({}), thorough: F({}), stjLoc: { img: 0, box: [0, 0, 1, 1], rot: 0 }, stjRead: table(t, t), holdStj: gate }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); return { o, rel }; };
  const a = await mk(); const r0 = await see(a.o.page); await clearAge(a.o.page); const n0 = a.o.log.posts.filter((p) => p.prompt).length; a.rel(); await a.o.page.waitForTimeout(6000); const r1 = await see(a.o.page); const sent = a.o.log.posts.filter((p) => p.prompt).length - n0;
  await setAge(a.o.page, 55); await a.o.page.waitForTimeout(2500); await idle(a.o.page).catch(() => {}); await settle(a.o.page).catch(() => {}); const r2 = await see(a.o.page); await a.o.ctx.close();
  const b = await mk(); await b.o.ctx.setOffline(true); await b.o.page.evaluate(() => window.dispatchEvent(new Event("offline"))); b.rel(); await b.o.page.waitForTimeout(6000); const r3 = await see(b.o.page); await b.o.ctx.close();
  return [(r2.shown && r2.dec === "not_met" && r2.ver === 0) ? true : null, `first result (table check still waiting): ${sub(r0)} | age cleared, then the check answers (V4,V5 +2 confirmed): reads started with NO age ${sent}; on screen: shown ${r1.shown}, status "${short(r1.status, 90)}" | age 55 entered again: shown ${r2.shown} ${r2.shown ? sub(r2) + " (verified " + r2.ver + ")" : 'status "' + short(r2.status, 90) + '"'} | the check answers while the phone has no connection: result shown ${r3.shown}, status "${short(r3.status, 110)}"`];
});
// N.2: nothing of patient A shows for patient B when A's Double-check reader 2 is still running (its reader 1 is kept on the server now)
kase("N.2", async () => {
  const sc = { storage: DBL, hold: { fast: true }, q: { fast: [F({ L: { II: 3, III: 3 } }), F({ L: { II: 3, III: 3 } }), F({}), F({})] }, fast: F({}), thorough: F({}) }; const o = await h.open(sc);
  await patient(o.page, 70, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(600); await tap(o.page); await o.page.waitForTimeout(3000);
  await newPatient(o.page); await patient(o.page, 30, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(500); sc.hold.fast = false; await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page);
  await reopen(o.page); await waitShown(o.page); const r2 = await see(o.page); await o.ctx.close();
  return [r.dec === "met" || r2.dec === "met" || r.age !== "30", `patient A (70 M, both readers II,III +3) left while reading; patient B (30 F, flat): ${sub(r)}, patient on the card ${r.age} ${r.sex} | app reopened: ${r2.shown ? sub(r2) : "no result"} (${r2.age} ${r2.sex})`];
});
// N.3: decisions that v7.11 moves from Consult to YES on purpose (owner should know): listed with both versions by running this case on each folder
kase("N.3", async () => {
  const one = async (o, x, age = 60, sc = {}) => { const f = () => F(o, x); const r = await quick(Object.assign({ fast: f(), thorough: f() }, sc), age); return r.big; };
  const a = await one({ bbb: "bifascicular", qrs_ms: 150, fl: FL({ 6: 1 }), L: { V4: 2, V5: 2 } }), b = await one({ rc: "paced", qrs_ms: 90, L: { V4: 2, V5: 2 }, pm: { interp: ["Atrial paced rhythm"] } }), c = await one({ fl: FL({ 5: 1 }), L: { V4: 1, V5: 1 } }, { xl: { V3R: [1, "u"], V4R: [1, "u"] } }), d = await one({ fl: FL({ 4: 1 }), L: { II: 1, III: 1, I: -1, aVL: -1, V2: -1, V3: -1, V4: -1, V5: -1, V6: -1, aVR: lead(1, "i", "-") } });
  const tb = { stj: { V4: 1, V5: 1 }, found: true, read: 2, agree: 2, a: { V4: 1, V5: 1 }, b: { V4: 1, V5: 1 }, same: false, errs: [] }; const e = await one({ L: { V4: 1, V5: 1, II: 2, III: 2 }, pm: { interp: ["Normal ECG"], stj: { V4: 1, V5: 1 } } }, {}, 60, { stjLoc: LOC, stjRead: tb });
  const g = await one({ rc: "sinus", qrs_ms: 90, L: { V4: 2, V5: 2 }, pm: { interp: ["Atrial-sensed, V-paced rhythm"] } }), k = await one({ rc: "sinus", qrs_ms: 90, L: { V4: 2, V5: 2 }, pm: { interp: ["Atrial paced rhythm", "Ventricular paced complexes"] } });
  return [null, `pacing spikes + QRS 150 + bifascicular block + V4,V5 +2: ${a} | narrow QRS, "Atrial paced rhythm" printed, V4,V5 +2: ${b} | early repol, V4,V5 +1 AND V3R,V4R +1 (all exactly at their cut-offs): ${c} | pericarditis flag, II,III +1 and left-main picture exactly at its cut-offs: ${d} | monitor "Normal ECG", V4,V5 confirmed +1, II,III +2 photo only: ${e} | narrow QRS read, monitor prints "Atrial-sensed, V-paced rhythm": ${g} | monitor prints "Atrial paced rhythm" + "Ventricular paced complexes": ${k}`];
});
