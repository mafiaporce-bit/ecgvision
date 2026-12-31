import { start, report, lead, LEADS, PHOTO } from "./h.mjs";
import fs from "node:fs";
export { report, lead, LEADS, PHOTO };
export const APP = process.env.APP || "/home/claude/ecgvision";
export const ONLY = (process.argv[2] || "").split(",").filter(Boolean);
export const h = await start(APP);
const buf = fs.readFileSync(PHOTO);
// different synthetic files: same picture with different trailing bytes
export const pic = (tag, name) => ({ name: name || "ecg-" + tag + ".jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buf, Buffer.from("synthetic-" + tag)]) });
export const F = (o = {}, x = {}) => { const f = report(o); for (const k of Object.keys(x)) f[k] = x[k]; return f; };
export const nul = (keep = {}) => Object.fromEntries(LEADS.map((k) => [k, k in keep ? keep[k] : null]));
export const LOC = { img: 0, box: [0.1, 0.1, 0.9, 0.9], rot: 0 };
export const T = (o = {}) => Object.assign(Object.fromEntries(LEADS.map((k) => [k, 0])), o);
export const table = (a, b) => { const stj = {}; let ag = 0; LEADS.forEach((k) => { if (Math.abs(a[k] - b[k]) <= 0.015) { stj[k] = a[k]; ag++; } }); return { stj, found: true, read: 12, agree: ag, a, b, same: false, errs: [] }; };
export const lookR = (m, cal = 10) => ({ cal, L: Object.fromEntries(Object.entries(m).map(([k, b]) => [k, { n: b.length, b, j: b[b.length >> 1], q: "c", w: "" }])) });
export const see = (page) => page.evaluate(() => { const d = window.__last && window.__last(), st = (d && d.stemi) || {}; const q = (s) => (document.querySelector(s) || {}).textContent || ""; const J = {}; if (typeof st.J === "function") ["I","II","III","aVR","aVL","aVF","V1","V2","V3","V4","V5","V6"].forEach((k) => { J[k] = st.J(k); });
  return { dec: st.decision, big: q("#report .stemi .a"), sub: q("#report .stemi .dz-sub"), crit: st.criterion || "", J, box: q("#report .stemi"), omni: q("#report .omni"), all: q("#report"), status: q("#status"), checks: (st.checks || []).map((c) => (c.ok === true ? "[Y] " : c.ok === false ? "[N] " : "[?] ") + c.t), hand: d && window.__handover ? window.__handover() : "", hidden: document.getElementById("report").hidden, age: document.getElementById("age").value, sex: document.getElementById("sex").value, rid: d && d._rid, thumbs: document.querySelectorAll("#thumbs .thumb").length, conf2: !!(d && d._confirmedYes), ver: ((d && d._stjVerified) || []).length }; });
export const patient = (page, age, sex) => page.evaluate(([a, s]) => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = a; S.value = s; A.dispatchEvent(new Event("change", { bubbles: true })); S.dispatchEvent(new Event("change", { bubbles: true })); try { syncPick(); } catch (e) {} try { gate(); } catch (e) {} }, [String(age), sex]);
export const add = (page, files) => page.setInputFiles("#fileInput", files);
export const ready = (page) => page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
export const tap = async (page) => { await ready(page); await page.click("#analyzeBtn"); };
export const done = (page) => page.waitForFunction(() => { const d = window.__last && window.__last(); return d && d.stemi && document.getElementById("stopBtn").hidden; }, null, { timeout: 40000 });
export const settle = (page, ms = 12000) => h.settle(page, ms);
export const setSex = async (page, s) => { await page.click("#sexBtn"); await page.waitForTimeout(150); await page.click(`#sexSheet [data-sex="${s}"]`); await page.waitForTimeout(450); };
export const setAge = async (page, a) => { await page.click("#ageBtn"); await page.waitForSelector("#ageSheet:not([hidden])"); await page.click('#keypad button:text-is("Clear")'); for (const c of String(a)) await page.click(`#keypad button:text-is("${c}")`); await page.click("#ageDone"); await page.waitForTimeout(450); };
export const nudge = async (page) => { await page.click("#sexBtn"); await page.waitForTimeout(200); await page.keyboard.press("Escape"); await page.waitForTimeout(400); };
export const reload = async (page) => { await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => typeof window.__last === "function"); await page.waitForTimeout(1500); };
export async function run(sc, age = 60, sex = "Male", files = PHOTO, before) {
  const o = await h.open(Object.assign({ viewport: { width: 390, height: 844 } }, sc)); // copy: keep live refs for hold / q
  if (before) await before(o.page); await patient(o.page, age, sex); await add(o.page, files); await tap(o.page); await done(o.page); await settle(o.page); return o;
}
export const quick = async (sc, age, sex, files, before) => { const o = await run(sc, age, sex, files, before); const r = await see(o.page); r.posts = o.log.posts.map((p) => p.kind).filter(Boolean); r.err = o.log.errors; await o.ctx.close(); return r; };
export const s = (r) => `${r.big || "-"} | ${r.crit}`.slice(0, 90);
const list = []; export const kase = (id, fn) => list.push([id, fn]);
export async function go() { let i = 0; const out = {}; const work = async () => { while (i < list.length) { const [id, fn] = list[i++]; if (ONLY.length && !ONLY.includes(id)) continue; try { const [bug, note] = await fn(); out[id] = `${bug ? "BUG " : "ok  "} ${id}  ${note}`; } catch (e) { out[id] = `ERR  ${id}  ${String(e.message || e).split("\n")[0].slice(0, 260)}`; } } }; await Promise.all([work(), work(), work(), work()]); list.forEach(([id]) => out[id] && console.log(out[id])); await h.close(); }
