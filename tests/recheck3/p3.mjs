// R3 part 3: flows. H26, H27, H32, H70–H72, M28, M29 (page side), M30, L02, and "is the reading deleted from the server in the end?" (DEL.*). Made-up data only.
import * as X from "./lib.mjs";
const { h, F, T, LEADS, lead, table, LOC, G, DBL, FL, PA, see, patient, add, tap, done, idle, settle, quick, run, runX, s, sub, kase, pic, omiOf, confOf, short, around, both, setAge, setSex, clearAge, nul, kinds, dis, reopen, waitShown, newPatient, front, wait, fs, path, APP } = X;
// records every DELETE /api/read?id=... (and whether it was a cancel), and every job id the server handed out
const watch = async (o) => { const w = { del: [], cancel: [], ids: [] };
  o.page.on("request", (req) => { try { const u = new URL(req.url()); if (u.pathname === "/api/read" && req.method() === "DELETE") (u.searchParams.get("cancel") ? w.cancel : w.del).push(u.searchParams.get("id")); } catch (e) {} });
  o.page.on("response", async (res) => { try { const req = res.request(), u = new URL(req.url()); if (u.pathname !== "/api/read" || req.method() !== "POST") return; const b = JSON.parse(req.postData() || "{}"); if (typeof b.prompt !== "string") return; const j = await res.json(); if (j && j.id && !w.ids.includes(j.id)) w.ids.push(j.id); } catch (e) {} });
  return w; };
const pend = (page) => page.evaluate(() => { try { return JSON.stringify((JSON.parse(localStorage.getItem("eqg-sess") || "{}") || {}).pend || null); } catch (e) { return "?"; } });
const left = (w) => w.ids.filter((id) => !w.del.includes(id) && !w.cancel.includes(id));
const again = async (page) => { await page.click("#analyzeBtn"); await page.waitForTimeout(900); const b = await page.$(".notice.reuse .linkbtn"); return !!b; };
const forceAgain = async (page) => { const b = await page.$(".notice.reuse .linkbtn"); if (b) await b.click(); await page.waitForTimeout(800); };
const nPrompts = (o) => o.log.posts.filter((p) => p.prompt).length;

// ---------- H26 ----------
kase("H26", async () => {
  const sc = { hold: { fast: true }, fast: F({}), thorough: F({}) }; const o = await h.open(sc);
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); sc.hold.fast = false; await waitShown(o.page); const r1 = await see(o.page);
  sc.fast = F({ L: { II: 2, III: 2 } }); sc.thorough = F({ L: { II: 2, III: 2 } }); const n0 = nPrompts(o);
  const offer = await again(o.page); await idle(o.page); await settle(o.page); const r2 = await see(o.page); const sent = nPrompts(o) - n0; await o.ctx.close();
  return [!(r1.dec === "not_met" && offer && sent === 0 && r2.dec === "not_met"), `picked up after reopening: ${sub(r1)} | Analyze again with nothing changed: "Read again anyway" offered ${offer}, new reads sent ${sent}, now ${sub(r2)}`];
});
kase("H26.a", async () => { // picked-up Double-check; then the AGE is changed: a new read must run (no stale reuse)
  const sc = { storage: DBL, hold: { fast: true }, q: { fast: [F({}), F({})] }, fast: F({}), thorough: F({}) }; const o = await h.open(sc);
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(3000);
  await reopen(o.page); sc.hold.fast = false; await waitShown(o.page); const r1 = await see(o.page); const dbl = await o.page.evaluate(() => { const d = window.__last(); return d ? [!!d._double, !!d._dblLost] : null; });
  const n0 = nPrompts(o); const offer = await again(o.page); await idle(o.page); const sent0 = nPrompts(o) - n0;
  await setSex(o.page, "Female"); await o.page.waitForTimeout(500); const n1 = nPrompts(o); const offer2 = await again(o.page); await idle(o.page); await settle(o.page); const sent1 = nPrompts(o) - n1; const r3 = await see(o.page); await o.ctx.close();
  return [!(r1.shown && dbl && dbl[0] && !dbl[1] && offer && sent0 === 0) || r3.sex !== "Female" ? true : (offer2 && sent1 === 0 ? null : false), `(an edit of age / sex re-decides the saved reading by design, so "nothing changed" is then correct) Double-check picked up: ${r1.shown ? sub(r1) : "(nothing shown) " + short(r1.status, 90)} [two readers, lost-one] = ${JSON.stringify(dbl)}; Analyze again: reuse offered ${offer}, reads ${sent0} | sex changed to Female, Analyze: reuse offered ${offer2}, new reads ${sent1}, ${sub(r3)}`];
});
kase("H26.b", async () => { // picked-up reading, then the app is closed AGAIN and reopened: still one result, same read number, no re-read
  const sc = { hold: { fast: true }, fast: F({}), thorough: F({}) }; const o = await h.open(sc);
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); sc.hold.fast = false; await waitShown(o.page); const rid1 = await o.page.evaluate(() => (window.__last() || {})._rid); await o.page.waitForTimeout(800);
  await reopen(o.page); await waitShown(o.page); const r2 = await see(o.page); const rid2 = await o.page.evaluate(() => (window.__last() || {})._rid); const n0 = nPrompts(o); const offer = await again(o.page); await idle(o.page); const sent = nPrompts(o) - n0; await o.ctx.close();
  return [!(r2.shown && rid1 === rid2 && offer && sent === 0), `reopened twice: shown ${r2.shown} ${r2.shown ? sub(r2) : short(r2.status, 80)}, read # ${rid1} / ${rid2}; Analyze: reuse offered ${offer}, new reads ${sent}`];
});

// ---------- H27 ----------
const dblClose = async (j1lost, j2state = "done") => {
  const sc = { storage: DBL, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}), thorough: F({ L: { II: 1, III: 1 } }) }; const o = await h.open(sc);
  let ids = null, re = false; const del = [], num = (id) => parseInt(String(id).slice(3, 7), 36); let known; const gate = new Promise((r) => { known = r; }); let j2 = "running";
  await o.page.route((u) => u.pathname === "/api/read" && !!u.searchParams.get("id"), async (route) => { const req = route.request(), u = new URL(req.url()), id = u.searchParams.get("id");
    if (req.method() === "DELETE") { del.push((re ? "after reopen " : "first run ") + (ids && id === ids[0] ? "J1" : ids && id === ids[1] ? "J2" : "other") + (u.searchParams.get("cancel") ? " (cancel)" : "")); return route.fallback(); }
    if (req.method() !== "GET") return route.fallback(); await gate; const j = (b) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
    if (ids && id === ids[1] && j2 === "running") return j({ status: "running", phase: "thinking" });
    if (ids && id === ids[0] && re && j1lost) return j({ status: "lost" });
    return route.fallback(); });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page);
  for (let i = 0; i < 40 && !ids; i++) { await o.page.waitForTimeout(250); const a = await o.page.evaluate(() => { try { return (JSON.parse(localStorage.getItem("eqg-sess") || "{}").pend || {}).ids || []; } catch (e) { return []; } }); if (a.length >= 2) ids = a.slice().sort((x, y) => num(x) - num(y)); }
  if (!ids) { await o.ctx.close(); return null; } known();
  await o.page.waitForTimeout(5000); const d1 = del.slice(); re = true; if (j2state === "done") j2 = "done";
  await reopen(o.page); if (j2state === "late") { await o.page.waitForTimeout(3000); j2 = "done"; }
  await o.page.waitForTimeout(9000); await settle(o.page).catch(() => {}); await o.page.waitForTimeout(3500); const r = await see(o.page); const x = await o.page.evaluate(() => { const d = window.__last(); return d ? { dbl: !!d._double, lost: !!d._dblLost } : null; }); await o.ctx.close();
  return { d1, d2: del.slice(d1.length), r, x };
};
kase("H27", async () => {
  const v = await dblClose(false); if (!v) return [null, "the two job ids were not saved"];
  return [v.d1.some((t) => /J1/.test(t)) || !v.r.shown || !(v.x && v.x.dbl) || v.r.dec !== "consult", `J1 (all 0) finished, J2 still running for 5 s: deletes sent [${v.d1}] | closed and reopened with J2 finished (II,III +1): shown ${v.r.shown} ${v.r.shown ? sub(v.r) : short(v.r.status, 100)}; two readers ${v.x && v.x.dbl}; deletes after reopening [${v.d2}]`];
});
kase("H27.a", async () => { // J2 is still running when the app is reopened and finishes 3 s later; and: J1 really is gone from the server (its 3 h ran out)
  const a = await dblClose(false, "late"), b = await dblClose(true); if (!a || !b) return [null, "ids not saved"];
  return [!(a.r.shown && a.x.dbl && a.r.dec === "consult") || (b.r.shown && !(b.x && (b.x.lost || b.x.dbl))), `J2 finishes after reopening: shown ${a.r.shown} ${a.r.shown ? sub(a.r) : short(a.r.status, 80)}, two readers ${a.x && a.x.dbl}, deletes [${a.d2}] | J1 gone from the server: shown ${b.r.shown} ${b.r.shown ? sub(b.r) + " " + JSON.stringify(b.x) : '"' + short(b.r.status, 110) + '"'}, deletes [${b.d2}]`];
});

// ---------- deletion from the server after the run (the H27 fix delays it) ----------
const delCase = async (sc, act, age = 55) => { const o = await h.open(sc); const w = await watch(o); await patient(o.page, age, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(500); await tap(o.page); const extra = await act(o, w); await o.page.waitForTimeout(5500); const p = await pend(o.page); const r = await see(o.page); await o.ctx.close(); return { w, p, r, extra }; };
const delTxt = (v) => `jobs started ${v.w.ids.length}, deleted ${v.w.del.length}, cancelled ${v.w.cancel.length}, NOT deleted ${left(v.w).length}; saved "pending" ${v.p}`;
kase("DEL.1", async () => { // ordinary readings: single NO; YES with its second read; Double-check + second read; second look
  const a = await delCase({ fast: F({}) }, async (o) => { await done(o.page); await settle(o.page); });
  const b = await delCase({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({ L: { II: 2, III: 2 } }) }, async (o) => { await done(o.page); await settle(o.page); });
  const c = await delCase({ storage: DBL, q: { fast: [F({ L: { II: 2, III: 2 } }), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) }, async (o) => { await done(o.page); await settle(o.page); });
  const d = await delCase({ fast: F({ L: { II: 1, III: 0.5 } }), look: X.lookR({ II: [1, 1, 1], III: [0.5, 0.5, 0.5] }) }, async (o) => { await done(o.page); await settle(o.page); });
  const bad = [a, b, c, d].some((v) => left(v.w).length > 0 || v.p !== "null");
  return [bad, `single NO: ${delTxt(a)} | YES + second read: ${delTxt(b)} | Double-check + second read: ${delTxt(c)} | borderline + second look: ${delTxt(d)}`];
});
kase("DEL.2", async () => { // Stop during a Double-check after J1 is in; Stop during the background second read; error on the second reader
  const hold = { fast: false }; const sc1 = { storage: DBL, hold: { fast: true }, q: { fast: [F({}), F({})] }, fast: F({}) };
  const a = await delCase(sc1, async (o, w) => { for (let i = 0; i < 30 && w.ids.length < 2; i++) await o.page.waitForTimeout(200);
    // let J1 finish, keep J2 running
    const j1 = w.ids[0]; await o.page.route((u) => u.pathname === "/api/read" && u.searchParams.get("id") === j1, (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "done", text: JSON.stringify(F({})), ms: { queue: 1, ai: 1, total: 2 } }) }) : route.fallback()));
    await o.page.waitForTimeout(3500); const vis = await o.page.evaluate(() => { const b = document.getElementById("stopBtn"); const v = !b.hidden; if (v) b.click(); return v; }); await o.page.waitForTimeout(800); return vis; });
  const sc2 = { fast: F({ L: { II: 2, III: 2 } }), thorough: F({ L: { II: 2, III: 2 } }), hold: { thorough: true } };
  const b = await delCase(sc2, async (o) => { await done(o.page); await o.page.waitForTimeout(2500); const st = await o.page.$("#bgCard button, #bgStop"); if (st) await st.click().catch(() => {}); else await newPatient(o.page); await o.page.waitForTimeout(500); });
  const sc3 = { storage: DBL, q: { fast: [F({}), F({})] }, fast: F({}) };
  const c = await delCase(sc3, async (o, w) => { for (let i = 0; i < 30 && w.ids.length < 2; i++) await o.page.waitForTimeout(200); const j2 = w.ids[1];
    let polls = 0; await o.page.route((u) => u.pathname === "/api/read" && u.searchParams.get("id") === j2, (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(++polls < 5 ? { status: "running", phase: "thinking" } : { status: "error", error: "upstream", http: 529, detail: "overloaded" }) }) : route.fallback())); await idle(o.page); return polls; });
  const bad = [a, b].some((v) => left(v.w).length > 0 || v.p !== "null") || left(c.w).length > 1 || c.p !== "null";
  return [bad, `Stop in a Double-check after J1 was taken (Stop button was there: ${a.extra}): ${delTxt(a)}; status "${short(a.r.status, 60)}" | YES, second read running, then stopped / New patient: ${delTxt(b)} | Double-check, reader 1 is in, then reader 2 answers with an error (after ${c.extra} polls): ${delTxt(c)}; status "${short(c.r.status, 70)}"`];
});
kase("DEL.3", async () => { // New patient while J2 runs; photo removed while J2 runs; "Read again anyway"
  const mk = () => ({ storage: DBL, hold: { fast: true }, q: { fast: [F({}), F({})] }, fast: F({}) });
  const j1done = async (o, w) => { for (let i = 0; i < 30 && w.ids.length < 2; i++) await o.page.waitForTimeout(200); const j1 = w.ids[0]; await o.page.route((u) => u.pathname === "/api/read" && u.searchParams.get("id") === j1, (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "done", text: JSON.stringify(F({})), ms: { queue: 1, ai: 1, total: 2 } }) }) : route.fallback())); await o.page.waitForTimeout(3500); };
  const a = await delCase(mk(), async (o, w) => { await j1done(o, w); await newPatient(o.page); });
  const b = await delCase(mk(), async (o, w) => { await j1done(o, w); await o.page.evaluate(() => document.querySelector("#thumbs .thumb button").click()); await o.page.waitForTimeout(400); });
  const c = await delCase({ fast: F({}) }, async (o) => { await done(o.page); await settle(o.page); const off = await again(o.page); await forceAgain(o.page); await done(o.page); await settle(o.page); return off; });
  const bad = [a, b, c].some((v) => left(v.w).length > 0 || v.p !== "null");
  return [bad, `New patient while reader 2 runs: ${delTxt(a)} | photo removed while reader 2 runs: ${delTxt(b)} | read, then "Read again anyway" (offered ${c.extra}): ${delTxt(c)}`];
});
kase("DEL.4", async () => { // the app is closed right after the result (before the delayed delete is sent), then reopened: is the finished job ever deleted?
  const o = await h.open({ fast: F({}) }); const w = await watch(o); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(500); await tap(o.page);
  await o.page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi; }, null, { timeout: 30000 }); const d0 = w.del.length; await reopen(o.page); await o.page.waitForTimeout(6000); const r = await see(o.page); await o.ctx.close();
  return [left(w).length > 0 ? null : false, `result on screen, app closed within ~0.1 s (deletes sent by then: ${d0}); after reopening and 6 s: ${w.ids.length} job(s) started, ${w.del.length} deleted, NOT deleted ${left(w).length} (v7.10 deleted at once; the server keeps a result for up to 3 h); result back on screen ${r.shown}`];
});

// ---------- H32 ----------
const h32 = async (which, doForce = true, ageChange = false) => {
  const t = T({ V4: 2, V5: 2 }), loc = { img: 0, box: [0, 0, 1, 1], rot: 0 }; const o = await h.open({ fast: F({}), thorough: F({}), stjLoc: loc, stjRead: table(t, t) }); let fail = true; const side = [];
  await front(o.page, async (route, body) => { const k = body.leads ? "leads" : body.stj ? (body.crop ? "stj-read" : "stj-find") : null; if (k) { const f = fail && (which === "both" || (which === "leads" && body.leads) || (which === "stj" && body.stj) || which === "abort"); side.push((f ? "FAIL " : "ok ") + k); if (f) { if (which === "abort") await route.abort("connectionreset"); else await route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); return true; } } return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); const n1 = side.length; const w1 = r1.warnings.filter((x) => /lead check|could not be checked|printed|table|not confirmed|server/i.test(x)).map((x) => short(x, 100));
  fail = false; let offer = null;
  if (ageChange) { await setAge(o.page, 56); await o.page.waitForTimeout(400); await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(900); }
  else { offer = await again(o.page); if (doForce) await forceAgain(o.page); }
  await done(o.page); await settle(o.page); await o.page.waitForTimeout(1500); await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  return { r1, r2, first: side.slice(0, n1), later: side.slice(n1), offer, w1 };
};
kase("H32", async () => {
  const v = await h32("both");
  return [!(v.offer && v.later.length > 0 && v.r2.dec === "met"), `both side checks 503: ${sub(v.r1)} [${v.first}]; warnings about it: ${v.w1.length ? '"' + v.w1[0] + '"' : "NONE"} | services back, "Read again anyway" (offered ${v.offer}): new side requests [${v.later}] -> ${sub(v.r2)} (verified ${v.r2.ver})`];
});
kase("H32.a", async () => { // only the printed-table check failed; failed with a dropped connection instead of a 503
  const a = await h32("stj"), b = await h32("abort");
  return [a.r2.dec !== "met" || b.r2.dec !== "met", `only the table check failed: first ${sub(a.r1)}, after the forced read [${a.later}] -> ${sub(a.r2)} | dropped connections: first ${sub(b.r1)} [${b.first}], forced [${b.later}] -> ${sub(b.r2)}`];
});
kase("H32.b", async () => { // NOT forced: the age is corrected (55 -> 56) and Analyze is tapped: a new read runs. Are the failed checks asked again, or is the failed answer kept?
  const v = await h32("both", false, true);
  const told = v.r2.warnings.some((x) => /did not run|could not|not checked|failed|did not answer/i.test(x)); return [v.r2.dec !== "met" && !told ? true : v.r2.dec !== "met" ? null : false, `side checks failed on the first read (${sub(v.r1)}); age corrected to 56 and Analyze tapped: side requests [${v.later}] -> ${sub(v.r2)} (verified ${v.r2.ver}); warning that checks are missing: ${told}; first warnings: "${short(v.r2.warnings[0], 110)}"`];
});

// ---------- H70 ----------
const HOLDIMG = () => { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"); window.__held = []; window.__holdImg = false; Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get() { return d.get.call(this); }, set(v) { if (window.__holdImg && String(v).startsWith("blob:")) window.__held.push(() => d.set.call(this, v)); else d.set.call(this, v); } }); window.__imgGo = () => { window.__holdImg = false; const l = window.__held; window.__held = []; l.forEach((f) => f()); }; };
const heavy = (p) => p.upload || p.leads || p.stj || p.orient, kind = (p) => (p.upload ? "upload" : p.leads ? "lead check" : p.stj ? "table check" : p.orient ? "direction check" : "?");
const hooked = async (sc, init) => { const ctx = await h.browser.newContext({ viewport: { width: 420, height: 900 }, serviceWorkers: "block" }); await ctx.addInitScript(init); return h.open(sc, ctx); };
kase("H70", async () => {
  const o = await hooked({ fast: F({}) }, HOLDIMG); await patient(o.page, 35, "Male"); await o.page.evaluate(() => { window.__holdImg = true; }); await add(o.page, pic("A", "A.jpg")); await o.page.waitForTimeout(900);
  const heldN = await o.page.evaluate(() => window.__held.length); const n0 = o.log.posts.length; await newPatient(o.page); await o.page.evaluate(() => window.__imgGo()); await o.page.waitForTimeout(4000); const after = o.log.posts.slice(n0).filter(heavy).map(kind); await o.ctx.close();
  const p = await h.open({ fast: F({}) }); await patient(p.page, 35, "Male"); await add(p.page, pic("B", "B.jpg")); const m0 = p.log.posts.length; await p.page.evaluate(() => document.getElementById("clearBtn").click()); await p.page.waitForTimeout(4000); const after2 = p.log.posts.slice(m0).filter(heavy).map(kind); await p.ctx.close();
  return [after.length > 0 || after2.length > 0, `decoder held (${heldN} pictures waiting), New patient, decoder released: requests with the old photo [${after}] | New patient a few ms after adding the photo: [${after2}]`];
});
kase("H70.a", async () => { // the photo is REMOVED (thumbnail) or REPLACED by another photo instead of New patient; and New patient then a NEW photo at once (its own requests must still go out)
  const o = await hooked({ fast: F({}) }, HOLDIMG); await patient(o.page, 35, "Male"); await o.page.evaluate(() => { window.__holdImg = true; }); await add(o.page, pic("A", "A.jpg")); await o.page.waitForTimeout(900);
  const n0 = o.log.posts.length; await o.page.evaluate(() => { window.__holdImg = false; }); await o.page.evaluate(() => { const b = document.querySelector("#thumbs .thumb button"); if (b) b.click(); }); await o.page.evaluate(() => window.__imgGo()); await o.page.waitForTimeout(4000); const after = o.log.posts.slice(n0).filter(heavy).map(kind); const th = await o.page.evaluate(() => document.querySelectorAll("#thumbs .thumb").length); await o.ctx.close();
  const p = await h.open({ fast: F({ L: { II: 2, III: 2 } }), thorough: F({ L: { II: 2, III: 2 } }) }); await patient(p.page, 35, "Male"); await add(p.page, pic("A", "A.jpg")); await p.page.evaluate(() => document.getElementById("clearBtn").click()); await patient(p.page, 61, "Female"); await add(p.page, pic("B", "B.jpg")); await tap(p.page); await done(p.page); await settle(p.page); const r = await see(p.page);
  const ups = p.log.posts.filter((x) => x.upload).length, side = p.log.posts.filter((x) => x.leads || x.stj).length; await p.ctx.close();
  return [after.length > 0 || r.dec !== "met" || side === 0, `photo removed by its Remove button while the decoder was held (photos left ${th}): requests sent afterwards [${after}] | New patient and a new photo at once: ${sub(r)}, patient ${r.age} ${r.sex}, uploads ${ups}, side checks sent ${side}`];
});

// ---------- H71 ----------
kase("H71", async () => {
  const mk = async (mode) => { const o = await h.open({ fast: F({}) });
    if (mode) { const src = fs.readFileSync(path.join(APP, "index.html"), "utf8").split("\n"); const cropLine = src.findIndex((l) => /c\.toBlob\(b=>b\?res\(new File\(\[b\],"zoom\.jpg"/.test(l)) + 1, cropLine2 = cropLine - 1, cropLine3 = cropLine - 2, shrinkLine = src.findIndex((l) => /const cx=c\.getContext\("2d"\);cx\.imageSmoothingEnabled=true;cx\.imageSmoothingQuality="high";cx\.drawImage\(img,0,0,c\.width,c\.height\)/.test(l)) + 1;
      await o.ctx.addInitScript(([mode, lines]) => { window.__nulls = 0; const g = HTMLCanvasElement.prototype.getContext, tb = HTMLCanvasElement.prototype.toBlob; const at = () => { const st = String(new Error().stack || ""); return lines.some((n) => st.includes("index.html:" + n + ":")); };
        if (mode === "ctx" || mode === "ctxAll") HTMLCanvasElement.prototype.getContext = function (...a) { if (at() && (mode === "ctxAll" || window.__nulls < 1)) { window.__nulls++; return null; } return g.apply(this, a); };
        if (mode === "blob") HTMLCanvasElement.prototype.toBlob = function (cb, ...a) { if (at()) { window.__nulls++; setTimeout(() => cb(null), 0); return; } return tb.call(this, cb, ...a); }; }, [mode, mode === "shrink" ? [shrinkLine] : [cropLine, cropLine2, cropLine3]]);
      if (mode === "shrink") await o.ctx.addInitScript((n) => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (...a) { const st = String(new Error().stack || ""); if (st.includes("index.html:" + n + ":")) { window.__nulls++; return null; } return g.apply(this, a); }; }, shrinkLine);
      await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function"); await o.page.waitForTimeout(500); }
    await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg")); await o.page.waitForTimeout(9000);
    const v = await o.page.evaluate(() => ({ dis: document.getElementById("analyzeBtn").disabled, up: document.getElementById("upBar").hidden ? "(bar hidden)" : document.getElementById("upTxt").textContent, status: document.getElementById("status").textContent, nulls: window.__nulls || 0 }));
    let res = "(not tapped)"; if (!v.dis) { await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(6000); await idle(o.page).catch(() => {}); const r = await see(o.page); res = r.shown ? sub(r) : 'no result, status "' + short(r.status, 90) + '"'; }
    v.res = res; v.ups = o.log.posts.filter((p) => p.upload).map((p) => p.n).join("+"); v.err = o.log.errors.join(" | ").slice(0, 80); await o.ctx.close(); return v; };
  const a = await mk("ctx"), b = await mk("blob"), c = await mk("shrink"), d = await mk(null);
  const t = (v) => `hits ${v.nulls}: after 9 s Analyze disabled ${v.dis}, bar "${short(v.up, 40)}", status "${short(v.status, 70)}", uploads (pictures per upload) [${v.ups}]; tapping Analyze -> ${v.res}${v.err ? "; page error " + v.err : ""}`;
  return [(a.nulls > 0 && a.dis && /Preparing/.test(a.up)) || (b.nulls > 0 && b.dis && /Preparing/.test(b.up)) || (c.nulls > 0 && c.dis && /Preparing/.test(c.up)) ? true : a.nulls && b.nulls && c.nulls ? false : null, `crop canvas has no drawing context: ${t(a)} || crop cannot be saved (toBlob gives nothing): ${t(b)} || the photo itself cannot be drawn (shrink): ${t(c)} || control: ${t(d)}`];
});

// ---------- H72 ----------
const h72 = async () => { const f = () => F({ L: { V2: 2, V3: 2 } }); const o = await h.open({ fast: f(), thorough: f() }); let rel, seen = false; const g = new Promise((r) => { rel = r; });
  await front(o.page, async (route, body) => { if (body.upload) { seen = true; await g; } return false; });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg")); for (let i = 0; i < 40 && !seen; i++) await o.page.waitForTimeout(250);
  await clearAge(o.page); const st = () => o.page.evaluate(() => ({ dis: document.getElementById("analyzeBtn").disabled, age: document.getElementById("age").value, status: document.getElementById("status").textContent }));
  const d1 = await st(); rel(); await o.page.waitForTimeout(1800); const d2 = await st(); return { o, seen, d1, d2 }; };
kase("H72", async () => { const v = await h72(); await v.o.ctx.close();
  return [!v.seen ? null : v.d2.dis === false, `upload held ${v.seen}; age cleared -> Analyze disabled ${v.d1.dis}; upload finished -> Analyze disabled ${v.d2.dis}`]; });
kase("H72.b", async () => { // what the status line says then, and whether the START of a read itself refuses to run without an age (the report's "check again in the click handler")
  const v = await h72(); const n0 = nPrompts(v.o); await v.o.page.evaluate(() => { const b = document.getElementById("analyzeBtn"); b.disabled = false; b.click(); }); await v.o.page.waitForTimeout(2500); const started = nPrompts(v.o) - n0; const r = await see(v.o.page); await v.o.ctx.close();
  return [/Tap Analyze/i.test(v.d2.status) || started > 0, `age empty, upload finished: status line "${short(v.d2.status, 70)}" (button disabled ${v.d2.dis}) | the button's click handler run anyway (as a late side check does by itself, see N.1): reads started with no age ${started}, result shown ${r.shown}`]; });
kase("H72.a", async () => { // the photo is removed while its upload is in flight; age re-entered afterwards: Analyze works again
  const f = () => F({}); const o = await h.open({ fast: f() }); let rel, seen = false; const g = new Promise((r) => { rel = r; });
  await front(o.page, async (route, body) => { if (body.upload && !seen) { seen = true; await g; } return false; });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A", "A.jpg")); for (let i = 0; i < 40 && !seen; i++) await o.page.waitForTimeout(250);
  await o.page.evaluate(() => document.querySelector("#thumbs .thumb button").click()); await o.page.waitForTimeout(300); rel(); await o.page.waitForTimeout(1800);
  const d1 = await o.page.evaluate(() => ({ dis: document.getElementById("analyzeBtn").disabled, status: document.getElementById("status").textContent, bar: document.getElementById("upBar").hidden ? "(hidden)" : document.getElementById("upTxt").textContent }));
  const p = await h.open({ fast: F({}) }); let rel2, seen2 = false; const g2 = new Promise((r) => { rel2 = r; }); await front(p.page, async (route, body) => { if (body.upload && !seen2) { seen2 = true; await g2; } return false; });
  await patient(p.page, 35, "Male"); await add(p.page, pic("A", "A.jpg")); for (let i = 0; i < 40 && !seen2; i++) await p.page.waitForTimeout(250); await clearAge(p.page); rel2(); await p.page.waitForTimeout(1500); await setAge(p.page, 36); await p.page.waitForTimeout(600);
  const d2 = await p.page.evaluate(() => document.getElementById("analyzeBtn").disabled); let r = { shown: false, status: "" }; if (!d2) { await p.page.click("#analyzeBtn"); await done(p.page); r = await see(p.page); } await o.ctx.close(); await p.ctx.close();
  return [d1.dis === false || d2 === true || !r.shown, `photo removed during its upload, upload then finishes: Analyze disabled ${d1.dis}, bar "${d1.bar}", status "${short(d1.status, 60)}" | age cleared during the upload, then age 36 entered: Analyze disabled ${d2}; read -> ${r.shown ? sub(r) + " (patient " + r.age + ")" : "no result"}`];
});

// ---------- M28 ----------
kase("M28", async () => {
  const f = () => F({ L: { V2: 2, V3: 2 } }); const o = await h.open({ fast: f(), thorough: f(), viewport: { width: 390, height: 844 } }); await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(900);
  await o.page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").delete("photos"); tx.oncomplete = () => res(); }; r.onerror = () => res(); }));
  await reopen(o.page); await o.page.waitForTimeout(2500); const r2 = await see(o.page); const ch = await o.page.evaluate(() => document.getElementById("clearBtn").hidden); await o.ctx.close();
  const c = await h.open({ fast: f(), thorough: f(), viewport: { width: 390, height: 844 } }); await patient(c.page, 45, "Male"); await add(c.page, pic("A")); await tap(c.page); await done(c.page); await settle(c.page); await c.page.waitForTimeout(1200); await reopen(c.page); await c.page.waitForTimeout(2500); const r3 = await see(c.page); const ch3 = await c.page.evaluate(() => document.getElementById("clearBtn").hidden); await c.ctx.close();
  return [(r2.shown && ch) || (r3.shown && ch3) || (/New patient/.test(r2.status) && ch), `reopened with the saved photos gone: result shown ${r2.shown}, New patient button hidden ${ch}, age "${r2.age}" sex "${r2.sex}", status "${short(r2.status, 90)}" | control (photos kept): result shown ${r3.shown}, button hidden ${ch3}, status "${short(r3.status, 70)}"`];
});

// ---------- M29 (page side; the server side is in part 5) ----------
kase("M29", async () => {
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); const bodies = [];
  await front(o.page, async (route, body, n, req) => { if (!n) return false; bodies.push(JSON.parse(req.postData())); if (n === 1) { await route.abort("connectionreset"); return true; } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page); await o.ctx.close();
  const p = await h.open({ storage: DBL, q: { fast: [F({}), F({})] }, fast: F({}) }); const b2 = []; await front(p.page, async (route, body, n, req) => { if (n) b2.push(JSON.parse(req.postData())); return false; }); await patient(p.page, 60, "Male"); await add(p.page, pic("A")); await tap(p.page); await done(p.page); await settle(p.page); await p.ctx.close();
  const rq = bodies.map((b) => b.rq), ok = /^[A-Za-z0-9_-]{8,40}$/;
  return [!(bodies.length === 2 && rq[0] && rq[0] === rq[1] && ok.test(rq[0]) && b2.length >= 2 && b2[0].rq !== b2[1].rq), `answer to the 1st start request lost: ${bodies.length} start requests, request ids [${rq.map((x) => short(x, 14) + "…")}] same ${rq[0] === rq[1]}, format accepted by the server ${ok.test(S(rq[0]))} (length ${S(rq[0]).length}); result ${sub(r)} | Double-check: the two readers use different ids ${b2.length >= 2 && b2[0].rq !== b2[1].rq}`];
});
function S(x) { return x == null ? "" : String(x); }

// ---------- M30 ----------
const Hh = 3600000;
const setAt = (page, ms) => page.evaluate((ms) => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"), st = tx.objectStore("kv"), g = st.get("readcache"); g.onsuccess = () => { const a = g.result || []; a.forEach((x) => { x.at -= ms; }); st.put(a, "readcache"); }; tx.oncomplete = () => res(); }; r.onerror = () => res(); }), ms);
const getAt = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const g = r.result.transaction("kv").objectStore("kv").get("readcache"); g.onsuccess = () => res((g.result || []).map((x) => Math.round((Date.now() - x.at) / 360000) / 10)); g.onerror = () => res(["?"]); }; r.onerror = () => res(["?"]); }));
const yes = () => F({ L: { II: 2, III: 2 } });
const firstRead = async (extra = {}) => { const o = await h.open(Object.assign({ q: { fast: [F({})] }, fast: yes(), thorough: yes(), viewport: { width: 390, height: 844 } }, extra)); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(900); const r = await see(o.page); r.rid = await o.page.evaluate(() => window.__last()._rid); return [o, r]; };
const sameAgain = async (page, age = 55) => { await newPatient(page); await patient(page, age, "Male"); await add(page, pic("A")); await page.waitForTimeout(700); await tap(page); await page.waitForTimeout(1500); await done(page); await settle(page); const r = await see(page); r.rid = await page.evaluate(() => window.__last()._rid); r.reuse = await page.evaluate(() => !!document.querySelector(".notice.reuse")); await page.waitForTimeout(800); return r; };
kase("M30", async () => {
  const [o, r0] = await firstRead(); await setAt(o.page, 11 * Hh); const r11 = await sameAgain(o.page); const a2 = await getAt(o.page); await setAt(o.page, 11 * Hh); const r22 = await sameAgain(o.page); await o.ctx.close();
  return [r22.reuse && r22.rid === r0.rid, `hour 0: ${r0.big} #${r0.rid} | hour 11: ${r11.big} reused ${r11.reuse}; age of the stored reading right after that view: ${a2} h | hour 22: ${r22.big} #${r22.rid} reused ${r22.reuse}`];
});
kase("M30.a", async () => { // hour 11 view, then the result is re-saved by other paths (age edited and set back; app reopened), then hour 13 (= 2 h later): must be read again
  const [o, r0] = await firstRead(); await setAt(o.page, 11 * Hh); const r11 = await sameAgain(o.page);
  await setAge(o.page, 56); await o.page.waitForTimeout(700); await setAge(o.page, 55); await o.page.waitForTimeout(900); const a1 = await getAt(o.page);
  await reopen(o.page); await waitShown(o.page); await o.page.waitForTimeout(900); const a2 = await getAt(o.page);
  await setAt(o.page, 2 * Hh); const r13 = await sameAgain(o.page); await o.ctx.close();
  return [r13.reuse && r13.rid === r0.rid, `hour 11 view (reused ${r11.reuse}); after age 55 -> 56 -> 55: stored ages ${JSON.stringify(a1)} h; after reopening the app: ${JSON.stringify(a2)} h | 2 h later (hour 13): ${r13.big} #${r13.rid} (first was #${r0.rid}), reused ${r13.reuse}`];
});
kase("M30.b", async () => { // a reading reused at hour 11 whose YES then gets its second read: is the re-stored reading stamped "now"?
  const o = await h.open({ fast: yes(), thorough: yes(), hold: { thorough: false }, viewport: { width: 390, height: 844 } }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); await o.page.waitForTimeout(900); const rid0 = await o.page.evaluate(() => window.__last()._rid);
  await setAt(o.page, 11 * Hh); const r11 = await sameAgain(o.page); const a = await getAt(o.page); await setAt(o.page, 2 * Hh); const r13 = await sameAgain(o.page); await o.ctx.close();
  return [r13.reuse && r13.rid === rid0, `confirmed YES #${rid0}; hour 11: reused ${r11.reuse} (${r11.big}), stored ages after it ${JSON.stringify(a)} h; hour 13: ${r13.big} #${r13.rid} reused ${r13.reuse}`];
});

// ---------- L02 ----------
const BAD = { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") };
const stat = (page) => page.evaluate(() => ({ status: document.getElementById("status").textContent, dis: document.getElementById("analyzeBtn").disabled, n: document.querySelectorAll("#thumbs .thumb").length, shown: !document.getElementById("report").hidden }));
kase("L02", async () => {
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await patient(o.page, 35, "Male"); await add(o.page, BAD); await o.page.waitForTimeout(3200); const a = await stat(o.page); await o.ctx.close();
  return [/Tap Analyze/i.test(a.status), `only photo rejected: photos ${a.n}, Analyze disabled ${a.dis}, status after 3 s: "${a.status}"`];
});
kase("L02.a", async () => { // good + bad photo; bad photo with no age yet; bad photo added while a result of a good photo is on screen
  const o = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await patient(o.page, 35, "Male"); await add(o.page, [pic("A"), BAD]); await o.page.waitForTimeout(3500); const a = await stat(o.page); await o.ctx.close();
  const p = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await add(p.page, BAD); await p.page.waitForTimeout(3200); const b = await stat(p.page); await p.ctx.close();
  const q = await h.open({ fast: F({}), viewport: { width: 390, height: 844 } }); await patient(q.page, 35, "Male"); await add(q.page, pic("A")); await tap(q.page); await done(q.page); await settle(q.page); await add(q.page, BAD); await q.page.waitForTimeout(3500); const c = await stat(q.page); await q.ctx.close();
  return [(a.n === 1 && a.dis) || /Tap Analyze/i.test(b.status) || (c.shown && c.n !== 1), `one good + one bad: photos ${a.n}, Analyze disabled ${a.dis}, status "${short(a.status, 70)}" | bad photo, no age or sex yet: status "${short(b.status, 80)}" | bad photo added under a finished result: photos ${c.n}, result still shown ${c.shown}, status "${short(c.status, 90)}"`];
});
