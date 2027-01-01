// Server test: runs read.js (edge function) and read-background.mjs against a stand-in for the Anthropic API
// that behaves the way Anthropic's documentation says the current models behave:
//   - temperature / top_p / top_k -> 400 invalid_request_error
//   - thinking is on by default and counts toward max_tokens (a tiny max_tokens can end with no text)
//   - an unknown model -> 404, a bad key -> 401, a refusal -> 200 with stop_reason "refusal"
// Usage: node tests/server.test.mjs [app dir] [label]     (label starting with NEW runs every check; default)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.resolve(process.argv[2] && process.argv[2] !== "." ? process.argv[2] : path.join(HERE, ".."));
const LABEL = process.argv[3] || "NEW";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eqg-srv-"));
// the server files import "@netlify/blobs": give them the in-memory stand-in
fs.cpSync(path.join(HERE, "stubs/blobs"), path.join(tmp, "node_modules/@netlify/blobs"), { recursive: true });
fs.copyFileSync(path.join(SRC, "netlify/edge-functions/read.js"), path.join(tmp, "read.mjs"));
fs.copyFileSync(path.join(SRC, "netlify/functions/read-background.mjs"), path.join(tmp, "bg.mjs"));
fs.copyFileSync(path.join(SRC, "netlify/functions/lessons.mjs"), path.join(tmp, "lessons.mjs")); // 7.11: for the check that read.js and lessons.mjs agree

const ENV = { APP_ACCESS_CODE: "team", ANTHROPIC_API_KEY: "sk-test-good", ADMIN_CODE: "adm" };
globalThis.Netlify = { env: { get: (k) => ENV[k] } };
const setEnv = (o) => { for (const k of Object.keys(ENV)) if (!["APP_ACCESS_CODE", "ADMIN_CODE"].includes(k)) delete ENV[k]; Object.assign(ENV, { ANTHROPIC_API_KEY: "sk-test-good" }, o); for (const k of ["APP_ACCESS_CODE", "ANTHROPIC_API_KEY", "CLAUDE_MODEL", "CLAUDE_EFFORT", "CLAUDE_FAST_EFFORT", "CLAUDE_FAST_MODEL", "CLAUDE_ORIENT_MODEL"]) { if (ENV[k] === undefined) delete process.env[k]; else process.env[k] = ENV[k]; } };
setEnv({});

// ---------- stand-in for the Anthropic API ----------
const API = { calls: [], models: new Set(["claude-sonnet-5", "claude-haiku-5-5", "claude-opus-5-5", "claude-fable-5-2", "claude-sonnet-5-5"]), noXhigh: new Set(["claude-sonnet-5"]), refuse: new Set(), think: { low: 120, medium: 900, high: 3000, xhigh: 9000, max: 20000 }, helperThink: null };
const REPORT = JSON.stringify({ ok: 1, same: 1, vis: ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"], qa: [1, ""], rot: 0, cal: 10, speed: 25, dx: "sinus rhythm", conf: "h", rc: "sinus", rate: 72, qrs_ms: 90, bbb: "none", lvh: 0, fl: [null, 0, 0, 0, 0, 0, 0, 0, 0], L: {}, pm: {}, omi: [], al: ["none", ""] });
function answerFor(body) {
  const txt = body.messages[0].content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  if (/Reply with the single word OK/.test(txt)) return "OK";
  if (/List every lead whose printed LABEL/.test(txt)) return '["I","II","III","aVR","aVL","aVF","V1","V2","V3","V4","V5","V6"]';
  if (/reply with ONLY this JSON: \{"img":N/.test(txt)) return '{"img":1,"box":[0.9,0.3,0.99,0.95],"rot":0}';
  if (/close-up of part of a 12-lead ECG printout showing the table/.test(txt)) return API.stjAnswer || '{"I":0.29,"II":0.04,"III":-0.25,"aVR":-0.17,"aVL":0.27,"aVF":-0.10,"V1":0.06,"V2":0.40,"V3":0.37,"V4":0.36,"V5":0.16,"V6":0.15}';
  if (/Pick the one where the printed text reads normally/.test(txt)) return "A";
  return REPORT;
}
const errJson = (status, type, message) => new Response(JSON.stringify({ type: "error", error: { type, message } }), { status, headers: { "content-type": "application/json" } });
function anthropic(init) {
  const body = JSON.parse(init.body), key = init.headers["x-api-key"];
  API.calls.push(body);
  if (key !== "sk-test-good") return errJson(401, "authentication_error", "invalid x-api-key");
  for (const k of ["temperature", "top_p", "top_k"]) if (k in body) return errJson(400, "invalid_request_error", "`" + k + "` is not supported for this model. Remove it from your request.");
  if (!API.models.has(body.model)) return errJson(404, "not_found_error", "model: " + body.model);
  const eff = (body.output_config && body.output_config.effort) || "high";
  if (["xhigh", "max"].includes(eff) && API.noXhigh.has(body.model)) return errJson(400, "invalid_request_error", "output_config.effort: '" + eff + "' is not supported by this model");
  const isHelper = !body.stream;
  const think = isHelper && API.helperThink !== null ? (API.helperThink[eff] ?? API.helperThink.high) : API.think[eff];
  const refused = API.refuse.has(body.model);
  const text = answerFor(body);
  const outTok = Math.ceil(text.length / 3.5);
  const cut = think >= body.max_tokens;               // thinking used the whole answer space
  const stop = refused ? "refusal" : cut ? "max_tokens" : "end_turn";
  const shown = refused || cut ? "" : text;
  const usage = { input_tokens: 9000, cache_read_input_tokens: 5000, cache_creation_input_tokens: 0, output_tokens: Math.min(body.max_tokens, think + outTok) };
  if (!body.stream) return new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: body.model, content: [{ type: "thinking", thinking: "", signature: "s" }].concat(shown ? [{ type: "text", text: shown }] : []), stop_reason: stop, usage }), { status: 200, headers: { "content-type": "application/json" } });
  const ev = (o) => "event: " + o.type + "\ndata: " + JSON.stringify(o) + "\n\n";
  let s = ev({ type: "message_start", message: { model: body.model, usage: { input_tokens: usage.input_tokens, cache_read_input_tokens: usage.cache_read_input_tokens, cache_creation_input_tokens: 0 } } });
  s += ev({ type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } });
  if (shown) for (let i = 0; i < shown.length; i += 40) s += ev({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: shown.slice(i, i + 40) } });
  s += ev({ type: "message_delta", delta: { stop_reason: stop }, usage: { output_tokens: usage.output_tokens } });
  s += ev({ type: "message_stop" });
  return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(s)); c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream" } });
}

const { default: edge } = await import(path.join(tmp, "read.mjs"));
const { default: bg } = await import(path.join(tmp, "bg.mjs"));
const pending = [];
const BGS = { starts: 0, down: false }; // 7.11: how many jobs were handed to the background reader; "down" = it does not answer
globalThis.fetch = async (u, init = {}) => {
  const url = String(u);
  if (url.startsWith("https://api.anthropic.com/")) return anthropic(init);
  if (url.includes("/.netlify/functions/read-background")) {
    if (BGS.down) return new Response(null, { status: 500 });
    BGS.starts++;
    const p = bg(new Request(url, { method: "POST", headers: init.headers, body: init.body })); pending.push(p);
    return new Response(null, { status: 202 });
  }
  throw new Error("unexpected fetch " + url);
};

const IMG = [{ media_type: "image/jpeg", data: "AAAA" }];
const post = async (body, hdr) => { const r = await edge(new Request("http://app.test/api/read", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team", ...(hdr || {}) }, body: JSON.stringify(body) })); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; };
const get = async (q) => { const r = await edge(new Request("http://app.test/api/read" + q, { headers: { "x-access-code": "team" } })); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; };
const readJob = async (body) => { const s = await post(body); if (!s.j || !s.j.id) return { start: s }; await Promise.all(pending.splice(0)); const g = await get("?id=" + s.j.id); return { start: s, done: g.j }; };

const results = [];
let failedN = 0;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); if (!ok) failedN++; console.log((ok ? "  PASS  " : "  FAIL  ") + name + (detail ? "  ->  " + detail : "")); };
const brief = (o) => JSON.stringify(o).slice(0, 230);
const ID2 = (out) => out.length === 2 && out.every((o) => o.status === 200 && o.j && typeof o.j.id === "string" && o.j.id.length > 10); // both start requests answered with a job id
const sentSampling = () => API.calls.filter((b) => "temperature" in b || "top_p" in b || "top_k" in b).length;

console.log("\n=== " + LABEL + " ===");
// 1. the two side checks, default models
API.calls.length = 0;
const L = await post({ leads: true, images: IMG });
check("lead check returns the lead list", Array.isArray(L.j.leads) && L.j.leads.length === 12, brief(L.j));
check("lead check: both models answered", Array.isArray(L.j.a) && Array.isArray(L.j.b), "a=" + brief(L.j.a) + " b=" + brief(L.j.b));
const S1 = await post({ stj: true, images: IMG });
check("STJ table is located", S1.j.img === 0, brief(S1.j));
const S2 = await post({ stj: true, crop: true, images: IMG });
check("STJ close-up: 12 numbers agreed by two readers", S2.j.agree === 12 && S2.j.stj && S2.j.stj.II === 0.04, brief({ agree: S2.j.agree, read: S2.j.read, same: S2.j.same, errs: S2.j.errs }));
const helperSampling = sentSampling();
// 2. the main read
const R = await readJob({ prompt: "static part\n#DYNAMIC\nIMAGES: one", images: IMG, effort: "fast" });
check("fast read finishes", R.done && R.done.status === "done" && R.done.text.includes('"rc":"sinus"'), brief(R.done || R.start));
const R2 = await readJob({ prompt: "static part\n#DYNAMIC\nIMAGES: one", images: IMG, effort: "" });
check("thorough read finishes", R2.done && R2.done.status === "done", brief(R2.done || R2.start).slice(0, 120));
check("no request carried temperature / top_p / top_k", sentSampling() === 0, sentSampling() + " of " + API.calls.length + " requests carried a sampling setting (" + helperSampling + " of them from the side checks)");

if (LABEL.startsWith("NEW")) {
  // signs must survive whatever way the reader writes them
  API.stjAnswer = '{"I":"0.29","II":"0.04","III":"\u22120.25","aVR":"\u22120.17","aVL":"+0.27","aVF":"\u2013 0.10","V1":"0,06","V2":"0.40 mm","V3":0.37,"V4":0.36,"V5":0.16,"V6":0.15}';
  const S9 = await post({ stj: true, crop: true, images: IMG });
  check("STJ close-up: typographic minus signs, plus signs, commas and units keep the right sign and value", S9.j.stj && S9.j.stj.III === -0.25 && S9.j.stj.aVR === -0.17 && S9.j.stj.aVL === 0.27 && S9.j.stj.aVF === -0.1 && S9.j.stj.V1 === 0.06 && S9.j.stj.V2 === 0.4 && S9.j.agree === 12, brief(S9.j.stj));
  API.stjAnswer = null;
  check("result names the model, thinking level and tokens", R.done.model === "claude-sonnet-5" && R.done.effort === "low" && R.done.usage && R.done.usage.in === 14000 && R.done.usage.out > 0, brief({ model: R.done.model, effort: R.done.effort, usage: R.done.usage }));
  check("thorough read uses medium thinking by default", R2.done.effort === "medium", R2.done.effort);
  const V = await edge(new Request("http://app.test/api/read?ver=1"));
  const vj = await V.json();
  check("version endpoint answers without a code", V.status === 200 && /^\d+\.\d+$/.test(vj.v), brief(vj));
  const W = await edge(new Request("http://app.test/api/read"));
  check("warm-up ping still answers 204", W.status === 204);
  // System check
  let T = await post({ selftest: true });
  check("system check: all green with a good key", T.j.key === true && T.j.store.ok && T.j.background.ok && T.j.pings.length === 2 && T.j.pings.every((p) => p.ok), brief(T.j));
  setEnv({ ANTHROPIC_API_KEY: "sk-test-expired" });
  T = await post({ selftest: true });
  check("system check: an expired key shows as 401 on every model", T.j.pings.every((p) => !p.ok && p.http === 401), brief(T.j.pings));
  const E = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "fast" });
  check("a read with an expired key reports upstream 401", E.done && E.done.status === "error" && E.done.error === "upstream" && E.done.http === 401, brief(E.done));
  setEnv({ ANTHROPIC_API_KEY: "" }); delete ENV.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
  T = await post({ selftest: true });
  check("system check: a missing key is reported, not a crash", T.status === 200 && T.j.key === false && T.j.pings.length === 0, brief({ key: T.j.key, pings: T.j.pings }));
  const NK = await post({ prompt: "p", images: IMG });
  check("a read without a key says no_key", NK.status === 500 && NK.j.error === "no_key", brief(NK.j));
  // wrong access code
  setEnv({});
  const BC = await post({ selftest: true }, { "x-access-code": "wrong" });
  check("system check needs the team access code", BC.status === 401, brief(BC.j));
  // Fable as the reader
  setEnv({ CLAUDE_MODEL: "claude-fable-5-2", CLAUDE_EFFORT: "high" });
  API.calls.length = 0;
  let F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "" });
  check("CLAUDE_MODEL=claude-fable-5-2 with high thinking reads", F.done.status === "done" && F.done.model === "claude-fable-5-2" && F.done.effort === "high", brief({ model: F.done.model, effort: F.done.effort, usage: F.done.usage }));
  F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "fast" });
  check("the first read follows CLAUDE_MODEL when no fast model is set", F.done.model === "claude-fable-5-2" && F.done.effort === "low", brief({ model: F.done.model, effort: F.done.effort }));
  setEnv({ CLAUDE_MODEL: "claude-fable-5-2", CLAUDE_FAST_MODEL: "claude-sonnet-5-5", CLAUDE_FAST_EFFORT: "medium" });
  F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "fast" });
  check("CLAUDE_FAST_MODEL makes the first read", F.done.model === "claude-sonnet-5-5" && F.done.effort === "medium", brief({ model: F.done.model, effort: F.done.effort }));
  // a model this key can't use
  setEnv({ CLAUDE_MODEL: "claude-not-a-model" });
  F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "" });
  check("an unavailable model falls back to the default and says so", F.done.status === "done" && F.done.model === "claude-sonnet-5" && F.done.asked === "claude-not-a-model" && F.done.note.includes("model_fallback"), brief({ model: F.done.model, asked: F.done.asked, note: F.done.note }));
  const Lx = await post({ leads: true, images: IMG });
  check("lead check still works when the main model is unavailable (helper answers, error is reported)", Array.isArray(Lx.j.leads) && Lx.j.errs.length === 1 && Lx.j.errs[0].err === 404, brief(Lx.j.errs));
  const Sx = await post({ stj: true, crop: true, images: IMG });
  check("STJ close-up: one model down -> the other reads twice, flagged 'same'", Sx.j.agree === 12 && Sx.j.same === true && Sx.j.errs.length === 1, brief({ agree: Sx.j.agree, same: Sx.j.same, errs: Sx.j.errs }));
  // refusal
  setEnv({ CLAUDE_MODEL: "claude-fable-5-2" });
  API.refuse.add("claude-fable-5-2");
  F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "" });
  check("a declined read is made again on the fallback model", F.done.status === "done" && F.done.model === "claude-sonnet-5" && F.done.note.includes("refusal_fallback"), brief({ model: F.done.model, note: F.done.note }));
  API.refuse.clear();
  // thinking level the model doesn't have
  setEnv({ CLAUDE_EFFORT: "max" });
  F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "" });
  check("a thinking level the model lacks steps down to high", F.done.status === "done" && F.done.effort === "high" && F.done.note.includes("effort_high"), brief({ effort: F.done.effort, note: F.done.note }));
  // thinking eats the whole answer
  setEnv({});
  API.think.medium = 50000;
  F = await readJob({ prompt: "p\n#DYNAMIC\nx", images: IMG, effort: "" });
  check("thinking that uses the whole answer space is reported as too_long", F.done.status === "error" && F.done.error === "too_long", brief(F.done));
  API.think.medium = 900;
  // helpers when the models think a lot even on simple questions
  API.helperThink = { low: 1500, medium: 2500, high: 4000 };
  const Lh = await post({ leads: true, images: IMG });
  check("side checks survive models that think before simple answers", Array.isArray(Lh.j.leads) && Lh.j.leads.length === 12 && Lh.j.errs.length === 0, brief(Lh.j.errs));
  API.helperThink = null;
  // both models down
  setEnv({ ANTHROPIC_API_KEY: "sk-test-expired" });
  const Ld = await post({ leads: true, images: IMG });
  check("lead check with a dead key: no list, and the reason is given", Ld.j.leads === null && Ld.j.errs.length === 2 && Ld.j.errs[0].err === 401, brief(Ld.j));
  const Sd = await post({ stj: true, images: IMG });
  check("STJ locate with a dead key: says it could not run", Sd.j.img === -1 && Sd.j.err === 401, brief(Sd.j));
  const Sd2 = await post({ stj: true, crop: true, images: IMG });
  check("STJ close-up with a dead key: says it could not run", Sd2.j.found === false && Sd2.j.err === 401, brief(Sd2.j));
  setEnv({});
  // orientation helper (older app versions still call it)
  const O = await post({ orient: true, images: [IMG[0], IMG[0]] });
  check("orientation helper answers", O.j.a === 0 && typeof O.j.pick === "number", brief(O.j));
  // cancel and delete
  const C = await post({ upload: true, images: IMG });
  check("photo upload returns a key", typeof C.j.img === "string", brief(C.j));
  const RR = await readJob({ prompt: "p\n#DYNAMIC\nx", img: C.j.img, effort: "fast" });
  check("a read by photo key finishes", RR.done.status === "done", brief(RR.done).slice(0, 100));
  const sentImgs = API.calls[API.calls.length - 1].messages[0].content.filter((c) => c.type === "image");
  check("the stored photo reaches the model intact", sentImgs.length === 1 && sentImgs[0].source.data === "AAAA" && sentImgs[0].source.media_type === "image/jpeg", brief(sentImgs));
  const Cbad = await post({ upload: true, images: [{ nope: 1 }] });
  const RB = await readJob({ prompt: "p\n#DYNAMIC\nx", img: Cbad.j.img, effort: "fast" });
  check("a malformed upload is refused when the read starts", RB.done && RB.done.status === "error" && RB.done.error === "img_missing", brief(RB.done || RB.start));
  globalThis.__BLOBS.get("ecg-jobs").set("img/legacy1-abcdef", JSON.stringify(IMG));
  const RL = await readJob({ prompt: "p\n#DYNAMIC\nx", img: "legacy1-abcdef", effort: "fast" });
  check("photos stored by the previous server version still read", RL.done && RL.done.status === "done", brief(RL.done || RL.start).slice(0, 90));
  // ---------- 7.11 (M29): the same start sent twice is ONE job ----------
  setEnv({});
  const JS = globalThis.__BLOBS.get("ecg-jobs"), rqKeysOf = (rq) => [...JS.keys()].filter((k) => k.startsWith("rq/") && k.endsWith("-" + rq));
  const U = await post({ upload: true, images: IMG }), U2 = await post({ upload: true, images: IMG });
  const P = { prompt: "p\n#DYNAMIC\nx", img: U.j.img, effort: "fast" };
  const twice = async (fn) => { const b0 = BGS.starts, a0 = API.calls.length; const out = await fn(); await Promise.all(pending.splice(0)); return { out, bg: BGS.starts - b0, ai: API.calls.length - a0 }; };
  let X = await twice(async () => [await post(P), await post(P)]);
  check("M29 control: the same start twice WITHOUT a request id is two jobs, as before", ID2(X.out) && X.out[0].j.id !== X.out[1].j.id && X.bg === 2 && X.ai === 2 && !("dup" in X.out[1].j), brief({ bg: X.bg, ai: X.ai }));
  X = await twice(async () => [await post({ ...P, rq: "rq-test-0001" }), await post({ ...P, rq: "rq-test-0001" })]);
  const J1 = X.out[0].j.id;
  check("M29: the same start sent again with the same request id gets the SAME job, and nothing new is queued", ID2(X.out) && X.out[1].j.id === J1 && X.out[1].j.dup === true && !("dup" in X.out[0].j) && X.bg === 1 && X.ai === 1, brief({ same: X.out[1].j.id === J1, dup: X.out[1].j.dup, bg: X.bg, ai: X.ai }));
  const G1 = await get("?id=" + J1);
  X = await twice(async () => [await post({ ...P, rq: "rq-test-0001" })]);
  check("M29: a retry that comes after the job has finished still gets that job and its result", G1.j.status === "done" && X.out[0].j.id === J1 && X.bg === 0 && (await get("?id=" + J1)).j.status === "done", brief({ status: G1.j.status, bg: X.bg }));
  check("M29: the request id is stored under rq/ with the server's hour in front (so the clean-up can date it)", rqKeysOf("rq-test-0001").length === 1 && /^rq\/[a-z0-9]{8}-rq-test-0001$/.test(rqKeysOf("rq-test-0001")[0]) && JSON.parse(JS.get(rqKeysOf("rq-test-0001")[0])).id === J1, rqKeysOf("rq-test-0001").join(" "));
  X = await twice(async () => [await post({ ...P, rq: "rq-reader-A1" }), await post({ ...P, rq: "rq-reader-B2" })]);
  check("M29 control: two DIFFERENT request ids (the two Double-check readers) are two jobs", ID2(X.out) && X.out[0].j.id !== X.out[1].j.id && X.bg === 2 && X.ai === 2 && !X.out[1].j.dup, brief({ bg: X.bg, ai: X.ai }));
  X = await twice(async () => [await post({ ...P, img: U2.j.img, rq: "rq-test-0001" }), await post({ ...P, effort: "", rq: "rq-reader-A1" })]);
  check("M29: the same request id with OTHER photos or another thinking level is a new job, never the old answer", ID2(X.out) && X.out[0].j.id !== J1 && !X.out[0].j.dup && !X.out[1].j.dup && X.bg === 2, brief({ bg: X.bg, dup: [X.out[0].j.dup, X.out[1].j.dup] }));
  X = await twice(async () => [await post({ ...P, rq: "short" }), await post({ ...P, rq: "short" }), await post({ ...P, rq: "bad id with spaces!" }), await post({ ...P, rq: "bad id with spaces!" }), await post({ ...P, rq: 12345678 })]);
  check("M29 control: a request id of the wrong shape is ignored (the read still starts)", X.out.every((o) => o.status === 200 && o.j.id && !o.j.dup) && new Set(X.out.map((o) => o.j.id)).size === 5 && X.bg === 5 && rqKeysOf("short").length === 0, brief({ bg: X.bg }));
  globalThis.__BLOB_SLOW = 3; // storage takes a moment, so both copies look for the request id before either has saved it
  X = await twice(async () => Promise.all([post({ ...P, rq: "rq-same-moment" }), post({ ...P, rq: "rq-same-moment" })]));
  globalThis.__BLOB_SLOW = 0;
  check("M29: two copies at the very same moment are one job (storage library with write-only-if-new, version 10 on)", ID2(X.out) && X.out[0].j.id === X.out[1].j.id && X.bg === 1 && X.ai === 1 && X.out.filter((o) => o.j.dup).length === 1, brief({ bg: X.bg, ai: X.ai }));
  globalThis.__OLD_BLOB_LIB = true; // the library version the site has now (8.x) ignores write-only-if-new
  X = await twice(async () => [await post({ ...P, rq: "rq-old-library" }), await post({ ...P, rq: "rq-old-library" })]);
  check("M29: with the older storage library a retry (one after the other) is still one job", ID2(X.out) && X.out[0].j.id === X.out[1].j.id && X.out[1].j.dup === true && X.bg === 1, brief({ bg: X.bg }));
  globalThis.__OLD_BLOB_LIB = false;
  // a job that was stopped, or that failed, is not handed out again
  X = await twice(async () => [await post({ ...P, rq: "rq-stopped-01" })]); const JX = X.out[0].j.id;
  await edge(new Request("http://app.test/api/read?id=" + JX + "&cancel=1", { method: "DELETE", headers: { "x-access-code": "team" } }));
  X = await twice(async () => [await post({ ...P, rq: "rq-stopped-01" })]);
  check("M29: a job that was stopped is not handed out again (the retry starts a new one)", X.out[0].j.id && X.out[0].j.id !== JX && !X.out[0].j.dup && X.bg === 1, brief(X.out[0].j));
  setEnv({ ANTHROPIC_API_KEY: "sk-test-expired" });
  X = await twice(async () => [await post({ ...P, rq: "rq-failed-001" })]); const JF = X.out[0].j.id, GF = await get("?id=" + JF);
  X = await twice(async () => [await post({ ...P, rq: "rq-failed-001" })]);
  check("M29: a job that ended with an error is not handed out again", GF.j.status === "error" && X.out[0].j.id !== JF && !X.out[0].j.dup && X.bg === 1, brief({ first: GF.j.error, bg: X.bg }));
  setEnv({});
  // nothing stored yet for a young job = still waiting (same rule as the status request); nothing stored for an old one = gone
  X = await twice(async () => [await post({ ...P, rq: "rq-young-0001" })]); const JY = X.out[0].j.id; JS.delete("done/" + JY);
  X = await twice(async () => [await post({ ...P, rq: "rq-young-0001" })]);
  const yOk = X.out[0].j.id === JY && X.out[0].j.dup === true && X.bg === 0;
  { const k = rqKeysOf("rq-young-0001")[0], v = JSON.parse(JS.get(k)); v.id = (Date.now() - 180000).toString(36) + "-abcdefghij"; JS.set(k, JSON.stringify(v)); }
  X = await twice(async () => [await post({ ...P, rq: "rq-young-0001" })]);
  check("M29: a job just started with nothing stored yet counts as waiting; after 2 minutes with nothing stored it is gone and the retry starts a new job", yOk && X.out[0].j.id && !X.out[0].j.dup && X.bg === 1 && JSON.parse(JS.get(rqKeysOf("rq-young-0001")[0])).id === X.out[0].j.id, brief({ young: yOk, bg: X.bg }));
  // clean-up: the background reader's own clean-up removes old rq entries with the results (no change to that file)
  const hour = Math.floor(Date.now() / 3600000) * 3600000;
  JS.set("rq/" + (hour - 5 * 3600000).toString(36) + "-rq-old-entry1", JSON.stringify({ id: "x", h: "y" })); JS.set("rq/" + (hour - 3600000).toString(36) + "-rq-last-hour1", JSON.stringify({ id: "x", h: "y" }));
  await twice(async () => [await post({ ...P, rq: "rq-cleanup-01" })]);
  check("M29: an rq entry from 5 hours ago is removed by the normal clean-up; fresh ones stay", rqKeysOf("rq-old-entry1").length === 0 && rqKeysOf("rq-last-hour1").length === 1 && rqKeysOf("rq-cleanup-01").length === 1, [...JS.keys()].filter((k) => k.startsWith("rq/")).length + " rq entries");
  { const k = "rq/" + (hour - 3600000).toString(36) + "-rq-last-hour2"; X = await twice(async () => [await post({ ...P, rq: "rq-last-hour2" })]); const own = rqKeysOf("rq-last-hour2")[0]; JS.set(k, JS.get(own)); JS.delete(own);
    const again = await twice(async () => [await post({ ...P, rq: "rq-last-hour2" })]);
    check("M29: a retry just after the clock hour changed is still recognised", again.out[0].j.id === X.out[0].j.id && again.out[0].j.dup === true && again.bg === 0, brief(again.out[0].j)); }
  // the background reader does not take the job: the read is streamed as before and no rq entry is left behind
  BGS.down = true;
  const D = await edge(new Request("http://app.test/api/read", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team" }, body: JSON.stringify({ ...P, rq: "rq-bg-down-01" }) }));
  const dText = await D.text(); BGS.down = false;
  check("M29: when the job cannot be queued the read is streamed as before and its rq entry is removed", D.status === 200 && /event-stream/.test(D.headers.get("content-type") || "") && dText.includes("message_stop") && rqKeysOf("rq-bg-down-01").length === 0, D.headers.get("content-type"));
  const Mi = await post({ ...P, img: "zzzzzzzz-nophotos1", rq: "rq-nophoto-01" });
  check("control: a read for photos that are no longer stored says img_missing, and stores no rq entry", Mi.status === 409 && Mi.j.error === "img_missing" && rqKeysOf("rq-nophoto-01").length === 0, brief(Mi.j));

  // ---------- 7.11 (M23): the lessons the Learning page marks as "sent" are the ones in the AI's prompt ----------
  process.env.ADMIN_CODE = "adm";
  const { default: lessonsFn } = await import(path.join(tmp, "lessons.mjs"));
  const les = async (method, body, admin) => { const h = { "content-type": "application/json", "x-access-code": "team" }; if (admin) h["x-admin-code"] = "adm"; const r = await lessonsFn(new Request("http://app.test/api/lessons", { method, headers: h, body: body ? JSON.stringify(body) : undefined })); return r.json(); };
  const lessonBody = (text) => ({ verdict: "corrected", lesson: { reviewed: true, text, final: "test", leads: ["V1"], role: "ACP" }, reading: "x" });
  const promptText = async () => { API.calls.length = 0; await readJob({ prompt: "p\n#DYNAMIC\nx", img: U.j.img, effort: "fast" }); return API.calls[API.calls.length - 1].messages[0].content.filter((c) => c.type === "text").map((c) => c.text).join("\n"); };
  for (let i = 1; i <= 3; i++) await les("POST", lessonBody("SYN-LESSON " + String(i).padStart(2, "0") + " V1 check"), true);
  await les("POST", lessonBody("SYN-WAITING lesson not approved"), false);
  let LG = await les("GET"), PT = await promptText();
  check("M23 control: 3 approved lessons are all marked sent and all in the prompt; the waiting one is neither", LG.lessons.filter((l) => l.sent).length === 3 && LG.lessons.filter((l) => l.sent).every((l) => PT.includes(l.text)) && LG.lessons.some((l) => l.pending && l.sent === false) && !PT.includes("SYN-WAITING"), LG.lessons.map((l) => (l.sent ? "S" : "-")).join(""));
  for (let i = 4; i <= 26; i++) await les("POST", lessonBody("SYN-LESSON " + String(i).padStart(2, "0") + " V1 check"), true);
  LG = await les("GET"); PT = await promptText();
  const inPrompt = LG.lessons.filter((l) => PT.includes(l.text)).map((l) => l.text), marked = LG.lessons.filter((l) => l.sent).map((l) => l.text);
  check("M23: with 26 approved lessons the ones marked sent are exactly the ones in the AI's prompt (25; the oldest is left out and marked so)", marked.length === 25 && LG.sentMax === 25 && JSON.stringify(inPrompt) === JSON.stringify(marked) && !PT.includes("SYN-LESSON 01 ") && LG.lessons.find((l) => l.text.startsWith("SYN-LESSON 01 ")).sent === false && PT.includes("SYN-LESSON 26 "), marked.length + " marked, " + inPrompt.length + " in the prompt");
}
console.log("\n" + LABEL + ": " + (results.length - failedN) + " of " + results.length + " checks passed");
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failedN ? 1 : 0);
