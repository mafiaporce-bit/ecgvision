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
globalThis.fetch = async (u, init = {}) => {
  const url = String(u);
  if (url.startsWith("https://api.anthropic.com/")) return anthropic(init);
  if (url.includes("/.netlify/functions/read-background")) {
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
}
console.log("\n" + LABEL + ": " + (results.length - failedN) + " of " + results.length + " checks passed");
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failedN ? 1 : 0);
