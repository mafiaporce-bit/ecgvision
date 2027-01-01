// R3 part 4: lead viewer and camera (H28–H31, M09–M12) and text next to the answer (M13–M15, M19–M21, M24–M26) + variants. Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, FL, PA, see, patient, add, tap, done, idle, settle, quick, run, runX, s, sub, kase, pic, omiOf, confOf, short, around, both, setAge, setSex, calc, card, nul, kinds, dis, newPatient, buf, PHOTO } = X;
const big = { viewport: { width: 1300, height: 1000 } };
const HOOK = () => { window.__cv = []; window.__urls = {}; const P = CanvasRenderingContext2D.prototype, di = P.drawImage, ft = P.fillText, cu = URL.createObjectURL;
  URL.createObjectURL = function (f) { const u = cu.call(URL, f); try { window.__urls[u] = (f.name || "?") + ":" + f.size; } catch (e) {} return u; };
  P.drawImage = function (img, ...a) { if (this.canvas && this.canvas.id === "lvStripsCv") { const m = this.getTransform(); window.__cv.push({ op: "img", src: img.src || "", a: a.map((v) => Math.round(v * 100) / 100), flip: m.d < 0 || m.a < 0 }); } return di.call(this, img, ...a); };
  P.fillText = function (t) { if (this.canvas && this.canvas.id === "lvStripsCv") window.__cv.push({ op: "txt", t: String(t) }); return ft.apply(this, arguments); }; };
const hooked = async (sc, init = HOOK) => { const ctx = await h.browser.newContext({ viewport: sc.viewport || { width: 420, height: 900 }, serviceWorkers: "block" }); await ctx.addInitScript(init); return h.open(sc, ctx); };
const read1 = async (o, age, files, sex = "Male") => { await patient(o.page, age, sex); await add(o.page, files || PHOTO); await tap(o.page); await done(o.page); await settle(o.page); };
const lvOpen = async (page, k) => { await page.evaluate((k) => window.__lvOpen(k), k); await page.waitForTimeout(900); };
const stripsOn = async (page) => { await page.evaluate(() => { window.__cv = []; }); await page.click("#lvViewStrips"); await page.waitForTimeout(1300); };
const cvState = (page) => page.evaluate(() => { const u = window.__urls || {}, a = window.__cv || []; return { n: a.filter((c) => c.op === "img").length, used: [...new Set(a.filter((c) => c.op === "img").map((c) => (u[c.src] || c.src).split(":")[0]))], txt: a.filter((c) => c.op === "txt").map((c) => c.t), hidden: document.getElementById("lvStripsCv").hidden, note: document.getElementById("lvStripsNote").hidden ? "" : document.getElementById("lvStripsNote").textContent, bar: document.getElementById("lvPhoto").hidden ? "(hidden)" : document.getElementById("lvPhoto").textContent }; });
const A = { name: "A.jpg", mimeType: "image/jpeg", buffer: buf }, B = { name: "B.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buf, Buffer.from("synthetic-second")]) }, C = { name: "C.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buf, Buffer.from("synthetic-third")]) };

kase("H28", async () => {
  const one = async (rot, dbl) => { const f = (r) => F({}, { rot: r }); const o = await hooked(dbl ? { storage: DBL, q: { fast: [f(0), f(rot)] }, fast: f(0), thorough: f(rot) } : { fast: f(rot), thorough: f(rot) }); await read1(o, 60); await lvOpen(o.page, "I"); const boxes = await o.page.evaluate(() => document.querySelectorAll("#lvCells .lv-cell").length); await stripsOn(o.page); const c = await cvState(o.page); await o.ctx.close(); return { boxes, c }; };
  const a = await one(90), b = await one(180), d = await one(90, true), e = await one(0);
  const t = (v) => `photo view boxes ${v.boxes}; strips drawn ${v.c.n}, canvas hidden ${v.c.hidden}, note "${short(v.c.note, 70)}"`;
  return [a.c.n > 0 || b.c.n > 0 || d.c.n > 0 || e.c.n !== 12, `reader turned 90°: ${t(a)} | 180°: ${t(b)} | Double-check, only reader B turned it: ${t(d)} | control not turned: strips ${e.c.n}`];
});
kase("H29", async () => {
  const o = await hooked({ fast: F({}), thorough: F({}) }); await read1(o, 60, [A, B]); await lvOpen(o.page, "I"); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(900); await stripsOn(o.page); const c = await cvState(o.page);
  // variant: switch the photo WHILE the strips are shown; then tap a strip and see which photo the photo view opens
  await o.page.evaluate(() => { window.__cv = []; }); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(1300); const c2 = await cvState(o.page);
  await o.page.click("#lvPhoto"); await o.page.waitForTimeout(1300); await o.page.evaluate(() => { const cv = document.getElementById("lvStripsCv"), r = cv.getBoundingClientRect(); cv.dispatchEvent(new MouseEvent("click", { clientX: r.left + 30, clientY: r.top + 40, bubbles: true })); }); await o.page.waitForTimeout(1200);
  const after = await o.page.evaluate(() => ({ bar: document.getElementById("lvPhoto").textContent, stage: !document.getElementById("lvStage").hidden, img: (window.__urls[document.getElementById("lvImg").src] || "?").split(":")[0] })); await o.ctx.close();
  return [!(c.n === 12 && c.used.join() === "B.jpg" && /2 of 2/.test(c.note + c.txt.join(" ")) && c2.used.join() === "A.jpg"), `"${c.bar}" selected, Lead strips: ${c.n} crops from [${c.used}], says which photo: "${short(c.note, 70)}" | photo switched while the strips are open ("${c2.bar}"): crops from [${c2.used}] | switched back to photo 2, a strip tapped: photo view shows ${after.img} under "${after.bar}"`];
});
kase("H29.a", async () => { // three serial photos; and a two-page layout (limb page + chest page) with two photos
  const o = await hooked({ fast: F({}), thorough: F({}) }); await read1(o, 60, [A, B, C]); await lvOpen(o.page, "V1"); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(700); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(900); await stripsOn(o.page); const c = await cvState(o.page); await o.ctx.close();
  const p = await hooked({ storage: { "eqg-layout": JSON.stringify({ id: "s32" }) }, fast: F({}), thorough: F({}) }); await read1(p, 60, [A, B]); await lvOpen(p.page, "V1"); const bar = await p.page.evaluate(() => document.getElementById("lvPhoto").textContent); await stripsOn(p.page); const d = await cvState(p.page); await p.ctx.close();
  return [c.used.join() !== "C.jpg" || d.used.length !== 2, `3 photos, "${c.bar}": ${c.n} crops from [${c.used}]; note "${short(c.note, 60)}" | 2-page layout, V1 opened ("${bar}"): ${d.n} crops from [${d.used}]; note "${short(d.note, 70)}"`];
});
kase("H30", async () => {
  const o = await hooked({ storage: { "eqg-layout": JSON.stringify({ id: "c34" }) }, fast: F({ L: { aVR: lead(-1, "i", "-") } }), thorough: F({ L: { aVR: lead(-1, "i", "-") } }) }); await read1(o, 60); await lvOpen(o.page, "aVR");
  const box = await o.page.evaluate(() => [...document.querySelectorAll("#lvCells .lv-cell span")].map((e) => e.textContent).filter((t) => /aVR/.test(t)).join(" / ")); await stripsOn(o.page); const c = await cvState(o.page); await o.ctx.close(); const lab = c.txt.find((t) => /aVR/.test(t)) || "(none)";
  return [!/−aVR/.test(lab) && !/−aVR/.test(c.note), `Cabrera 3×4, reader: aVR −1. Photo-view box label "${box}"; strip label "${lab}"; note "${short(c.note, 170)}"`];
});
kase("H30.a", async () => { // Cabrera with a positive reading in aVR (+1 = the printed −aVR goes DOWN), and a standard layout must not get the −aVR wording
  const o = await hooked({ storage: { "eqg-layout": JSON.stringify({ id: "c61" }) }, fast: F({ L: { aVR: lead(1, "u", "-") } }), thorough: F({ L: { aVR: lead(1, "u", "-") } }) }); await read1(o, 60, [A, B]); await lvOpen(o.page, "aVR"); await stripsOn(o.page); const c = await cvState(o.page); await o.ctx.close();
  const p = await hooked({ fast: F({}), thorough: F({}) }); await read1(p, 60); await lvOpen(p.page, "aVR"); await stripsOn(p.page); const d = await cvState(p.page); await p.ctx.close();
  const lab = c.txt.find((t) => /aVR/.test(t)) || "(none)", lab2 = d.txt.find((t) => /aVR/.test(t)) || "(none)";
  return [!/−aVR/.test(lab) || /−aVR/.test(lab2 + d.note), `Cabrera 6×1 (2 pages), aVR +1: strip label "${lab}" (${c.n} crops from [${c.used}]) | standard 3×4: label "${lab2}", note mentions −aVR ${/−aVR/.test(d.note)}`];
});
kase("H31", async () => {
  const GUM = () => { window.__gum = { asked: 0, streams: [], gives: [] }; const mk = () => { const c = document.createElement("canvas"); c.width = 64; c.height = 48; const x = c.getContext("2d"); let i = 0; setInterval(() => { x.fillStyle = i++ % 2 ? "#123" : "#456"; x.fillRect(0, 0, 64, 48); }, 60); const st = c.captureStream(15); window.__gum.streams.push(st); return st; };
    if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {} });
    navigator.mediaDevices.getUserMedia = () => { window.__gum.asked++; return new Promise((res) => { window.__gum.gives.push(() => res(mk())); }); }; };
  const state = (page) => page.evaluate(() => { const g = window.__gum, v = document.getElementById("camVid"); return { asked: g.asked, ov: !document.getElementById("camOv").hidden, tracks: g.streams.map((s) => s.getTracks().map((t) => t.readyState).join(",")), attached: v.srcObject ? g.streams.indexOf(v.srcObject) : -1 }; });
  const start = async () => { const o = await hooked({ fast: F({}) }, GUM); await X.setAge(o.page, 55); if (await o.page.evaluate(() => !document.getElementById("sexSheet").hidden)) { await o.page.click('#sexSheet [data-sex="Male"]'); await o.page.waitForTimeout(450); } else await X.setSex(o.page, "Male"); await o.page.click("#camBtn"); await o.page.waitForTimeout(700); return o; };
  // (1) the report: Cancel, then the camera answers
  const o = await start(); const s0 = await state(o.page); await o.page.click("#camCancel"); await o.page.waitForTimeout(300); await o.page.evaluate(() => window.__gum.gives.forEach((f) => f())); await o.page.waitForTimeout(1200); const s1 = await state(o.page); await o.ctx.close();
  // (2) variant: Cancel, open the camera AGAIN, then the FIRST request answers, then the second
  const p = await start(); await p.page.click("#camCancel"); await p.page.waitForTimeout(300); await p.page.click("#camBtn"); await p.page.waitForTimeout(700); const t0 = await state(p.page);
  await p.page.evaluate(() => window.__gum.gives[0]()); await p.page.waitForTimeout(900); const t1 = await state(p.page); await p.page.evaluate(() => window.__gum.gives[1] && window.__gum.gives[1]()); await p.page.waitForTimeout(1200); const t2 = await state(p.page);
  await p.page.click("#camCancel").catch(() => {}); await p.page.waitForTimeout(500); const t3 = await state(p.page); await p.ctx.close();
  if (!s0.asked) return [null, "the made-up camera was never asked for (the guide did not open)"];
  const live = (st) => st.tracks.filter((x) => x === "live").length;
  return [live(s1) > 0 || live(t3) > 0 || (t2.asked >= 2 && t2.attached !== 1 && t2.ov), `Cancel, then the camera answers: guide open ${s1.ov}, tracks [${s1.tracks}], attached to the video ${s1.attached >= 0} | Cancel, camera opened again (asked ${t0.asked}x): first (old) request answers -> tracks [${t1.tracks}], shown stream #${t1.attached}; second answers -> tracks [${t2.tracks}], shown stream #${t2.attached}, guide open ${t2.ov}; after Cancel: [${t3.tracks}]`];
});

// ---------- M09–M12 ----------
const lvState = (page) => page.evaluate(() => { const g = (i) => document.getElementById(i), im = g("lvImg"); return { open: !g("lvOv").hidden, src: !!im.getAttribute("src"), nat: im.naturalWidth + "x" + im.naturalHeight, photoBtn: g("lvPhoto").hidden ? "(hidden)" : g("lvPhoto").textContent, val: g("lvVal").textContent, meas: g("lvMeas").textContent, calib: g("lvCalib").getAttribute("aria-pressed"), toast: [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / ") }; });
const yOf = (page, y) => page.evaluate((y) => { const im = document.getElementById("lvImg"), r = im.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + y * r.height / im.naturalHeight }; }, y);
const ptr = (page, type, x, y) => page.evaluate(([type, x, y]) => document.getElementById("lvStage").dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true })), [type, x, y]);
const tapNat = async (page, y) => { const p = await yOf(page, y); await ptr(page, "pointerdown", p.x, p.y); await ptr(page, "pointerup", p.x, p.y); await page.waitForTimeout(150); };
const dragLine = async (page, id, y) => { const from = await page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; }, id); const to = await yOf(page, y); await ptr(page, "pointerdown", from.x, from.y); await ptr(page, "pointermove", to.x, to.y); await ptr(page, "pointerup", to.x, to.y); await page.waitForTimeout(150); };
const lineNat = (page) => page.evaluate(() => { const im = document.getElementById("lvImg"), fit = parseFloat(im.style.height) / im.naturalHeight; const f = (i) => { const e = document.getElementById(i); return e.hidden ? null : Math.round(parseFloat(e.style.top) / fit); }; return { base: f("lvBase"), j: f("lvJ") }; });
kase("M09", async () => {
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await read1(o, 60, [pic("A"), pic("B")]); await lvOpen(o.page, "I"); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(600); const b = await lvState(o.page); await o.page.click("#lvClose");
  await newPatient(o.page); await read1(o, 60, pic("C")); const tile = await o.page.evaluate(() => { const t = [...document.querySelectorAll("#report .leadmap .lead")].find((e) => (e.querySelector("b") || {}).textContent === "V1"); if (t) { t.scrollIntoView(); t.click(); } return !!t; });
  if (!tile) await lvOpen(o.page, "V1"); await o.page.waitForTimeout(900); const c = await lvState(o.page); await o.ctx.close();
  // variant: same patient, 2 photos, viewer left on photo 2, one photo REMOVED, read again, tile tapped
  const p = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await read1(p, 60, [pic("A"), pic("B")]); await lvOpen(p.page, "I"); await p.page.click("#lvPhoto"); await p.page.waitForTimeout(600); await p.page.click("#lvClose");
  await p.page.evaluate(() => document.querySelectorAll("#thumbs .thumb button")[0].click()); await p.page.waitForTimeout(500); await tap(p.page); await done(p.page); await settle(p.page); await lvOpen(p.page, "V1"); const d = await lvState(p.page); await p.ctx.close();
  return [!(c.open && c.src && c.nat !== "0x0") || !(d.open && d.src && d.nat !== "0x0"), `patient 1 left the viewer on "${b.photoBtn}" | patient 2 (one photo), V1 tile: viewer open ${c.open}, picture loaded ${c.src} (${c.nat}) | variant, one of two photos removed and read again: loaded ${d.src} (${d.nat}), photo button ${d.photoBtn}`];
});
const mk2 = async (g = 20) => { const o = await h.open(Object.assign({ fast: F({}, { cal: g }), storage: G(g) }, big)); await read1(o, 60, [pic("A"), pic("B")]); await lvOpen(o.page, "I"); await o.page.click("#lvFit"); return o; };
const px = (t) => (/([\d.]+) px\/mm/.exec(t.meas) || [])[1] || "none";
kase("M10", async () => {
  const o = await mk2(); await o.page.click("#lvCalib"); await tapNat(o.page, 100); await o.page.click("#lvPhoto"); await o.page.waitForTimeout(700); const sw = await lvState(o.page); await tapNat(o.page, 500); await o.page.waitForTimeout(250); const a = await lvState(o.page); await o.ctx.close();
  // variant: tap 1 on photo 1, go to photo 2 AND BACK to photo 1, tap again: that tap must count as a NEW first tap, not finish the old pair
  const p = await mk2(); await p.page.click("#lvCalib"); await tapNat(p.page, 100); await p.page.click("#lvPhoto"); await p.page.waitForTimeout(600); await p.page.click("#lvPhoto"); await p.page.waitForTimeout(700); const back = await lvState(p.page); await tapNat(p.page, 500); await p.page.waitForTimeout(250); const b = await lvState(p.page); await p.ctx.close();
  // variant: calibration mode on, first tap, then a lead chip on the same photo is tapped, then the second tap (same photo: may finish)
  const man = (t) => /pulse/.test(t.meas) || /Calibrated/.test(t.toast); return [man(a) || man(b), `tap 1 on photo 1, switch to photo 2: Calibrate pressed ${sw.calib}, read-out "${short(sw.meas, 50)}"; a tap on photo 2 -> manual calibration made ${man(a)} ("${short(a.meas, 50)}") | tap 1, photo 2, back to photo 1 (Calibrate pressed ${back.calib}), one tap -> manual calibration made ${man(b)} ("${short(b.meas, 50)}")`];
});
const m11 = async (g = 20, j = 2) => { const o = await h.open(Object.assign({ fast: F({ L: { V1: j } }, { cal: g }), storage: G(g) }, big)); await read1(o, 60, pic("A")); await lvOpen(o.page, "V1"); await o.page.click("#lvFit"); await o.page.click("#lvCalib"); await tapNat(o.page, 100); await tapNat(o.page, 100 + 10 * g); await o.page.waitForTimeout(250);
  await dragLine(o.page, "lvBase", 900); await dragLine(o.page, "lvJ", 180); await dragLine(o.page, "lvBase", 200); return o; };
kase("M11", async () => {
  const o = await m11(); const v = await lvState(o.page); await o.ctx.close(); const p = await m11(5, 0.5); const w = await lvState(p.page); await p.ctx.close(); const q = await m11(10, 1); const u = await lvState(q.page); await q.ctx.close();
  return [!/on paper \(20 mm\/mV\) = \+1\.0 mm at 10 mm\/mV/.test(v.meas) || !/on paper \(5 mm\/mV\) = \+4\.0 mm at 10 mm\/mV/.test(w.meas) || /on paper/.test(u.meas), `gain 20, ruler 2.0 mm: "${v.meas}" | gain 5 (pulse 50 px, ruler 20 px = 2 paper mm = 4 mm at 10): "${w.meas}" | gain 10: "${u.meas}"`];
});
kase("M12", async () => {
  const o = await m11(); const l1 = await lineNat(o.page);
  await o.page.evaluate(() => [...document.querySelectorAll("#lvChips button")].find((b) => b.querySelector("b").textContent === "V6").click()); await o.page.waitForTimeout(500); const v2 = await lvState(o.page), l2 = await lineNat(o.page);
  // variant: back to V1: the old lines must not come back as if they were still a measurement of V1 at the old place... and the read-out names the selected lead
  await o.page.evaluate(() => [...document.querySelectorAll("#lvChips button")].find((b) => b.querySelector("b").textContent === "V1").click()); await o.page.waitForTimeout(500); const v3 = await lvState(o.page); await o.ctx.close();
  return [/app V1/.test(v2.meas) || (l2.base === l1.base && l2.j === l1.j), `V1 measured, lines ${JSON.stringify(l1)} | chip V6: header "${short(v2.val, 30)}", read-out "${short(v2.meas, 90)}", lines ${JSON.stringify(l2)} | back to V1: "${short(v3.meas, 80)}"`];
});

// ---------- M13–M15, M19–M21, M24–M26 ----------
const mapText = (page) => page.evaluate(() => { const m = document.querySelector("#report .leadmap"); const c = m && (m.closest(".card") || m.parentElement); return c ? c.innerText.replace(/\n+/g, " | ") : ""; });
const tiles = (page) => page.evaluate(() => [...document.querySelectorAll("#report .leadmap .lead")].map((e) => { const b = e.querySelector("b"), jv = e.querySelector(".jv"), sp = e.querySelector("span"); return (b ? b.textContent : "") + "=" + (jv ? jv.textContent : sp ? sp.textContent : "").replace(/\s+/g, " ").trim(); }));
const sgCard = async (sc, age = 50) => runX(sc, age, async (page) => { const map = await mapText(page); await calc(page); const c = await card(page, "Modified Sgarbossa"); return { map, res: c.res }; });
kase("M13", async () => {
  const f = (o) => { const g = () => F(Object.assign({ qrs_ms: 150, omi: ["Modified Sgarbossa"], L: { V1: lead(3, "u", "-", 10) } }, o)); return { fast: g(), thorough: g() }; };
  const a = await sgCard(f({ rc: "paced" })), b = await sgCard(f({ bbb: "LBBB" })), c = await sgCard(f({ rc: "sinus", fl: FL({ 6: 1 }) })), d = await sgCard(f({ pm: { interp: ["Left bundle branch block"] } })), e = await sgCard(f({ rc: "paced", bbb: "LBBB" }));
  const w = (r) => (/despite the ([A-Za-z ]+?)\./.exec(r.x.res) || ["", "(no 'despite')"])[1] + " / map: " + ((/(LBBB|Paced rhythm): the standard mm/.exec(r.x.map) || ["", "-"])[1]);
  return [/LBBB/.test(w(a)) || !/LBBB/.test(w(b)) || /LBBB/.test(w(c)) || !/LBBB/.test(w(d)), `rc paced, no block: ${w(a)} | LBBB: ${w(b)} | spikes + QRS 150: ${w(c)} | LBBB only from the monitor line: ${w(d)} | paced AND LBBB reported: ${w(e)}`];
});
const m14 = async (keep) => { const f = () => F({ L: nul(keep) }); const r = await runX({ fast: f(), thorough: f() }, 60, tiles); const num = r.x.filter((x) => /=[+−-]?\d/.test(x)).length; const counts = [...new Set((r.warnings.join(" ") + " " + r.checks.join(" ") + " " + r.omni + " " + r.hand + " " + r.crit).match(/(Only \d+ (of 12 )?leads?|None of the 12 leads|No lead could be read|\d+ of 12 leads)/g) || [])]; return { r, num, counts }; };
const m14bad = (v) => v.counts.some((t) => /\d+/.test(t) && +/\d+/.exec(t)[0] !== v.num) || (v.num > 0 && v.counts.some((t) => /No lead could be read|None of the 12/.test(t)));
kase("M13.a", async () => { // every other place that names the reason for the wide-QRS rule: the lead-map legend, the confidence text, the handover
  const g = () => F({ rc: "paced", qrs_ms: 150, omi: ["Modified Sgarbossa"], L: { V1: lead(3, "u", "-", 10) } });
  const r = await runX({ fast: g(), thorough: g() }, 50, async (page) => ({ legend: await page.evaluate(() => [...document.querySelectorAll("#report .legend span")].map((e) => e.textContent).join(" / ")), conf: (await confOf(page)).why.join(" | ") }));
  const lb = (/Discordant: expected with [A-Za-z ]+/.exec(r.x.legend) || ["(no such legend entry)"])[0];
  return [/expected with LBBB/.test(r.x.legend) || /LBBB/.test((/(LBBB|Paced rhythm)[^|]*ST is hard/.exec(r.x.conf) || [""])[0]), `rhythm paced, QRS 150, no block reported: legend says "${lb}"; confidence text "${short((/(LBBB|Paced rhythm)[^|]*/.exec(r.x.conf) || ["-"])[0], 70)}"; handover "${short((r.hand.match(/Rhythm: [^·]*/) || [""])[0], 70)}"`];
});
kase("M14", async () => { const a = await m14({ I: 0, II: 0, aVR: 0 });
  return [m14bad(a), `I, II, aVR readable: "${a.r.big}", tiles with a number ${a.num}, counts named on screen and in the handover: [${a.counts}]`]; });
kase("M14.a", async () => { const b = await m14({ aVR: 0 }), c = await m14({ I: 0, II: 0, III: 0 });
  return [m14bad(b), `only aVR readable: "${b.r.big}", tiles with a number ${b.num}, texts: [${b.counts}] (criterion: "${short(b.r.crit, 50)}") | I, II, III readable, 9 leads missing (for information): "${c.r.big}" '${short(c.r.sub, 50)}'; handover "${short((c.r.hand.match(/Decision: [^·]*·[^·]*/) || [""])[0], 110)}"`]; });
const m15 = async (L, fl = FL({ 5: 1 })) => { const f = () => F({ L, fl }); const o = await h.open({ fast: f(), thorough: f(), hold: { thorough: true }, viewport: { width: 390, height: 844 } }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi; }, null, { timeout: 40000 }); await o.page.waitForTimeout(2500); const r = await see(o.page); const e = await o.page.evaluate(() => ((window.__last() || {}).evidence || []).map((x) => x.claim + " [" + x.criterion + "]").filter((t) => /cut-off/.test(t)).join(" ; ")); await o.ctx.close(); return { r, e }; };
kase("M15", async () => { const a = await m15({ V4: 1, V5: 1 }); const lg = /Exactly at the cut-off, lone lead/.test(a.r.all);
  return [/lone lead: /.test(a.e) || lg, `V4,V5 +1 + early repol: ${a.r.big}; evidence "${short(a.e, 175)}"; the lead-map legend still calls the colour of these two tiles "Exactly at the cut-off, lone lead": ${lg}`]; });
kase("M15.a", async () => { const b = await m15({ V4: 1, V6: 1, II: 1, III: 1 }), c = await m15({ V1: 1 }, FL());
  return [/neighbouring leads: [^\[]*V4[^\[]*V6/.test(b.e), `V4 and V6 (NOT neighbours, V5 is 0) and II, III, all +1, early repol: "${short(b.e, 230)}" | V1 +1 alone, no mimic: "${short(c.e, 140)}"`]; });
kase("M19", async () => {
  const f = (L) => { const g = () => F({ bbb: "LBBB", qrs_ms: 150, omi: ["Modified Sgarbossa"], L }); return { fast: g(), thorough: g() }; }; const sum = (t) => (/\d+ leads? Sgarbossa-positive/.exec(t) || ["(no count)"])[0];
  const a = await runX(f({ V1: lead(-1, "u", "-", 10), V5: lead(2, "u", "+", 10) }), 60, mapText), b = await runX(f({ V1: lead(-1, "u", "-", 10), V5: lead(2, "u", "+", 10), V2: lead(5, "u", "-", 10) }), 60, mapText), c = await runX(f({ V2: lead(5, "u", "-", 10) }), 60, mapText), d = await runX(f({ V1: lead(-1, "u", "-", 10) }), 60, mapText);
  return [!/^2 leads/.test(sum(a.x)) || !/^3 leads/.test(sum(b.x)) || !/^1 lead /.test(sum(c.x)) || !/^1 lead /.test(sum(d.x)), `V1 concordant depression + V5 concordant elevation: "${sum(a.x)}" | + V2 +5 with S 10 (excess discordance): "${sum(b.x)}" | only the excess-discordance lead: "${sum(c.x)}" | only the concordant depression: "${sum(d.x)}"`];
});
kase("M20", async () => {
  const f = (xl, L = {}) => { const g = () => F({ L }, { xl }); return { fast: g(), thorough: g() }; }; const ck = (r) => r.checks.filter((c) => /\((ii|iii)\)/.test(c) && !/\[N\]/.test(c)).map((c) => short(c, 60)).join(" ; ");
  const a = await quick(f({ V7: [1.5, "u"], V8: [1.5, "u"], V3R: [2, "u"], V4R: [2, "u"] }), 60), b = await quick(f({ V8: [1, "u"], V9: [1, "u"], V3R: [2, "u"], V4R: [2, "u"] }, { V1: -1, V2: -1 }), 60), c = await quick(f({ V7: [1.5, "u"], V8: [1.5, "u"], V4R: [2, "u"] }), 60), d = await quick(f({ V3R: [2, "u"], V4R: [2, "u"] }, { II: 2, III: 2 }), 60);
  const rvSaid = (r) => /RV MI|right ventricular/i.test(r.crit + " " + ck(r));
  return [!(a.dec === "met" && /LCx/.test(a.crit) && rvSaid(a)) || !rvSaid(b) || !rvSaid(d), `V7,V8 +1.5 and V3R,V4R +2: ${sub(a)}; ${ck(a)} | posterior STEMI (ii) with V8,V9 and V3R,V4R: ${sub(b)}; ${ck(b)} | LCx and V4R alone: ${sub(c)}; ${ck(c)} | inferior STEMI + V3R,V4R: ${sub(d)}; ${ck(d)}`];
});
kase("M21", async () => {
  const one = async (t1, t2) => { const f = () => F({ L: { V1: lead(-1, t1), V2: lead(-1, t2) } }); const r = await quick({ fast: f(), thorough: f() }, 60); return `${r.big}: "${around(r.all, /ST depression in V1, V2/, 90, 0)}"`; };
  const a = await one("f", "f"), b = await one("u", "f"), c = await one("u", "u"), d = await one("b", "h");
  return [/with upright T/.test(a) || /with upright T/.test(b) || !/with upright T/.test(c), `both flat: ${a} | upright + flat: ${b} | both upright: ${c} | biphasic + hyperacute: ${d}`];
});
kase("M24", async () => {
  const one = async (a, b) => { const r = await runX({ storage: DBL, q: { fast: [F({ L: { V4: a } }), F({ L: { V4: b } })] }, fast: F({ L: { V4: b } }) }, 60, confOf); return { r, why: r.x.why.join(" | "), sc: r.x.score }; };
  const x = await one(0.5, 1), y = await one(1, 1.5), z = await one(0, 0);
  const clash = (v) => /agreed on every lead|agreed on the \d+ leads/.test(v.why) && /disagreed on/.test(v.why);
  return [clash(x) || clash(y) || !/agreed/.test(z.why), `V4 +0.5 vs +1 (different sides of the cut-off): ${x.sc}% "${short(x.why, 230)}" | V4 +1 vs +1.5 (same side): ${y.sc}% "${short(y.why, 150)}" | identical reads: ${z.sc}% "${short(z.why, 80)}"`];
});
kase("M25", async () => {
  const f = (stj) => () => F({ L: { V4: 1, V5: 1 }, fl: FL({ 5: 1 }), pm: { stj } }); const tbl = (o) => ({ stj: o, found: true, read: Object.keys(o).length, agree: Object.keys(o).length, a: o, b: o, same: false, errs: [] });
  const a = await runX({ fast: f({ V4: 2 })(), thorough: f({ V4: 2 })(), stjLoc: LOC, stjRead: tbl({ V4: 2 }) }, 60, mapText);
  // variant: V4's printed number was copied by the main reader only (the close-up readers did not confirm it): it is NOT a confirmed number
  const b = await runX({ fast: f({ V4: 2 })(), thorough: f({ V4: 2 })(), stjLoc: LOC, stjRead: { stj: {}, found: true, read: 0, agree: 0, a: {}, b: {}, same: false, errs: [] } }, 60, mapText);
  const t = (r) => around(r.all + " " + r.x, /Possible STEMI, not activated by the app/, 260, 0);
  return [a.dec !== "consult" || /V4 \+2 mm \(needs ≥1\), V5 \+1 mm \(needs ≥1\) are photo measurements/.test(a.all + a.x) || /V4[^.]*confirmed printed number/.test(t(b)), `V4 verified +2, V5 photo +1, early repol: ${a.big}; "${t(a)}" | V4 +2 only in the main reader's copy (not confirmed): ${b.big}; V4 shown ${b.J.V4}; "${short(t(b), 200)}"`];
});
kase("M26", async () => {
  const one = async (dev, o) => { const f = () => F(o); const p = await h.open({ fast: f(), thorough: f(), viewport: { width: 390, height: 844 } }); await patient(p.page, 60, "Male"); await p.page.evaluate((dev) => { const b = document.querySelector('.devchip[data-dev="' + dev + '"]'); if (b) b.click(); }, dev); await add(p.page, pic("A")); await tap(p.page); await done(p.page); await settle(p.page); const r = await see(p.page); const n = await p.page.evaluate(() => window.__last()._device || ""); await p.ctx.close(); return { r, n }; };
  const a = await one("Pacemaker", { lvh: 1 }), b = await one("ICD", { lvh: 1 }), c = await one("Pacemaker", { L: { V4: 2, V5: 2 } }), d = await one("Pacemaker", { qrs_ms: 150, L: { V4: 2, V5: 2 } });
  return [/standard STEMI criteria apply/.test(a.n + a.r.all) || /standard STEMI criteria apply/.test(b.n + b.r.all) || d.r.dec === "met", `Pacemaker + LVH, narrow: ${a.r.big} | "${short(a.n, 170)}" | ICD + LVH: "${short(b.n, 90)}" | Pacemaker, narrow, V4,V5 +2: ${sub(c.r)} | Pacemaker, QRS 150, V4,V5 +2: ${sub(d.r)} "${short(d.n, 90)}"`];
});
