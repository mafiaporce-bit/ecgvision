// R3: runs the server files of an app folder in Node with stand-in storage (made-up data only). Own process, so the clock can be faked.
// node srv.mjs <app dir> m22|m29   -> prints one JSON line
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const SRC = path.resolve(process.argv[2]), MODE = process.argv[3], TMP = process.env.RECHECK3_TMP || path.join(os.tmpdir(), "recheck3-srv"); fs.mkdirSync(TMP, { recursive: true });
const tmp = path.join(TMP, "srv-" + MODE + "-" + process.pid); fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(new URL("../stubs/blobs", import.meta.url).pathname, path.join(tmp, "node_modules/@netlify/blobs"), { recursive: true });
fs.copyFileSync(path.join(SRC, "netlify/functions/lessons.mjs"), path.join(tmp, "lessons.mjs"));
fs.copyFileSync(path.join(SRC, "netlify/edge-functions/read.js"), path.join(tmp, "read.mjs"));
process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm";
const out = (o) => { console.log(JSON.stringify(o)); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0); };

if (MODE === "m22") {
  const RealDate = Date; let now = RealDate.UTC(2026, 0, 1);
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  const { default: lessons } = await import(path.join(tmp, "lessons.mjs"));
  const call = async (method, body) => { const r = await lessons(new Request("http://x/api/lessons", { method, headers: { "content-type": "application/json", "x-access-code": "team" }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  const logOne = async (dec = "not_met", kind = "") => { now += 60000; return (await call("POST", { verdict: "log", entry: { rid: "R", decision: dec, kind, criterion: "x", conf: 90, secs: 20 } })).j.id; };
  const sum = (g) => ({ n: g.j.log.length, info: g.j.logInfo || null, tally: g.j.tally || null, withRef: g.j.log.filter((x) => x.ref).length });
  // the report: the oldest of 2,000 is a confirmed miss (NO, confirmed STEMI)
  const first = await logOne(); const ref = await call("POST", { verdict: "reference", id: first, ref: "stemi" });
  // variants seeded early too: a false activation (YES, confirmed not STEMI); a reading whose confirmed answer is CHANGED; one whose decision is UPDATED after confirming; a No reading confirmed as STEMI
  const fa = await logOne("met"); await call("POST", { verdict: "reference", id: fa, ref: "not_stemi" });
  const ch = await logOne(); await call("POST", { verdict: "reference", id: ch, ref: "stemi" }); await call("POST", { verdict: "reference", id: ch, ref: "not_stemi" });
  const up = await logOne("met"); await call("POST", { verdict: "reference", id: up, ref: "not_stemi" }); const upd = await call("POST", { verdict: "update", id: up, entry: { decision: "consult", criterion: "x", conf: 60 } });
  const nr = await logOne("consult", "no_reading"); await call("POST", { verdict: "reference", id: nr, ref: "stemi" });
  for (let i = 0; i < 1995; i++) await logOne();
  const g1 = await call("GET"); fs.writeFileSync(path.join(TMP, "m22-a.json"), JSON.stringify(g1.j));
  for (let i = 0; i < 700; i++) await logOne(); const g2 = await call("GET"); fs.writeFileSync(path.join(TMP, "m22-b.json"), JSON.stringify(g2.j));
  // after the confirmed readings rolled off the list: change a confirmed answer of one of them, and confirm it once more
  const late = await call("POST", { verdict: "reference", id: first, ref: "not_stemi" }); const g3 = await call("GET");
  const lateUp = await call("POST", { verdict: "update", id: fa, entry: { decision: "not_met", criterion: "x", conf: 60 } }); const g4 = await call("GET");
  out({ refStatus: ref.status, updStatus: upd.status, at2000: sum(g1), at2700: sum(g2), firstStillListed: g2.j.log.some((x) => x.id === first), lateRef: late.status, afterLateRef: sum(g3).tally, lateUpdate: lateUp.status, afterLateUpdate: sum(g4).tally });
}
if (MODE === "m29") {
  const ENV = { APP_ACCESS_CODE: "team", ANTHROPIC_API_KEY: "sk-test-made-up" }; globalThis.Netlify = { env: { get: (k) => ENV[k] } };
  const bg = []; globalThis.fetch = async (u, init) => { bg.push({ url: String(u) }); return new Response("", { status: 202 }); };
  const { default: read } = await import(path.join(tmp, "read.mjs")); const blobs = await import(path.join(tmp, "node_modules/@netlify/blobs/index.js")); const st = blobs.getStore("ecg-jobs");
  await st.set("img/abc123-xxxxxxxx0", JSON.stringify([{ media_type: "image/jpeg", data: "AAAA" }])); await st.set("img/abc123-yyyyyyyy1", JSON.stringify([{ media_type: "image/jpeg", data: "BBBB" }]));
  const post = async (o) => { const r = await read(new Request("https://app.test/api/read", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team" }, body: JSON.stringify(Object.assign({ prompt: "SYNTHETIC prompt #DYNAMIC male 60", img: "abc123-xxxxxxxx0", effort: "fast" }, o)) }), {}); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  const del = async (q) => (await read(new Request("https://app.test/api/read?" + q, { method: "DELETE", headers: { "x-access-code": "team" } }), {})).status;
  const get = async (id) => (await (await read(new Request("https://app.test/api/read?id=" + id, { method: "GET", headers: { "x-access-code": "team" } }), {})).json().catch(() => ({})));
  const queued = async () => (await st.list({ prefix: "in/" })).blobs.length;
  const R = {}; const rq = (n) => "r" + "abcdefgh0123456789".slice(0, 14) + n;
  { const a = await post({ rq: rq(1) }), b = await post({ rq: rq(1) }); R.same = { ids: [a.j.id, b.j.id], dup: b.j.dup === true, queued: await queued(), started: bg.length }; }
  { const q0 = await queued(); const a = await post({}), b = await post({}); R.noRq = { same: a.j.id === b.j.id, added: (await queued()) - q0 }; }
  { const a = await post({ rq: rq(2) }), b = await post({ rq: rq(2), prompt: "SYNTHETIC prompt #DYNAMIC female 35" }), c = await post({ rq: rq(2), img: "abc123-yyyyyyyy1" }), d = await post({ rq: rq(2), effort: "" }); R.otherRequest = { samePrompt: a.j.id === b.j.id, samePhoto: a.j.id === c.j.id || b.j.id === c.j.id, sameEffort: d.j.id === a.j.id || d.j.id === b.j.id || d.j.id === c.j.id }; }
  { const a = await post({ rq: rq(3) }); const cs = await del("id=" + a.j.id + "&cancel=1"); const b = await post({ rq: rq(3) }); R.afterStop = { cancelStatus: cs, same: a.j.id === b.j.id }; }
  { const a = await post({ rq: rq(4) }); await st.delete("in/" + a.j.id); await st.set("done/" + a.j.id, JSON.stringify({ status: "done", text: "{}" })); const b = await post({ rq: rq(4) }); const ds = await del("id=" + a.j.id); const c = await post({ rq: rq(4) }); const g = await get(c.j.id); R.afterDone = { same: a.j.id === b.j.id, deleteStatus: ds, afterDeleteSame: a.j.id === c.j.id, pollOfThatId: g.status || g.error || JSON.stringify(g).slice(0, 60) }; }
  { const a = await post({ rq: rq(5) }); await st.delete("in/" + a.j.id); await st.set("done/" + a.j.id, JSON.stringify({ status: "error", error: "upstream" })); const b = await post({ rq: rq(5) }); R.afterError = { same: a.j.id === b.j.id }; }
  { const a = await post({ rq: "short" }), b = await post({ rq: "short" }), c = await post({ rq: "has space and $igns!!!" }), d = await post({ rq: "has space and $igns!!!" }); R.badRq = { shortSame: a.j.id === b.j.id, oddSame: c.j.id === d.j.id }; }
  { globalThis.__BLOB_SLOW = 15; const q0 = await queued(); const [a, b, c] = await Promise.all([post({ rq: rq(6) }), post({ rq: rq(6) }), post({ rq: rq(6) })]); R.atOnceNewLib = { ids: new Set([a.j.id, b.j.id, c.j.id]).size, added: (await queued()) - q0 };
    globalThis.__OLD_BLOB_LIB = true; const q1 = await queued(); const [d, e, f] = await Promise.all([post({ rq: rq(7) }), post({ rq: rq(7) }), post({ rq: rq(7) })]); R.atOnceOldLib = { ids: new Set([d.j.id, e.j.id, f.j.id]).size, added: (await queued()) - q1 };
    const q2 = await queued(); const g = await post({ rq: rq(8) }), hh = await post({ rq: rq(8) }); R.oneAfterOtherOldLib = { same: g.j.id === hh.j.id, added: (await queued()) - q2 }; globalThis.__BLOB_SLOW = 0; globalThis.__OLD_BLOB_LIB = false; }
  { const ks = (await st.list({ prefix: "rq/" })).blobs.map((b) => b.key); R.rqKeys = ks.length; R.rqKeyExample = ks[0]; }
  let pkg = ""; try { pkg = JSON.parse(fs.readFileSync(path.join(SRC, "package.json"), "utf8")).dependencies["@netlify/blobs"]; } catch (e) {}
  R.blobsVersionInPackageJson = pkg; out(R);
}
