// Offline logic tests. Run against a source directory by passing its path as argv[2].
// Only non-network functions are loaded from index.html. No browser or patient data.
import { archivedPrefill } from "./archived-scores.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const tests = fs.existsSync(path.join(here, "harness.mjs")) ? here : path.resolve("tests");
const root = process.argv[2] && fs.existsSync(path.join(process.argv[2], "index.html"))
  ? process.argv[2] : path.dirname(tests);
const { report, lead, LEADS } = await import(pathToFileURL(path.join(tests, "harness.mjs")));
export { report, lead, LEADS };
export const F = (o = {}, extra = {}) => Object.assign(report(o), extra);

const lines = fs.readFileSync(path.join(root, "index.html"), "utf8").split(/\r?\n/);
function source(start, end) {
  const i = lines.findIndex(s => s.startsWith("  " + start));
  const j = end ? lines.findIndex((s, n) => n > i && s.startsWith("  " + end)) : i + 1;
  if (i < 0 || j <= i) throw Error("Missing app section " + start + " .. " + end);
  return lines.slice(i, j).join("\n");
}
const sections = [
  ["const APP_VERSION="], ["function v23Of("], ["function applyPaper(", "// ---------- 5.6:"],
  ["const mmTxt=", "function omniBox("], ["const RC_TXT=", "const PRICE="],
  ["const rateNum=", lines.some(l=>l.startsWith("  function calcHeart(")) ? "function calcHeart(" : "// ---------- Offline mode"], ["const ptNow="], ["const samePt="], ["const blocked="],
  ["const LEADS="], ["const EIN=", "function cropPart("], ["const TC=", "let readMode="],
  ["function applyDevice(", "const lateDone="], ["function applyVisible(", "function logRead("],
  ["function yesFromPhoto(", "function lookPrompt("], ["function lookRecord(", "let lk="],
  ["function readCands(", "// ---------- Keep the patient"],
  ["const S=x=>", "const card="], ["function tExpected(", "// ---------- Settings:"]
].map(args => source(...args)).join("\n");

// Only enough DOM to collect the actual lead map's labels, counts and explanatory notes.
function node(tag) {
  const children = [];
  return {
    tag, children, style: {}, className: "", setAttribute(k, v) { this[k] = v; },
    get classList() { return {contains: x => this.className.split(/\s+/).includes(x)}; },
    appendChild(x) { children.push(x); return x; }, append(...items) { children.push(...items); },
    set textContent(x) { children.splice(0, children.length, String(x)); },
    get textContent() { return children.map(x => x.textContent ?? x).join(""); }
  };
}

const make = new Function("env", "document", `
  const window={__cx:()=>({pacer:env.pacer||""})}, $=k=>({value:String(env[k]??"")});
  let lastReport=env.lastReport, bg=null, lk=null;
  const files=Array.from({length:env.nPhotos||1},()=>({})), isNetlify=false, isOn=()=>false;
  const paperGet=()=>({gain:env.gain||10,speed:env.speed||25});
  const invFor=()=>env.inv===undefined ? LEADS : env.inv;
  function stjFor() {
    const v=env.stj;
    if(!v || !v.found) return v || null;
    const unclear=LEADS.filter(k=>!(k in v.stj)&&((v.a&&v.a[k]!=null)||(v.b&&v.b[k]!=null)));
    return {img:0,unclear,...v};
  }
  ${sections}
  ${sections.includes("function calcPrefill(") ? "" : archivedPrefill}
  return {APP_VERSION, v23Of, applyPaper, applyMonitorAxis, applyMonitorSTJ, applyMonitorStatement,
    prep, applyDevice, applyVisible, expandCompact, monFlags, monitorGuard, mergeReads, decideAgain,
    evaluate, stjAltDecide, applyCutoffRule, safestOfTwo, dblRule, joinFast, joinDouble, tailFast,
    finishRead, relook, lookLeads, applyLook, lookDecide, lookFromReads, needsThorough, yesFromPhoto,
    nextSteps, rhythmAssess, buildEvidence, leadMap, handoverText, headline, omniTriage, computeConfidence,
    printedRate, paRate, qtParse, printedQt, printedQtc, readCands, sigLevel, soloInfo, slim, vsFast,
    calcPrefill(d=env.lastReport){ lastReport=d; return calcPrefill(); },
    async settleReads(raws,mode="fast",t0=Date.now()){
      return env.lastReport=lastReport=await settleReads(raws,mode,t0);
    },
    // Feed a scripted second read to the same comparison the background job uses.
    async confirm(fast,raw){
      const ex=expandCompact(raw);
      ex._nPhotos=fast._nPhotos;
      ex._votesOther=fast._double&&Array.isArray(fast._soloCands)?fast._soloCands:((fast.stemi&&fast.stemi.cands)||[]);
      ex._inv=invFor(); ex._stjv=(fast._stjv&&fast._stjv.found)?fast._stjv:stjFor();
      const data=finishRead(ex,"thorough",Date.now());
      if(!blocked(data))joinFast(data,fast);
      return env.lastReport=lastReport=data;
    }
  };
`);
export function app(env = {}) {
  env.age ??= 60; env.sex ??= "Male";
  return make(env, { createElement: node });
}
