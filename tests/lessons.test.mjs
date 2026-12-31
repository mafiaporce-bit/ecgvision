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
console.log("\nlessons: " + (n - bad) + " of " + n + " checks passed"); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
