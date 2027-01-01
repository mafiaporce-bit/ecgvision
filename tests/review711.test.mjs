// Synthetic UI callbacks and side checks. No browser, server, network or real photos.
// Pass an app directory as argv[2] to test a different revision.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.argv[2] || fileURLToPath(new URL("../", import.meta.url));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const section = (start, end) => {
  const a = html.indexOf("  " + start), b = html.indexOf("\n  " + end, a + 1);
  assert.ok(a >= 0 && b > a, "Missing source for " + start);
  return html.slice(a, b);
};
async function kase(id, name, fn) {
  try { await fn(); console.log("PASS", id, name); }
  catch (e) { console.error("FAIL", id, name, e); process.exitCode = 1; }
}

await kase("V711-04", "late strips cannot overwrite the current photo", async () => {
  const drawn = [], files = ["A"];
  const LV = { on: true, view: "strips", fi: 0, lay: {pages:1, pg:[{cols:[["I"]]}]}, tiles:[] };
  const ctx = { scale(){}, fillRect(){}, measureText(){return {width:10};},
    fillText(){}, drawImage(img){ drawn.push(img.name); } };
  const ui = { lvStripsCv:{style:{}, getContext:()=>ctx}, lvStripsNote:{}, lvStrips:{clientWidth:420} };
  const image = name => ({img:{name,naturalWidth:1200,naturalHeight:900},pa:{x0:0,x1:1,y0:0,y1:1}});
  let finishA;
  const load = i => files[i] === "A" ? new Promise(r => {finishA=()=>r(image("A"));}) : Promise.resolve(image("B"));
  const draw = new Function("LV","files","lvLoadImg","$","window",
    [section("function lvCells(", "const LV="), section("const ORDER34=", "let stripsImgs="),
     section("async function lvStripsDraw(", "function lvView("), "return lvStripsDraw;"].join("\n"))
    (LV, files, load, k=>ui[k], {});
  const a = draw();
  LV.on = false;
  files[0] = "B";
  LV.on = true;
  await draw();
  finishA();
  await a;
  assert.deepEqual(drawn, ["B"]);
});


await kase("V711-11", "lead keys ignore letter case", async () => {
  const {app, F} = await import("./probe711.mjs");
  const a=app(), extra=F({}, {xl:{v3r:[2,"u"],v4r:[2,"u"]}});
  const fast = await a.settleReads([extra]);
  assert.equal(a.needsThorough(fast), true);
  assert.equal((await a.confirm(fast, extra)).stemi.decision, "met");
  const x = {n:2, b:[1,1], j:1, q:"c"};
  const d = await a.settleReads([F({L:{V4:0.5,V5:0.5}})]);
  a.applyLook(d, a.lookLeads(d), {cal:10, L:{v4:x, v5:x}});
  a.lookDecide(d);
  assert.equal(d.stemi.decision, "consult");
  const c=await a.settleReads([F({}, {xl:{v3r:[2,"u"],V3R:[0,"u"],V4R:[0,"u"]}})]);
  assert.equal(c.stemi.X("V3R"), 0);
});


await kase("V711-33", "late conflicting table rechecks the decision", async () => {
  const {app,F} = await import("./probe711.mjs");
  const stj={found:true,stj:{},a:{V4:2,V5:2},b:{V4:0,V5:0},unclear:["V4","V5"]};
  const a=app(), d=await a.settleReads([F()]);
  assert.equal(d.stemi.decision,"not_met");
  let reruns=0;
  const bind = new Function("lastReport","runRead",`
    const fileEpoch=1,busy=false,patientOK=()=>true,report={hidden:false},window={scrollTo(){}};
    const render=()=>{}, bgCancel=()=>{},lookCancel=()=>{},sessEdit=()=>{},cacheDrop=()=>{},setStatus=()=>{},cachePut=()=>{},sessReport=()=>{};
    let forceRead=false;
    ${section("const lateDone=", "async function invFor(")}
    return lateSide;
  `)(d,()=>{reruns++});
  bind(d,Promise.resolve(stj),"stj");
  await new Promise(r=>setImmediate(r));
  assert.equal(reruns,1);
  assert.equal((await app({stj}).settleReads([F()])).stemi.decision,"consult");
});


await kase("V711-35", "rotated inventory retains restored leads", async () => {
  const {app, F, LEADS} = await import("./probe711.mjs");
  const first = LEADS.filter(k=>k!=="V4" && k!=="V5");
  const invFor = new Function("LEADS",`
    const files=[{}],maxCount=5,isNetlify=true,normLead=k=>k,lateSide=()=>{};
    const leadInventory=(files,rot)=>Object.assign(Promise.resolve(rot?LEADS:LEADS.filter(k=>!["V4","V5"].includes(k))),{ms:rot?7000:0});
    const withinMs=(p,ms)=>p.ms>ms?Promise.resolve(null):p;
    ${section("async function invFor(", "async function stjFor(")}
    return invFor;
  `)(LEADS);
  const inv=await invFor({_rot:90, visible_leads:LEADS});
  const raw=F({L:{V4:2,V5:2}},{rot:90});
  assert.equal((await app({inv:first}).settleReads([raw])).stemi.decision, "not_met");
  assert.ok(inv.includes("V4") && inv.includes("V5"));
  const a=app({inv}), d=await a.settleReads([raw]);
  assert.equal(a.needsThorough(d),true);
  assert.equal((await a.confirm(d,raw)).stemi.decision,"met");
});


await kase("V711-25", "missing aVR is amber", async () => {
  const {app, F} = await import("./probe711.mjs");
  const a = app(), d = await a.settleReads([F({L:{aVR:null}})]);
  assert.equal(d.stemi.decision,"not_met");
  assert.deepEqual(d.stemi.missing,["aVR"]);
  assert.match(a.omniTriage(d).label,/INCOMPLETE/);
  assert.match(a.omniTriage(d).action,/aVR/);
  assert.doesNotMatch(a.omniTriage(await a.settleReads([F()])).label,/INCOMPLETE/);
});


await kase("V711-34", "empty shell cannot replace or hide the saved app", async () => {
  const code=fs.readFileSync(path.join(root,"sw.js"),"utf8");
  const origin="https://app.test", saved=new Response("SAVED"), cache=new Map([["/index.html",saved]]);
  const caches={match: async k=>cache.get(k),open: async()=>({put:async(k,v)=>cache.set(k,v)})};
  const fetch=async r=>r==="/manifest.webmanifest"?new Response("{}"):
    new Response("",{status:200,headers:{"Content-Type":"text/html"}});
  const self={addEventListener(){}};
  const sw=new Function("self","location","caches","fetch",code+"\nreturn {firstSave,openPage}")(self,{origin},caches,fetch);
  const pending=[];
  const result=await sw.openPage({waitUntil:p=>pending.push(p)},{url:origin+"/"});
  await Promise.all(pending);
  const installed=await sw.firstSave().then(()=>true,()=>false);
  assert.deepEqual([await result.clone().text(),installed,await cache.get("/index.html").clone().text()],
    ["SAVED",false,"SAVED"]);
});


await kase("V711-31", "slow logging does not duplicate a reading", async () => {
  const requests=[], timers=[], buttons=[];
  let finish;
  const el=(tag,css,label)=>{
    const e={label,append(){},appendChild(){},setAttribute(){},querySelectorAll:()=>[]};
    if(tag==="button") buttons.push(e);
    return e;
  };
  const api=async (m,b)=>{
    requests.push(b);
    if(requests.length===1)return new Promise(r=>{finish=()=>r({id:"first"});});
    return {id:"duplicate"};
  };
  const flow=new Function("el","api","setTimeout",`
    const isNetlify=true,toast=()=>{},sessEdit=()=>{},S=x=>String(x??"");
    ${section("function logRead(","function logUpdate(")}
    ${section("function reviewCard(","function renderLog(")}
    return {logRead,reviewCard};
  `)(el,api,(f,ms)=>timers.push({f,ms}));
  const d={_rid:"test",stemi:{decision:"not_met"}};
  flow.logRead(d);flow.reviewCard(d);
  const ok=buttons.find(b=>b.label==="✓ Correct");
  const click=ok.onclick();
  timers.find(t=>t.ms===20000).f();
  await new Promise(r=>setImmediate(r));
  finish();
  await click;
  await d._logP;
  assert.equal(requests.filter(b=>b.verdict==="log").length,1);
  assert.equal(d._logId,"first");
  await ok.onclick();
  assert.equal(requests.at(-1).logId,"first");
});
