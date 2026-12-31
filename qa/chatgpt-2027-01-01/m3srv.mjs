// Runs the v7.9 server files in Node with stand-in storage (made-up data only). Its own process, so the clock can be faked.
// node m3srv.mjs <app dir> m22|m29   -> prints one JSON line
import fs from "node:fs"; import path from "node:path";
const SRC = path.resolve(process.argv[2]), MODE = process.argv[3];
const tmp = path.join("/home/claude/atc/R2/tmp", "srv-" + MODE + "-" + process.pid); fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync("/home/claude/ecgvision/tests/stubs/blobs", path.join(tmp, "node_modules/@netlify/blobs"), { recursive: true });
fs.copyFileSync(path.join(SRC, "netlify/functions/lessons.mjs"), path.join(tmp, "lessons.mjs"));
fs.copyFileSync(path.join(SRC, "netlify/edge-functions/read.js"), path.join(tmp, "read.mjs"));
process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm";
const out = (o) => { console.log(JSON.stringify(o)); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0); };

if (MODE === "m22") {
  // a clock that moves one minute per logged reading, so "oldest" is really the oldest
  const RealDate = Date; let now = RealDate.UTC(2026, 0, 1);
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  const { default: lessons } = await import(path.join(tmp, "lessons.mjs"));
  const call = async (method, body) => { const r = await lessons(new Request("http://x/api/lessons", { method, headers: { "content-type": "application/json", "x-access-code": "team" }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  const logOne = async () => { now += 60000; return (await call("POST", { verdict: "log", entry: { rid: "R", decision: "not_met", criterion: "No activation criterion met", conf: 90, secs: 20 } })).j.id; };
  const first = await logOne(); const ref = await call("POST", { verdict: "reference", id: first, ref: "stemi" });
  for (let i = 0; i < 1999; i++) await logOne();
  const sum = (g) => ({ n: g.j.log.length, withRef: g.j.log.filter((x) => x.ref).length, missed: g.j.log.filter((x) => x.ref === "stemi" && x.decision === "not_met").length, firstStillThere: g.j.log.some((x) => x.id === first) });
  const g1 = await call("GET"); fs.writeFileSync(path.join("/home/claude/atc/R2/tmp", "m22-a.json"), JSON.stringify(g1.j));
  await logOne(); const g2 = await call("GET"); fs.writeFileSync(path.join("/home/claude/atc/R2/tmp", "m22-b.json"), JSON.stringify(g2.j));
  const m = globalThis.__BLOBS.get("ecg-learning"); const keys = [...m.keys()]; let stored = 0, storedRef = 0;
  for (const k of keys) { if (k.startsWith("log/")) { stored++; if (JSON.parse(m.get(k)).ref) storedRef++; } else if (k.startsWith("logarc/")) { const a = JSON.parse(m.get(k)); stored += a.entries.length; storedRef += a.entries.filter((e) => e.ref).length; } }
  out({ refStatus: ref.status, at2000: sum(g1), at2001: sum(g2), storedEntries: stored, storedWithRef: storedRef, singles: keys.filter((k) => k.startsWith("log/")).length, archives: keys.filter((k) => k.startsWith("logarc/")).length });
}
if (MODE === "m29") {
  const ENV = { APP_ACCESS_CODE: "team", ANTHROPIC_API_KEY: "sk-test-made-up" }; globalThis.Netlify = { env: { get: (k) => ENV[k] } };
  const bg = []; globalThis.fetch = async (u, init) => { bg.push({ url: String(u), body: init && init.body }); return new Response("", { status: 202 }); };
  const { default: read } = await import(path.join(tmp, "read.mjs"));
  const body = JSON.stringify({ prompt: "SYNTHETIC prompt #DYNAMIC male 60", img: "abc123-xxxxxxxx0", effort: "fast" });
  const post = async () => { const r = await read(new Request("https://app.test/api/read", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team" }, body }), {}); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  const a = await post(), b = await post(); // the phone's retry: the very same request again
  const m = globalThis.__BLOBS.get("ecg-jobs"); const queued = m ? [...m.keys()].filter((k) => k.startsWith("in/")) : [];
  out({ a, b, sameId: a.j.id === b.j.id, queued: queued.length, started: bg.length });
}
