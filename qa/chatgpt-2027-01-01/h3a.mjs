// Second ChatGPT report (95 findings on v7.6): High H26–H49, repeated on the current app.
// Each case returns [true = still there, false = not there any more, null = cannot tell] and what was seen. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, see, patient, add, tap, done, settle, quick, runX, s, kase, go, front, wait, pic, idle, reopen, waitShown, calc, PHOTO, buf } = X;
const FL = (o = {}) => { const a = [null, 0, 0, 0, 0, 0, 0, 0, 0]; for (const k of Object.keys(o)) a[k] = o[k]; return a; };
const omiOf = (page) => page.evaluate(() => { const d = window.__last() || {}, st = d.stemi || {}; return (st.omi || []).map((x) => (x.confirmed ? "CONFIRMED " : "unconfirmed ") + x.n + " [" + x.why + "]"); });
const cut = (t, re, n = 150) => { const m = re.exec(t || ""); return m ? t.slice(Math.max(0, m.index - 20), m.index + n).replace(/\s+/g, " ") : "(not on screen)"; };
// a page whose canvas calls for the lead strips are recorded (which picture, which crop, which labels)
const HOOK = () => { window.__cv = []; window.__urls = {}; const P = CanvasRenderingContext2D.prototype, di = P.drawImage, ft = P.fillText, cu = URL.createObjectURL;
  URL.createObjectURL = function (f) { const u = cu.call(URL, f); try { window.__urls[u] = (f.name || "?") + ":" + f.size; } catch (e) {} return u; };
  P.drawImage = function (img, ...a) { if (this.canvas && this.canvas.id === "lvStripsCv") { const m = this.getTransform(); window.__cv.push({ op: "img", src: img.src || "", a: a.map((v) => Math.round(v * 100) / 100), iw: img.naturalWidth, ih: img.naturalHeight, flip: m.d < 0 || m.a < 0 }); } return di.call(this, img, ...a); };
  P.fillText = function (t) { if (this.canvas && this.canvas.id === "lvStripsCv") window.__cv.push({ op: "txt", t: String(t) }); return ft.apply(this, arguments); }; };
const hooked = async (sc, init = HOOK) => { const ctx = await h.browser.newContext({ viewport: sc.viewport || { width: 420, height: 900 }, serviceWorkers: "block" }); await ctx.addInitScript(init); return h.open(sc, ctx); };
const read1 = async (o, age, files) => { await patient(o.page, age, "Male"); await add(o.page, files || PHOTO); await tap(o.page); await done(o.page); await settle(o.page); };
const strips = async (page, k) => { await page.evaluate((k) => window.__lvOpen(k), k); await page.waitForTimeout(900); };

kase("H26", async () => {
  const sc = { hold: { fast: true }, fast: F({}), thorough: F({}) }; const o = await h.open(sc);
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); sc.hold.fast = false; await waitShown(o.page); const r1 = await see(o.page);
  const keys = await o.page.evaluate(() => { const d = window.__last() || {}; return { key: !!d._key, fp: !!d._fpKey }; });
  sc.fast = F({ L: { II: 2, III: 2 } }); sc.thorough = F({ L: { II: 2, III: 2 } }); const n0 = o.log.posts.filter((p) => p.prompt).length;
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1500); const offer = !!(await o.page.$(".notice.reuse .linkbtn")); await idle(o.page); await settle(o.page);
  const r2 = await see(o.page); const kinds = o.log.posts.filter((p) => p.prompt).slice(n0).map((p) => p.kind); await o.ctx.close();
  return [r1.dec === "not_met" && kinds.length > 0 && r2.dec === "met", `picked up after reopening: ${s(r1)} (has reuse key ${keys.key}, has same-photo key ${keys.fp}) | Analyze tapped again, nothing changed: "Read again anyway" offered ${offer}; new reads sent: [${kinds}] ; now ${s(r2)}; status: ${r2.status.slice(0, 80)}`];
});
kase("H27", async () => {
  const sc = { storage: DBL, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}), thorough: F({ L: { II: 1, III: 1 } }) }; const o = await h.open(sc);
  let ids = null, re = false; const del = [], num = (id) => parseInt(String(id).slice(3, 7), 36); let known; const gate = new Promise((r) => { known = r; });
  // (lib's front() only sees requests without "?id=", so the job polls get their own route here)
  await o.page.route((u) => u.pathname === "/api/read" && !!u.searchParams.get("id"), async (route) => { const req = route.request(), id = new URL(req.url()).searchParams.get("id");
    if (req.method() === "DELETE") { del.push((re ? "after reopen " : "first run ") + (ids && id === ids[0] ? "J1" : "J2")); return route.fallback(); }
    if (req.method() !== "GET") return route.fallback(); await gate; const j = (b) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (id === ids[1] && !re) return j({ status: "running", phase: "thinking" });   // J2 is still running when the app is closed
    if (id === ids[0] && re) return j({ status: "lost" });                              // J1 was collected and deleted by the server
    return route.fallback(); });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page);
  for (let i = 0; i < 40 && !ids; i++) { await o.page.waitForTimeout(250); const a = await o.page.evaluate(() => { try { return (JSON.parse(localStorage.getItem("eqg-sess") || "{}").pend || {}).ids || []; } catch (e) { return []; } }); if (a.length >= 2) ids = a.slice().sort((x, y) => num(x) - num(y)); }
  if (!ids) { await o.ctx.close(); return [null, "the two job ids were not saved"]; } known();
  await o.page.waitForTimeout(4500); const d1 = del.slice();
  re = true; await reopen(o.page); await o.page.waitForTimeout(9000); const r = await see(o.page); await o.ctx.close();
  const c = await quick({ storage: DBL, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}), thorough: F({ L: { II: 1, III: 1 } }) }, 55);
  return [d1.includes("first run J1") && !r.shown && /couldn't be picked up/i.test(r.status), `first run: J1 (all 0) collected, server copy deleted: [${d1}] | reopened with J1 lost and J2 finished (II, III +1): result shown ${r.shown}, status "${r.status.slice(0, 110)}", deletes [${del.slice(d1.length)}] | both replies together in one sitting: ${s(c)}`];
});
kase("H28", async () => {
  const o = await hooked({ fast: F({}, { rot: 90 }), thorough: F({}, { rot: 90 }) }); await read1(o, 60); const r = await see(o.page);
  await strips(o.page, "I"); const note = await o.page.evaluate(() => ({ note: document.getElementById("lvNote").textContent, boxes: document.querySelectorAll("#lvCells .lv-cell").length, rot: (window.__last() || {})._rot || (window.__last() || {}).rot }));
  await o.page.click("#lvViewStrips"); await o.page.waitForTimeout(1200);
  const cv = await o.page.evaluate(() => ({ imgs: window.__cv.filter((c) => c.op === "img"), txt: window.__cv.filter((c) => c.op === "txt").map((c) => c.t), hidden: document.getElementById("lvStripsCv").hidden, sn: document.getElementById("lvStripsNote").hidden ? "" : document.getElementById("lvStripsNote").textContent }));
  await o.ctx.close(); const i0 = cv.imgs[0];
  return [note.boxes === 0 && cv.imgs.length === 12, `reader turned the photo ${note.rot}° (${s(r)}). Photo view: ${note.boxes} lead boxes, note "${note.note.slice(0, 70)}" | Lead strips: ${cv.imgs.length} crops drawn, labels [${cv.txt.slice(0, 12).join(", ")}]${i0 ? `, first crop from x ${i0.a[0]}, y ${i0.a[1]}, ${i0.a[2]} × ${i0.a[3]} px of the ${i0.iw} × ${i0.ih} photo, not turned` : ""}${cv.sn ? ` note "${cv.sn}"` : ""}`];
});
kase("H29", async () => {
  const A = { name: "A.jpg", mimeType: "image/jpeg", buffer: buf }, B = { name: "B.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buf, Buffer.from("synthetic-second-recording")]) };
  const o = await hooked({ fast: F({}), thorough: F({}) }); await read1(o, 60, [A, B]); const r = await see(o.page);
  await strips(o.page, "I"); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(900); const bar = await o.page.evaluate(() => document.getElementById("lvPhoto").textContent);
  await o.page.evaluate(() => { window.__cv = []; }); await o.page.click("#lvViewStrips"); await o.page.waitForTimeout(1200);
  const cv = await o.page.evaluate(() => { const u = window.__urls; const used = [...new Set(window.__cv.filter((c) => c.op === "img").map((c) => u[c.src] || c.src))]; return { used, n: window.__cv.filter((c) => c.op === "img").length, files: [...new Set(Object.values(u))], txt: window.__cv.filter((c) => c.op === "txt").map((c) => c.t).join(" | ") }; });
  await o.ctx.close(); const first = cv.files[0];
  return [/Photo 2/.test(bar) && cv.n === 12 && cv.used.length === 1 && /^A\.jpg/.test(cv.used[0]), `2 photos (${r.thumbs} on screen, ${s(r)}). Toolbar says "${bar}" | Lead strips: ${cv.n} crops, all cut from [${cv.used}] (files opened: ${cv.files}); nothing on the canvas says which photo: ${!/photo [12]/i.test(cv.txt)}`];
});
kase("H30", async () => {
  const o = await hooked({ storage: { "eqg-layout": JSON.stringify({ id: "c34" }) }, fast: F({ L: { aVR: lead(-1, "i", "-") } }), thorough: F({ L: { aVR: lead(-1, "i", "-") } }) }); await read1(o, 60); const r = await see(o.page);
  await strips(o.page, "aVR"); const box = await o.page.evaluate(() => [...document.querySelectorAll("#lvCells .lv-cell span")].map((e) => e.textContent).filter((t) => /aVR/.test(t)).join(" / "));
  await o.page.click("#lvViewStrips"); await o.page.waitForTimeout(1200);
  const cv = await o.page.evaluate(() => { const a = window.__cv, i = a.findIndex((c) => c.op === "txt" && /^aVR/.test(c.t)); let img = null; for (let k = i - 1; k >= 0; k--) if (a[k].op === "img") { img = a[k]; break; } return { label: i >= 0 ? a[i].t : "(none)", flip: img ? img.flip : null, n: a.filter((c) => c.op === "img").length }; });
  await o.ctx.close();
  return [cv.n === 12 && /^aVR/.test(cv.label) && !/−aVR|-aVR/.test(cv.label) && cv.flip === false, `Cabrera 3×4, reader reports aVR ${r.J.aVR} (${s(r)}). Photo view box label: "${box}" | Lead strips label: "${cv.label}", crop drawn mirrored: ${cv.flip} (the paper prints −aVR in that place)`];
});
kase("H31", async () => {
  const GUM = () => { window.__gum = { asked: 0 }; const mk = () => { const c = document.createElement("canvas"); c.width = 64; c.height = 48; const x = c.getContext("2d"); let i = 0; setInterval(() => { x.fillStyle = i++ % 2 ? "#123" : "#456"; x.fillRect(0, 0, 64, 48); }, 60); const st = c.captureStream(15); window.__gum.stream = st; return st; };
    if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {} });
    navigator.mediaDevices.getUserMedia = () => { window.__gum.asked++; return new Promise((res) => { window.__gum.give = () => res(mk()); }); }; };
  const state = (page) => page.evaluate(() => { const g = window.__gum, v = document.getElementById("camVid"); return { asked: g.asked, ov: !document.getElementById("camOv").hidden, tracks: g.stream ? g.stream.getTracks().map((t) => t.readyState).join(",") : "none", attached: !!v.srcObject, paused: v.paused }; });
  const one = async (cancelFirst) => { const o = await hooked({ fast: F({}) }, GUM); await X.setAge(o.page, 55); if (await o.page.evaluate(() => !document.getElementById("sexSheet").hidden)) { await o.page.click('#sexSheet [data-sex="Male"]'); await o.page.waitForTimeout(450); } else await X.setSex(o.page, "Male"); await o.page.click("#camBtn"); await o.page.waitForTimeout(600); const a = await state(o.page);
    if (cancelFirst) { await o.page.click("#camCancel"); await o.page.waitForTimeout(300); } await o.page.evaluate(() => window.__gum.give()); await o.page.waitForTimeout(1200); const b = await state(o.page);
    let c = null; if (!cancelFirst) { await o.page.click("#camCancel"); await o.page.waitForTimeout(400); c = await state(o.page); } await o.ctx.close(); return { a, b, c }; };
  const x = await one(true), y = await one(false);
  if (!x.a.asked || !y.b.attached) return [null, `the made-up camera did not start (asked ${x.a.asked}, control attached ${y.b.attached})`];
  return [!x.b.ov && x.b.tracks === "live", `camera asked for, Cancel tapped, then the camera answers: guide open ${x.b.ov}, video track "${x.b.tracks}", attached to the hidden video ${x.b.attached}, playing ${!x.b.paused} | control (camera answers first, then Cancel): track "${y.b.tracks}" -> "${y.c.tracks}"`];
});
kase("H32", async () => {
  const t = T({ V4: 2, V5: 2 }), loc = { img: 0, box: [0, 0, 1, 1], rot: 0 }; const sc = () => ({ fast: F({}), thorough: F({}), stjLoc: loc, stjRead: table(t, t) });
  const o = await h.open(sc()); let fail = true; const side = [];
  await front(o.page, async (route, body) => { if (body.leads || body.stj) { side.push((fail ? "503 " : "ok ") + (body.leads ? "leads" : body.crop ? "stj-read" : "stj-find")); if (fail) { await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } } return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); const n1 = side.length, p1 = o.log.posts.filter((p) => p.prompt).length;
  fail = false; await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(700); const again = await o.page.$(".notice.reuse .linkbtn"); if (again) await again.click(); await o.page.waitForTimeout(800); await done(o.page); await settle(o.page);
  const r2 = await see(o.page); const p2 = o.log.posts.filter((p) => p.prompt).length; const w = (r) => { const a = r.warnings.filter((x) => /lead check|could not be checked|printed|table|server/i.test(x)); return a.length + (a.length ? ' ("' + a[0].slice(0, 120) + '")' : ""); }; await o.ctx.close();
  const c = await quick(sc(), 55, "Male", pic("A"));
  return [!!again && p2 > p1 && side.length === n1 && r2.dec === "not_met" && c.dec === "met", `side checks fail (503): ${s(r1)} [${side.slice(0, n1)}] | services back, "Read again anyway" ${again ? "tapped" : "NOT offered"}: ${p2 - p1} new main read(s), ${side.length - n1} new side requests [${side.slice(n1)}], result ${s(r2)}, warnings about the missing checks: ${w(r2)} | fresh session, same photo: ${s(c)} (verified ${c.ver})`];
});
kase("H33", async () => {
  const two = { stj: { V4: 1, V5: 1 }, found: true, read: 2, agree: 2, a: { V4: 1, V5: 1 }, b: { V4: 1, V5: 1 }, same: false, errs: [] };
  const f = (L) => F({ L, pm: { interp: ["Normal ECG"], stj: { V4: 1, V5: 1 } } }); const sc = (L) => ({ fast: f(L), thorough: f(L), stjLoc: LOC, stjRead: two });
  const a = await quick(sc({ V4: 1, V5: 1 }), 60), b = await quick(sc({ V4: 1, V5: 1, II: 2, III: 2 }), 60);
  return [a.dec === "met" && b.dec === "consult" && /Normal ECG/i.test(b.crit), `monitor prints "Normal ECG"; V4, V5 +1 confirmed by both table readers (verified ${a.ver}): ${s(a)} | same + II, III +2 seen on the photo only: ${s(b)} (verified ${b.ver})`];
});
kase("H34", async () => {
  const f = (L) => F({ L, fl: FL({ 5: 1 }) }, { xl: { V3R: [2, "u"], V4R: [2, "u"] } }); const sc = (L) => ({ fast: f(L), thorough: f(L) });
  const a = await quick(sc({}), 60), b = await quick(sc({ V4: 1, V5: 1 }), 60); const rv = (r) => (r.checks.find((c) => /\(iii\)/.test(c)) || "(no iii line)");
  return [a.dec === "met" && b.dec === "consult" && /\[Y\].*RV MI MET/.test(rv(b)), `early repolarisation + V3R, V4R +2: ${s(a)} | same + V4, V5 +1: ${s(b)}; protocol list says "${rv(b)}"`];
});
kase("H35", async () => {
  const A = F({ L: { III: 1, V1: 1 }, omi: ["Aslanger"] }), B = F({ L: { III: 1, V4: -1 }, omi: ["Aslanger"] }), Th = F({ L: { III: 1, V1: 0.5, V4: -0.5 }, omi: ["Aslanger"] });
  const r = await runX({ storage: DBL, q: { fast: [A, B] }, fast: A, thorough: Th }, 60, omiOf); const o = r.x.filter((x) => /Aslanger/.test(x)).join(" ; ");
  const A2 = () => F({ L: { III: 1, V1: 1 }, omi: ["Aslanger"] }); const c = await runX({ storage: DBL, q: { fast: [A2(), A2()] }, fast: A2(), thorough: Th }, 60, omiOf);
  return [/CONFIRMED Aslanger/.test(o) && /2 reads/.test(o), `Double-check: A lacks the V4–V6 depression, B lacks V1>V2, only the thorough read has all of it -> ${s(r)}; reads ${r.posts}; pattern list: ${o || "(Aslanger not listed)"} | control, both Double-check readers lack the V4–V6 depression (so their average lacks it too), same thorough read: ${s(c)}; ${c.x.join(" ; ") || "(no pattern)"}`];
});
kase("H36", async () => {
  const f = (ax) => F({ L: { aVR: lead(0.5, "i", "-"), aVL: lead(1, "i"), II: -0.5, V4: -0.5 }, omi: ["Northern OMI"], pm: { axes: ax } }); const sc = (ax) => ({ fast: f(ax), thorough: f(ax) });
  const a = await runX(sc("10/60/\u2212110"), 60, omiOf), b = await runX(sc("10/60/-110"), 60, omiOf);
  const n = (r) => r.x.filter((x) => /Northern/.test(x)).map((x) => x.split(" [")[0]).join(";") || "Northern OMI not listed";
  return [a.dec !== b.dec || n(a) !== n(b), `T axis printed "−110" (real minus sign): ${s(a)}; ${n(a)} | printed "-110" (keyboard hyphen): ${s(b)}; ${n(b)}`];
});
kase("H37", async () => {
  const a = await runX({ fast: F({ L: { V2: [1, "u", "i", "n", null, null, "+", 8] } }) }, 60, omiOf), a0 = await runX({ fast: F({ L: { V2: [1, "u", "i", "n", 1, 0, "+", 8] } }) }, 60, omiOf);
  const sg = (pol) => F({ bbb: "LBBB", qrs_ms: 150, L: { V5: [1, "u", "i", "n", 1, 0, pol, 8] }, omi: ["Modified Sgarbossa"] });
  const b = await runX({ fast: sg(null), thorough: sg(null) }, 60, omiOf), b0 = await runX({ fast: sg("0"), thorough: sg("0") }, 60, omiOf);
  const tq = (r) => r.x.filter((x) => /Terminal/.test(x)).join(";") || "no terminal QRS distortion", sx = (r) => (r.checks.find((c) => /Sgarbossa/.test(c)) || "(no Sgarbossa line)").slice(0, 110);
  return [/CONFIRMED Terminal/.test(tq(a)) || (sx(b) !== sx(b0) && /concordant|MET|\[Y\]/i.test(sx(b))), `V2 +1 with S wave and J wave NOT reported (null): ${s(a)}; ${tq(a)} | S wave reported present: ${tq(a0)} || LBBB, V5 +1, QRS direction NOT reported: ${s(b)} "${sx(b)}" | direction reported as flat: ${s(b0)} "${sx(b0)}"`];
});
kase("H38", async () => {
  const f = (i) => F({ bbb: "bifascicular", qrs_ms: 150, pm: { interp: i } }); const a = await runX({ fast: f(["Bifascicular block unchanged from prior ECG"]), thorough: f(["Bifascicular block unchanged from prior ECG"]) }, 60, omiOf);
  const o = a.x.filter((x) => /bifascicular/i.test(x)).join(";");
  return [/CONFIRMED New-onset bifascicular/.test(o), `monitor prints "Bifascicular block unchanged from prior ECG": ${s(a)}; pattern list: ${o || "(none)"}; screen: "${cut(a.all, /CONFIRMED\s*New-onset/, 120)}"`];
});
kase("H39", async () => {
  const fa = F({ L: { V2: lead(0, "i"), V3: lead(0, "b") } }), fb = F({ L: { V2: lead(-0.5, "b"), V3: lead(-0.5, "b") } });
  const a = await runX({ fast: fa, thorough: fa }, 60, omiOf), b = await runX({ fast: fb, thorough: fb }, 60, omiOf); const w = (r) => r.x.filter((x) => /Wellens/.test(x)).join(";") || "no Wellens";
  return [/CONFIRMED Wellens pattern A/.test(w(a)) || /CONFIRMED Wellens pattern A/.test(w(b)), `A: V2 inverted, V3 biphasic, ST 0: ${s(a)}; ${w(a)} | B: V2, V3 biphasic, ST −0.5: ${s(b)}; ${w(b)}`];
});
kase("H40", async () => {
  const f = F({ L: { V5: lead(-3.5, "u", "+", 8, "u"), V6: lead(-3.5, "u", "+", 8, "u") } }); const a = await runX({ fast: f, thorough: f }, 60, omiOf); const w = a.x.filter((x) => /Winter/.test(x)).join(";") || "no De Winter";
  return [/CONFIRMED De Winter/.test(w) && /1–3 mm/.test(w), `V5, V6 −3.5 mm upsloping, ordinary upright T: ${s(a)}; ${w}`];
});
kase("H41", async () => {
  const f = F({ rc: "vt_mono", rate: 180, qrs_ms: 150, fl: FL({ 0: 510 }) }, { pa: ["180", "regular", "absent", "", "150", "295/510", "normal"] }); const a = await quick({ fast: f, thorough: f }, 60);
  const give = /amiodarone 150 mg/i.test(a.all), avoid = /Avoid QT-prolonging drugs \(e\.g\. [^)]*amiodarone/i.test(a.all);
  return [give && avoid, `VT 180/min with QTc 510: rhythm card says "${cut(a.all, /Pulse \+ stable/, 70)}" and also "${cut(a.all, /Prolonged QTc/, 110)}"`];
});
kase("H42", async () => {
  const f = F({ rc: "vt_mono", rate: 180, qrs_ms: 150 }, { pa: ["180", "regular", "absent", "", "150", "295/400", "normal"] });
  const r = await runX({ fast: f, thorough: f }, 60, (page) => page.evaluate(() => ({ rh: [...document.querySelectorAll("#report .rhythm")].map((e) => e.className + ": " + e.textContent.slice(0, 60)), al: [...document.querySelectorAll("#report .alert")].map((e) => e.textContent.slice(0, 60)) })));
  return [r.x.rh.some((t) => /critical/.test(t)) && r.x.al.some((t) => /No critical EMS alert/.test(t)), `VT 180/min, reader's own alert level "none": rhythm card [${r.x.rh}] | alert card [${r.x.al}]`];
});
kase("H43", async () => {
  const f = (rc) => F({ rc, bbb: "paced", qrs_ms: 150, fl: FL({ 6: 1, 7: 1 }) }); const rh = (page) => page.evaluate(() => ({ lv: ((window.__last() || {})._rhythm || {}).level, t: ((window.__last() || {})._rhythm || {}).title || "", flags: (((window.__last() || {})._rhythm || {}).flags || []).map((x) => x.lv + ": " + x.t), card: [...document.querySelectorAll("#report .rhythm")].map((e) => e.className + ": " + e.textContent.slice(0, 110)).join(" "), ftc: /failure to capture/i.test(document.getElementById("report").textContent) }));
  const a = await runX({ fast: f("undetermined"), thorough: f("undetermined") }, 60, rh), b = await runX({ fast: f("paced"), thorough: f("paced") }, 60, rh);
  const crit = (r) => r.x.lv === "critical" || r.x.flags.some((x) => /^critical/.test(x)) || /rhythm critical/.test(r.x.card);
  return [!crit(a) && crit(b), `capture failure flagged, rhythm "undetermined": level ${a.x.lv} "${a.x.card.slice(0, 150)}" flags [${a.x.flags}], the words "failure to capture" anywhere in the report: ${a.x.ftc} | rhythm "paced": level ${b.x.lv} "${b.x.card.slice(0, 110)}"`];
});
kase("H44", async () => {
  const f = F({ rc: "afib", pm: { hr: "160" } }, { rate: null, pa: ["160", "irregular", "absent", "", "90", "400/420", "normal"] });
  const r = await runX({ fast: f, thorough: f }, 60, async (page) => { const rh = await page.evaluate(() => [...document.querySelectorAll("#report .rhythm")].map((e) => e.textContent.slice(0, 120)).join(" ")); await calc(page); const c = await page.evaluate(() => [...document.querySelectorAll("#page-calc .card.cc")].map((x) => x.querySelector("h3").textContent.slice(0, 18) + " inputs[" + [...x.querySelectorAll("input")].map((i) => (i.id || i.placeholder || "") + "=" + i.value).join(",") + "]").filter((t) => /=160/.test(t)).join(" ; ")); return { rh, c }; });
  return [/Rate controlled/i.test(r.all) && /160/.test(r.x.c), `AF, rate field empty, 160 printed: rhythm card "${r.x.rh.slice(0, 130)}" | calculators that got 160: ${r.x.c || "(none)"}`];
});
kase("H45", async () => {
  const f = F({ L: { II: 2, III: 2 } }, { xl: { V4R: [1, "u"] } }); const a = await quick({ fast: f, thorough: f }, 60); const iii = a.checks.find((c) => /\(iii\)/.test(c)) || "(no iii line)";
  return [a.dec === "met" && /both needed/i.test(iii) && /V4R means right-ventricular infarct/i.test(a.all), `II, III +2 and V4R +1 alone: ${s(a)} | protocol list: "${iii}" | next steps: "${cut(a.all, /Record right-sided leads/, 170)}"`];
});
kase("H46", async () => {
  const f = F({ L: { V2: 2.5, V3: 2.5 }, dx: "No STEMI" }); const r = await runX({ fast: f, thorough: f }, 60, (page) => page.evaluate(() => { const hl = window.__headline(); return { hl, card: (document.querySelector("#report .r") || {}).textContent || "" }; }));
  const f2 = F({ L: { V2: 2.5, V3: 2.5 }, dx: "Normal ECG" }); const c = await runX({ fast: f2, thorough: f2 }, 60, (page) => page.evaluate(() => window.__headline()));
  const t = r.x.hl && r.x.hl.text;
  return [r.dec === "met" && /^No STEMI/i.test(S(t)) , `V2, V3 +2.5, reader's wording "No STEMI": ${s(r)}; headline "${t}" (changed: ${r.x.hl && r.x.hl.changed}; note: ${S(r.x.hl && r.x.hl.note).slice(0, 80)}) | control wording "Normal ECG": headline "${c.x && c.x.text}"`];
});
kase("H47", async () => {
  const f = (i) => F({ rc: "paced", qrs_ms: 90, L: { V4: 2, V5: 2 }, pm: { interp: i } }); const wd = (page) => page.evaluate(() => ({ wide: ((window.__last() || {}).stemi || {}).wide, note: (window.__last() || {})._monNote || "" }));
  const a = await runX({ fast: f(["Atrial paced rhythm"]), thorough: f(["Atrial paced rhythm"]) }, 60, wd), b = await runX({ fast: f([]), thorough: f([]) }, 60, wd);
  return [a.dec === "consult" && a.x.wide === true && b.dec === "met", `narrow QRS 90, rhythm read "paced", monitor prints "Atrial paced rhythm": ${s(a)} wide=${a.x.wide}; note "${a.x.note.slice(0, 120)}" | without the printed line: ${s(b)} wide=${b.x.wide}`];
});
kase("H48", async () => {
  const f = F({ L: X.nul() }); const r = await runX({ fast: f, thorough: f }, 50, async (page) => { await page.waitForTimeout(600); return null; });
  const lg = (r.lessons || []).filter((b) => b.verdict === "log" || b.verdict === "update").map((b) => b.verdict + ":" + (b.entry || {}).decision + (b.entry && b.entry.unreadable !== undefined ? " unreadable=" + b.entry.unreadable : "") + " '" + S((b.entry || {}).criterion).slice(0, 40) + "'");
  const hd = (r.hand.match(/Decision: [^·]*/) || [""])[0];
  return [/No reading/i.test(r.big) && (/not fully met, consult UMOC/.test(hd) || lg.some((x) => /^log:consult/.test(x))), `all 12 leads unreadable: box "${r.big}" | handover "${hd}" (triage: ${(r.hand.match(/Triage: [^·]*/) || [""])[0]}) | logged: [${lg}]`];
});
kase("H49", async () => {
  const f = F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }); const r = await quick({ fast: f, thorough: f }, 50); const js = (r.hand.match(/J-points[^·]*(·[^·]*)?/) || [""])[0];
  return [r.dec === "met" && !/\bV[789]\b/.test(r.hand.replace(/read #\S+/, "")), `V7, V8 +0.5: ${s(r)} | handover: "${(r.hand.match(/Decision: [^·]*/) || [""])[0]}" … "${js.slice(0, 230)}"; V7/V8 values in the handover: ${/V7 \+?0\.5|V8 \+?0\.5/.test(r.hand)}`];
});
function S(x) { return x == null ? "" : String(x); }
await go();
