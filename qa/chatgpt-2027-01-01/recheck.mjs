// Independent re-check of the 22 Critical fixes (C28–C50, second ChatGPT report) on v7.10. Made-up data only.
// kase(id) returns [stillThere (true = wrong behaviour seen, false = behaves as it should, null = cannot tell), what was seen].
import * as X from "./lib.mjs";
const { h, F, T, LEADS, table, LOC, G, DBL, FULL, see, patient, add, tap, done, settle, quick, s, kase, go, front, wait, setGain, pic, nudge, newPatient, setAge, setSex, idle, clearAge, reopen, waitShown, fs } = X;
const VP = { viewport: { width: 390, height: 844 } };
const open = (sc) => h.open(Object.assign({}, VP, sc));
const EROL = () => [null, 0, 0, 0, 0, 1, 0, 0, 0], PERI = () => [null, 0, 0, 0, 1, 0, 0, 0, 0], SPIKE = () => [null, 0, 0, 0, 0, 0, 1, 0, 0];
const hd = (r) => ((r.hand || "").match(/Decision: [^·]*/) || [""])[0].trim().slice(0, 90);
const kinds = (o) => o.log.posts.map((p) => p.kind).filter(Boolean);
const pendIds = (page) => page.evaluate(() => { try { const p = JSON.parse(localStorage.getItem("eqg-sess") || "{}").pend; return p ? JSON.stringify(p.ids || []) : "none"; } catch (e) { return "?"; } });
const savedRep = (page) => page.evaluate(() => { try { const r = JSON.parse(localStorage.getItem("eqg-sess") || "{}").report; return r && r.data && r.data.stemi ? r.data.stemi.decision : "none"; } catch (e) { return "?"; } });
const flag = (page, k) => page.evaluate((k) => { const d = window.__last && window.__last(); return d ? d[k] : undefined; }, k);
const dblTxt = (r) => /double.?check[^.]{0,80}(did not finish|only one|ONE of|incomplete)/i.test(r.all + " " + r.warnings.join(" ")) ? "said on result" : "NOT said on result";
const sh = (r) => (r.shown ? s(r) : "(no result on screen)");
const gate = () => { let rel; const p = new Promise((r) => { rel = r; }); return [p, rel]; };
const f503 = (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
const idbPhotos = (page, mode) => page.evaluate((mode) => new Promise((res) => { const r = indexedDB.open("eqg", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"), st = tx.objectStore("kv");
  if (mode === "del") st.delete("photos"); else { const g = st.get("photos"); g.onsuccess = () => { const rec = g.result; if (rec && Array.isArray(rec.files)) { rec.files = rec.files.slice(0, 1); if (Array.isArray(rec.h)) rec.h = rec.h.slice(0, 1); st.put(rec, "photos"); } }; }
  tx.oncomplete = () => res(true); tx.onerror = () => res(false); }; r.onerror = () => res(false); }), mode);
const dblOff = (page) => page.evaluate(() => { const c = document.getElementById("dblChk"); if (c.checked) c.click(); });
const layOpen = async (page) => { await page.click("#layBtn"); await page.waitForSelector("#laySheet:not([hidden])"); };
const layDone = async (page) => { await page.click("#layDone"); await page.waitForTimeout(600); };
const again = async (page) => { await page.click("#analyzeBtn"); await page.waitForTimeout(500); const b = await page.$(".notice.reuse .linkbtn"); if (b) await b.click(); return !!b; };
const II1 = () => F({ L: { II: 1, III: 1 } });
const ss = async (page, ms) => { try { await settle(page, ms); } catch (e) { await page.waitForTimeout(3500); } };

// ===================== C28: a job id belongs to the analysis that started it =====================
kase("C28", async () => {
  const hold = { fast: true }; const o = await open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) });
  const [gA, relA] = gate(), [gB, relB] = gate();
  await front(o.page, async (route, body, n) => { if (n === 1) { await f503(route); return true; } if (n === 2) await gA; if (n === 3) await gB; return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await idle(o.page); await o.page.waitForTimeout(400);
  const stA = (await see(o.page)).status.slice(0, 60);
  await newPatient(o.page); await dblOff(o.page); await patient(o.page, 35, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(900); await tap(o.page); await o.page.waitForTimeout(800);
  relA(); await o.page.waitForTimeout(700); relB(); await o.page.waitForTimeout(1500); const ids = await pendIds(o.page);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); await settle(o.page); const r = await see(o.page); const n = kinds(o).length; await o.ctx.close();
  return [r.shown && r.J.II === 0, `A's status after the failed start: '${stA}' | saved job ids for B: ${ids} | after reopen B (${r.sex} ${r.age}) shows ${sh(r)} II=${r.J.II} | reads that reached the server: ${n}`];
});
kase("C28b", async () => { // one patient card, the wrong photo is swapped for another while the first start is slow (no New patient)
  const hold = { fast: true }; const o = await open({ hold, q: { fast: [F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) });
  const [gA, relA] = gate(), [gB, relB] = gate(); await front(o.page, async (route, body, n) => { if (n === 1) await gA; if (n === 2) await gB; return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(800);
  await o.page.click('#thumbs .thumb button[aria-label^="Remove"]'); await o.page.waitForTimeout(400); await add(o.page, pic("B")); await o.page.waitForTimeout(900); await tap(o.page); await o.page.waitForTimeout(800);
  relA(); await o.page.waitForTimeout(700); relB(); await o.page.waitForTimeout(1500); const ids = await pendIds(o.page);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); await settle(o.page); const r = await see(o.page); const n = kinds(o).length; await o.ctx.close();
  return [n >= 2 ? r.shown && r.J.II === 0 : null, `photo A swapped for photo B during a slow start: saved ids ${ids} | after reopen: ${sh(r)} II=${r.J.II} (photo B's scripted answer is II +2) | reads that reached the server: ${n}`];
});
kase("C28c", async () => { // Double-check: both of A's job ids arrive after B has started
  const hold = { fast: true }; const o = await open({ storage: DBL, hold, q: { fast: [F({}), F({}), F({ L: { II: 2, III: 2 } })] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) });
  const [gA, relA] = gate(), [gB, relB] = gate(); await front(o.page, async (route, body, n) => { if (n === 1 || n === 2) await gA; if (n === 3) await gB; return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(900);
  await o.page.click("#stopBtn"); await o.page.waitForTimeout(500); await newPatient(o.page); await dblOff(o.page); await patient(o.page, 35, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(900); await tap(o.page); await o.page.waitForTimeout(800);
  relA(); await o.page.waitForTimeout(700); relB(); await o.page.waitForTimeout(1500); const ids = await pendIds(o.page);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); await settle(o.page); const r = await see(o.page); const n = kinds(o).length; await o.ctx.close();
  return [n >= 3 ? r.shown && r.J.II === 0 : null, `A (Double-check) stopped, both ids late: saved ids for B ${ids} | after reopen B shows ${sh(r)} II=${r.J.II} | reads that reached the server: ${n}`];
});

// ===================== C29: Double-check interrupted, one read picked up =====================
const c29 = async (j1, opt = {}) => {
  const hold = { fast: true }; const o = await open({ storage: DBL, hold, q: { fast: [j1, F({ L: { II: 1, III: 1 } })] }, fast: F({}), thorough: opt.thorough || F({}) });
  await front(o.page, async (route, body, n) => { if (n === 2) await new Promise(() => {}); return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); await settle(o.page); return o;
};
kase("C29", async () => {
  const o = await c29(F({})); const r = await see(o.page); const n0 = kinds(o).length;
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1500); const notice = !!(await o.page.$(".notice.reuse")); await done(o.page).catch(() => {}); await settle(o.page); const r2 = await see(o.page); const dbl = await flag(o.page, "_double"); const n1 = kinds(o).length; await o.ctx.close();
  const told = dblTxt(r) === "said on result" && /INCOMPLETE|did not finish/i.test(r.omni) && /ONE of the two/i.test(r.status);
  return [!told || notice || n1 - n0 < 2, `picked up: ${sh(r)}; ${dblTxt(r)}; triage '${r.omni.slice(0, 60)}' (${r.omniCls}); status '${r.status.slice(0, 70)}'; handover '${hd(r)}' | Analyze again: 'nothing changed' notice ${notice}, new reads ${n1 - n0}, two readers ${!!dbl}, result ${sh(r2)}`];
});
kase("C29b", async () => { // the one picked-up read names an OMI pattern, so the automatic thorough read replaces it
  const o = await c29(F({ omi: ["Wellens"] })); const r = await see(o.page); const mode = await flag(o.page, "_mode"), lost = await flag(o.page, "_dblLost"); const k = kinds(o);
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1500); const notice = !!(await o.page.$(".notice.reuse")); await o.ctx.close();
  return [r.shown && r.dec === "not_met" && dblTxt(r) !== "said on result", `after the thorough read (mode ${mode}, reads ${k}): ${sh(r)}; ${dblTxt(r)}; flag kept ${!!lost}; triage '${r.omni.slice(0, 50)}'; status '${r.status.slice(0, 70)}' | Analyze: 'nothing changed' notice ${notice}`];
});
kase("C29c", async () => { // reopen a second time, then Analyze
  const o = await c29(F({})); await reopen(o.page); await waitShown(o.page); const r = await see(o.page); const n0 = kinds(o).length;
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(2500); const notice = !!(await o.page.$(".notice.reuse")); const n1 = kinds(o).length; await o.ctx.close();
  return [dblTxt(r) !== "said on result" || notice || n1 - n0 < 2, `after a second reopen: ${sh(r)}; ${dblTxt(r)}; status '${r.status.slice(0, 60)}' | Analyze: 'nothing changed' notice ${notice}, new reads started ${n1 - n0} (2 = Double-check ran again)`];
});
kase("C29d", async () => { // age corrected after the picked-up read, then Analyze
  const o = await c29(F({})); await setAge(o.page, 56); await o.page.waitForTimeout(600); const r = await see(o.page); const n0 = kinds(o).length;
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(2500); const notice = !!(await o.page.$(".notice.reuse")); const n1 = kinds(o).length; await o.ctx.close();
  return [dblTxt(r) !== "said on result" || notice || n1 - n0 < 2, `age 55 -> 56 after the pick-up: ${sh(r)}; ${dblTxt(r)} | Analyze: 'nothing changed' notice ${notice}, new reads started ${n1 - n0} (2 = Double-check ran again)`];
});
kase("C29e", async () => { // the one picked-up read is a photo YES
  const o = await c29(F({ L: { II: 1, III: 1 } }), { thorough: F({ L: { II: 1, III: 1 } }) }); const r = await see(o.page); const k = kinds(o); await o.ctx.close();
  return [null, `one picked-up read says II, III +1: ${sh(r)} '${r.sub}'; ${dblTxt(r)}; reads ${k}; status '${r.status.slice(0, 80)}'`];
});

// ===================== C30: picked-up reading whose photos are gone =====================
kase("C30", async () => {
  const hold = { fast: true }; const o = await open({ hold, fast: II1(), thorough: II1() });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await idbPhotos(o.page, "del"); await reopen(o.page); hold.fast = false; await waitShown(o.page, 8000); const r = await see(o.page); const k = kinds(o); await o.ctx.close();
  return [r.shown, `photos gone: ${sh(r)}; photos on screen ${r.thumbs}; reads ${k}; status '${r.status.slice(0, 110)}'`];
});
kase("C30b", async () => { // control: photos still there, so the picked-up photo YES must go through its second read
  const hold = { fast: true }; const o = await open({ hold, fast: II1(), thorough: II1() });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); hold.fast = false; hold.thorough = true; await waitShown(o.page); const r1 = await see(o.page); hold.thorough = false; await settle(o.page); const r2 = await see(o.page); const k = kinds(o); await o.ctx.close();
  return [!(r1.big === "Possible STEMI" && r2.big === "YES" && k.filter((x) => x === "thorough").length === 1), `photos there: first '${r1.big}' '${r1.sub}' handover '${hd(r1)}' -> after the second read '${r2.big}' | reads ${k}`];
});
kase("C30c", async () => { // two photos, only one of them is still saved
  const hold = { fast: true }; const o = await open({ hold, fast: II1(), thorough: II1() });
  await patient(o.page, 55, "Male"); await add(o.page, [pic("A"), pic("B")]); await o.page.waitForTimeout(900); await tap(o.page); await o.page.waitForTimeout(2500);
  await idbPhotos(o.page, "one"); await reopen(o.page); hold.fast = false; await waitShown(o.page, 8000); const r = await see(o.page); await o.ctx.close();
  return [r.shown, `2 photos read, 1 came back: ${sh(r)}; photos on screen ${r.thumbs}; status '${r.status.slice(0, 120)}'`];
});
kase("C30d", async () => { // the saved age is gone when the app reopens
  const hold = { fast: true }; const o = await open({ hold, fast: II1(), thorough: II1() });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await o.page.evaluate(() => { const x = JSON.parse(localStorage.getItem("eqg-sess")); x.age = ""; localStorage.setItem("eqg-sess", JSON.stringify(x)); });
  await o.page.reload({ waitUntil: "load" }); await o.page.waitForFunction(() => typeof window.__last === "function"); await o.page.waitForTimeout(1200); hold.fast = false; await waitShown(o.page, 6000); const r = await see(o.page); await o.ctx.close();
  return [r.shown, `no age when reopened: ${sh(r)}; age '${r.age}'; status '${r.status.slice(0, 90)}'`];
});

// ===================== C31: "Read again anyway" fails / is stopped while a possible STEMI is confirming =====================
kase("C31", async () => {
  const hold = { thorough: true }; const o = await open({ fast: II1(), thorough: II1(), hold });
  await front(o.page, async (route, body, n) => { if (n === 3 || n === 5) { await f503(route); return true; } return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r1 = await see(o.page);
  await again(o.page); await o.page.waitForTimeout(2500); const r2 = await see(o.page); await nudge(o.page); const r3 = await see(o.page);
  await again(o.page); await o.page.waitForTimeout(2500); await nudge(o.page); const r4 = await see(o.page); // the same thing a second time
  hold.thorough = false; await settle(o.page); const r5 = await see(o.page); const k = kinds(o); await o.ctx.close();
  const plain = (r) => r.big === "YES" && !/not double-checked/i.test(r.all), mixed = (r) => r.big === "Possible STEMI" && /YES, activate/i.test(r.hand);
  return [plain(r2) || plain(r3) || plain(r4) || mixed(r2) || mixed(r3) || mixed(r4), `before '${r1.big}' | failed re-read: box '${r2.big}', handover '${hd(r2)}', status '${r2.status.slice(0, 50)}' | sex list opened: '${r3.big}' '${r3.sub}' | failed a second time: '${r4.big}' | second read released: '${r5.big}' '${r5.sub}' | reads ${k}`];
});
kase("C31b", async () => { // Stop is tapped during the re-read
  const hold = { thorough: true }; const o = await open({ fast: II1(), thorough: II1(), hold });
  await front(o.page, async (route, body, n) => { if (n === 3) await new Promise(() => {}); return false; });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900);
  await again(o.page); await o.page.waitForTimeout(1200); await o.page.click("#stopBtn"); await o.page.waitForTimeout(1500); const r2 = await see(o.page); await nudge(o.page); const r3 = await see(o.page);
  hold.thorough = false; await settle(o.page); const r5 = await see(o.page); const k = kinds(o); await o.ctx.close();
  const plain = (r) => r.big === "YES" && !/not double-checked/i.test(r.all);
  return [plain(r2) || plain(r3) || /YES, activate/i.test(r2.hand), `Stop during the re-read: box '${r2.big}', handover '${hd(r2)}', status '${r2.status.slice(0, 40)}' | sex list opened: '${r3.big}' '${r3.sub}' | second read released: '${r5.big}' | reads ${k}`];
});
kase("C31c", async () => { // no signal when "Read again anyway" is tapped
  const hold = { thorough: true }; const o = await open({ fast: II1(), thorough: II1(), hold });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r1 = await see(o.page);
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(400); await o.ctx.setOffline(true); const b = await o.page.$(".notice.reuse .linkbtn"); if (b) await b.click(); await o.page.waitForTimeout(1500);
  const r2 = await see(o.page); await nudge(o.page); const r3 = await see(o.page); await o.ctx.setOffline(false); await o.page.waitForTimeout(4000); hold.thorough = false; await settle(o.page, 8000); const r4 = await see(o.page); const k = kinds(o); await o.ctx.close();
  const plain = (r) => r.big === "YES" && !/not double-checked/i.test(r.all);
  return [plain(r2) || plain(r3) || plain(r4) || (/YES, activate/i.test(r2.hand) && !/not double-checked/i.test(r2.hand)), `before '${r1.big}' | offline + Read again anyway: box '${r2.big}' '${r2.sub}', handover '${hd(r2)}', status '${r2.status.slice(0, 60)}' | sex list opened: '${r3.big}' '${r3.sub}' handover '${hd(r3)}' | back online, 4 s later: '${r4.big}' '${r4.sub}' | reads ${k}`];
});

// ===================== C32: age removed =====================
const V23 = () => F({ L: { V2: 2, V3: 2 } });
kase("C32", async () => {
  const hold = { fast: true }; const o = await open({ hold, fast: V23(), thorough: V23() });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(1500); await clearAge(o.page); hold.fast = false; await o.page.waitForTimeout(9000);
  const r = await see(o.page); const sv = await savedRep(o.page); await o.ctx.close();
  return [r.shown, `age '${r.age}' removed during the read: ${sh(r)}; saved result ${sv}; status '${r.status.slice(0, 90)}'`];
});
kase("C32b", async () => { // result on screen, age removed, then 39, then 40
  const o = await open({ fast: V23(), thorough: V23() }); await patient(o.page, 40, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r0 = await see(o.page);
  await clearAge(o.page); const r1 = await see(o.page); const sv = await savedRep(o.page); const hand = await o.page.evaluate(() => { try { return window.__handover ? String(window.__handover() || "") : ""; } catch (e) { return "err"; } });
  const btn = await o.page.evaluate(() => document.getElementById("analyzeBtn").disabled);
  await setAge(o.page, 39); await settle(o.page); const r2 = await see(o.page); await setAge(o.page, 40); await settle(o.page); const r3 = await see(o.page); const k = kinds(o); await o.ctx.close();
  return [r1.shown || sv !== "none" || r2.dec === "met" || r3.dec !== "met", `40 M: ${sh(r0)} | age removed: ${sh(r1)}; saved result ${sv}; Analyze disabled ${btn}; hidden handover says '${(hand.match(/Decision: [^·]*/) || [""])[0].slice(0, 50)}'; status '${r1.status.slice(0, 60)}' | 39: ${sh(r2)} | 40 again: ${sh(r3)} '${r3.sub}' | reads ${k}`];
});
kase("C32c", async () => { // age removed while a reading is being PICKED UP after the app was reopened
  const hold = { fast: true }; const o = await open({ hold, fast: V23(), thorough: V23() });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); const busy = await o.page.evaluate(() => !document.getElementById("stopBtn").hidden); await clearAge(o.page); hold.fast = false; await o.page.waitForTimeout(9000); await settle(o.page);
  const r = await see(o.page); const sv = await savedRep(o.page); await o.ctx.close();
  return [r.shown, `picking up (busy ${busy}), age removed: age now '${r.age}'; ${sh(r)} '${r.sub}'; handover '${(r.hand.match(/Patient[^·]*/) || [""])[0]}' '${hd(r)}'; saved result ${sv}; status '${r.status.slice(0, 80)}'`];
});
kase("C32d", async () => { // age removed while the second read is confirming a possible STEMI, then entered again
  const hold = { thorough: true }; const o = await open({ hold, fast: II1(), thorough: II1() });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r0 = await see(o.page);
  await clearAge(o.page); const r1 = await see(o.page); await setAge(o.page, 55); await o.page.waitForTimeout(1200); const r2 = await see(o.page); hold.thorough = false; await settle(o.page); const r3 = await see(o.page); const k = kinds(o); await o.ctx.close();
  return [r1.shown || (r2.big === "YES" && !/not double-checked/i.test(r2.all)) || r3.big !== "YES", `'${r0.big}' | age removed: ${sh(r1)} | 55 entered again: '${r2.big}' '${r2.sub}' | second read released: '${r3.big}' '${r3.sub}' | reads ${k}`];
});
kase("C32e", async () => { // age removed and a DIFFERENT age entered while the first read is running
  const hold = { fast: true }; const o = await open({ hold, fast: V23(), thorough: V23() });
  await patient(o.page, 35, "Male"); await add(o.page, pic("A")); await tap(o.page); await o.page.waitForTimeout(1500); await clearAge(o.page); await setAge(o.page, 45); hold.fast = false; await o.page.waitForTimeout(8000); await settle(o.page);
  const r = await see(o.page); const thr = await o.page.evaluate(() => { const d = window.__last && window.__last(); try { return d && d.stemi && d.stemi.thr ? d.stemi.thr("V2") : null; } catch (e) { return null; } }); await o.ctx.close();
  return [r.shown && thr !== 2, `35 -> removed -> 45 during the read: age '${r.age}'; ${sh(r)}; V2 cut-off used ${thr}; status '${r.status.slice(0, 90)}'`];
});
kase("C32f", async () => { // age removed while a re-read ("Read again anyway") is running over a result on screen
  const hold = {}; const o = await open({ hold, fast: V23(), thorough: V23() }); await patient(o.page, 45, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
  hold.fast = true; await again(o.page); await o.page.waitForTimeout(1500); await clearAge(o.page); const r1 = await see(o.page); hold.fast = false; await o.page.waitForTimeout(7000); const r2 = await see(o.page); await o.ctx.close();
  return [r2.shown || r1.shown, `re-read running, age removed: while it reads the old result is ${r1.shown ? "STILL on screen: " + s(r1) + ", handover '" + hd(r1) + "'" : "off the screen"} | when the read ends: ${sh(r2)}; status '${r2.status.slice(0, 80)}'`];
});

// ===================== C33: paper settings changed after a result =====================
const mk33 = () => ({ fast: F({ L: { II: 1, III: 1 } }, { cal: null }), thorough: F({ L: { II: 1, III: 1 } }, { cal: null }), look: { cal: 20, L: { II: { j: 1, n: 2 }, III: { j: 1, n: 2 } } } });
kase("C33", async () => {
  const o = await open(Object.assign(mk33(), { storage: G(20) })); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); const n0 = kinds(o).length;
  await setGain(o.page, 10); await setAge(o.page, 55); await o.page.waitForTimeout(800); const r2 = await see(o.page); const sv = await savedRep(o.page);
  await tap(o.page); await done(o.page); await settle(o.page); const r3 = await see(o.page); const n1 = kinds(o).length; await o.ctx.close();
  return [r2.shown || sv !== "none" || r3.J.II !== 1 || n1 === n0, `gain 20: ${sh(r1)} II=${r1.J.II} | gain set to 10: ${sh(r2)}; saved result ${sv}; status '${r2.status.slice(0, 70)}' | Analyze again: ${sh(r3)} '${r3.sub}' II=${r3.J.II}, new reads ${n1 - n0}`];
});
kase("C33b", async () => { // speed, layout, and "Done" without a change
  const one = async (what) => { const o = await open({ fast: F({}) }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
    await layOpen(o.page); if (what === "speed") await o.page.click('#laySpeed button:text-is("50 mm/s")'); if (what === "layout") await o.page.click('#layOpts .layopt:has-text("Standard 6×2")'); await layDone(o.page);
    const r = await see(o.page); const sv = await savedRep(o.page); await o.ctx.close(); return `${what}: ${sh(r)} (saved ${sv})` + (r.shown ? "" : ` '${r.status.slice(0, 45)}'`); };
  const a = await one("speed"), b = await one("layout"), c = await one("nothing");
  return [/NO \|/.test(a) || /NO \|/.test(b) || !/NO \|/.test(c), `${a} | ${b} | ${c}`];
});
kase("C33c", async () => { // gain changed while the second read is confirming, and while the first read is running
  const hold = { thorough: true }; const o = await open({ hold, fast: II1(), thorough: II1() }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r0 = await see(o.page);
  await setGain(o.page, 20); const r1 = await see(o.page); hold.thorough = false; await o.page.waitForTimeout(5000); const r2 = await see(o.page); await o.ctx.close();
  const hold2 = { fast: true }; const p = await open({ hold: hold2, fast: II1(), thorough: II1() }); await patient(p.page, 55, "Male"); await add(p.page, pic("A")); await tap(p.page); await p.page.waitForTimeout(1500);
  await setGain(p.page, 20); hold2.fast = false; await p.page.waitForTimeout(6000); const r3 = await see(p.page); await p.ctx.close();
  return [r1.shown || r2.shown || r3.shown, `'${r0.big}' then gain 10 -> 20: ${sh(r1)}; after the held second read answered: ${sh(r2)} '${r2.status.slice(0, 50)}' | gain changed during the first read: ${sh(r3)} '${r3.status.slice(0, 70)}'`];
});
kase("C33d", async () => { // after the change the app is reopened: the old result must not come back; and the same-photo memory must not bring it back
  const o = await open(Object.assign(mk33(), { storage: G(20) })); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page);
  await setGain(o.page, 10); await setGain(o.page, 20); const r2 = await see(o.page); const n0 = kinds(o).length; await tap(o.page); await o.page.waitForTimeout(1500); const cached = /saved|same photo|earlier read/i.test((await see(o.page)).all.slice(0, 300)); await done(o.page).catch(() => {}); await settle(o.page); const r3 = await see(o.page); const n1 = kinds(o).length;
  await setGain(o.page, 10); await reopen(o.page); await o.page.waitForTimeout(2500); const r4 = await see(o.page); await o.ctx.close();
  return [r2.shown || r4.shown || r3.J.II !== 0.5, `gain 20: ${sh(r1)} | 20 -> 10 -> 20: ${sh(r2)} | Analyze at 20 again: ${sh(r3)} II=${r3.J.II} (new reads ${n1 - n0}, shown from memory ${cached}) | changed to 10, app reopened: ${sh(r4)} '${r4.status.slice(0, 60)}'`];
});

// ===================== C34: pulse not seen -> the crew's gain =====================
const th34 = (g, vis = false) => { const f = FULL({ L: { II: 1, III: 1 } }); f.calibration = { visible: vis, mm_per_mv: g, paper_speed: "25 mm/s" }; return f; };
kase("C34", async () => {
  const a = await quick({ fast: F({ omi: ["Wellens"] }), thorough: th34(20) }, 55), b = await quick({ fast: F({ omi: ["Wellens"] }), thorough: th34(10) }, 55);
  return [a.J.II !== 1 || b.J.II !== 1 || a.dec !== b.dec, `crew gain 10, pulse not seen, reader's guess 20: ${s(a)} II=${a.J.II} | guess 10: ${s(b)} II=${b.J.II}`];
});
kase("C34b", async () => {
  const a = await quick({ fast: th34(20), thorough: th34(20) }, 55), b = await quick({ fast: th34(5), thorough: th34(5) }, 55), c = await quick({ fast: th34(10), thorough: th34(10), storage: G(20) }, 55), d = await quick({ fast: th34(10), thorough: th34(10), storage: G(5) }, 55), e = await quick({ fast: th34(20, true), thorough: th34(20, true) }, 55);
  const w = (r) => (r.warnings.find((x) => /gain|mm\/mV|calibration/i.test(x)) || "").slice(0, 80);
  return [a.J.II !== 1 || b.J.II !== 1 || c.J.II !== 0.5 || d.J.II !== 2, `both reads, pulse not seen: crew 10/guess 20 -> II=${a.J.II} ${s(a)} | crew 10/guess 5 -> II=${b.J.II} | crew 20/guess 10 -> II=${c.J.II} ${s(c)} | crew 5/guess 10 -> II=${d.J.II} ${s(d)} || pulse SEEN at 20, crew says 10 -> II=${e.J.II} ${s(e)} warning '${w(e)}'`];
});

// ===================== C35: guided camera review starts from this patient's paper settings =====================
const camGo = async (page, tag) => { await page.click("#camBtn"); await page.waitForTimeout(700); await page.setInputFiles("#camPick", pic(tag)); await page.waitForSelector("#camPv:not([hidden])", { timeout: 8000 }); await page.click("#camNext"); await page.waitForSelector("#camRev:not([hidden])", { timeout: 8000 }); };
const revGain = (page) => page.evaluate(() => { const b = document.querySelector('#revGain button[aria-pressed="true"]'); return b ? b.textContent : "?"; });
const paperNow = (page) => page.evaluate(() => JSON.stringify(window.__paper()));
kase("C35", async () => {
  const o = await open({ fast: F({ L: { II: 1, III: 1 } }, { cal: null }), thorough: F({ L: { II: 1, III: 1 } }, { cal: null }), look: { cal: 20, L: { II: { j: 1, n: 2 }, III: { j: 1, n: 2 } } } });
  await setAge(o.page, 50); await o.page.click('#sexSheet [data-sex="Male"]').catch(() => {}); await o.page.waitForTimeout(500);
  await camGo(o.page, "A"); await o.page.click('#revGain button:text-is("20 mm/mV")'); await o.page.click("#camUse"); await o.page.waitForTimeout(700); const pA = await paperNow(o.page);
  await newPatient(o.page); await setAge(o.page, 55); await o.page.click('#sexSheet [data-sex="Male"]').catch(() => {}); await o.page.waitForTimeout(500); await setGain(o.page, 10);
  await camGo(o.page, "B"); const g = await revGain(o.page); await o.page.click("#camUse"); await o.page.waitForTimeout(700); const pB = await paperNow(o.page);
  await tap(o.page); await done(o.page); await settle(o.page); const r = await see(o.page); await o.ctx.close();
  return [g !== "10 mm/mV" || !/"gain":10/.test(pB) || r.J.II !== 1, `A accepted with ${pA} | B chose 10, B's review opens at '${g}', saved after accepting ${pB} | B: ${sh(r)} '${r.sub}' II=${r.J.II}`];
});
kase("C35b", async () => { // A picks 20 in the review but cancels the camera; B's review must show the saved 10. And: retaking a page keeps the draft.
  const o = await open({ fast: F({}) }); await setAge(o.page, 50); await o.page.click('#sexSheet [data-sex="Male"]').catch(() => {}); await o.page.waitForTimeout(500);
  await camGo(o.page, "A"); await o.page.click('#revGain button:text-is("20 mm/mV")');
  await o.page.click("#camRev .camrev-it button"); await o.page.waitForTimeout(500); await o.page.setInputFiles("#camPick", pic("A2")); await o.page.waitForSelector("#camPv:not([hidden])"); await o.page.click("#camNext"); await o.page.waitForSelector("#camRev:not([hidden])"); const gRetake = await revGain(o.page);
  await o.page.click("#camRevCancel"); await o.page.waitForTimeout(500); await o.page.evaluate(() => { const b = [...document.querySelectorAll("#camCancel,#caCancel")].find((x) => x.offsetParent); if (b) b.click(); }); await o.page.waitForTimeout(500);
  const pA = await paperNow(o.page); const ovHidden = await o.page.evaluate(() => document.getElementById("camOv").hidden);
  await camGo(o.page, "B"); const g = await revGain(o.page); await o.page.click("#camUse"); await o.page.waitForTimeout(600); const pB = await paperNow(o.page); await o.ctx.close();
  return [g !== "10 mm/mV" || gRetake !== "20 mm/mV", `after retaking a page the review still shows the draft '${gRetake}' (expected 20) | camera cancelled (closed ${ovHidden}), saved ${pA} | next camera review opens at '${g}', saved ${pB}`];
});

// ===================== C36: monitor prints RBBB, reader says LAFB / IVCD =====================
const rb = (bbb, line, L) => F({ bbb, qrs_ms: 130, L: L || {}, pm: { interp: [line] } });
kase("C36", async () => {
  const a = await quick({ fast: rb("LAFB", "Right bundle branch block") }, 60), b = await quick({ fast: rb("none", "Right bundle branch block") }, 60), c = await quick({ fast: rb("IVCD", "Right bundle branch block") }, 60);
  return [a.dec !== "consult" || c.dec !== "consult" || b.dec !== "consult", `LAFB + printed RBBB: ${s(a)} | none + printed RBBB: ${s(b)} | IVCD + printed RBBB: ${s(c)}`];
});
kase("C36b", async () => {
  const a = await quick({ fast: rb("LAFB", "RBBB") }, 60), b = await quick({ fast: rb("LAFB", "Incomplete right bundle branch block") }, 60), b0 = await quick({ fast: rb("none", "Incomplete right bundle branch block") }, 60), c = await quick({ fast: rb("LAFB", "No right bundle branch block") }, 60), c0 = await quick({ fast: rb("none", "No right bundle branch block") }, 60);
  const d = await quick({ fast: rb("LPFB", "Right bundle branch block") }, 60), e = await quick({ fast: rb("nonspecific IVCD", "*** RIGHT BUNDLE BRANCH BLOCK ***") }, 60);
  return [a.dec !== "consult" || d.dec !== "consult" || e.dec !== "consult" || b.dec !== b0.dec || c.dec !== c0.dec, `LAFB + 'RBBB': ${s(a)} | LAFB + 'Incomplete RBBB': ${s(b)} (reader none: ${s(b0)}) | LAFB + 'No right bundle branch block': ${s(c)} (reader none: ${s(c0)}) | LPFB + RBBB: ${s(d)} | 'nonspecific IVCD' + capitals: ${s(e)}`];
});
kase("C36c", async () => { // with ST elevation, and with Double-check in both orders
  const L = { V4: 2, V5: 2 }; const a = await quick({ fast: rb("LAFB", "Right bundle branch block", L), thorough: rb("LAFB", "Right bundle branch block", L) }, 60), b = await quick({ fast: rb("none", "Right bundle branch block", L), thorough: rb("none", "Right bundle branch block", L) }, 60);
  const A = () => rb("LAFB", "Right bundle branch block"), B = () => rb("none", "Right bundle branch block"); const x = await quick({ storage: DBL, q: { fast: [A(), B()] }, fast: A() }, 60), y = await quick({ storage: DBL, q: { fast: [B(), A()] }, fast: A() }, 60);
  return [a.dec !== b.dec || x.dec !== "consult" || y.dec !== "consult", `V4, V5 +2 with LAFB + printed RBBB: ${s(a)} | with none + printed RBBB: ${s(b)} || Double-check LAFB/none: ${s(x)} | none/LAFB: ${s(y)}`];
});

// ===================== C37: Double-check keeps pacing / LBBB from either reader =====================
const A37 = (x = {}) => F(Object.assign({ qrs_ms: 132, L: { V4: 2, V5: 2 } }, x));
const m37 = (q, sex) => ({ storage: DBL, q: { fast: q }, fast: A37(), thorough: A37(), stjLoc: LOC, stjRead: table(T({ V4: 2, V5: 2 }), T({ V4: 2, V5: 2 })) });
const both = async (a, b, age = 60, sex = "Male") => [await quick(m37([a(), b()]), age, sex), await quick(m37([b(), a()]), age, sex)];
kase("C37", async () => {
  const [x, y] = await both(() => A37(), () => A37({ fl: SPIKE() })), [x2, y2] = await both(() => A37({ bbb: "LAFB" }), () => A37({ bbb: "LBBB" }));
  return [x.dec !== "consult" || y.dec !== "consult" || x2.dec !== "consult" || y2.dec !== "consult", `spikes from reader 2: ${s(x)} | from reader 1: ${s(y)} || LBBB from reader 2: ${s(x2)} | from reader 1: ${s(y2)}`];
});
kase("C37b", async () => {
  const [a1, a2] = await both(() => A37(), () => A37({ rc: "paced" })), [b1, b2] = await both(() => A37({ qrs_ms: 100 }), () => A37({ fl: SPIKE() })), [c1, c2] = await both(() => A37(), () => A37({ bbb: "LBBB" }), 45, "Female"), [d1, d2] = await both(() => A37(), () => A37({ lvh: 1 }));
  const bad = (p, q) => p.dec !== q.dec || p.dec === "met";
  return [bad(a1, a2) || bad(b1, b2) || bad(c1, c2) || bad(d1, d2), `rhythm 'paced' from one reader: ${s(a1)} | ${s(a2)} || QRS 100 no spikes vs QRS 132 + spikes: ${s(b1)} | ${s(b2)} || none vs LBBB, female 45: ${s(c1)} | ${s(c2)} || LVH from one reader: ${s(d1)} | ${s(d2)}`];
});

// ===================== C38: unconfirmed printed number and the margin rule =====================
const f38 = (L, st, fl) => F({ L, fl: fl || EROL(), pm: st ? { stj: st } : {} });
const q38 = (L, st, age = 60, sex = "Male", fl) => quick({ fast: f38(L, st, fl), thorough: f38(L, st, fl), stjLoc: { img: -1 } }, age, sex);
kase("C38", async () => {
  const L = { V4: 1, V5: 1 }; const a = await q38(L, T({ V4: 1.5, V5: 1.5 })), a2 = await q38(L, { V4: 1.5, V5: 1.5 }), b = await q38(L, null);
  return [a.dec === "met" || a2.dec === "met", `early repol., photo +1, unconfirmed printed +1.50 (12 rows): ${s(a)} | (2 rows): ${s(a2)} | no printed copy: ${s(b)}`];
});
kase("C38b", async () => {
  const a = await q38({ II: 1, III: 1 }, T({ II: 1.5, III: 1.5, aVF: 1.5 }), 60, "Male", PERI()), a0 = await q38({ II: 1, III: 1 }, null, 60, "Male", PERI());
  const b = await q38({ V2: 2, V3: 2 }, T({ V2: 2.6, V3: 2.6 })), b0 = await q38({ V2: 2, V3: 2 }, null), c = await q38({ V2: 1.5, V3: 1.5 }, T({ V2: 2, V3: 2 }), 35, "Female"), c0 = await q38({ V2: 1.5, V3: 1.5 }, null, 35, "Female");
  const d = await quick({ fast: f38({ V4: 1, V5: 1 }, null), thorough: f38({ V4: 1, V5: 1 }, T({ V4: 1.5, V5: 1.5 })), stjLoc: { img: -1 } }, 60);
  const e = await q38({ V4: 1.5, V5: 1.5 }, T({ V4: 1, V5: 1 })), e0 = await q38({ V4: 1.5, V5: 1.5 }, null);
  return [a.dec === "met" || b.dec === "met" || c.dec === "met" || d.dec === "met", `pericarditis flag, II/III +1, printed +1.5: ${s(a)} (no copy: ${s(a0)}) | V2/V3 +2 male 60, printed +2.6: ${s(b)} (no copy: ${s(b0)}) | female 35 V2/V3 +1.5, printed +2: ${s(c)} (no copy: ${s(c0)}) | printed copy only in the second read: ${s(d)} || other way round, photo +1.5 with unconfirmed printed +1: ${s(e)} (no copy: ${s(e0)})`];
});

// ===================== C39: second read YES, first read nothing over the cut-off =====================
const W = (L, x = {}) => F(Object.assign({ L, omi: ["Wellens"] }, x));
kase("C39", async () => {
  const a = await quick({ fast: W({ II: 0.5, III: 0.5 }), thorough: F({ L: { II: 1, III: 1 } }) }, 60), b = await quick({ fast: F({ L: { II: 1, III: 1 } }), thorough: W({ II: 0.5, III: 0.5 }) }, 60);
  return [a.big === "YES" || b.big === "YES", `fast +0.5 then thorough +1: ${s(a)} '${a.sub}' handover '${hd(a)}' triage '${a.omni.slice(0, 40)}' | fast +1 then thorough +0.5: ${s(b)}`];
});
kase("C39b", async () => {
  const a = await quick({ fast: W({}), thorough: F({ L: { II: 2, III: 2 } }) }, 60), b = await quick({ fast: W({ II: 1, III: 0.5 }), thorough: F({ L: { II: 1, III: 1 } }) }, 60);
  const c = await quick({ fast: W({ V2: 1, V3: 1 }), thorough: F({ L: { V2: 1.5, V3: 1.5 } }) }, 35, "Female"), d = await quick({ fast: W({}), thorough: F({}, { xl: { V7: [0.5, "u"], V8: [0.5, "u"] } }) }, 60);
  const e = await quick({ fast: W({ V2: 2, V3: 2 }), thorough: F({ L: { V2: 2.5, V3: 2.5 } }) }, 39);
  return [[a, b, c, d, e].some((r) => r.big === "YES"), `flat then +2: ${s(a)} | one lead over (II +1, III +0.5) then both +1: ${s(b)} | female 35 V2/V3 +1 then +1.5: ${s(c)} | no extra leads then V7, V8 +0.5: ${s(d)} | male 39 V2/V3 +2 then +2.5: ${s(e)}`];
});
kase("C39c", async () => { // both reads say YES but in different territories; first read LVH, second not
  const a = await quick({ fast: F({ L: { I: 1, aVL: 1 } }), thorough: F({ L: { II: 1, III: 1 } }) }, 60), b = await quick({ fast: F({ L: { II: 1, III: 1 }, lvh: 1 }), thorough: F({ L: { II: 1, III: 1 } }) }, 60), c = await quick({ fast: F({ L: { II: 1, III: 1 }, bbb: "LBBB", qrs_ms: 140 }), thorough: F({ L: { II: 1, III: 1 } }) }, 60);
  return [null, `first read YES in I, aVL, second read YES in II, III only: ${s(a)} '${a.sub}' | first read LVH + II, III +1, second read no LVH: ${s(b)} '${b.sub}' | first read LBBB, second read no block: ${s(c)} '${c.sub}'`];
});
kase("C39d", async () => { // after the 'reads disagree' consult, an age edit must not turn it into YES; and Double-check disagreement both orders
  const o = await open({ fast: W({ II: 0.5, III: 0.5 }), thorough: F({ L: { II: 1, III: 1 } }) }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page);
  await setAge(o.page, 61); await settle(o.page); const r2 = await see(o.page); await reopen(o.page); await waitShown(o.page, 6000); const r3 = await see(o.page); await o.ctx.close();
  const A = () => F({}), B = () => F({ L: { II: 1, III: 1 } }); const x = await quick({ storage: DBL, q: { fast: [A(), B()] }, fast: A(), thorough: B() }, 60), y = await quick({ storage: DBL, q: { fast: [B(), A()] }, fast: A(), thorough: B() }, 60);
  return [r2.big === "YES" || r3.big === "YES" || x.big === "YES" || y.big === "YES", `${s(r1)} | age 60 -> 61: ${s(r2)} | app reopened: ${sh(r3)} || Double-check flat / +1: ${s(x)} | +1 / flat: ${s(y)}`];
});

// ===================== C40: second look median from its own beats =====================
const lk = (b, j, n) => ({ cal: 10, L: { V4: { n: n === undefined ? b.length : n, b, j, q: "c", w: "" }, V5: { n: n === undefined ? b.length : n, b, j, q: "c", w: "" } } });
const q40 = (look) => quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look }, 60);
kase("C40", async () => {
  const a = await q40(lk([1, 1], 0.5)), b = await q40(lk([1, 1], 1));
  return [a.dec !== b.dec || a.dec === "not_met", `beats [1,1] reported median 0.5: ${s(a)} | reported median 1: ${s(b)}`];
});
kase("C40b", async () => {
  const a = await q40(lk([0.5, 1, 1], 0.5)), b = await q40(lk(["1", "1"], 0.5)), c = await q40(lk([0.5, 0.5], 1)), d = await q40(lk([0.5, 1], 0.5)), e = await q40(lk([], 1, 2)), f = await q40(lk([1, 1, 1], undefined));
  return [a.dec === "not_met" || e.dec === "not_met" || f.dec === "not_met", `beats [0.5,1,1] median said 0.5: ${s(a)} | beats as text ["1","1"] median said 0.5: ${s(b)} | beats [0.5,0.5] but median said 1: ${s(c)} | beats [0.5,1]: ${s(d)} | no beat list, median 1: ${s(e)} | beats [1,1,1], no median: ${s(f)}`];
});

// ===================== C41: empty QRS field =====================
const f41 = (q, o = {}) => { const x = F(Object.assign({ L: { V4: 2, V5: 2 }, fl: o.noSpike ? undefined : SPIKE(), pm: { qrs: "pm" in o ? o.pm : "150" } }, o.bbb ? { bbb: o.bbb } : {})); x.pa[4] = "pa" in o ? o.pa : "150"; x.qrs_ms = q; return x; };
const q41 = (q, o) => quick({ fast: f41(q, o), thorough: f41(q, o) }, 60);
kase("C41", async () => {
  const a = await q41(null), b = await q41(150);
  return [a.dec !== "consult" || b.dec !== "consult", `spikes, QRS field empty, 150 printed twice: ${s(a)} | QRS field 150: ${s(b)}`];
});
kase("C41b", async () => {
  const a = await q41(null, { pm: "150 ms", pa: "" }), b = await q41(null, { pm: "", pa: "150" }), c = await q41(null, { pm: "", pa: "" }), d = await q41(null, { pm: "88", pa: "90" }), d0 = await q41(90, { pm: "88", pa: "90" });
  const e = await q41(null, { noSpike: true }), e0 = await q41(150, { noSpike: true }), g = await q41(null, { pm: "0.15 s", pa: "0.15 s" }), i = await q41(null, { pm: "", pa: "", bbb: "RBBB" }), i0 = await q41(150, { pm: "", pa: "", bbb: "RBBB" }), j = await q41(0, { pm: "150", pa: "150" });
  return [a.dec === "met" || b.dec === "met" || c.dec === "met" || g.dec === "met" || j.dec === "met" || d.dec !== d0.dec || e.dec !== e0.dec, `only printed '150 ms': ${s(a)} | only listed 150: ${s(b)} | spikes, no width anywhere: ${s(c)} | spikes, printed 88 / listed 90 (narrow): ${s(d)} (field 90: ${s(d0)}) | no spikes, field empty, 150 printed: ${s(e)} (field 150: ${s(e0)}) | printed '0.15 s': ${s(g)} | spikes + RBBB, no width: ${s(i)} (field 150: ${s(i0)}) | field 0: ${s(j)}`];
});

// ===================== C42: over 20 mm in the extra leads =====================
const wtxt = (r) => (r.warnings.find((x) => /believable|20 mm/i.test(x)) || "").slice(0, 70);
kase("C42", async () => {
  const a = await quick({ fast: F({}, { xl: { V3R: [21, "u"], V4R: [21, "u"] } }) }, 60), b = await quick({ fast: F({ L: { V5: 21 } }) }, 60);
  return [a.dec !== "consult" || !/V3R/.test(wtxt(a)), `V3R, V4R +21: ${s(a)} warning '${wtxt(a)}' triage '${a.omni.slice(0, 40)}' | V5 +21: ${s(b)}`];
});
kase("C42b", async () => {
  const a = await quick({ fast: F({}, { xl: { V7: [21, "u"], V8: [21, "u"] } }) }, 60), b = await quick({ fast: F({}, { xl: { V8: [25, "u"] } }) }, 60), c = await quick({ fast: F({}, { xl: { V7: [-21, "u"], V8: [-21, "u"] } }) }, 60);
  const d = await quick({ fast: F({ L: { II: 2, III: 2 } }, { xl: { V4R: [30, "u"] } }), thorough: F({ L: { II: 2, III: 2 } }, { xl: { V4R: [30, "u"] } }) }, 60), e = await quick({ fast: F({}, { cal: 5, xl: { V3R: [11, "u"], V4R: [11, "u"] } }), storage: G(5) }, 60), g = await quick({ fast: F({}, { cal: 20, xl: { V3R: [22, "u"], V4R: [22, "u"] } }), storage: G(20) }, 60);
  return [a.dec === "not_met" || b.dec === "not_met" || c.dec === "not_met" || e.dec === "not_met" || d.dec !== "met", `V7, V8 +21: ${s(a)} | V8 alone +25: ${s(b)} '${wtxt(b)}' | V7, V8 -21: ${s(c)} | II, III +2 with V4R +30: ${s(d)} '${wtxt(d)}' | gain 5, V3R/V4R 11 boxes (22 mm): ${s(e)} | gain 20, 22 boxes (11 mm, believable): ${s(g)} '${wtxt(g)}'`];
});

// ===================== C43: confirmed numbers are not rewritten by unconfirmed rows =====================
const tw = (m) => ({ stj: m, found: true, read: Object.keys(m).length, agree: Object.keys(m).length, a: m, b: m, same: false, errs: [] });
const q43 = (L, st, ver, age = 60) => quick({ fast: F({ L, pm: st ? { stj: st } : {} }), thorough: F({ L, pm: st ? { stj: st } : {} }), stjLoc: LOC, stjRead: tw(ver) }, age);
const fx = (r) => (r.warnings.find((x) => /add up|arithmetic|Einthoven|corrected/i.test(x)) || "").slice(0, 80);
kase("C43", async () => {
  const a = await q43({ II: 1, III: 1 }, T(), { II: 1, III: 1 }), a0 = await q43({ II: 1, III: 1 }, null, { II: 1, III: 1 });
  const tb = { I: 0, II: 1, III: 1, aVR: -0.5, aVL: -0.5, aVF: 1, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 }; const b = await q43({}, tb, { II: 0, III: 0 }), b0 = await q43({}, null, { II: 0, III: 0 });
  return [a.dec !== a0.dec || b.dec !== b0.dec || a.J.II !== 1 || b.J.II !== 0, `A: II, III +1 confirmed, unconfirmed table of zeros: ${s(a)} II=${a.J.II} verified ${a.ver} (without the table: ${s(a0)}) | B: II, III 0 confirmed, unconfirmed table says +1: ${s(b)} II=${b.J.II} aVF=${b.J.aVF} verified ${b.ver} (without: ${s(b0)}) warning '${fx(b)}'`];
});
kase("C43b", async () => {
  const a = await q43({ I: 1, aVL: 1 }, T(), { I: 1, aVL: 1 }), a0 = await q43({ I: 1, aVL: 1 }, null, { I: 1, aVL: 1 });
  const c = await q43({ II: 1, III: 1 }, T({ II: 0, III: 0, aVF: 0, aVR: 0, aVL: 0 }), { I: 0, II: 1, III: 1 });
  const d = await q43({ II: 1, III: 1, aVF: 1 }, T({ aVR: 0, aVL: 0 }), { I: 0, II: 1, III: 1, aVF: 1 });           // 4 confirmed, 2 unconfirmed wrong rows
  const e = await q43({}, T({ II: 1, III: 1, aVF: 1 }), { II: 1, III: 1, aVF: 0 }), e0 = await q43({}, null, { II: 1, III: 1, aVF: 0 }); // confirmed rows that do not add up among themselves
  const g = await q43({ V2: 2, V3: 2 }, T({ II: 1.2, III: 1.2, aVF: 1.2 }), { V2: 2, V3: 2 }, 45);                         // chest pair confirmed, limb rows unconfirmed and positive
  return [a.dec !== a0.dec || a.J.I !== 1 || c.J.II !== 1 || d.J.II !== 1, `I, aVL +1 confirmed + table of zeros: ${s(a)} I=${a.J.I} (without: ${s(a0)}) | I 0, II 1, III 1 confirmed, others copied as 0: ${s(c)} II=${c.J.II} aVF=${c.J.aVF} | 4 confirmed, aVR/aVL copied wrong: ${s(d)} aVR=${d.J.aVR} '${fx(d)}' | confirmed II 1, III 1, aVF 0 (do not add up): ${s(e)} (no main copy: ${s(e0)}) | V2, V3 +2 confirmed (male 45), unconfirmed limb rows +1.2: ${s(g)}`];
});
kase("C43c", async () => { // the arithmetic check itself, asked directly
  const o = await open({ fast: F({}) }); const out = await o.page.evaluate(() => { const E = window.__einthoven; const t = (v, l) => { const r = E(v, l); return r.ok ? "fit II=" + r.fit.II + " III=" + r.fit.III + " out=" + r.out.join("/") : "no fit (" + r.why + ")"; };
    return [t({ I: 0, II: 1, III: 1, aVR: 0, aVL: 0, aVF: 0 }, ["II", "III"]), t({ I: 0, II: 0, III: 0, aVR: -0.5, aVL: -0.5, aVF: 1 }, ["II", "III"]), t({ I: 0, II: 1, III: 1, aVR: 0, aVL: 0, aVF: 0 }, []), t({ I: 0, II: 1, III: 1, aVR: -0.5, aVL: -0.5, aVF: 0 }, ["II", "III"]), t({ I: 0.3, II: 1, III: 0.7, aVR: -0.65, aVL: -0.2, aVF: 0.85 }, ["I", "II", "III", "aVR", "aVL", "aVF"])].join(" ; "); }); await o.ctx.close();
  const p = out.split(" ; "); return [/fit II=0/.test(p[0]) || /fit II=1/.test(p[1]) || !/fit II=1 /.test(p[3] + " "), `II, III confirmed +1 vs four zeros: ${p[0]} | II, III confirmed 0 vs rows saying +1: ${p[1]} | same as first without confirmation: ${p[2]} | confirmed II, III +1, only aVF copied wrong: ${p[3]} | all six confirmed and consistent: ${p[4]}`];
});

// ===================== C44: the two Double-check readers copied different printed numbers =====================
const P44 = (L, st) => F({ L, pm: st ? { stj: st } : {} });
const q44 = async (a, b, L = { V4: 1, V5: 1 }, age = 60, sex = "Male", extra = {}) => { const m = (q) => Object.assign({ storage: DBL, q: { fast: q }, fast: P44(L, a), thorough: F({ L }), stjLoc: { img: -1 } }, extra); return [await quick(m([P44(L, a), P44(L, b)]), age, sex), await quick(m([P44(L, b), P44(L, a)]), age, sex)]; };
kase("C44", async () => {
  const [x, y] = await q44(T(), T({ V4: 1, V5: 1 }));
  return [x.dec !== y.dec || x.dec === "met", `copy of zeros first: ${s(x)} | copy of +1 first: ${s(y)}`];
});
kase("C44b", async () => {
  const [a1, a2] = await q44(T({ V4: 0.99, V5: 0.99 }), T({ V4: 1, V5: 1 })), [b1, b2] = await q44({ V4: 0 }, T({ V4: 1, V5: 1 })), [c1, c2] = await q44(null, T()), [d1, d2] = await q44(T({ II: 0, III: 0 }), T({ II: 1, III: 1, aVF: 1 }), { II: 1, III: 1 }, 50, "Female");
  const [e1, e2] = await q44(T({ V4: 1, V5: 1 }), T({ V4: 1, V5: 1 })), [g1, g2] = await q44(T({ V4: 2, V5: 2, aVR: -0.5 }), T({ V4: 2, V5: 2, aVR: -0.4 }), { V4: 2, V5: 2 });
  const bad = (p, q) => p.dec !== q.dec || p.dec === "met";
  return [bad(a1, a2) || bad(b1, b2) || bad(d1, d2) || c1.dec !== c2.dec || e1.dec !== e2.dec || g1.dec !== g2.dec, `0.99 vs 1.00: ${s(a1)} | ${s(a2)} || one row 0 vs full +1: ${s(b1)} | ${s(b2)} || no copy vs zeros: ${s(c1)} | ${s(c2)} || female 50 II/III 0 vs +1: ${s(d1)} | ${s(d2)} || identical copies +1: ${s(e1)} | ${s(e2)} || copies differ only in aVR, V4/V5 +2 in both: ${s(g1)} | ${s(g2)}`];
});
kase("C44c", async () => { // the close-up confirms the table: the confirmed numbers govern whatever the two copies say
  const t = T({ V4: 1, V5: 1 }); const [x, y] = await q44(T(), T({ V4: 1, V5: 1 }), { V4: 1, V5: 1 }, 60, "Male", { stjLoc: LOC, stjRead: table(t, t) });
  const t0 = T(); const [p, q] = await q44(T(), T({ V4: 1, V5: 1 }), { V4: 1, V5: 1 }, 60, "Male", { stjLoc: LOC, stjRead: table(t0, t0) });
  return [x.dec !== y.dec || p.dec !== q.dec || p.dec === "met", `close-up confirms +1: ${s(x)} | ${s(y)} (verified ${x.ver}) || close-up confirms 0: ${s(p)} | ${s(q)}`];
});

// ===================== C46: a third decimal is cut off =====================
kase("C46", async () => {
  const src = fs.readFileSync(X.APP + "/netlify/edge-functions/read.js", "utf8"); const m = /const stjNum = \(v\) => \{[\s\S]*?\n\};/.exec(src); const stjNum = new Function(m[0] + "; return stjNum;")();
  const pairs = [[0.995, 0.99], ["0.995", 0.99], [0.9999, 0.99], [1.999, 1.99], [2.4999, 2.49], [-0.995, -0.99], ["−0.999", -0.99], [1, 1], ["1.00", 1], [0.29, 0.29], [1.15, 1.15], [4.35, 4.35], [0.57, 0.57], ["1,005", 1], [1.005, 1]]; const wrong = pairs.filter(([v, w]) => stjNum(v) !== w).map(([v, w]) => v + "->" + stjNum(v));
  let drift = 0; for (let i = -1000; i <= 1000; i++) { const x = i / 100; if (stjNum(x) !== x || stjNum(x.toFixed(2)) !== x) drift++; }
  const tb = (v) => { const m = { V4: v, V5: v }; return { stj: m, found: true, read: 2, agree: 2, a: m, b: m, same: false, errs: [] }; };
  const a = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb(0.995) }, 60), b = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb(0.99) }, 60), c = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb(1) }, 60);
  return [wrong.length > 0 || drift > 0 || a.dec === "met" || a.J.V4 !== 0.99, `server stjNum wrong for: ${wrong.join(", ") || "none"}; two-decimal values changed: ${drift} of 2001 | app, both readers 0.995: ${s(a)} V4=${a.J.V4} | 0.99: ${s(b)} | 1.00: ${s(c)} V4=${c.J.V4}`];
});
kase("C46b", async () => {
  const tb = (m) => ({ stj: m, found: true, read: 2, agree: 2, a: m, b: m, same: false, errs: [] });
  const a = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb({ V2: 1.999, V3: 1.999 }) }, 60), b = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb({ V2: 1.499, V3: 1.499 }) }, 50, "Female"), c = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb({ II: "0.995", III: "0.9951" }) }, 60);
  const d = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb({ V1: -0.999, V2: -0.999, V3: -0.999 }) }, 60), d1 = await quick({ fast: F({}), stjLoc: LOC, stjRead: tb({ V1: -1, V2: -1, V3: -1 }) }, 60);
  const e = await quick({ fast: F({ pm: { stj: T({ V4: "0.995", V5: "0.995" }) } }), thorough: F({ pm: { stj: T({ V4: "0.995", V5: "0.995" }) } }), stjLoc: { img: -1 } }, 60);
  return [a.dec === "met" || b.dec === "met" || c.dec === "met" || e.dec === "met", `V2/V3 1.999 male 60: ${s(a)} V2=${a.J.V2} | female 1.499: ${s(b)} | II/III as text 0.995 / 0.9951: ${s(c)} II=${c.J.II} | V1–V3 -0.999: ${s(d)} V1=${d.J.V1} (at -1.00: ${s(d1)}) | unconfirmed main copy 0.995: ${s(e)}`];
});

// ===================== C47: printed-table check answers late =====================
const late47 = async (sc, opt = {}) => { const [g, rel] = gate(); sc.holdStj = g; const o = await open(sc); await patient(o.page, opt.age || 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, opt.settle || 16000);
  const before = await see(o.page); if (opt.mid) await opt.mid(o); rel(); await o.page.waitForTimeout(3000); await idle(o.page).catch(() => {}); await ss(o.page, 14000); const after = await see(o.page); const k = kinds(o); const errs = o.log.errors.length; if (opt.end) await opt.end(o, after); await o.ctx.close(); return [before, after, k, errs]; };
const t2 = T({ V4: 2, V5: 2 }), t0 = T();
const stillRun = (r) => (r.warnings.find((x) => /still running/i.test(x)) || "").slice(0, 60);
kase("C47", async () => {
  const [a1, a2, ka] = await late47({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }), ac = await quick({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, 60);
  const Y = () => F({ L: { V4: 2, V5: 2 } }); const [b1, b2, kb] = await late47({ fast: Y(), thorough: Y(), stjLoc: LOC, stjRead: table(t0, t0) }), bc = await quick({ fast: Y(), thorough: Y(), stjLoc: LOC, stjRead: table(t0, t0) }, 60);
  return [a2.dec !== ac.dec || b2.dec !== bc.dec, `A flat photo, table +2 late: ${s(a1)} (says '${stillRun(a1)}') -> ${sh(a2)} [reads ${ka}] | on time: ${s(ac)} || B photo +2, table 0 late: ${s(b1)} -> ${sh(b2)} [reads ${kb}] | on time: ${s(bc)}`];
});
kase("C47b", async () => { // Double-check on; and the late table arrives while the second read is still confirming
  const [a1, a2, ka] = await late47({ storage: DBL, fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }), ac = await quick({ storage: DBL, fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, 60);
  const Y = () => F({ L: { V4: 2, V5: 2 } }); const hold = { thorough: true }; const [b1, b2, kb] = await late47({ hold, fast: Y(), thorough: Y(), stjLoc: LOC, stjRead: table(t0, t0) }, { settle: 9000, mid: async () => { setTimeout(() => { hold.thorough = false; }, 2500); } }), bc = await quick({ fast: Y(), thorough: Y(), stjLoc: LOC, stjRead: table(t0, t0) }, 60);
  return [a2.dec !== ac.dec || b2.dec !== bc.dec, `Double-check, flat, table +2 late: ${s(a1)} -> ${sh(a2)} [reads ${ka}] | on time: ${s(ac)} || 'Possible STEMI' still confirming when the table (0) arrives: ${s(b1)} -> ${sh(b2)} [reads ${kb}] | on time: ${s(bc)}`];
});
kase("C47c", async () => { // late table after New patient + next patient's photo; late table that finds nothing; late table while age is missing
  const [g, rel] = gate(); const o = await open({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2), holdStj: g }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 16000);
  await newPatient(o.page); await patient(o.page, 70, "Female"); await add(o.page, pic("B")); await o.page.waitForTimeout(600); rel(); await o.page.waitForTimeout(4000); const rB = await see(o.page); const kB = kinds(o); await o.ctx.close();
  const [n1, n2, kn] = await late47({ fast: F({}), stjLoc: LOC, stjRead: { stj: {}, found: false, read: 0, agree: 0, a: null, b: null, errs: [] } });
  const [h1, h2, kh] = await late47({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, { mid: async (o) => { await clearAge(o.page); } });
  return [rB.shown || kB.length > 1 || n2.dec !== "not_met" || !!stillRun(n2) || h2.shown, `next patient B (photo added, not analysed) when A's table arrives: ${sh(rB)}, reads ${kB}, status '${rB.status.slice(0, 40)}' | late answer 'no table': ${s(n1)} -> ${sh(n2)} [reads ${kn}] still says running: '${stillRun(n2)}' | age removed, then the table (+2) arrives: ${sh(h2)} '${h2.status.slice(0, 70)}' [reads ${kh}]`];
});
kase("C47d", async () => { // after the automatic re-read: Analyze again must not bring the old answer back from the same-photo memory; reopen keeps the new answer
  const [a1, a2, ka] = await late47({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2) }, { end: async (o, after) => { await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(2500); const r = await see(o.page); await reopen(o.page); await waitShown(o.page, 6000); const r2 = await see(o.page); after.x = `Analyze again: ${sh(r)} | reopened: ${sh(r2)}`; after.bad = r.dec !== "met" || r2.dec !== "met"; } });
  return [a2.dec !== "met" || a2.bad, `${s(a1)} -> ${sh(a2)} | ${a2.x} [reads ${ka}]`];
});

// ===================== C48: lead check answers late =====================
const L10 = LEADS.filter((k) => k !== "V4" && k !== "V5"); const invR = (l) => ({ leads: l, a: l, b: l, errs: [] });
const late48 = async (sc, inv, opt = {}) => { const o = await open(sc); const [g, rel] = gate(); let asked = 0, polls = 0;
  await front(o.page, async (route, body, n, req) => { if (body.leads) { asked++; await g; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(invR(inv)) }).catch(() => {}); return true; }
    if (opt.gap && req.method() === "GET" && /[?&]id=/.test(req.url())) { polls++; if (polls === 2) setTimeout(rel, opt.gap); } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page);
  if (opt.gap) { await done(o.page); await settle(o.page, 22000); const r = await see(o.page); const k = kinds(o); await o.ctx.close(); return [r, r, k, asked]; }
  await done(o.page); await settle(o.page, opt.settle || 20000); const r1 = await see(o.page); if (opt.mid) await opt.mid(o); rel(); await o.page.waitForTimeout(3000); await idle(o.page).catch(() => {}); await ss(o.page, 14000); const r2 = await see(o.page); const k = kinds(o); await o.ctx.close(); return [r1, r2, k, asked]; };
const Y48 = () => F({ L: { V4: 2, V5: 2 } });
kase("C48", async () => {
  const [r1, r2, k] = await late48({ fast: Y48(), thorough: Y48() }, L10), c = await quick({ fast: Y48(), thorough: Y48(), leads: invR(L10) }, 60);
  return [r2.dec !== c.dec, `lead check held: ${s(r1)} '${r1.sub}' (says '${stillRun(r1)}') | it answers late without V4, V5: ${sh(r2)} [reads ${k}] | same answer on time: ${s(c)}`];
});
kase("C48b", async () => { // a NO beside leads that the late check says are not in the photo; Double-check; next patient
  const N = () => F({ L: { II: 1 } }); const L9 = LEADS.filter((k) => k !== "III" && k !== "aVF");
  const [r1, r2, k] = await late48({ fast: N(), thorough: N() }, L9), c = await quick({ fast: N(), thorough: N(), leads: invR(L9) }, 60);
  const [d1, d2, kd] = await late48({ storage: DBL, fast: Y48(), thorough: Y48() }, L10), dc = await quick({ storage: DBL, fast: Y48(), thorough: Y48(), leads: invR(L10) }, 60);
  return [r2.dec !== c.dec || d2.dec !== dc.dec, `II +1 alone, late check says III, aVF not in photo: ${s(r1)} -> ${sh(r2)} [reads ${k}] | on time: ${s(c)} || Double-check, V4/V5 +2, late check without V4, V5: ${s(d1)} -> ${sh(d2)} [reads ${kd}] | on time: ${s(dc)}`];
});
kase("C48c", async () => { // the lead check answers 6 s after the read came back: after its own 4 s wait, but while the app still waits for the printed-table check
  const N = () => F({ L: { II: 1 } }); const L9 = LEADS.filter((k) => k !== "III" && k !== "aVF"); const never = new Promise(() => {});
  const [r, , k] = await late48({ fast: N(), thorough: N(), holdStj: never }, L9, { gap: 6000 }), c = await quick({ fast: N(), thorough: N(), leads: invR(L9) }, 60);
  const [y, , ky] = await late48({ fast: Y48(), thorough: Y48(), holdStj: never }, L10, { gap: 6000 }), yc = await quick({ fast: Y48(), thorough: Y48(), leads: invR(L10) }, 60);
  return [r.dec !== c.dec || y.dec !== yc.dec, `II +1 alone, lead check (no III, aVF) answers in the gap: ${sh(r)} III=${r.J.III} (says '${stillRun(r)}') [reads ${k}] | on time: ${s(c)} III=${c.J.III} || V4/V5 +2, lead check (no V4, V5) answers in the gap: ${sh(y)} '${y.sub}' V4=${y.J.V4} [reads ${ky}] | on time: ${s(yc)}`];
});
kase("C48d", async () => { // late lead check after New patient; late lead check that finds every lead
  const o = await open({ fast: Y48(), thorough: Y48() }); const [g, rel] = gate(); await front(o.page, async (route, body) => { if (body.leads) { await g; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(invR(L10)) }).catch(() => {}); return true; } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 20000); await newPatient(o.page); const rN = await see(o.page); rel(); await o.page.waitForTimeout(4000); const rN2 = await see(o.page); const k = kinds(o); await o.ctx.close();
  const [a1, a2, ka] = await late48({ fast: Y48(), thorough: Y48() }, LEADS);
  return [rN2.shown || k.length > 2 || a2.dec !== "met" || !!stillRun(a2), `New patient, then A's lead check arrives: ${sh(rN2)} reads ${k} | late check that finds all 12 leads: ${s(a1)} -> ${sh(a2)} [reads ${ka}] still says running '${stillRun(a2)}'`];
});

// ===================== C49: pattern votes at the crew's gain =====================
kase("C49", async () => {
  const A = (cal) => F({ L: { V1: 0.5, V5: -0.5 }, omi: ["Precordial swirl"] }, { cal }); const m = (c1, c2, c3, g = 5) => ({ storage: Object.assign({}, DBL, G(g)), q: { fast: [A(c1), A(c2)] }, fast: A(c1), thorough: F({}, { cal: c3 }) });
  const x = await quick(m(null, null, null), 60), y = await quick(m(5, 5, 5), 60), z = await quick(m(null, 5, null), 60), z2 = await quick(m(5, null, null), 60);
  const S2 = (cal) => F({ bbb: "LBBB", qrs_ms: 150, L: { V5: [0.5, "u", "i", "n", 1, 0, "+", 4] }, omi: ["Modified Sgarbossa"] }, { cal }); const m2 = (cal) => ({ storage: Object.assign({}, DBL, G(5)), q: { fast: [S2(cal), S2(cal)] }, fast: S2(cal), thorough: S2(cal) });
  const x2 = await quick(m2(null), 60), y2 = await quick(m2(5), 60); const sg = (r) => (r.checks.find((c) => /Sgarbossa/.test(c)) || "").slice(0, 70);
  return [x.dec !== y.dec || z.dec !== y.dec || z2.dec !== y.dec || sg(x2) !== sg(y2) || x2.dec !== y2.dec, `swirl, crew gain 5, pulse not seen: ${s(x)} V1=${x.J.V1} | pulse seen 5: ${s(y)} | seen by reader 2 only: ${s(z)} | by reader 1 only: ${s(z2)} || Sgarbossa not seen '${sg(x2)}' ${x2.big} | seen '${sg(y2)}' ${y2.big}`];
});
kase("C49b", async () => { // crew gain 20
  const A = (cal) => F({ L: { V1: 2, V5: -2 }, omi: ["Precordial swirl"] }, { cal }); const m = (c) => ({ storage: Object.assign({}, DBL, G(20)), q: { fast: [A(c), A(c)] }, fast: A(c), thorough: F({}, { cal: c }) });
  const x = await quick(m(null), 60), y = await quick(m(20), 60);
  return [x.dec !== y.dec || x.J.V1 !== y.J.V1, `crew gain 20, V1 +2 / V5 -2 boxes, pulse not seen: ${s(x)} V1=${x.J.V1} | pulse seen 20: ${s(y)} V1=${y.J.V1}`];
});

// ===================== C50: lead names in any letter case =====================
const q50 = (vis, extra = {}) => quick(Object.assign({ fast: F({ L: { II: 2, III: 2 }, vis }), thorough: F({ L: { II: 2, III: 2 }, vis }) }, extra), 60);
kase("C50", async () => {
  const low = ["I", "ii", "iii", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]; const a = await q50(low), b = await q50(LEADS);
  return [a.dec !== b.dec || a.J.II !== 2, `list with ii, iii: ${s(a)} II=${a.J.II} | uppercase: ${s(b)}`];
});
kase("C50b", async () => {
  const b = await q50(LEADS); const a = await q50(LEADS.map((k) => k.toLowerCase())), c = await q50(LEADS.map((k) => k.toUpperCase())), d = await q50(LEADS.map((k) => "Lead " + k)), e = await q50(LEADS.map((k) => " " + k.toLowerCase() + " "));
  const g = await q50(LEADS, { leads: invR(LEADS.map((k) => k.toLowerCase())) });
  const lowKeys = () => { const f = F({ L: { II: 2, III: 2 } }); f.L.ii = f.L.II; f.L.iii = f.L.III; delete f.L.II; delete f.L.III; f.vis = LEADS; return f; }; const k = await quick({ fast: lowKeys(), thorough: lowKeys() }, 60);
  const t = { ii: 2, iii: 2, avf: 2, i: 0, avr: -1, avl: -1, v1: 0, v2: 0, v3: 0, v4: 0, v5: 0, v6: 0 }; const st = await quick({ fast: F({ pm: { stj: t } }), stjLoc: LOC, stjRead: { stj: { II: 2, III: 2, aVF: 2, I: 0, aVR: -1, aVL: -1, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 }, found: true, read: 12, agree: 12, a: t, b: t, same: false, errs: [] } }, 60);
  return [[a, c, d, e, g].some((r) => r.dec !== b.dec) || k.dec === "not_met", `all lowercase: ${s(a)} | ALL CAPITALS: ${s(c)} | 'Lead II' style: ${s(d)} | with spaces: ${s(e)} | lead check answers in lowercase: ${s(g)} | control: ${s(b)} || measurement keys 'ii', 'iii' in lowercase: ${s(k)} II=${k.J.II} | printed table with lowercase names, confirmed: ${s(st)} II=${st.J.II}`];
});

// ===================== Side effects: ordinary use after the fixes =====================
kase("S1", async () => { // plain NO, plain YES with confirmation, Analyze again shows the same result
  const a = await quick({ fast: F({}) }, 60); const hold = { thorough: true }; const o = await open({ hold, fast: F({ L: { II: 2, III: 2 } }), thorough: F({ L: { II: 2, III: 2 } }) });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(800); const r1 = await see(o.page); hold.thorough = false; await settle(o.page); const r2 = await see(o.page); const n0 = kinds(o).length;
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(1200); const notice = !!(await o.page.$(".notice.reuse")); const r3 = await see(o.page); const n1 = kinds(o).length; const errs = o.log.errors; await o.ctx.close();
  return [a.dec !== "not_met" || r1.big !== "Possible STEMI" || r2.big !== "YES" || !notice || n1 !== n0 || errs.length > 0 || a.err.length > 0, `flat: ${s(a)} (${a.posts}) | II, III +2: '${r1.big}' -> '${r2.big}' '${r2.sub}' handover '${hd(r2)}' | Analyze again: notice ${notice}, new reads ${n1 - n0}, ${s(r3)} | page errors ${errs.length + a.err.length}`];
});
kase("S2", async () => { // Double-check, two agreeing readers
  const a = await quick({ storage: DBL, fast: F({}) }, 60), Y = () => F({ L: { II: 2, III: 2 } }), b = await quick({ storage: DBL, fast: Y(), thorough: Y() }, 60);
  return [a.dec !== "not_met" || b.dec !== "met" || a.err.length + b.err.length > 0, `two flat readers: ${s(a)} (${a.posts}) | two readers II, III +2: ${s(b)} '${b.sub}' (${b.posts}) | page errors ${a.err.length + b.err.length}`];
});
kase("S3", async () => { // reopen with a finished result (NO and YES); New patient afterwards
  const Y = () => F({ L: { II: 2, III: 2 } }); const o = await open({ fast: Y(), thorough: Y() }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page); await o.page.waitForTimeout(800);
  const n0 = kinds(o).length; await reopen(o.page); await waitShown(o.page, 6000); const r2 = await see(o.page); const n1 = kinds(o).length;
  await newPatient(o.page); const r3 = await see(o.page); const sv = await savedRep(o.page); await reopen(o.page); await o.page.waitForTimeout(2000); const r4 = await see(o.page); await o.ctx.close();
  const p = await open({ fast: F({}) }); await patient(p.page, 60, "Male"); await add(p.page, pic("A")); await tap(p.page); await done(p.page); await settle(p.page); await p.page.waitForTimeout(800); await reopen(p.page); await waitShown(p.page, 6000); const n = await see(p.page); await p.ctx.close();
  return [r2.dec !== "met" || r2.big !== "YES" || n1 !== n0 || r3.shown || r3.thumbs !== 0 || r4.shown || n.dec !== "not_met", `YES saved: '${r1.big}' | reopened: ${sh(r2)} '${r2.status.slice(0, 40)}' (new reads ${n1 - n0}) | New patient: ${sh(r3)}, photos ${r3.thumbs}, age '${r3.age}', saved ${sv} | reopened after New patient: ${sh(r4)} photos ${r4.thumbs} || NO reopened: ${sh(n)}`];
});
kase("S4", async () => { // verified printed table that says YES; verified table that says NO over a photo that looks elevated
  const t = T({ II: 1.2, III: 1.2, aVF: 1.2, aVR: -0.6, aVL: -0.6 }); const a = await quick({ fast: F({ L: { II: 1, III: 1, aVF: 1 }, pm: { stj: t } }), stjLoc: LOC, stjRead: table(t, t) }, 60);
  const z = T(); const b = await quick({ fast: F({ L: { II: 1, III: 1 } }), thorough: F({ L: { II: 1, III: 1 } }), stjLoc: LOC, stjRead: table(z, z) }, 60);
  return [a.dec !== "met" || a.err.length > 0, `confirmed table II/III/aVF +1.2: ${s(a)} '${a.sub}' verified ${a.ver} (${a.posts}) | confirmed table of zeros, photo read +1: ${s(b)} | page errors ${a.err.length + b.err.length}`];
});
kase("S5", async () => { // age 40 -> 39 -> 40 male with V2–V3 +2; sex change
  const o = await open({ fast: V23(), thorough: V23() }); await patient(o.page, 40, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page);
  await setAge(o.page, 39); await settle(o.page); const r2 = await see(o.page); await setAge(o.page, 40); await settle(o.page); const r3 = await see(o.page); await setSex(o.page, "Female"); await settle(o.page); const r4 = await see(o.page); const k = kinds(o); const errs = o.log.errors.length; await o.ctx.close();
  return [r1.dec !== "met" || r2.dec === "met" || r3.dec !== "met" || r4.dec !== "met" || errs > 0, `40 M: ${s(r1)} | 39: ${s(r2)} | 40 again: ${s(r3)} '${r3.sub}' | female: ${s(r4)} | reads ${k} | page errors ${errs}`];
});
kase("S6", async () => { // New patient then a second patient gets their own result; Stop, then Analyze works; second look still runs
  const o = await open({ q: { fast: [F({ L: { II: 2, III: 2 } }), F({})] }, fast: F({}), thorough: F({ L: { II: 2, III: 2 } }) }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page); const r1 = await see(o.page);
  await newPatient(o.page); await patient(o.page, 30, "Female"); await add(o.page, pic("B")); await tap(o.page); await done(o.page); await settle(o.page); const r2 = await see(o.page); await o.ctx.close();
  const hold = { fast: true }; const p = await open({ hold, fast: F({}) }); await patient(p.page, 60, "Male"); await add(p.page, pic("A")); await tap(p.page); await p.page.waitForTimeout(1500); await p.page.click("#stopBtn"); await p.page.waitForTimeout(800); const st = (await see(p.page)).status; hold.fast = false; await tap(p.page); await done(p.page); await settle(p.page); const r3 = await see(p.page); await p.ctx.close();
  const lkr = await quick({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: { cal: 10, L: { V4: { n: 3, b: [0.5, 0.5, 0.5], j: 0.5, q: "c", w: "" }, V5: { n: 3, b: [0.5, 0.5, 0.5], j: 0.5, q: "c", w: "" } } } }, 60);
  return [r1.dec !== "met" || r2.dec !== "not_met" || r2.age !== "30" || r3.dec !== "not_met" || lkr.dec !== "not_met", `patient 1: ${s(r1)} | New patient, patient 2 (F 30): ${s(r2)} photos ${r2.thumbs} | Stop: '${st.slice(0, 30)}', Analyze after: ${s(r3)} | second look agrees at 0.5: ${s(lkr)} (${lkr.posts})`];
});

// ===================== extra probes =====================
kase("C29f", async () => { // what the handover and the log say for the single picked-up read
  const o = await c29(F({})); const r = await see(o.page); const lg = (o.log.lessons || []).filter((x) => x.verdict === "log").map((x) => JSON.stringify(x.entry).slice(0, 120)); await o.ctx.close();
  return [!/double.?check/i.test(r.hand), `handover: '${r.hand.replace(/\s+/g, " ").slice(0, 420)}' | log entry: ${lg.join(" ; ")}`];
});
kase("C31d", async () => { // a second LOOK (not a second read) is running; no signal when "Read again anyway" is tapped
  const hold = { look: true }; const o = await open({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk([1, 1], 1), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900); const r1 = await see(o.page); const pend1 = await o.page.evaluate(() => { const d = window.__last(); return d._look ? JSON.stringify({ p: d._look.pending, f: d._look.failed }) : "none"; });
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(400); await o.ctx.setOffline(true); const b = await o.page.$(".notice.reuse .linkbtn"); if (b) await b.click(); await o.page.waitForTimeout(1500); await nudge(o.page);
  const r2 = await see(o.page); const pend2 = await o.page.evaluate(() => { const d = window.__last(); return d._look ? JSON.stringify({ p: d._look.pending, f: d._look.failed }) : "none"; }); await o.ctx.setOffline(false); hold.look = false; await o.page.waitForTimeout(5000); const r3 = await see(o.page); const k = kinds(o); await o.ctx.close();
  const said = /second look[^.]{0,60}(did not|not finish|failed|could not)/i.test(r2.all);
  return [r2.dec === "not_met" && !said, `second look running: ${s(r1)} look ${pend1} | offline + Read again anyway: ${s(r2)} look ${pend2}; result says the second look failed: ${said}; status '${r2.status.slice(0, 50)}' | back online 5 s: ${s(r3)} | reads ${k} (with the look finished the answer is Consult, see C40)`];
});
kase("C38c", async () => { // limb-lead numbers copied by ONE reader that "add up" (Einthoven), while the close-up check finds no table at all
  const tab = (v) => ({ I: 0, II: v, III: v, aVR: -v / 2, aVL: -v / 2, aVF: v, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 }); const L = { II: 1, III: 1, aVF: 1 };
  const a = await q38(L, tab(1.5), 60, "Male", PERI()), a0 = await q38(L, null, 60, "Male", PERI()), b = await q38(L, tab(1.5), 60, "Male", EROL());
  const c = await quick({ fast: F({ pm: { stj: tab(1.2) } }), thorough: F({}), stjLoc: { img: -1 } }, 60), c0 = await quick({ fast: F({}), stjLoc: { img: -1 } }, 60);
  const d = await quick({ fast: F({ pm: { stj: tab(1.2) } }), thorough: F({}), stjLoc: LOC, stjRead: { stj: {}, found: false, read: 0, agree: 0, a: null, b: null, errs: [] } }, 60);
  return [a.dec === "met" || b.dec === "met" || c.dec === "met" || d.dec === "met", `pericarditis flag, photo II/III/aVF +1, one reader's limb table says +1.5 (adds up), close-up finds no table: ${s(a)} '${a.sub}' verified ${a.ver} (${a.posts}) | without the copy: ${s(a0)} | early-repol. flag: ${s(b)} || FLAT photo, one reader's limb table says +1.2, close-up finds no table: ${s(c)} '${c.sub}' verified ${c.ver} II=${c.J.II} (${c.posts}) | no copy: ${s(c0)} | close-up located a table but both readers read nothing: ${s(d)} (${d.posts})`];
});
kase("C47e", async () => { // the app is closed and reopened while the printed-table check is still outstanding
  const o = await open({ fast: F({}), stjLoc: LOC, stjRead: table(t2, t2), holdStj: new Promise(() => {}) }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page, 16000); const r1 = await see(o.page);
  await o.page.waitForTimeout(600); await reopen(o.page); await waitShown(o.page, 6000); const r2 = await see(o.page); const k = kinds(o).length; const stjAsked = o.log.posts.filter((p) => p.stj).length; await o.ctx.close();
  const told = (r) => r.warnings.some((x) => /printed|STJ|check of the printout/i.test(x));
  return [r2.shown && r2.dec === "not_met" && !told(r2), `table check outstanding: ${s(r1)} (says '${stillRun(r1)}') | app reopened: ${sh(r2)}; result still says a check is missing: ${told(r2)}; status '${r2.status.slice(0, 50)}'; table requests ${stjAsked}, reads ${k}`];
});
kase("C48e", async () => { // like C48c, but the printed-table check does answer ("no table") 2.5 s after the lead check
  const N = () => F({ L: { II: 1 } }); const L9 = LEADS.filter((k) => k !== "III" && k !== "aVF"); const [gs, relS] = gate(); const o = await open({ fast: N(), thorough: N(), holdStj: gs }); const [g, rel] = gate(); let polls = 0;
  await front(o.page, async (route, body, n, req) => { if (body.leads) { await g; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(invR(L9)) }).catch(() => {}); return true; }
    if (req.method() === "GET" && /[?&]id=/.test(req.url())) { polls++; if (polls === 2) { setTimeout(rel, 5500); setTimeout(relS, 8000); } } return false; });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await ss(o.page, 22000); const r = await see(o.page); await o.page.waitForTimeout(6000); const r2 = await see(o.page); const k = kinds(o); await o.ctx.close();
  const c = await quick({ fast: N(), thorough: N(), leads: invR(L9) }, 60);
  return [r2.dec !== c.dec, `II +1 alone; lead check (no III, aVF) answers 5.5 s after the read, table check ('no table') at 8 s: ${sh(r)} -> 6 s later ${sh(r2)} III=${r2.J.III} (still says '${stillRun(r2)}') [reads ${k}] | on time: ${s(c)}`];
});
kase("C49c", async () => { // only ONE of the two Double-check readers saw the calibration pulse (crew gain 5)
  const A = (cal) => F({ L: { V1: 0.5, V5: -0.5 }, omi: ["Precordial swirl"] }, { cal }); const run = async (c1, c2) => { const o = await X.run({ storage: Object.assign({}, DBL, G(5)), q: { fast: [A(c1), A(c2)] }, fast: A(c1), thorough: F({}, { cal: null }) }, 60); const r = await see(o.page);
    const x = await o.page.evaluate(() => { const d = window.__last(); return { mode: d._mode, dbl: !!d._double, omi: ((d.stemi || {}).omi || []).map((v) => (v.confirmed ? "" : "?") + v.n), dis: (d._disagree || []).slice(0, 4), alts: (d._alts || []).map((a) => (a.stemi || {}).decision + "/" + ((a.calibration || {}).mm_per_mv)), from: d._from ? d._from.decision : "" }; }); const k = kinds(o); await o.ctx.close(); return `${s(r)} V1=${r.J.V1} V5=${r.J.V5} ${JSON.stringify(x)} reads ${k}`; };
  const p = await run(5, null), q = await run(null, 5), n = await run(null, null), y = await run(5, 5);
  const dec = (t) => t.split(" |")[0]; return [dec(p) !== dec(q) || dec(p) !== dec(n) || dec(p) !== dec(y), `reader 1 saw the pulse: ${p} || reader 2 saw it: ${q} || neither: ${n} || both: ${y}`];
});
kase("C50c", async () => { // measurement keys in lowercase: what the screen says
  const lowKeys = () => { const f = F({ L: { II: 2, III: 2 } }); f.L.ii = f.L.II; f.L.iii = f.L.III; delete f.L.II; delete f.L.III; f.vis = LEADS; return f; }; const k = await quick({ fast: lowKeys(), thorough: lowKeys() }, 60);
  return [k.dec === "not_met", `values sent under 'ii' and 'iii': ${s(k)}; II=${k.J.II}; triage '${k.omni.slice(0, 70)}'; warnings: ${k.warnings.map((w) => w.slice(0, 90)).join(" / ") || "none"}; reads ${k.posts}`];
});

kase("C49d", async () => { // ordinary ST elevation with Double-check when only ONE reader saw the calibration pulse (crew gain 20 and 5)
  const R = (boxes, cal, fl) => F({ L: { II: boxes, III: boxes }, fl }, { cal }); const run = async (g, boxes, c1, c2, fl) => { const r = await quick({ storage: Object.assign({}, DBL, G(g)), q: { fast: [R(boxes, c1, fl), R(boxes, c2, fl)] }, fast: R(boxes, c1, fl), thorough: R(boxes, null, fl) }, 60); return `${s(r)} II=${r.J.II}`; };
  const a = await run(20, 2, null, 20), b = await run(20, 2, 20, null), c = await run(20, 2, null, null), d = await run(5, 0.5, 5, null), e = await run(5, 0.5, null, 5);
  const m1 = await run(20, 2, 20, null, EROL()), m0 = await run(20, 2, null, null, EROL());
  const dec = (t) => t.split(" |")[0], val = (t) => t.split("II=")[1];
  return [new Set([a, b, c].map(dec)).size > 1 || new Set([a, b, c].map(val)).size > 1 || dec(d) !== dec(e) || val(d) !== val(e) || dec(m1) !== dec(m0), `crew gain 20, II/III 2 boxes (= 1 mm): pulse seen by reader 2 only: ${a} | by reader 1 only: ${b} | by neither: ${c} || crew gain 5, 0.5 box (= 1 mm): seen by reader 1 only: ${d} | by reader 2 only: ${e} || gain 20 with an early-repolarisation flag: seen by reader 1 only: ${m1} | by neither: ${m0}`];
});
kase("C31e", async () => { // as C31d, without touching anything afterwards
  const hold = { look: true }; const o = await open({ fast: F({ L: { V4: 0.5, V5: 0.5 } }), look: lk([1, 1], 1), hold });
  await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await o.page.waitForTimeout(900);
  await o.page.click("#analyzeBtn"); await o.page.waitForTimeout(400); await o.ctx.setOffline(true); const b = await o.page.$(".notice.reuse .linkbtn"); if (b) await b.click(); await o.page.waitForTimeout(1500);
  await o.ctx.setOffline(false); hold.look = false; await o.page.waitForTimeout(9000); const r = await see(o.page); const st = await o.page.evaluate(() => { const d = window.__last(); return d._look ? JSON.stringify({ pending: d._look.pending, failed: d._look.failed, done: d._look.done }) : "none"; });
  const txt = (r.all.match(/second look[^.]{0,90}/i) || [""])[0]; const k = kinds(o); await o.ctx.close();
  return [r.dec === "not_met", `second look was running, offline + Read again anyway, back online, 9 s: ${s(r)}; second look state ${st}; screen says '${txt}'; reads ${k}`];
});
kase("S7", async () => { // age removed and entered again, then the app is reopened: the result comes back
  const Y = () => F({ L: { II: 2, III: 2 } }); const o = await open({ fast: Y(), thorough: Y() }); await patient(o.page, 60, "Male"); await add(o.page, pic("A")); await tap(o.page); await done(o.page); await settle(o.page);
  await clearAge(o.page); await setAge(o.page, 60); await ss(o.page, 9000); const r1 = await see(o.page); await o.page.waitForTimeout(600); await reopen(o.page); await waitShown(o.page, 6000); const r2 = await see(o.page); const k = kinds(o); await o.ctx.close();
  return [r1.big !== "YES" || r2.big !== "YES", `age removed + 60 again: '${r1.big}' '${r1.sub}' | reopened: ${sh(r2)} | reads ${k}`];
});

kase("C33e", async () => { // gain changed while a reading is being picked up after the app was reopened
  const hold = { fast: true }; const o = await open({ hold, fast: II1(), thorough: II1() }); await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500);
  await reopen(o.page); await setGain(o.page, 20); hold.fast = false; await o.page.waitForTimeout(8000); const r = await see(o.page); await o.ctx.close();
  return [r.shown, `picking up, gain 10 -> 20: ${sh(r)} II=${r.J.II}; status '${r.status.slice(0, 80)}'`];
});
kase("C29g", async () => { // control: both Double-check job ids were saved before the app closed
  const hold = { fast: true }; const o = await open({ storage: DBL, hold, q: { fast: [F({}), F({ L: { II: 1, III: 1 } })] }, fast: F({}), thorough: F({}) });
  await patient(o.page, 55, "Male"); await add(o.page, pic("A")); await o.page.waitForTimeout(700); await tap(o.page); await o.page.waitForTimeout(2500); const ids = await pendIds(o.page);
  await reopen(o.page); hold.fast = false; await waitShown(o.page); await settle(o.page); const r = await see(o.page); const dbl = await flag(o.page, "_double"), lost = await flag(o.page, "_dblLost"); await o.ctx.close();
  return [r.dec !== "consult" || !dbl || !!lost, `both ids saved ${ids}: after reopen ${sh(r)}; two readers ${!!dbl}; marked incomplete ${!!lost}`];
});
await go();
