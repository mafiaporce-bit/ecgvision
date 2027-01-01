// Second ChatGPT report (95 findings on v7.6): High findings H50–H74, repeated on the current app (v7.9 frozen copy).
// Each case returns [true = still there, false = not there any more, null = cannot tell] and what was seen. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, see, patient, add, tap, done, idle, settle, quick, run, runX, s, kase, go, front, wait, pic, newPatient, clearAge, calc, card, nul, fs, path, APP } = X;
const SPIKE = () => [null, 0, 0, 0, 0, 0, 1, 0, 0], EROL = () => [null, 0, 0, 0, 0, 1, 0, 0, 0];
const PA = (o = {}) => { const a = ["72", "regular", "present", "150", "90", "400/420", "normal"]; for (const k of Object.keys(o)) a[k] = o[k]; return a; };
const type = (page, t, vals) => page.evaluate(([t, vals]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); const i = c.querySelectorAll("input"); vals.forEach((v, k) => { if (v === null) return; i[k].value = v; i[k].dispatchEvent(new Event("input", { bubbles: true })); }); }, [t, vals]);
const pickQ = (page, t, q, b) => page.evaluate(([t, q, b]) => { const c = [...document.querySelectorAll("#page-calc .card.cc")].find((x) => x.querySelector("h3").textContent.includes(t)); c.querySelectorAll(".cq")[q].querySelectorAll("button")[b].click(); }, [t, q, b]);
const conf = (page) => page.evaluate(() => { const d = window.__last() || {}; return d._conf ? { score: d._conf.score, level: d._conf.level, why: d._conf.why } : null; });
const short = (t, n = 90) => String(t || "").replace(/\s+/g, " ").slice(0, n);
const around = (t, re, n = 110) => { const m = re.exec(t || ""); return m ? short(t.slice(Math.max(0, m.index - 30), m.index + n), n + 30) : "(not in the report)"; };
const SRC = APP || "/home/claude/atc/v79";

kase("H50", async () => {
  const one = async (g, j, q) => { const o = await run({ storage: G(g), fast: F({ L: { V2: j, V3: j, V4: lead(j, "u", "+", q) }, pm: { qtc: "360/410" } }, { cal: g, pa: PA({ 5: "360/410" }) }) }, 60); const r = await see(o.page); await calc(o.page); const t = "Subtle anterior"; const before = await card(o.page, t); await type(o.page, t, [null, "15", null, "1.5"]); const after = await card(o.page, t); await o.ctx.close(); return { v4: before.inp[2], qtc: before.inp[0], res: short(after.res, 40), txt: after.text, J: r.J.V4 }; };
  const a = await one(10, 0.5, 6), b = await one(20, 1, 12);
  return [a.v4 !== b.v4 || a.res !== b.res, `gain 10 (V4 R 6 boxes): V4 field '${a.v4}', QTc '${a.qtc}', ${a.res} | gain 20 (12 boxes = same voltage): V4 field '${b.v4}', ${b.res} | V4 J shown ${a.J} / ${b.J}`];
});
kase("H51", async () => {
  const hold = { thorough: true }; const A = () => F({ L: { II: 22, III: 22 } }), B = () => F({}); const o = await h.open({ storage: DBL, hold, q: { fast: [A(), B()] }, fast: B(), thorough: B() });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1500); const r1 = await see(o.page);
  const raw = await o.page.evaluate(() => { const d = window.__last() || {}; return [d.leads && d.leads.II && d.leads.II.j_mm, (d._disagree || []).join("; ")]; });
  hold.thorough = false; await settle(o.page); const r2 = await see(o.page); const kinds = o.log.posts.map((p) => p.kind).filter(Boolean); await o.ctx.close();
  const c = await quick({ fast: A(), thorough: A() }, 60); const said = (r) => /believable|over 20|not a measurement/i.test(r.warnings.join(" ") + " " + r.crit + " " + r.box);
  return [r1.big === "Possible STEMI" && r1.J.II === 11 && !said(r1), `interim (thorough held): box '${r1.big}' '${r1.sub}', II shown +${r1.J.II} mm (22 and 0 averaged), check line '${short(r1.checks[0], 70)}', "not believable" warning ${said(r1)}, disagree [${short(raw[1], 40)}] | after the flat thorough read: ${s(r2)}; reads ${kinds} | control, ONE reader with +22: ${s(c)} II=${c.J.II}`];
});
kase("H52", async () => {
  const f = () => F({ bbb: "LBBB", qrs_ms: 150, L: { V4: lead(1, "u", "+", 10) }, omi: ["Modified Sgarbossa"] }); const r = await quick({ fast: f(), thorough: f() }, 60);
  const sg = r.checks.find((c) => /Sgarbossa/.test(c)) || "", lone = /At the cut-off: V4/.test(r.all) && /not called ST elevation/.test(r.all);
  return [/SEEN|concordant/i.test(sg) && lone, `${s(r)}; Sgarbossa line '${short(sg, 90)}'; lone-lead note: ${around(r.all, /At the cut-off/, 150)}`];
});
kase("H53", async () => {
  const A = () => F({}), B = () => F({}, { xl: { V3R: [2, "u"], V4R: [2, "u"] } }); const m = (q) => ({ storage: DBL, q: { fast: q }, fast: A(), thorough: B() });
  const x = await quick(m([A(), B()]), 60), y = await quick(m([B(), A()]), 60); const th = (r) => r.posts.filter((k) => k === "thorough").length;
  return [x.dec !== y.dec || th(x) !== th(y), `reader without extra leads first: ${s(x)} '${x.sub}', thorough reads ${th(x)} | reader with V3R, V4R +2 first: ${s(y)} '${y.sub}', thorough reads ${th(y)}`];
});
kase("H54", async () => {
  const A = () => F({ L: { I: 3 } }), B = () => F({ L: { aVL: 3 } }), Tq = () => F({ L: { I: 1.5, aVL: 1.5 } });
  const r = await quick({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: Tq() }, 60);
  const a1 = await quick({ fast: A() }, 60), b1 = await quick({ fast: B() }, 60);
  return [r.big === "YES" && /confirmed by 2 reads/.test(r.sub), `Double-check (A: I +3 only, B: aVL +3 only, thorough I, aVL +1.5): ${s(r)} '${r.sub}'; I=${r.J.I} aVL=${r.J.aVL} | A alone: ${s(a1)} | B alone: ${s(b1)}`];
});
kase("H55", async () => {
  const f = (bbb) => F({ bbb, qrs_ms: 150, fl: SPIKE(), L: { V4: 2, V5: 2 } }); const a = await quick({ fast: f("bifascicular"), thorough: f("bifascicular") }, 60), b = await quick({ fast: f("RBBB"), thorough: f("RBBB") }, 60);
  const ck = (r) => r.checks.filter((c) => /\((v|vi)\)/.test(c)).map((c) => c.slice(4, 30)).join(" + ");
  return [a.dec !== b.dec, `spikes, QRS 150, V4 V5 +2, bbb=bifascicular: ${s(a)} [${ck(a)}] | bbb=RBBB: ${s(b)} [${ck(b)}]`];
});
kase("H56", async () => {
  const o = await run({ fast: F({ rate: 60, fl: [566, 0, 0, 0, 0, 0, 0, 0, 0], pm: { hr: "120", qtc: "400/566" } }, { pa: PA({ 0: "60", 5: "400/566" }) }) }, 60); const r = await see(o.page); await calc(o.page);
  const q1 = await card(o.page, "QTc"); const w = "Wells"; await pickQ(o.page, w, 0, 1); for (const i of [1, 3, 4, 5, 6]) await pickQ(o.page, w, i, 0); const w1 = await card(o.page, w); const note = await o.page.evaluate(() => (document.getElementById("calcNote") || {}).textContent || "");
  await type(o.page, "QTc", [null, "120"]); const q2 = await card(o.page, "QTc"); await pickQ(o.page, w, 2, 1); const w2 = await card(o.page, w); await o.ctx.close();
  const flagged = /120|disagree|conflict|differ/i.test(q1.text.replace(q1.res, "") + note) || /disagree|conflict|rate.*differ|120/i.test(q1.res.replace(/566/g, ""));
  return [/Within normal limits/.test(q1.res) && /566/.test(q1.res) && q1.inp[1] === "60" && !flagged, `QTc card filled QT ${q1.inp[0]}, rate ${q1.inp[1]} (monitor printed 120): '${short(q1.res, 130)}' | Wells rate answer '${w1.sel[2]}': ${short(w1.res, 28)} | control rate 120: '${short(q2.res, 70)}', Wells ${short(w2.res, 26)} | main page QTc alert: ${/Prolonged QTc/.test(r.all)}`];
});
kase("H57", async () => {
  const o = await run({ fast: F({ bbb: "LAFB", qrs_ms: 100 }, { pa: PA({ 4: "100", 5: "" }) }) }, 50); const r = await see(o.page); await calc(o.page); const t = "HEART";
  await pickQ(o.page, t, 0, 1); await pickQ(o.page, t, 3, 1); await pickQ(o.page, t, 4, 1); const a = await card(o.page, t); await pickQ(o.page, t, 1, 1); const b = await card(o.page, t); await o.ctx.close();
  const c = await run({ fast: F({ bbb: "RBBB", qrs_ms: 130 }) }, 50); await calc(c.page); const cc = await card(c.page, t); await c.ctx.close();
  return [a.sel[1] === "Normal" && /HEART 3 /.test(a.res), `LAFB: ECG item filled as '${a.sel[1]}', ${short(a.res, 30)} | with ECG +1: ${short(b.res, 34)} | control RBBB: ECG item '${short(cc.sel[1], 30)}' | main page: ${s(r)}`];
});
kase("H58", async () => {
  const f = (q) => F({ rate: 94, fl: [q, 0, 0, 0, 0, 0, 0, 0, 0], pm: { hr: "94", qtc: "400/501" } }, { pa: PA({ 0: "94", 5: "400/501" }) });
  const o = await run({ fast: f(null) }, 60); const a = await see(o.page); await calc(o.page); const q = await card(o.page, "QTc"); await o.ctx.close(); const b = await quick({ fast: f(501) }, 60);
  const al = (r) => /Prolonged QTc/.test(r.all);
  return [!al(a) && al(b) && /≥ 500/.test(q.res), `printed 400/501, QTc flag empty: main 'Prolonged QTc' alert ${al(a)}; calculator '${short(q.res, 80)}' | same with the flag 501: alert ${al(b)}`];
});
kase("H59", async () => {
  const A = () => F({ rate: 60, L: { V2: 0.5, V3: 0.5, V4: lead(0.5, "u", "+", 12) }, pm: { qtc: "400/400" } }, { pa: PA({ 0: "60", 5: "400/400" }) });
  const B = () => F({ rate: 60, L: { V2: 0.5, V3: 0.5, V4: lead(0.5, "u", "+", 12) }, fl: [510, 0, 0, 0, 0, 0, 0, 0, 0], pm: { qtc: "510/510" } }, { pa: PA({ 0: "60", 5: "510/510" }) });
  const one = async (q) => { const o = await run({ storage: DBL, q: { fast: q }, fast: A(), thorough: A() }, 50); const r = await see(o.page); const dis = await o.page.evaluate(() => ((window.__last() || {})._disagree || []).join("; ")); await calc(o.page); await type(o.page, "Subtle anterior", [null, "15", null, "1.5"]); const sm = await card(o.page, "Subtle anterior"), qt = await card(o.page, "QTc"); await o.ctx.close(); return { sm: short(sm.res, 14), smq: sm.inp[0], qt: short(qt.res, 60), dis, al: /Prolonged QTc/.test(r.all), warn: /QTc[^.]{0,80}(disagree|differ|400|510)[^.]{0,60}(disagree|differ|vs)/i.test(r.all) }; };
  const x = await one([A(), B()]), y = await one([B(), A()]);
  return [(x.sm !== y.sm || x.qt !== y.qt) && !/qtc|QT/i.test(x.dis + y.dis), `reader 400/400 first: Smith QTc ${x.smq} → ${x.sm}; QTc card '${x.qt}'; main alert ${x.al}; disagree [${short(x.dis, 50)}] | reader 510/510 first: Smith QTc ${y.smq} → ${y.sm}; QTc card '${y.qt}'; main alert ${y.al}; disagree [${short(y.dis, 50)}]`];
});
kase("H60", async () => {
  const hold = { thorough: true }; const o = await h.open({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({}), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForFunction(() => !!(window.__last() || {})._logId, null, { timeout: 10000 }).catch(() => {});
  const r1 = await see(o.page); const id1 = await o.page.evaluate(() => (window.__last() || {})._logId || "");
  const clickNot = () => o.page.evaluate(() => { const b = [...document.querySelectorAll("#report .card.review .opt")].find((x) => /Not STEMI/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
  const c1 = await clickNot(); await o.page.waitForTimeout(700); hold.thorough = false; await settle(o.page); await o.page.waitForTimeout(1500);
  const r2 = await see(o.page); const id2 = await o.page.evaluate(() => (window.__last() || {})._logId || ""); const rid = await o.page.evaluate(() => (window.__last() || {})._rid || "");
  const c2 = await clickNot(); await o.page.waitForTimeout(800); const L = o.log.lessons || []; await o.ctx.close();
  const logs = L.filter((b) => b.verdict === "log"), ups = L.filter((b) => b.verdict === "update"), refs = L.filter((b) => b.verdict === "reference"); const refIds = [...new Set(refs.map((b) => b.id))];
  return [logs.length >= 2 || refIds.length >= 2, `first: '${r1.big}' (log id ${id1}, review button ${c1}) → final ${s(r2)} (log id ${id2}, button ${c2}); read #${rid}; posts to the log: ${logs.length} new entr${logs.length === 1 ? "y" : "ies"} [${logs.map((b) => b.entry.decision)}], ${ups.length} update(s) [${ups.map((b) => b.id + ":" + b.entry.decision)}], ${refs.length} confirmed answers on ids [${refs.map((b) => b.id)}]`];
});
kase("H61", async () => {
  const hold = { thorough: true }; const f = () => F({ L: { V4: 2, V5: 2 }, fl: EROL() }); const o = await h.open({ fast: f(), thorough: f(), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(1500); const r = await see(o.page); hold.thorough = false; await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  const bad = /Activation stands/.test(r.all) || r.warnings.some((w) => /Activation stands/.test(w));
  return [r.big === "Possible STEMI" && bad, `pending: box '${r.big}' '${r.sub}'; mimic warning: '${short(r.warnings.find((w) => /mimic/i.test(w)) || "(none)", 170)}'; handover '${(r.hand.match(/Decision: [^·]*/) || [""])[0]}' | final: ${s(r2)}`];
});
kase("H62", async () => {
  const f = (bbb) => F({ rc: "paced", qrs_ms: 150, bbb }, { pa: PA({ 4: "150" }) }); const one = async (bbb) => { const o = await run({ storage: DBL, q: { fast: [f(bbb), f(bbb)] }, fast: f(bbb), thorough: f(bbb) }, 60); const r = await see(o.page); const c = await conf(o.page); await o.ctx.close(); return { r, c }; };
  const a = await one("none"), b = await one("paced");
  return [a.c && b.c && a.c.score !== b.c.score, `rhythm paced, QRS 150, bbb=none: ${s(a.r)}, confidence ${a.c && a.c.level} ${a.c && a.c.score}% | bbb=paced: ${s(b.r)}, confidence ${b.c && b.c.level} ${b.c && b.c.score}% (${short(((b.c || {}).why || []).find((w) => /Paced|LBBB/.test(w)) || "", 60)})`];
});
kase("H63", async () => {
  const limb = ["I", "II", "III", "aVR", "aVL", "aVF"], chest = ["V1", "V2", "V3", "V4", "V5", "V6"]; const A = () => F({ L: Object.fromEntries(chest.map((k) => [k, null])) }), B = () => F({ L: Object.fromEntries(limb.map((k) => [k, null])) });
  const o = await run({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: A() }, 60); const r = await see(o.page); const c = await conf(o.page); await o.ctx.close();
  const agreed = ((c || {}).why || []).find((w) => /Two independent reads/.test(w)) || "";
  return [r.dec === "not_met" && !!agreed && c.score >= 90, `A read only the limb leads, B only V1–V6: ${s(r)}; confidence ${c && c.level} ${c && c.score}%; why: '${short(agreed, 70)}'`];
});
kase("H64", async () => {
  const r = await quick({ fast: F({ L: { V4: 2, V5: 2 } }), thorough: F({ L: { V4: 2, V5: 2 }, pm: { interp: ["Normal ECG"] } }) }, 60);
  const wrong = /deeper read did not see ST elevation|deeper read of the same photo did not/.test(r.all);
  return [r.dec === "consult" && wrong, `${s(r)}; V4=${r.J.V4} V5=${r.J.V5}; update note: ${around(r.all, /Fast read said YES|Reads disagree|deeper read/, 170)}`];
});
kase("H65", async () => {
  const f = () => F({ omi: ["Posterior OMI"] }); const r = await quick({ fast: f(), thorough: f() }, 60); const c = await quick({ fast: F({}) }, 60);
  return [/Record posterior leads V7–V9: ST depression in V1–V3/.test(r.all), `${s(r)}; V1–V3 = ${r.J.V1}, ${r.J.V2}, ${r.J.V3}; next steps: ${around(r.all, /Record posterior leads/, 120)} | control without the name: ${/Record posterior leads/.test(c.all) ? "also shown" : "not shown"}`];
});
kase("H66", async () => {
  const o = await run({ fast: F({ L: { V4: 1, V5: 1 } }), thorough: F({ L: { V4: 2, V5: 2 } }) }, 60); const r = await see(o.page);
  const tiles = await o.page.evaluate(() => { const cls = {}; document.querySelectorAll("#report .leadmap .lead").forEach((x) => { const k = x.querySelector("b").textContent; if (k === "V4" || k === "V5") cls[k] = x.className + ": " + x.innerText.replace(/\n+/g, " "); }); return cls; }); await o.ctx.close();
  const no = /No lead meets threshold/.test(r.all);
  return [r.big === "YES" && no, `${s(r)} '${r.sub}'; V4=${r.J.V4} V5=${r.J.V5}; under 'Lead-by-lead read' the app says: '${around(r.all, /No lead meets threshold|\d+ leads? meets? threshold/, 50).replace(/^.*Lead-by-lead read/, "")}'; tiles ${short(JSON.stringify(tiles), 190)}`];
});

// ---- offline worker (sw.js) in Node with stand-in caches and network (same approach as tests/sw.test.mjs)
const swCode = fs.readFileSync(path.join(SRC, "sw.js"), "utf8");
const pg = (txt, status = 200, ct = "text/html") => ({ ok: status >= 200 && status < 300, status, type: "basic", body: txt, ct, headers: { get: (k) => (String(k).toLowerCase() === "content-type" ? ct : null) }, clone() { return pg(txt, status, ct); } });
function world(net, savedPage, opt = {}) {
  const store = new Map(); if (savedPage) store.set("/index.html", pg(savedPage)); const flags = { skip: 0 };
  const key = (k) => (typeof k === "string" ? k : new URL(k.url).pathname);
  const cache = { put: async (k, v) => { if (opt.putFails) { const e = new Error("QuotaExceededError"); e.name = "QuotaExceededError"; throw e; } store.set(key(k), v); }, addAll: async (l) => { for (const k of l) { if (opt.missing && opt.missing.includes(k)) throw new TypeError("Request failed: " + k); if (opt.files && !fs.existsSync(path.join(SRC, k))) throw new TypeError("Request failed (404): " + k); store.set(k, pg("shell " + k)); } } };
  const caches = { open: async () => cache, match: async (k) => { if (opt.matchFails) throw new Error("cache read failed"); return store.get(key(k)); }, keys: async () => [], delete: async () => true };
  const handlers = {}; const self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => { flags.skip++; }, clients: { claim: async () => {} } };
  let calls = 0; const fetchX = (...a) => { calls++; return net(...a); };
  new Function("self", "caches", "fetch", "location", "setTimeout", "clearTimeout", swCode)(self, caches, fetchX, { origin: "https://app.test" }, (f, ms) => setTimeout(f, ms / 20), clearTimeout);
  const nav = async (url, mode = "navigate") => { let answer, called = false; const bg = [];
    handlers.fetch({ request: { url, method: "GET", mode }, respondWith: (p) => { called = true; answer = Promise.resolve(p); }, waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) });
    const res = called ? await answer.catch((e) => ({ failed: String(e) })) : null; await Promise.all(bg); return res; };
  const install = async () => { let p; handlers.install({ waitUntil: (x) => { p = x; } }); try { await p; return "installed"; } catch (e) { return "install FAILED (" + String(e.message || e).slice(0, 50) + ")"; } };
  return { store, nav, install, flags, calls: () => calls };
}
const offline = async () => { throw new Error("offline"); };
kase("H67", async () => {
  const need = ["/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-48.png"]; const man = JSON.parse(fs.readFileSync(path.join(SRC, "manifest.webmanifest"), "utf8")); const icons = (man.icons || []).map((i) => i.src);
  const gone = [...new Set(need.concat(icons))].filter((f) => !fs.existsSync(path.join(SRC, f)));
  const w = world(offline, null, { files: true }); const real = await w.install(); const w2 = world(offline, null, { missing: ["/favicon-48.png"] }); const one = await w2.install();
  return [gone.length > 0, `files the worker and the manifest need that are missing from the v7.9 folder: ${gone.length ? gone.join(", ") : "none (all " + [...new Set(need.concat(icons))].length + " are there)"}; install with the real folder: ${real}, skipWaiting called ${w.flags.skip}x | if ONE icon answered 404: ${one}, skipWaiting ${w2.flags.skip}x, page saved: ${w2.store.has("/index.html")} (install is still all-or-nothing)`];
});
kase("H68", async () => {
  const w = world(async () => pg('{"name":"EMS Quick ECG Guide"}', 200, "application/manifest+json"), "<html>APP</html>"); await w.nav("https://app.test/manifest.webmanifest"); const w1 = world(offline, null); w1.store.set("/index.html", w.store.get("/index.html")); const r1 = await w1.nav("https://app.test/");
  const v = world(async () => pg("", 204), "<html>APP</html>"); await v.nav("https://app.test/"); const v1 = world(offline, null); v1.store.set("/index.html", v.store.get("/index.html")); const r2 = await v1.nav("https://app.test/");
  const c = world(async () => pg("Service unavailable", 503), "<html>APP</html>"); await c.nav("https://app.test/"); const cs = c.store.get("/index.html").body;
  return [r1.body !== "<html>APP</html>" || r2.body !== "<html>APP</html>", `after opening /manifest.webmanifest as a page (200, JSON), offline '/' gives: '${short(r1.body, 40)}' (${r1.ct}) | after '/' answered 204 (empty), offline '/' gives: status ${r2.status} body '${r2.body}' | control 503: saved page stays '${cs}'`];
});
kase("H69", async () => {
  const live = async () => pg("LIVE"); const a = await world(live, "SAVED", { putFails: true }).nav("https://app.test/"), b = await world(live, null, { putFails: true }).nav("https://app.test/");
  const w = world(live, "SAVED", { matchFails: true }); const c = await w.nav("https://app.test/"); const ok = await world(live, "SAVED").nav("https://app.test/");
  const t = (r) => (r && r.failed ? "FAILS (" + short(r.failed, 40) + ")" : r ? "'" + r.body + "'" : "no answer");
  return [a.body !== "LIVE" || !!b.failed || !!c.failed, `network gives LIVE (200) but saving fails (storage full): with a saved copy the phone shows ${t(a)}; with no saved copy ${t(b)} | reading the cache fails: ${t(c)}, network asked ${w.calls()}x | control (storage fine): ${t(ok)}`];
});

kase("H70", async () => {
  const heavy = (p) => p.upload || p.leads || p.stj || p.orient; const kind = (p) => (p.upload ? "upload" : p.leads ? "lead check" : p.stj ? "printed-table check" : p.orient ? "direction check" : "?");
  // (a) the report's way: hold the picture decoder, tap New patient, release the decoder
  const o = await h.open({ fast: F({}) });
  await o.ctx.addInitScript(() => { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"); window.__held = []; window.__holdImg = false; Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get() { return d.get.call(this); }, set(v) { if (window.__holdImg && String(v).startsWith("blob:")) window.__held.push(() => d.set.call(this, v)); else d.set.call(this, v); } }); window.__imgGo = () => { window.__holdImg = false; const l = window.__held; window.__held = []; l.forEach((f) => f()); }; });
  await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function"); await o.page.waitForTimeout(600);
  await patient(o.page, 35, "Male"); await o.page.evaluate(() => { window.__holdImg = true; }); await add(o.page, pic("A", "A.jpg")); await o.page.waitForTimeout(900);
  const heldN = await o.page.evaluate(() => window.__held.length); const n0 = o.log.posts.length; const before = o.log.posts.filter(heavy).map(kind);
  await newPatient(o.page); const thumbs = await o.page.evaluate(() => document.querySelectorAll("#thumbs .thumb").length); await o.page.evaluate(() => window.__imgGo()); await o.page.waitForTimeout(4000);
  const after = o.log.posts.slice(n0).filter(heavy).map(kind); await o.ctx.close();
  // (b) plain fast tap: add the photo and tap New patient a few milliseconds later
  const p = await h.open({ fast: F({}) }); await patient(p.page, 35, "Male"); await add(p.page, pic("B", "B.jpg")); const m0 = p.log.posts.length; const b0 = p.log.posts.filter(heavy).map(kind); await p.page.evaluate(() => document.getElementById("clearBtn").click()); await p.page.waitForTimeout(4000);
  const after2 = p.log.posts.slice(m0).filter(heavy).map(kind); await p.ctx.close();
  return [after.length > 0 || after2.length > 0, `(a) decoder held (${heldN} pictures waiting), sent before the tap: [${before}]; New patient tapped (photos on screen ${thumbs}); sent AFTER the tap with the old photo: [${after}] | (b) tap a few ms after adding: before [${b0}], AFTER [${after2}]`];
});
kase("H71", async () => {
  const mk = async (breakIt) => { const o = await h.open({ fast: F({}) });
    if (breakIt) { await o.ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; window.__nulls = 0; HTMLCanvasElement.prototype.getContext = function (...a) { const st = String(new Error().stack || ""); if (window.__cropLine && st.includes("index.html:" + window.__cropLine + ":") && window.__nulls < 1) { window.__nulls++; return null; } return g.apply(this, a); }; });
      const line = fs.readFileSync(path.join(SRC, "index.html"), "utf8").split("\n").findIndex((l) => /const cx=c\.getContext\("2d"\);cx\.imageSmoothingEnabled=true/.test(l)) + 1; await o.ctx.addInitScript((n) => { window.__cropLine = n; }, line);
      await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function"); await o.page.waitForTimeout(500); }
    await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg")); await o.page.waitForTimeout(12000);
    const v = await o.page.evaluate(() => ({ dis: document.getElementById("analyzeBtn").disabled, up: document.getElementById("upBar").hidden ? "(bar hidden)" : document.getElementById("upTxt").textContent, status: document.getElementById("status").textContent, nulls: window.__nulls || 0 })); v.err = o.log.errors.join(" | ").slice(0, 90); v.up2 = o.log.posts.filter((p) => p.upload).length; await o.ctx.close(); return v; };
  const a = await mk(true), c = await mk(false);
  return [a.nulls > 0 ? a.dis && /Preparing/.test(a.up) : null, `crop canvas gave no drawing context (${a.nulls}x): after 12 s Analyze disabled ${a.dis}, bar '${a.up}', uploads sent ${a.up2}, page error '${a.err}' | control (normal canvas): Analyze disabled ${c.dis}, bar '${c.up}', uploads ${c.up2}`];
});
kase("H72", async () => {
  const f = () => F({ L: { V2: 2, V3: 2 } }); const o = await h.open({ fast: f(), thorough: f() }); let rel, seen = false; const g = new Promise((r) => { rel = r; });
  await front(o.page, async (route, body) => { if (body.upload) { seen = true; await g; } return false; });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg")); for (let i = 0; i < 40 && !seen; i++) await o.page.waitForTimeout(250);
  const d0 = await o.page.evaluate(() => document.getElementById("analyzeBtn").disabled); await clearAge(o.page); const st = () => o.page.evaluate(() => ({ dis: document.getElementById("analyzeBtn").disabled, age: document.getElementById("age").value, bar: document.getElementById("upTxt").textContent }));
  const d1 = await st(); rel(); await o.page.waitForTimeout(1500); const d2 = await st();
  let ran = "not tried", r = null; if (!d2.dis) { const n = o.log.posts.filter((p) => p.prompt).length; await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(3000); ran = o.log.posts.filter((p) => p.prompt).length > n ? "a read STARTED" : "no read started"; await settle(o.page); r = await see(o.page); }
  await o.ctx.close(); const c = await quick({ fast: f(), thorough: f() }, 35);
  return [seen ? d2.dis === false : null, `upload held (${seen}); while uploading Analyze disabled ${d0}; age cleared ('${d1.age}') → disabled ${d1.dis}; upload finished ('${d2.bar}') → disabled ${d2.dis}; tapping it: ${ran}${r ? `; result with NO age: ${r.shown ? s(r) : "(none)"} '${r.sub}', V2=${r.J.V2}, handover '${(r.hand.match(/Patient [^·]*/) || [""])[0]}'` : ""} | control, same reading with age 35 kept: ${s(c)}`];
});
kase("H73", async () => {
  const A = () => F({}), B = () => F({ qa: [0, "Severe noise"] }); const one = async (q) => { const o = await run({ storage: DBL, q: { fast: q }, fast: A(), thorough: A() }, 60); const r = await see(o.page); const c = await conf(o.page); const dis = await o.page.evaluate(() => ((window.__last() || {})._disagree || []).join("; ")); await o.ctx.close(); return { r, c, dis }; };
  const x = await one([A(), B()]), y = await one([B(), A()]); const tri = (v) => short(v.r.omni.replace("OmniHeart v3.0 triage · ", ""), 62), sig = (v) => (/signal ([a-z-]+)/i.exec(v.r.omni) || [])[1];
  return [x.r.dec !== y.r.dec || sig(x) !== sig(y) || x.c.score !== y.c.score, `clean reader first: ${s(x.r)}; triage '${tri(x)}'; confidence ${x.c.score}%; the word noise anywhere ${/noise/i.test(x.r.all + x.r.hand)}; disagree list [${short(x.dis, 40)}] | noisy reader first: ${s(y.r)}; triage '${tri(y)}'; confidence ${y.c.score}%; noise ${/noise/i.test(y.r.all + y.r.hand)}; disagree list [${short(y.dis, 40)}]`];
});
kase("H74", async () => {
  const hold = { fast: true }; const o = await h.open({ hold, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({ L: { II: 1, III: 1 } }) });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A", "A.jpg")); await tap(o.page); await o.page.waitForTimeout(2000);
  await o.page.evaluate(() => { const c = document.getElementById("dblChk"); if (!c.checked) c.click(); }); await o.page.waitForTimeout(300); hold.fast = false;
  await o.page.waitForFunction(() => document.getElementById("stopBtn").hidden, null, { timeout: 30000 }); await o.page.waitForTimeout(2500); const r1 = await see(o.page); const st1 = r1.status; const n1 = o.log.posts.filter((p) => p.kind === "fast").length; const dbl1 = await o.page.evaluate(() => { const d = window.__last(); return d ? !!d._double : null; });
  const en = await o.page.evaluate(() => !document.getElementById("analyzeBtn").disabled); if (en) await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1500); const reuse = await o.page.evaluate(() => !!document.querySelector("#report .notice.reuse"));
  await o.page.waitForFunction(() => document.getElementById("stopBtn").hidden, null, { timeout: 30000 }).catch(() => {}); await settle(o.page); const r2 = await see(o.page); const n2 = o.log.posts.filter((p) => p.kind === "fast").length; const dbl2 = await o.page.evaluate(() => { const d = window.__last(); return d ? !!d._double : null; }); await o.ctx.close();
  const c = await quick({ storage: DBL, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}) }, 55);
  return [r1.shown && dbl1 === false && n2 === n1 && reuse, `Double-check switched on during a single read: first result shown ${r1.shown} ${s(r1)} (two readers ${dbl1}, fast reads ${n1}); status '${short(st1, 80)}' | Analyze again (button enabled ${en}): 'nothing changed' notice ${reuse}, new fast reads ${n2 - n1}, result ${s(r2)} (two readers ${dbl2}) | control, Double-check on from the start: ${s(c)}`];
});
await go();
