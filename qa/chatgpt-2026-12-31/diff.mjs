// Differential check: the same scripted readings on the old app and the new app. Every difference must be an intended one.
import { start, report, lead, LEADS } from "/home/claude/ecgvision/tests/harness.mjs";
const F = (o = {}, x = {}) => { const f = report(o); for (const k of Object.keys(x)) f[k] = x[k]; return f; };
const C = []; const add = (name, age, sex, o, x, extra = {}) => C.push({ name, age, sex, sc: () => Object.assign({ fast: F(o, x) }, extra) });
const fl = (i) => { const a = [null, 0, 0, 0, 0, 0, 0, 0, 0]; a[i] = 1; return a; };
for (const sex of ["Male", "Female"]) for (const age of [16, 25, 39, 40, 70]) for (const v of [1, 1.5, 2, 2.5, 3]) add(`V2V3 ${v}`, age, sex, { L: { V2: v, V3: v } });
for (const v of [0.5, 0.9, 1, 1.5, 3]) { add(`inf ${v}`, 60, "Male", { L: { II: v, III: v, aVF: v } }); add(`lat ${v}`, 60, "Female", { L: { I: v, aVL: v } }); add(`V4V5 ${v}`, 50, "Male", { L: { V4: v, V5: v } }); add(`single V5 ${v}`, 50, "Male", { L: { V5: v } }); }
for (const g of [5, 20]) for (const b of [1, 2, 4]) add(`gain${g} inf ${b} boxes`, 60, "Male", { L: { II: b, III: b } }, { cal: g }, { storage: { "eqg-paper": JSON.stringify({ speed: 25, gain: g }) } });
add("LBBB + STE", 60, "Male", { bbb: "LBBB", qrs_ms: 150, L: { V1: lead(3, "u", "-", 20), V2: lead(4, "u", "-", 25) } }); add("RBBB + inf", 60, "Male", { bbb: "RBBB", qrs_ms: 130, L: { II: 2, III: 2 } }); add("LVH + V5V6", 60, "Male", { lvh: 1, L: { V5: 2, V6: 2 } });
add("paced wide", 60, "Male", { rc: "paced", qrs_ms: 160, L: { II: 2, III: 2 } }); add("paced narrow", 60, "Male", { rc: "paced", qrs_ms: 90, L: { II: 2, III: 3, aVF: 2.5 } });
for (const i of [2, 3, 4, 5]) { add(`flag${i} cutoff`, 60, "Male", { fl: fl(i), L: { V2: 2, V3: 2 } }); add(`flag${i} clear`, 60, "Male", { fl: fl(i), L: { V2: 3, V3: 3.5 } }); }
add("post dep upright", 60, "Male", { L: { V1: -1, V2: -1.5, V3: -1 } }); add("post dep inverted", 60, "Male", { L: { V1: lead(-2, "i"), V2: lead(-2, "i"), V3: lead(-2, "i") } });
add("(iv)", 60, "Male", { L: { I: -1, II: -1, aVL: -1, V4: -1, V5: -1.5, V6: -1.5, aVR: lead(1, "i", "-") } }); add("(iv) -0.9", 60, "Male", { L: { I: -0.9, II: -0.9, aVL: -0.9, V4: -0.9, V5: -0.9, V6: -0.9, aVR: lead(1, "i", "-") } });
add("V7V8", 60, "Male", {}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }); add("V8V9 + dep", 60, "Male", { L: { V1: -1, V2: -1 } }, { xl: { V8: [0.5, "u"], V9: [1, "u"] } }); add("V3RV4R", 60, "Male", {}, { xl: { V3R: [1, "u"], V4R: [1, "u"] } }); add("V4R", 60, "Male", {}, { xl: { V4R: [1, "u"] } }); add("V7V9", 60, "Male", {}, { xl: { V7: [0.5, "u"], V8: [0, "u"], V9: [0.5, "u"] } }); add("V7 only", 60, "Male", {}, { xl: { V7: [0.5, "u"] } });
add("3 missing", 60, "Male", { L: { V4: null, V5: null, V6: null } }); add("1 missing + inf", 60, "Male", { L: { II: 2, III: 3, aVF: 2.5, V6: null } }); add("neighbour missing", 60, "Male", { L: { V2: 2.5, V4: 2, V3: null } }); add("none readable", 60, "Male", { L: Object.fromEntries(LEADS.map((k) => [k, null])) });
add("hyperacute confirmed", 60, "Male", { L: { V2: lead(0.5, "h"), V3: lead(0.5, "h"), V4: lead(0.5, "h") }, omi: ["Hyperacute T-wave"] }); add("wellens named", 60, "Male", { omi: ["Wellens pattern A"] }); add("normal", 60, "Male", {}); add("normal F", 30, "Female", {});
add("noisy flat", 60, "Male", {}, { qa: [0, "Severe noise"] }); add("noisy inf", 60, "Male", { L: { II: 2, III: 3 } }, { qa: [0, "Severe noise"] }); add("noisy text only", 60, "Male", {}, { qa: [1, "some baseline wander"] });
add("mon STEMI", 60, "Male", { pm: { interp: ["Abnormal ECG", "*** MEETS ST ELEVATION MI CRITERIA ***"] } }); add("mon normal + YES", 60, "Male", { L: { II: 2, III: 2 }, pm: { interp: ["Normal ECG"] } }); add("mon LBBB", 60, "Male", { L: { II: 2, III: 2 }, pm: { interp: ["Sinus rhythm", "Left bundle branch block"] } }); add("mon possible LVH", 60, "Male", { L: { II: 2, III: 2 }, pm: { interp: ["Possible left ventricular hypertrophy"] } });
add("child 10 STEMI", 10, "Male", { L: { II: 2, III: 3 } }); add("child 15 flat", 15, "Female", {});
async function all(app) { const h = await start(app); const out = new Array(C.length); let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < C.length) { const n = i++, c = C[n]; try { const { page, ctx } = await h.open(c.sc()); await h.analyze(page, String(c.age), c.sex); const r = await h.settle(page, 8000); const big = await page.evaluate(() => (document.querySelector("#report .stemi .a") || {}).textContent || ""); out[n] = `${big} | ${r.decision} | ${r.criterion}`; await ctx.close(); } catch (e) { out[n] = "ERR " + String(e.message).split("\n")[0].slice(0, 80); } } }));
  await h.close(); return out; }
const [a, b] = [await all("/tmp/v77"), await all("/home/claude/ecgvision")]; let same = 0;
C.forEach((c, n) => { if (a[n] === b[n]) same++; else console.log(`DIFF ${c.name} (${c.sex[0]}${c.age})\n   old: ${a[n]}\n   new: ${b[n]}`); });
console.log(`\n${same} of ${C.length} the same`);
