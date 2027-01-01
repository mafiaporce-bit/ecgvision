// Lessons server test (lessons.mjs + the lessons part of read.js) with in-memory storage. Made-up codes only.
// 7.5: a lesson reaches the AI only after an admin approved it; removing always needs the admin code.
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const HERE = path.dirname(new URL(import.meta.url).pathname), SRC = path.resolve(process.argv[2] && process.argv[2] !== "." ? process.argv[2] : path.join(HERE, ".."));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eqg-les-"));
fs.cpSync(path.join(HERE, "stubs/blobs"), path.join(tmp, "node_modules/@netlify/blobs"), { recursive: true });
fs.copyFileSync(path.join(SRC, "netlify/functions/lessons.mjs"), path.join(tmp, "lessons.mjs"));
fs.copyFileSync(path.join(SRC, "netlify/edge-functions/read.js"), path.join(tmp, "read.mjs"));
process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm";
const { default: lessons } = await import(path.join(tmp, "lessons.mjs"));
let bad = 0, n = 0; const check = (name, ok, detail) => { n++; if (!ok) bad++; console.log((ok ? "  PASS  " : "  FAIL  ") + name + (detail !== undefined ? "  ->  " + String(detail).slice(0, 200) : "")); };
const call = async (method, body, { code = "team", admin, query = "" } = {}) => { const h = { "content-type": "application/json" }; if (code) h["x-access-code"] = code; if (admin) h["x-admin-code"] = admin;
  const r = await lessons(new Request("http://x/api/lessons" + query, { method, headers: h, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const lesson = (text) => ({ verdict: "corrected", lesson: { reviewed: true, text, final: "NO", leads: ["V2"], role: "ACP" }, reading: "x" });
const promptLessons = () => { const doc = JSON.parse(globalThis.__BLOBS.get("ecg-learning").get("doc")); return doc.lessons.filter((l) => !l.pending).map((l) => l.text); };

let r = await call("GET", null, { code: "wrong" }); check("wrong access code is refused", r.status === 401, r.status);
r = await call("GET", null, { code: " team " }); check("a stray space around the access code is tolerated (same as read.js)", r.status === 200, r.status);
r = await call("POST", lesson("MARKER-TEAM lesson from a phone with the team code only"));
check("a lesson saved with the team code alone is accepted as PENDING", r.status === 200 && r.j.pending === true, JSON.stringify(r.j));
let g = await call("GET"); const id1 = g.j.lessons[0].id;
check("the Learning page sees it marked pending", g.j.lessons.length === 1 && g.j.lessons[0].pending === true);
check("a pending lesson is NOT among the lessons sent to the AI", promptLessons().length === 0, promptLessons().join("|"));
r = await call("POST", { verdict: "approve", id: id1 }); check("approving without the admin code is refused", r.status === 403, r.status);
r = await call("POST", { verdict: "approve", id: id1 }, { admin: "nope" }); check("approving with a wrong admin code is refused", r.status === 403, r.status);
r = await call("POST", { verdict: "approve", id: id1 }, { admin: "adm" }); check("approving with the admin code works", r.status === 200, r.status);
check("after approval the lesson is sent to the AI", promptLessons().join("|").includes("MARKER-TEAM"), promptLessons().join("|"));
r = await call("POST", lesson("MARKER-ADMIN lesson saved by an admin"), { admin: "adm" });
check("a lesson saved with the admin code is active at once", r.status === 200 && r.j.pending === false && promptLessons().length === 2, JSON.stringify(r.j));
r = await call("DELETE", null, { query: "?id=" + id1 }); check("removing a lesson without the admin code is refused", r.status === 403, r.status);
delete process.env.ADMIN_CODE;
r = await call("DELETE", null, { query: "?id=" + id1 }); check("with no ADMIN_CODE set on the site, removing is still refused (was open before)", r.status === 403, r.status);
r = await call("POST", lesson("MARKER-NOADMIN lesson"), { admin: "" }); check("with no ADMIN_CODE set, a new lesson stays pending", r.j.pending === true && !promptLessons().join("|").includes("NOADMIN"));
process.env.ADMIN_CODE = "adm";
r = await call("DELETE", null, { query: "?id=" + id1, admin: "adm" }); check("removing with the admin code works", r.status === 200 && promptLessons().length === 1, promptLessons().join("|"));
for (let i = 0; i < 70; i++) await call("POST", lesson("FLOOD lesson number " + i));
check("70 more lessons sent with the team code cannot push the approved lesson out", promptLessons().join("|").includes("MARKER-ADMIN"), promptLessons().join("|"));
g = await call("GET"); check("  and at most 20 lessons wait for approval", g.j.lessons.filter((l) => l.pending).length === 20, g.j.lessons.filter((l) => l.pending).length);
// 7.9 (M02, H23): the review log
{ const two = await Promise.all(["AAA1", "BBB2"].map((rid) => call("POST", { verdict: "log", entry: { rid, decision: "not_met" } })));
  g = await call("GET"); const rids = g.j.log.map((e) => e.rid);
  check("two readings logged at the same moment are BOTH kept", two.every((x) => x.status === 200) && rids.includes("AAA1") && rids.includes("BBB2"), rids.join(","));
  const id = two[0].j.id;
  r = await call("POST", { verdict: "update", id, entry: { decision: "consult", criterion: "Second look found more ST elevation", conf: 60 } });
  g = await call("GET"); const e = g.j.log.find((x) => x.id === id);
  check("a later change of the decision updates the SAME log entry and keeps the first answer", r.status === 200 && e.decision === "consult" && e.first === "not_met" && g.j.log.filter((x) => x.rid === "AAA1").length === 1, JSON.stringify(e));
  r = await call("POST", { verdict: "reference", id, ref: "stemi" }); g = await call("GET");
  check("the confirmed answer is attached to that entry", r.status === 200 && g.j.log.find((x) => x.id === id).ref === "stemi");
  r = await call("POST", { verdict: "update", id: "nope", entry: { decision: "consult" } }); check("updating an unknown entry is refused", r.status === 404, r.status);
  // an entry from the OLD single list can still be found and updated
  const st = globalThis.__BLOBS.get("ecg-learning"); st.set("log", JSON.stringify({ entries: [{ id: "oldone", rid: "OLD1", decision: "not_met" }] }));
  r = await call("POST", { verdict: "reference", id: "oldone", ref: "not_stemi" }); g = await call("GET");
  check("readings logged by the old version are still listed and can be reviewed", r.status === 200 && (g.j.log.find((x) => x.id === "oldone") || {}).ref === "not_stemi"); }
// 7.9: packing old entries into archive files loses nothing, and a packed entry can still be found and updated
{ const st = globalThis.__BLOBS.get("ecg-learning"); let first = ""; const rnd = Math.random; Math.random = () => 0.03 + rnd() * 0.97; // no packing by chance during this block (the server packs when the number is under 0.03): only when the test asks
  for (let i = 0; i < 320; i++) { const x = await call("POST", { verdict: "log", entry: { rid: "P" + i, decision: "not_met" } }); if (i === 0) first = x.j.id; }
  const before = (await call("GET")).j.log.length;
  await Promise.all([call("POST", { verdict: "log", pack: true, entry: { rid: "PK1", decision: "met" } }), call("POST", { verdict: "log", pack: true, entry: { rid: "PK2", decision: "met" } })]);
  g = await call("GET"); const ids = g.j.log.map((e) => e.id), rids = g.j.log.map((e) => e.rid);
  const singles = [...st.keys()].filter((k) => k.startsWith("log/")).length, arcs = [...st.keys()].filter((k) => k.startsWith("logarc/")).length;
  check("old readings are packed into archive files: none lost, none doubled (two packers at once)", g.j.log.length === before + 2 && new Set(ids).size === ids.length && rids.includes("P0") && rids.includes("P319") && rids.includes("PK1") && arcs >= 1 && singles <= 160, `${before} -> ${g.j.log.length}, single files ${singles}, archives ${arcs}`);
  r = await call("POST", { verdict: "update", id: first, entry: { decision: "consult" } }); g = await call("GET");
  check("a packed reading can still be updated", r.status === 200 && g.j.log.find((e) => e.id === first).decision === "consult" && g.j.log.filter((e) => e.id === first).length === 1);
  check("the log is returned oldest first", g.j.log.every((e, i, a) => !i || String(a[i - 1].date) <= String(e.date))); Math.random = rnd; }
// read.js: the block added to the AI prompt uses approved lessons only
const src = fs.readFileSync(path.join(tmp, "read.mjs"), "utf8");
check("read.js filters out pending lessons before building the AI prompt", /\.filter\(\(l\) => l && !l\.pending\)/.test(src));
r = await call("POST", { verdict: "correct" }); check("a 'correct' review still counts", r.status === 200 && r.j.stats.correct === 1, JSON.stringify(r.j));
// ---------- 7.11: second independent check, server side (M16, H48, M23, M22) ----------
const LS = globalThis.__BLOBS.get("ecg-learning"); const rnd0 = Math.random; Math.random = () => 0.03 + rnd0() * 0.97; // no packing by chance in these blocks
const statsNow = async () => (await call("GET")).j.stats, sum = (s) => (s.correct || 0) + (s.corrected || 0);
const logOne = async (entry) => (await call("POST", { verdict: "log", entry })).j.id, entryOf = async (id) => (await call("GET")).j.log.find((e) => e.id === id);
// M16: one reading reviewed twice is ONE reviewed reading, counted by its last verdict
{ const s0 = await statsNow(), A = await logOne({ rid: "M16A", decision: "not_met" });
  r = await call("POST", { verdict: "correct", logId: A }); const s1 = r.j.stats;
  r = await call("POST", { ...lesson("M16 lesson: V1 T inversion was missed"), logId: A }, { admin: "adm" }); const s2 = r.j.stats;
  check("M16: a reading marked correct and then corrected counts ONCE, as corrected", sum(s1) === sum(s0) + 1 && s1.correct === s0.correct + 1 && sum(s2) === sum(s0) + 1 && s2.correct === s0.correct && s2.corrected === s0.corrected + 1 && r.j.counted === "moved", JSON.stringify([s0, s1, s2, r.j.counted]));
  check("M16: the log entry carries the last review", (await entryOf(A)).review === "corrected");
  r = await call("POST", { ...lesson("M16 lesson: the same review sent again"), logId: A }, { admin: "adm" });
  check("M16: the same verdict again for the same reading changes no counter", r.j.stats.correct === s2.correct && r.j.stats.corrected === s2.corrected && r.j.counted === "same", JSON.stringify(r.j.stats));
  r = await call("POST", { verdict: "correct", logId: A });
  check("M16: changing it back to correct moves the count back", r.j.stats.correct === s0.correct + 1 && r.j.stats.corrected === s0.corrected && (await entryOf(A)).review === "correct", JSON.stringify(r.j.stats));
  const s3 = r.j.stats, B = await logOne({ rid: "M16B", decision: "met" });
  r = await call("POST", { verdict: "correct", logId: B });
  check("M16 control: a review of ANOTHER reading is counted", r.j.stats.correct === s3.correct + 1 && r.j.counted === "new", JSON.stringify(r.j.stats));
  const s4 = r.j.stats; await call("POST", { verdict: "correct" }); r = await call("POST", { verdict: "correct" });
  check("M16 control: reviews WITHOUT a log id each count, as before", r.j.stats.correct === s4.correct + 2, JSON.stringify(r.j.stats));
  const s5 = r.j.stats; r = await call("POST", { verdict: "correct", logId: "notinthelog" });
  check("M16 control: a review for a reading that is not in the log counts as before", r.status === 200 && r.j.stats.correct === s5.correct + 1 && r.j.counted === "new", JSON.stringify(r.j)); }
// H48: a reading that could not be read keeps its own mark
{ const N = await logOne({ rid: "H48N", decision: "consult", kind: "no_reading" }), T = await logOne({ rid: "H48T", decision: "consult", kind: "retake" });
  const X = await logOne({ rid: "H48X", decision: "consult", kind: "banana" }), C = await logOne({ rid: "H48C", decision: "consult" });
  g = await call("GET"); const by = (id) => g.j.log.find((e) => e.id === id);
  check("H48: a 'No reading' is logged with kind no_reading (decision stays consult)", by(N).kind === "no_reading" && by(N).decision === "consult", JSON.stringify(by(N)));
  check("H48: a 'Retake ECG' is logged with kind retake", by(T).kind === "retake", JSON.stringify(by(T).kind));
  check("H48 control: an unknown kind is ignored, and a real Consult has no kind", !("kind" in by(X)) && !("kind" in by(C)) && by(C).decision === "consult", JSON.stringify([by(X).kind, by(C).kind]));
  r = await call("POST", { verdict: "update", id: C, entry: { decision: "consult", kind: "no_reading" } });
  check("H48: an update can set the kind", r.status === 200 && (await entryOf(C)).kind === "no_reading");
  r = await call("POST", { verdict: "update", id: N, entry: { decision: "not_met", criterion: "Second read could measure it" } }); const e = await entryOf(N);
  check("H48: when a later read CAN be measured the kind is removed (first answer kept)", r.status === 200 && !("kind" in e) && e.decision === "not_met" && e.first === "consult" && e.firstKind === "no_reading", JSON.stringify(e));
  r = await call("POST", { verdict: "update", id: T, entry: { decision: "consult", kind: "something" } });
  check("H48 control: an unknown kind in an update is ignored too", r.status === 200 && !("kind" in (await entryOf(T)))); }
// M23: the page is told which approved lessons really go to the AI (the newest 25)
{ g = await call("GET"); const ap0 = g.j.lessons.filter((l) => !l.pending);
  check("M23 control: with few approved lessons every one is marked sent, pending ones are not", g.j.sentMax === 25 && ap0.length >= 1 && ap0.length <= 25 && ap0.every((l) => l.sent === true) && g.j.lessons.filter((l) => l.pending).length === 20 && g.j.lessons.filter((l) => l.pending).every((l) => l.sent === false), ap0.length + " approved");
  const had = ap0.map((l) => l.text); const two = (i) => String(i).padStart(2, "0");
  for (let i = 1; i <= 26; i++) await call("POST", lesson("Review " + two(i) + " V1"), { admin: "adm" });
  g = await call("GET"); const sent = g.j.lessons.filter((l) => l.sent).map((l) => l.text), notSent = g.j.lessons.filter((l) => !l.pending && !l.sent).map((l) => l.text);
  check("M23: with more than 25 approved lessons exactly the newest 25 are marked sent", sent.length === 25 && Array.from({ length: 25 }, (_, i) => "Review " + two(i + 2) + " V1").every((t) => sent.includes(t)), sent.length + " sent");
  check("M23: the older approved lessons are marked NOT sent", notSent.includes("Review 01 V1") && had.every((t) => notSent.includes(t)) && notSent.length === had.length + 1, notSent.join(" | ").slice(0, 150));
  check("M23: a pending lesson is never marked sent", g.j.lessons.filter((l) => l.pending).every((l) => l.sent === false) && g.j.lessons.every((l) => typeof l.sent === "boolean"));
  // the same choice that read.js makes (its own line, run here on the stored lessons)
  const stored = JSON.parse(LS.get("doc")).lessons, num = (t) => Number((t.match(/const SENT_MAX = (\d+);/) || [])[1]);
  const lsrc = fs.readFileSync(path.join(tmp, "lessons.mjs"), "utf8");
  check("M23: lessons.mjs and read.js hold the same number, each in ONE place", num(src) === 25 && num(lsrc) === 25 && src.split("SENT_MAX = ").length === 2 && lsrc.split("SENT_MAX = ").length === 2 && /\.filter\(\(l\) => l && !l\.pending\)\.slice\(-SENT_MAX\)/.test(src) && !/slice\(-25\)/.test(src + lsrc), num(src) + " / " + num(lsrc));
  check("M23: the marks are the list read.js builds from the stored lessons", JSON.stringify(stored.filter((l) => l && !l.pending).slice(-num(src)).map((l) => l.text)) === JSON.stringify(sent));
  check("M23 control: the mark is not saved into the stored lessons", stored.every((l) => !("sent" in l))); }
// M22: the page learns what the list covers, and the confirmed answers are kept in running totals
{ const wipe = () => { for (const k of [...LS.keys()]) if (k === "log" || /^(log|logarc|tal)\//.test(k)) LS.delete(k); };
  const seed = (nArc, perArc, nSingle) => { wipe(); let i = 0; const t0 = Date.parse("2026-06-01T00:00:00Z");
    const mk = () => { const k = i++; return { id: "sd" + String(k).padStart(5, "0"), date: new Date(t0 + k * 60000).toISOString(), rid: "S" + k, decision: "not_met", ref: "", review: "" }; };
    for (let a = 0; a < nArc; a++) LS.set("logarc/" + (1000 + a).toString(36).padStart(9, "0") + "-a" + a, JSON.stringify({ entries: Array.from({ length: perArc }, mk) }));
    for (let x = 0; x < nSingle; x++) { const e = mk(); LS.set("log/" + (2000000 + x).toString(36).padStart(9, "0") + "-" + e.id, JSON.stringify(e)); } };
  const talKeys = () => [...LS.keys()].filter((k) => k.startsWith("tal/"));
  seed(0, 0, 3); g = await call("GET");
  check("M22 control: a short log is shown whole (shown = total) and the totals start at zero", JSON.stringify(g.j.logInfo) === JSON.stringify({ shown: 3, total: 3, max: 2000 }) && JSON.stringify(g.j.tally) === JSON.stringify(Object.fromEntries(["stemi", "omi", "not_stemi"].map((k) => [k, { met: 0, consult: 0, not_met: 0, no_reading: 0, retake: 0 }]))), JSON.stringify([g.j.logInfo, g.j.tally]));
  seed(10, 185, 150); // 2,000 readings, all "NO"
  r = await call("POST", { verdict: "reference", id: "sd00000", ref: "stemi" }); g = await call("GET");
  check("M22: with 2,000 readings the oldest one, a confirmed miss, is listed and counted", r.status === 200 && g.j.log.length === 2000 && g.j.log[0].id === "sd00000" && g.j.log[0].ref === "stemi" && g.j.tally.stemi.not_met === 1 && g.j.logInfo.shown === 2000 && g.j.logInfo.total === 2000, JSON.stringify([g.j.logInfo, g.j.tally.stemi]));
  const newest = await logOne({ rid: "M22NEW", decision: "not_met" }); g = await call("GET");
  check("M22: reading 2,001 pushes it off the list, and the answer says so (shown 2,000 of 2,001)", g.j.log.length === 2000 && !g.j.log.some((e) => e.id === "sd00000") && g.j.log.some((e) => e.id === newest) && JSON.stringify(g.j.logInfo) === JSON.stringify({ shown: 2000, total: 2001, max: 2000 }), JSON.stringify(g.j.logInfo));
  check("M22: the confirmed miss is STILL in the running totals (the list alone would say none)", g.j.tally.stemi.not_met === 1 && g.j.log.filter((e) => e.ref).length === 0, JSON.stringify(g.j.tally.stemi));
  LS.delete([...LS.keys()].filter((k) => k.startsWith("logarc/")).sort()[0]); g = await call("GET"); // the oldest archive is gone, as after packing
  check("M22: it stays in the totals after its reading has left storage", g.j.tally.stemi.not_met === 1 && g.j.logInfo.total === 2001 - 185 && g.j.logInfo.shown === 2001 - 185, JSON.stringify([g.j.logInfo, g.j.tally.stemi]));
  // moving a count
  await call("POST", { verdict: "reference", id: "sd01900", ref: "stemi" }); let t1 = (await call("GET")).j.tally;
  await call("POST", { verdict: "reference", id: "sd01900", ref: "not_stemi" }); let t2 = (await call("GET")).j.tally;
  check("M22: changing a confirmed answer MOVES the count (not counted twice)", t1.stemi.not_met === 2 && t1.not_stemi.not_met === 0 && t2.stemi.not_met === 1 && t2.not_stemi.not_met === 1 && talKeys().filter((k) => k.startsWith("tal/sd01900~")).length === 1, JSON.stringify([t1, t2]));
  await call("POST", { verdict: "reference", id: "sd01900", ref: "not_stemi" }); t1 = (await call("GET")).j.tally;
  check("M22 control: saving the same confirmed answer again changes nothing", JSON.stringify(t1) === JSON.stringify(t2));
  await call("POST", { verdict: "update", id: "sd01900", entry: { decision: "met" } }); t1 = (await call("GET")).j.tally;
  check("M22: a changed decision of a confirmed reading moves the count too", t1.not_stemi.not_met === 0 && t1.not_stemi.met === 1 && t1.stemi.not_met === 1, JSON.stringify(t1));
  await call("POST", { verdict: "update", id: "sd01901", entry: { decision: "consult" } }); t2 = (await call("GET")).j.tally;
  check("M22 control: a changed decision of a reading with NO confirmed answer is not in the totals", JSON.stringify(t1) === JSON.stringify(t2) && talKeys().length === 2, talKeys().join(" "));
  const nr = await logOne({ rid: "M22NR", decision: "consult", kind: "no_reading" }); await call("POST", { verdict: "reference", id: nr, ref: "stemi" }); t2 = (await call("GET")).j.tally;
  check("M22 + H48: a confirmed 'No reading' is counted as no_reading, not as Consult", t2.stemi.no_reading === 1 && t2.stemi.consult === 0, JSON.stringify(t2.stemi));
  r = await call("POST", { verdict: "reference", id: "sd01902", ref: "maybe" });
  check("M22 control: an unknown confirmed answer is refused and not counted", r.status === 400 && JSON.stringify((await call("GET")).j.tally) === JSON.stringify(t2));
  // a confirmed answer saved by the OLD version (no stored key yet), in an archive that the real packing drops
  seed(11, 100, 300); { const k = [...LS.keys()].filter((x) => x.startsWith("logarc/")).sort()[0], a = JSON.parse(LS.get(k)); a.entries[0].ref = "omi"; LS.set(k, JSON.stringify(a)); }
  r = await call("POST", { verdict: "log", pack: true, entry: { rid: "M22PK", decision: "met" } }); g = await call("GET");
  check("M22: packing that drops an old archive keeps its confirmed answer in the totals", r.status === 200 && [...LS.keys()].filter((k) => k.startsWith("logarc/")).length === 10 && !g.j.log.some((e) => e.id === "sd00000") && g.j.tally.omi.not_met === 1 && g.j.logInfo.total === g.j.log.length, JSON.stringify([g.j.logInfo, g.j.tally.omi]));
  seed(1, 5, 2); { const k = [...LS.keys()].find((x) => x.startsWith("logarc/")), a = JSON.parse(LS.get(k)); a.entries[1].ref = "not_stemi"; LS.set(k, JSON.stringify(a)); }
  g = await call("GET"); const first = g.j.tally.not_stemi.not_met, keyMade = LS.has("tal/sd00001~not_stemi~not_met");
  for (const k of [...LS.keys()]) if (/^(log|logarc)\//.test(k)) LS.delete(k); g = await call("GET"); // every reading gone, the totals' keys stay
  check("M22: a confirmed answer saved by the old version is counted, and kept once its reading is gone", first === 1 && keyMade && g.j.log.length === 0 && g.j.logInfo.total === 0 && g.j.tally.not_stemi.not_met === 1, first + ", key made " + keyMade + ", then " + g.j.tally.not_stemi.not_met);
  wipe(); }
Math.random = rnd0;
console.log("\nlessons: " + (n - bad) + " of " + n + " checks passed"); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
