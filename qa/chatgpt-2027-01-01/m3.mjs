// Second ChatGPT report (95 findings on v7.6): M09–M30 and L02, repeated on the current app (frozen v7.9).
// Each case returns [true = still there, false = not there any more, null = cannot tell] and what was seen. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, see, patient, add, tap, done, idle, settle, quick, runX, run, s, kase, go, front, wait, pic, newPatient, setAge, reopen, waitShown, calc, card, fs, os, path, APP, nul } = X;
const SRC = APP || "/home/claude/atc/v79";
const EROL = () => [null, 0, 0, 0, 0, 1, 0, 0, 0];
const big = { viewport: { width: 1300, height: 1000 } };

// ---------- photo viewer helpers ----------
const lvOpen = async (page, k) => { await page.evaluate((k) => window.__lvOpen(k), k); await page.waitForTimeout(700); };
const lvState = (page) => page.evaluate(() => { const g = (i) => document.getElementById(i), im = g("lvImg"); return { open: !g("lvOv").hidden, src: !!im.getAttribute("src"), nat: im.naturalWidth + "x" + im.naturalHeight, photoBtn: g("lvPhoto").hidden ? "(hidden)" : g("lvPhoto").textContent, val: g("lvVal").textContent, meas: g("lvMeas").textContent, base: g("lvBase").hidden ? null : g("lvBase").style.top, j: g("lvJ").hidden ? null : g("lvJ").style.top, calib: g("lvCalib").getAttribute("aria-pressed"), toast: [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / ") }; });
// natural image y -> screen y (the image element is drawn at natural * fit * zoom)
const yOf = (page, y) => page.evaluate((y) => { const im = document.getElementById("lvImg"), r = im.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + y * r.height / im.naturalHeight, scale: r.height / im.naturalHeight }; }, y);
const ptr = (page, type, x, y) => page.evaluate(([type, x, y]) => document.getElementById("lvStage").dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true })), [type, x, y]);
const tapNat = async (page, y) => { const p = await yOf(page, y); await ptr(page, "pointerdown", p.x, p.y); await ptr(page, "pointerup", p.x, p.y); await page.waitForTimeout(150); };
// drag the line that is at screen position of element id to natural y
const dragLine = async (page, id, y) => { const from = await page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; }, id); const to = await yOf(page, y); await ptr(page, "pointerdown", from.x, from.y); await ptr(page, "pointermove", to.x, to.y); await ptr(page, "pointerup", to.x, to.y); await page.waitForTimeout(150); };
const lineNat = (page) => page.evaluate(() => { const im = document.getElementById("lvImg"), fit = parseFloat(im.style.height) / im.naturalHeight; const f = (i) => { const e = document.getElementById(i); return e.hidden ? null : Math.round(parseFloat(e.style.top) / fit); }; return { base: f("lvBase"), j: f("lvJ") }; });

kase("M09", async () => {
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } });
  await patient(o.page, 60, "Male"); await add(o.page, [pic("A"), pic("B")]); await tap(o.page); await done(o.page); await settle(o.page);
  await lvOpen(o.page, "I"); const a = await lvState(o.page); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(600); const b = await lvState(o.page); await o.page.click("#lvClose");
  await newPatient(o.page); await patient(o.page, 60, "Male"); await add(o.page, pic("C")); await tap(o.page); await done(o.page); await settle(o.page);
  const tile = await o.page.evaluate(() => { const t = [...document.querySelectorAll("#report .leadmap .lead")].find((e) => (e.querySelector("b") || {}).textContent === "V1"); if (t) { t.scrollIntoView(); t.click(); } return !!t; });
  if (!tile) await lvOpen(o.page, "V1"); await o.page.waitForTimeout(900); const c = await lvState(o.page); const r = await see(o.page); await o.ctx.close();
  return [c.open && (!c.src || c.nat === "0x0"), `patient 1: opened '${a.photoBtn}', after switch '${b.photoBtn}' | patient 2 (one photo, ${r.thumbs} on screen), tap V1 (tile clicked ${tile}): viewer open ${c.open}, picture loaded ${c.src} (${c.nat}), photo switch ${c.photoBtn}`];
});
kase("M10", async () => {
  const mk = async () => { const o = await h.open(Object.assign({ fast: F({}, { cal: 20 }), storage: G(20) }, big)); await patient(o.page, 60, "Male"); await add(o.page, [pic("A"), pic("B")]); await tap(o.page); await done(o.page); await settle(o.page); await lvOpen(o.page, "I"); await o.page.click("#lvFit"); return o; };
  const o = await mk(); await o.page.click("#lvCalib"); await tapNat(o.page, 100); const mid = await lvState(o.page);
  await o.page.click("#lvPhoto"); await o.page.waitForTimeout(700); const sw = await lvState(o.page); await tapNat(o.page, 500); await o.page.waitForTimeout(200); const a = await lvState(o.page); await o.ctx.close();
  const c = await mk(); await c.page.click("#lvPhoto"); await c.page.waitForTimeout(700); await c.page.click("#lvCalib"); await tapNat(c.page, 300); await tapNat(c.page, 500); await c.page.waitForTimeout(200); const b = await lvState(c.page); await c.ctx.close();
  const px = (t) => (/([\d.]+) px\/mm/.exec(t.meas) || [])[1];
  return [px(a) === "20.0" && px(b) === "10.0", `tap 1 on ${mid.photoBtn} ('${mid.meas}'), after switching: ${sw.photoBtn}, still waiting for 2nd tap: '${sw.meas}' (Calibrate pressed ${sw.calib}); tap 2 on photo 2 -> '${a.meas}' toast '${a.toast}' | control, both taps on photo 2: '${b.meas}'`];
});
const m11 = async () => {
  const o = await h.open(Object.assign({ fast: F({ L: { V1: 2 } }, { cal: 20 }), storage: G(20) }, big)); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
  await lvOpen(o.page, "V1"); await o.page.click("#lvFit"); await o.page.click("#lvCalib"); await tapNat(o.page, 100); await tapNat(o.page, 300); await o.page.waitForTimeout(200);
  // the two lines start close together: move the baseline far away first, then each to its place
  await dragLine(o.page, "lvBase", 900); await dragLine(o.page, "lvJ", 180); await dragLine(o.page, "lvBase", 200); return o;
};
kase("M11", async () => {
  const o = await m11(); const v = await lvState(o.page), ln = await lineNat(o.page), r = await see(o.page); await o.ctx.close();
  return [/ST at J: \+2\.0 mm · app V1 \+1 mm/.test(v.meas) && !/paper|normali[sz]ed|10 mm\/mV|20 mm\/mV/i.test(v.meas), `gain 20, V1 2 paper boxes (app value ${r.J.V1}); lines at ${JSON.stringify(ln)}; read-out: '${v.meas}'; header '${v.val}'`];
});
kase("M12", async () => {
  const o = await m11(); const v1 = await lvState(o.page), l1 = await lineNat(o.page);
  await o.page.evaluate(() => [...document.querySelectorAll("#lvChips button")].find((b) => b.querySelector("b").textContent === "V6").click()); await o.page.waitForTimeout(500);
  const v2 = await lvState(o.page), l2 = await lineNat(o.page); await o.ctx.close();
  return [/^V6/.test(v2.val) && /app V1/.test(v2.meas) && l2.base === l1.base && l2.j === l1.j, `before: header '${v1.val}', read-out '${v1.meas}', lines ${JSON.stringify(l1)} | after tapping chip V6: header '${v2.val}', read-out '${v2.meas}', lines ${JSON.stringify(l2)}`];
});

const tiles = (page) => page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lead")].map((e) => { const b = e.querySelector("b"), jv = e.querySelector(".jv"), sp = e.querySelector("span"); return (b ? b.textContent : "") + "=" + (jv ? jv.textContent : sp ? sp.textContent : "").replace(/\s+/g, " ").trim(); }));
const mapText = (page) => page.evaluate(() => { const m = document.querySelector("#report .leadmap"); const c = m && (m.closest(".card") || m.parentElement); return c ? c.innerText.replace(/\n+/g, " | ") : ""; });
const near = (t, re, n = 170) => { const m = re.exec(t); return m ? t.slice(Math.max(0, m.index - 60), m.index + n).replace(/\s+/g, " ") : "(not on screen)"; };

kase("M13", async () => {
  const f = () => F({ rc: "paced", qrs_ms: 150, omi: ["Modified Sgarbossa"], L: { V1: lead(3, "u", "-", 10) } });
  const r = await runX({ fast: f(), thorough: f() }, 50, async (page) => { const map = await mapText(page); await calc(page); const c = await card(page, "Modified Sgarbossa"); const bbb = await page.evaluate(() => { const d = window.__last(); return JSON.stringify([d.rhythm_class, (d.conduction || {}).bbb, d.stemi.wide]); }); return { map, c, bbb }; });
  const res = r.x.c.res, note = near(r.x.map, /the standard mm thresholds/);
  return [/despite the LBBB/.test(res) || /LBBB: the standard mm thresholds/.test(r.x.map), `${s(r)}; reading [rhythm, block, wide] = ${r.x.bbb}; calculator: '${res.slice(0, 200)}'; lead map note: '${note}'`];
});
kase("M14", async () => {
  const f = () => F({ L: nul({ I: 0, II: 0, aVR: 0 }) });
  const r = await runX({ fast: f(), thorough: f(), leads: { leads: ["I", "II", "aVR"], a: ["I", "II", "aVR"], b: ["I", "II", "aVR"], errs: [] } }, 60, async (page) => ({ t: await tiles(page) }));
  const r2 = await runX({ fast: f(), thorough: f() }, 60, async (page) => ({ t: await tiles(page) }));
  const one = (r) => { const num = r.x.t.filter((x) => /=[+−-]?\d/.test(x)); const w = (r.warnings.find((x) => /could be read/.test(x)) || "").slice(0, 60), om = near(r.omni, /No lead could be read|could be read/, 60); return { n: num.length, w, om, txt: `${s(r)}; tiles with a number: ${num.join(" ")}; warning: '${w}'; check: '${(r.checks[0] || "").slice(0, 60)}'; triage: '${om}'` }; };
  const a = one(r), b = one(r2);
  return [(a.n === 3 && /Only 2 of 12/.test(a.w) && /No lead could be read/.test(a.om)) || (b.n === 3 && /Only 2 of 12/.test(b.w) && /No lead could be read/.test(b.om)), `lead check says 3 leads: ${a.txt} || lead check says all 12: ${b.txt}`];
});
kase("M15", async () => {
  const f = () => F({ L: { V4: 1, V5: 1 }, fl: EROL() });
  const o = await h.open({ fast: f(), thorough: f(), hold: { thorough: true }, viewport: { width: 390, height: 844 } });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi; }, null, { timeout: 40000 }); await o.page.waitForTimeout(2500);
  const r = await see(o.page); const ev = await o.page.evaluate(() => JSON.stringify(((window.__last() || {}).evidence || []).map((e) => e.claim + " [" + e.criterion + "]"))); const mode = await o.page.evaluate(() => window.__last()._mode); await o.ctx.close();
  const on = near(r.all, /Exactly at the cut-off in a lone lead/, 150);
  return [/lone lead: [^\]]*V4[^\]]*V5[^\]]*no neighbouring lead elevated/.test(ev) && /lone lead/.test(r.all), `${mode} report, thorough held: ${s(r)}; evidence list: ${ev.slice(0, 260)}; on screen: '${on}'`];
});
kase("M19", async () => {
  const f = () => F({ bbb: "LBBB", qrs_ms: 150, omi: ["Modified Sgarbossa"], L: { V1: lead(-1, "u", "-", 10), V5: lead(2, "u", "+", 10) } });
  const r = await runX({ fast: f(), thorough: f() }, 60, async (page) => ({ map: await mapText(page), t: await tiles(page), cls: await page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lead")].filter((e) => /concordant/.test(e.textContent)).map((e) => e.querySelector("b").textContent + ":" + e.className).join(" ")), omi: await page.evaluate(() => JSON.stringify((window.__last().stemi.omi || []).map((x) => [x.n, x.confirmed, x.why]))) }));
  const sum = near(r.x.map, /\d+ leads? Sgarbossa-positive/, 40);
  return [/\b1 lead Sgarbossa-positive/.test(r.x.map) && /V1/.test(r.x.omi) && /V5/.test(r.x.omi), `${s(r)}; finding: ${r.x.omi.slice(0, 200)}; tiles marked concordant: ${r.x.cls}; map summary: '${sum}'`];
});
kase("M20", async () => {
  const f = (xl) => F({}, { xl });
  const both = { V7: [1.5, "u"], V8: [1.5, "u"], V3R: [2, "u"], V4R: [2, "u"] }, rv = { V3R: [2, "u"], V4R: [2, "u"] };
  const a = await quick({ fast: f(both), thorough: f(both) }, 60), b = await quick({ fast: f(rv), thorough: f(rv) }, 60);
  const ck = (r) => r.checks.filter((c) => /\(iii\)|RV|LCx|right/i.test(c)).join(" ; ");
  return [a.dec === "met" && /LCx/.test(ck(a)) && !/RV MI|Right ventricular/i.test(a.all) && /RV MI|Right ventricular/i.test(b.all), `V7,V8 +1.5 and V3R,V4R +2: ${s(a)}; checks: ${ck(a)}; 'Right ventricular' anywhere in the report: ${/RV MI|Right ventricular/i.test(a.all)} | control (right side only): ${s(b)}; checks: ${ck(b)}`];
});
kase("M21", async () => {
  const f = () => F({ L: { V1: lead(-1, "f"), V2: lead(-1, "f") } });
  const r = await runX({ fast: f(), thorough: f() }, 60, async (page) => page.evaluate(() => { const d = window.__last(); return JSON.stringify([d.leads.V1.t, d.leads.V2.t]); }));
  return [/with upright T/.test(r.all), `${s(r)}; T waves the reader gave for V1,V2: ${r.x}; on screen: '${near(r.all, /ST depression in V1, V2/, 120)}'`];
});
kase("M24", async () => {
  const r = await runX({ storage: DBL, q: { fast: [F({ L: { V4: 0.5 } }), F({ L: { V4: 1 } })] }, fast: F({ L: { V4: 1 } }) }, 60, async (page) => page.evaluate(() => { const d = window.__last(); return { conf: d._conf, dbl: !!d._double, dis: d._disagree || [], look: d._look ? { dis: d._look.disagree, leads: d._look.leads } : null }; }));
  const why = (r.x.conf.why || []).join(" | ");
  return [/Two independent reads agreed on every lead/.test(why) && /disagreed on V4/.test(why), `${s(r)} V4=${r.J.V4}; double ${r.x.dbl}; confidence ${r.x.conf.level} ${r.x.conf.score}%; why: ${why.slice(0, 330)}; listed disagreement: ${JSON.stringify(r.x.dis)}`];
});
kase("M25", async () => {
  const f = () => F({ L: { V4: 1, V5: 1 }, fl: EROL(), pm: { stj: { V4: 2 } } });
  const tb = { stj: { V4: 2 }, found: true, read: 1, agree: 1, a: { V4: 2 }, b: { V4: 2 }, same: false, errs: [] };
  const r = await runX({ fast: f(), thorough: f(), stjLoc: LOC, stjRead: tb }, 60, async (page) => ({ map: await mapText(page), v: await page.evaluate(() => { const d = window.__last(); return JSON.stringify({ ver: d._stjVerified, V4exact: !!d.leads.V4.stj_exact, V5exact: !!d.leads.V5.stj_exact, cut: d.stemi.cutoff && { leads: d.stemi.cutoff.leads, weak: d.stemi.cutoff.weak } }); }) }));
  const dz = near(r.all, /are photo measurements with no printed STJ number/, 60), all2 = r.all + " " + r.x.map;
  return [r.dec === "consult" && /V4 \+2 mm \(needs ≥1\), V5 \+1 mm \(needs ≥1\) are photo measurements with no printed STJ number/.test(all2), `${s(r)}; V4=${r.J.V4} V5=${r.J.V5}; ${r.x.v}; decision text: '${near(r.all, /Possible STEMI, not activated/, 200)}'; lead map note: '${near(r.x.map, /Not activated/, 230)}'`];
});
kase("M26", async () => {
  const f = () => F({ lvh: 1 });
  const o = await h.open({ fast: f(), thorough: f(), viewport: { width: 390, height: 844 } }); await patient(o.page, 60, "Male");
  const set = await o.page.evaluate(() => { const b = document.querySelector('.devchip[data-dev="Pacemaker"]'); if (!b) return "no chip"; b.click(); return b.getAttribute("aria-pressed"); });
  await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page); const dev = await o.page.evaluate(() => window.__last()._device); await o.ctx.close();
  return [/LVH/.test(r.crit) && /so the standard STEMI criteria apply/.test(r.all), `Pacemaker chip pressed: ${set}; ${s(r)}; device note on screen: '${near(r.all, /Pacemaker reported/, 170)}' (in report: ${/Pacemaker reported/.test(r.all)}; note: ${dev})`];
});
kase("L02", async () => {
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await patient(o.page, 35, "Male");
  await o.page.evaluate(() => { window.__tl = []; const st = document.getElementById("status"); const rec = () => { const t = st.textContent; if (window.__tl[window.__tl.length - 1] !== t) window.__tl.push(t); }; rec(); new MutationObserver(rec).observe(st, { childList: true, characterData: true, subtree: true }); });
  await add(o.page, { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") }); await o.page.waitForTimeout(250); const t0 = await o.page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / "));
  await o.page.waitForTimeout(3000); const r = await see(o.page); const x = await o.page.evaluate(() => ({ dis: document.getElementById("analyzeBtn").disabled, cnt: document.getElementById("imgCount").textContent, tl: window.__tl })); await o.ctx.close();
  // the report's wording was "Ready. Tap Analyze ECG."; any lasting "tap Analyze" line with no photo left is the same problem
  return [r.thumbs === 0 && x.dis && /Tap Analyze/i.test(r.status), `short message: '${t0}'; 3 s later: photos ${r.thumbs} ('${x.cnt}'), Analyze disabled ${x.dis}, lasting status line: '${r.status}'; status lines in order: ${JSON.stringify(x.tl)}`];
});

// ---------- the real v7.9 review-log server (lessons.mjs) in Node with stand-in storage, one private store per case ----------
import { execFileSync } from "node:child_process";
const TMP = "/home/claude/atc/R2/tmp"; let srvN = 0; process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm";
async function lessonsSrv() {
  const tag = "p" + process.pid + "n" + (srvN++), dir = path.join(TMP, tag), mod = path.join(dir, "node_modules/@netlify/blobs"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(mod, { recursive: true });
  fs.writeFileSync(path.join(mod, "index.js"), fs.readFileSync("/home/claude/ecgvision/tests/stubs/blobs/index.js", "utf8").replaceAll("globalThis.__BLOBS", "globalThis.__BLOBS_" + tag));
  fs.copyFileSync("/home/claude/ecgvision/tests/stubs/blobs/package.json", path.join(mod, "package.json")); fs.copyFileSync(path.join(SRC, "netlify/functions/lessons.mjs"), path.join(dir, "lessons.mjs"));
  const fn = (await import(path.join(dir, "lessons.mjs"))).default, blobs = await import(path.join(mod, "index.js"));
  const call = async (method, body, { admin, query = "" } = {}) => { const hd = { "content-type": "application/json", "x-access-code": "team" }; if (admin) hd["x-admin-code"] = "adm"; const r = await fn(new Request("http://x/api/lessons" + query, { method, headers: hd, body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined })); return { status: r.status, text: await r.text() }; };
  // the page talks to this server; gate(body) may return a promise to hold one request
  const bridge = (page, { admin, gate, seen } = {}) => page.route("**/api/lessons**", async (route) => { const req = route.request(), m = req.method(); let b = null; try { b = JSON.parse(req.postData() || "null"); } catch {} if (seen && b) seen.push(b); if (gate && b) await gate(b); const r = await call(m, m === "POST" ? req.postData() : null, { admin, query: new URL(req.url()).search }); await route.fulfill({ status: r.status, contentType: "application/json", body: r.text }).catch(() => {}); });
  return { call, bridge, getStore: blobs.getStore, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const learning = async (page) => { await page.evaluate(() => window.goPage("learning")); await page.waitForFunction(() => !/Loading/.test(document.getElementById("learnMsg").textContent), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400);
  return page.evaluate(() => { const g = (i) => document.getElementById(i).innerText.replace(/\n+/g, " "); return { msg: g("learnMsg"), stats: g("statGrid"), val: g("valBox"), use: g("useBox"), lessons: [...document.querySelectorAll("#lessonList .lesson")].map((e) => e.innerText.replace(/\n+/g, " ")), intro: document.querySelector("#page-learning .card p").innerText }; }); };
const logId = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d._logId; }, null, { timeout: 15000 }).then(() => true, () => false);
const rvBtn = (page, t) => page.evaluate((t) => { const b = [...document.querySelectorAll("#report .card.review button")].find((x) => x.textContent.includes(t)); if (!b) return false; b.scrollIntoView(); b.click(); return true; }, t);
const rvText = (page) => page.evaluate(() => { const c = document.querySelector("#report .card.review"); return c ? c.innerText.replace(/\n+/g, " ").slice(0, 90) : "(no review card)"; });

kase("M16", async () => {
  const S = await lessonsSrv(), seen = []; const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, { admin: true, seen });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const got = await logId(o.page);
  const c1 = await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(700); const t1 = await rvText(o.page);
  await setAge(o.page, 60); await o.page.waitForTimeout(600); const t2 = await rvText(o.page);
  const c2 = await rvBtn(o.page, "Needs correction"); await o.page.waitForTimeout(300); let saved = false;
  if (c2) { saved = await o.page.evaluate(() => { const c = document.querySelector("#report .card.review"); const ta = c.querySelectorAll("textarea"); ta[0].value = "V1 T inversion"; ta[1].value = "test"; c.querySelector("select").value = "ACP"; c.querySelector('input[type="checkbox"]').click(); const b = [...c.querySelectorAll("button")].find((x) => /Save lesson/.test(x.textContent)); b.click(); return true; }); await o.page.waitForTimeout(900); }
  const t3 = await rvText(o.page); const L = await learning(o.page); const g = JSON.parse((await S.call("GET")).text); await o.ctx.close(); S.done();
  const posts = seen.filter((b) => ["correct", "corrected"].includes(b.verdict)).map((b) => b.verdict + (b.logId ? "(linked)" : "(no id)")).join(", ");
  return [/Reviewed 2/.test(L.stats) && /50%/.test(L.stats) && g.log.length === 1, `log saved ${got}; tap Correct -> '${t1}'; age 60 confirmed again -> card: '${t2}'; Needs correction saved ${saved} -> '${t3.slice(0, 60)}'; reviews sent: ${posts}; Learning page: Accuracy '${L.stats}' (${L.msg}); Usage log '${L.use.replace(/.*(Reviewed \d+).*/, "$1")}' of ${g.log.length} reading, its review = '${g.log[0] && g.log[0].review}'`];
});
kase("M17", async () => {
  const S = await lessonsSrv(), seen = []; let rel; const held = new Promise((r) => { rel = r; });
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, { seen, gate: (b) => (b.verdict === "log" ? held : null) });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
  const before = await o.page.evaluate(() => !!window.__last()._logId); const c1 = await rvBtn(o.page, "Correct"); await o.page.waitForTimeout(900); const t1 = await rvText(o.page);
  rel(); const got = await logId(o.page); await o.page.waitForTimeout(800); const L = await learning(o.page); const g = JSON.parse((await S.call("GET")).text); await o.ctx.close(); S.done();
  const rv = seen.find((b) => b.verdict === "correct") || {};
  return [/Review saved/.test(t1) && !rv.logId && g.log.length === 1 && !g.log[0].review && /Reviewed 1/.test(L.stats), `log request held (id on the phone yet: ${before}); tap Correct (${c1}) -> '${t1}'; review was sent with logId = ${JSON.stringify(rv.logId)}; log released (id arrived ${got}); Learning: Accuracy '${L.stats}'; Usage log '${L.use.replace(/.*(Reviewed \d+).*/, "$1")}'; stored entry review = '${g.log[0] && g.log[0].review}'`];
});
kase("M18", async () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "x" + i, date: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(), rid: "R" + i, decision: "not_met", criterion: "No activation criterion met", conf: 90, omi: [], double: false, secs: 20, missing: 0, ref: "not_stemi", review: "" }));
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); let n = 99;
  await o.page.route("**/api/lessons**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ lessons: [], stats: { correct: 0, corrected: 0 }, log: mk(n) }) }) : route.fallback()));
  const a = await learning(o.page); n = 100; await o.page.evaluate(() => window.goPage("analyze")); const b = await learning(o.page); await o.ctx.close();
  const tail = (t) => t.replace(/.*OMI flagged \(yellow or YES\) \d+ ?/, "");
  return [/20\+ real STEMIs/.test(a.val) && /Share these numbers/.test(b.val) && /Confirmed STEMIs 0/.test(b.val), `99 confirmed 'not STEMI': '${tail(a.val)}' | 100 of them (${(/Confirmed STEMIs \d+/.exec(b.val) || [""])[0]}): '${tail(b.val)}'`];
});
kase("M22", async () => {
  const j = JSON.parse(execFileSync("node", [path.join("/home/claude/atc/R2", "m3srv.mjs"), SRC, "m22"], { encoding: "utf8", timeout: 240000 }).trim().split("\n").pop());
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); let f = "m22-a.json";
  await o.page.route("**/api/lessons**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: fs.readFileSync(path.join(TMP, f), "utf8") }) : route.fallback()));
  const a = await learning(o.page); f = "m22-b.json"; await o.page.evaluate(() => window.goPage("analyze")); const b = await learning(o.page); const pageTxt = await o.page.evaluate(() => document.getElementById("page-learning").innerText.replace(document.getElementById("useBox").innerText, "")); await o.ctx.close();
  const miss = (t) => (/MISSED \(app said NO\) \d+/.exec(t) || [t.slice(0, 70)])[0];
  return [j.at2000.missed === 1 && j.at2001.withRef === 0 && /No confirmed answers yet/.test(b.val) && !/2,?000|oldest|retired|latest|most recent|last \d/i.test(pageTxt), `server (lessons.mjs in Node, 1 reading a minute): 2,000 readings -> log ${j.at2000.n}, confirmed ${j.at2000.withRef}, page: '${miss(a.val)}' | 2,001 -> log ${j.at2001.n}, confirmed ${j.at2001.withRef}, page: '${miss(b.val)}', Usage log '${(/Readings \d+/.exec(b.use) || [""])[0]}'; storage still holds ${j.storedEntries} entries (${j.storedWithRef} with a confirmed answer; ${j.singles} single + ${j.archives} archive files); page text (outside the usage numbers) says which readings the tally covers: ${/2,?000|oldest|retired|latest|most recent|last \d/i.test(pageTxt)}`];
});
kase("M23", async () => {
  const S = await lessonsSrv(); const p2 = (i) => String(i).padStart(2, "0");
  for (let i = 1; i <= 26; i++) { await S.call("POST", { verdict: "corrected", reading: "x", lesson: { reviewed: true, text: "Review " + p2(i) + " V1", final: "test", leads: ["V1"], role: "ACP" } }, { admin: true }); await wait(3); }
  const src = fs.readFileSync(path.join(SRC, "netlify/edge-functions/read.js"), "utf8"); const m = /async function lessonsBlock\(\) \{[\s\S]*?\n\}\n/.exec(src); const block = await new Function("getStore", m[0] + "\nreturn lessonsBlock;")(S.getStore)();
  const inPrompt = (block.match(/Review \d\d V1/g) || []).map((x) => x.slice(7, 9));
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await S.bridge(o.page, {}); const L = await learning(o.page); await o.ctx.close(); S.done();
  const used = L.lessons.filter((x) => !/WAITING|Not used/.test(x)), shown = used.map((x) => (/Review (\d\d)/.exec(x) || [])[1]).sort();
  const missing = shown.filter((x) => !inPrompt.includes(x));
  return [used.length === 26 && inPrompt.length === 25 && missing.length === 1 && !used.some((x) => /archiv|not sent|older/i.test(x)), `'Lessons in use' lists ${used.length} approved lessons (${shown[0]}–${shown[shown.length - 1]}), none marked as left out; the text sent to the reader (read.js lessonsBlock) holds ${inPrompt.length} (${inPrompt[0]}–${inPrompt[inPrompt.length - 1]}); listed but not sent: ${missing.join(",") || "none"}; page text: '${L.intro.slice(74, 160)}'`];
});
kase("M27", async () => {
  const code = fs.readFileSync(path.join(SRC, "sw.js"), "utf8"), FAST = 20, w8 = (ms) => new Promise((r) => setTimeout(r, ms / FAST));
  const pg = (txt, status = 200) => ({ ok: status >= 200 && status < 300, status, type: "basic", body: txt, clone() { return pg(txt, status); } });
  const store = new Map([["/index.html", pg("SAVED")]]); const keyOf = (k) => (typeof k === "string" ? k : new URL(k.url).pathname);
  const cache = { put: async (k, v) => { store.set(keyOf(k), v); }, addAll: async () => {} }, caches = { open: async () => cache, match: async (k) => store.get(keyOf(k)), keys: async () => [], delete: async () => true };
  const handlers = {}, self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  let relA, n = 0; const heldA = new Promise((r) => { relA = r; }); const net = async () => { n++; if (n === 1) { await heldA; return pg("OLD"); } return pg("NEW"); };
  new Function("self", "caches", "fetch", "location", "setTimeout", "clearTimeout", code)(self, caches, net, { origin: "https://app.test" }, (f, ms) => setTimeout(f, ms / FAST), clearTimeout);
  const nav = async () => { let ans; const bg = []; handlers.fetch({ request: { url: "https://app.test/", method: "GET", mode: "navigate" }, respondWith: (p) => { ans = Promise.resolve(p); }, waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) }); return { res: await ans, bg }; };
  const a = await nav(); const b = await nav(); const afterB = store.get("/index.html").body; relA(); await Promise.all(a.bg); await w8(500); const afterA = store.get("/index.html").body;
  return [a.res.body === "SAVED" && b.res.body === "NEW" && afterB === "NEW" && afterA === "OLD", `sw.js openPage run in Node (stand-in cache, clock 20x): opening A held past 3 s -> shows '${a.res.body}'; opening B -> shows '${b.res.body}', saved copy '${afterB}'; then A's old answer arrives -> saved copy is now '${afterA}' (= what opens offline next time)`];
});
kase("M28", async () => {
  const f = () => F({ L: { V2: 2, V3: 2 } });
  const o = await h.open({ fast: f(), thorough: f(), viewport: { width: 390, height: 844 } }); await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); await o.page.waitForTimeout(800);
  const saved = await o.page.evaluate(() => { try { return !!JSON.parse(localStorage.getItem("eqg-sess")).report; } catch (e) { return "?"; } });
  await o.page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").delete("photos"); tx.oncomplete = () => res(); }; r.onerror = () => res(); }));
  await reopen(o.page); await o.page.waitForTimeout(2500); const r2 = await see(o.page); const x = await o.page.evaluate(() => ({ clearHidden: document.getElementById("clearBtn").hidden, saved: (() => { try { return !!JSON.parse(localStorage.getItem("eqg-sess")).report; } catch (e) { return "?"; } })() })); await o.ctx.close();
  // control: photos kept -> the result does come back, and the button must be there
  const c = await h.open({ fast: f(), thorough: f(), viewport: { width: 390, height: 844 } }); await patient(c.page, 45, "Male"); await add(c.page, pic("A")); await tap(c.page); await done(c.page); await settle(c.page); await c.page.waitForTimeout(1200); await reopen(c.page); await c.page.waitForTimeout(2500); const r3 = await see(c.page); const ch = await c.page.evaluate(() => document.getElementById("clearBtn").hidden); await c.ctx.close();
  return [r2.shown && x.clearHidden, `first: ${s(r1)} (result saved ${saved}) | reopened with the saved photos deleted: result on screen ${r2.shown}, photos ${r2.thumbs}, age '${r2.age}' sex '${r2.sex}', New patient button hidden ${x.clearHidden}, status '${r2.status}', saved result kept ${x.saved} | control, photos kept: result on screen ${r3.shown} (${r3.big}), New patient hidden ${ch}, status '${r3.status.slice(0, 60)}'`];
});
kase("M29", async () => {
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); const bodies = []; let accepted = 0;
  // request 1: the server has queued job J1 (counted here), but its answer never reaches the phone
  await front(o.page, async (route, body, n, req) => { if (!n) return false; bodies.push({ body: req.postData(), hd: req.headers() }); if (n === 1) { accepted++; await route.abort("connectionreset"); return true; } accepted++; return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page); await o.ctx.close();
  const same = bodies.length >= 2 && bodies[0].body === bodies[1].body, keys = bodies[0] ? Object.keys(JSON.parse(bodies[0].body)).join(",") : "", idHd = bodies[0] ? Object.keys(bodies[0].hd).filter((k) => /request|idem|retry|x-read|x-job/i.test(k)).join(",") : "";
  const j = JSON.parse(execFileSync("node", [path.join("/home/claude/atc/R2", "m3srv.mjs"), SRC, "m29"], { encoding: "utf8", timeout: 60000 }).trim().split("\n").pop());
  return [bodies.length === 2 && same && !idHd && !/rid|req|key|nonce/i.test(keys.replace("img", "")) && !j.sameId && j.queued === 2, `page: answer to the 1st start request lost -> the app sent ${bodies.length} start requests, word-for-word the same ${same}, fields [${keys}], request-id header: ${idHd || "none"}; result ${s(r)} | read.js in Node, the same request twice: ids ${j.a.j.id} / ${j.b.j.id}, jobs queued ${j.queued}, background reads started ${j.started}`];
});
kase("M30", async () => {
  const H = 3600000; const yes = () => F({ L: { II: 2, III: 2 } });
  const setAt = (page, ms) => page.evaluate((ms) => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"), st = tx.objectStore("kv"), g = st.get("readcache"); g.onsuccess = () => { const a = g.result || []; a.forEach((x) => { x.at -= ms; }); st.put(a, "readcache"); }; tx.oncomplete = () => res(); }; r.onerror = () => res(); }), ms);
  const getAt = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const g = r.result.transaction("kv").objectStore("kv").get("readcache"); g.onsuccess = () => res((g.result || []).map((x) => Math.round((Date.now() - x.at) / 360000) / 10)); g.onerror = () => res(["?"]); }; r.onerror = () => res(["?"]); }));
  const again = async (page) => { await newPatient(page); await patient(page, 55, "Male"); await add(page, pic("A")); await page.waitForTimeout(700); await tap(page); await page.waitForTimeout(1500); await done(page); await settle(page); const r = await see(page); r.rid = await page.evaluate(() => window.__last()._rid); r.reuse = await page.evaluate(() => !!document.querySelector(".notice.reuse")); return r; };
  const first = async () => { const o = await h.open({ q: { fast: [F({})] }, fast: yes(), thorough: yes(), viewport: { width: 390, height: 844 } }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(800); const r = await see(o.page); r.rid = await o.page.evaluate(() => window.__last()._rid); return [o, r]; };
  // the "clock": instead of moving the phone's clock forward, the saved time of the cached reading is moved back
  const [o, r0] = await first(); const a0 = await getAt(o.page); await setAt(o.page, 11 * H); const a1 = await getAt(o.page); const r11 = await again(o.page); await o.page.waitForTimeout(800); const a2 = await getAt(o.page);
  await setAt(o.page, 11 * H); const r22 = await again(o.page); const prompts = o.log.posts.filter((p) => p.kind).length; await o.ctx.close();
  const [c, c0] = await first(); await setAt(c.page, 22 * H); const c22 = await again(c.page); await c.ctx.close();
  return [r22.reuse && r22.rid === r0.rid && r22.dec === "not_met" && c22.dec === "met", `hour 0: ${r0.big} #${r0.rid}, cache age ${a0} h | hour 11 (age ${a1} h): same photo -> ${r11.big} #${r11.rid} reused ${r11.reuse}; cache age right after that view: ${a2} h | hour 22: ${r22.big} #${r22.rid}, reused ${r22.reuse} (${prompts} reads sent in total) | control without the hour-11 view, hour 22: ${c22.big} #${c22.rid}, reused ${c22.reuse}`];
});

await go();
