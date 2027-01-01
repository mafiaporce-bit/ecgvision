// Offline ECG result and viewer regressions. No real readings or external requests.
import assert from "node:assert/strict";
import fs from "node:fs";
import {app, F, lead} from "./probe711.mjs";
async function kase(id, title, fn) {
  if (process.argv[3] && process.argv[3]!==id) return;
  try { await fn(); console.log("PASS", id, title); }
  catch(e) { console.error("FAIL", id, title, e); process.exitCode=1; }
}

await kase("V712-31","hyphenation preserves the monitor warning",async()=>{
  const a=app({age:55}), result=async (line,L={})=>a.settleReads([F({L,pm:{interp:[line]}})]);
  for(const line of ["ST-ELEVATION MYOCARDIAL INFARCTION","ST‑ELEVATION MYOCARDIAL INFARCTION","ST ELEVATION MI"]){
    assert.equal((await result(line)).stemi._mon,"stemi",line);
  }
  for(const line of ["NON-ST-ELEVATION MYOCARDIAL INFARCTION","No ST elevation MI criteria met","Possible ST-elevation MI","ST-elevation MI ruled out"]){
    assert.equal((await result(line)).stemi.decision,"not_met",line);
  }
  assert.equal((await result("Left bundle-branch block",{V4:2,V5:2})).stemi.wide,true);
  assert.equal((await result("Incomplete right bundle-branch block")).stemi.decision,"not_met");
});

await kase("V712-32","explicit negative safety flags survive compact decoding",async()=>{
  const a=app({age:55,nPhotos:2}), raw=extra=>F({L:{V4:2,V5:2}},extra);
  for(const extra of [{same:"0"},{same:"false"},{same:0},{same_patient:false}]){
    const d=await a.settleReads([raw(extra)]);
    assert.equal(d.stemi.blocked,true);
    assert.equal(a.needsThorough(d),false);
    assert.equal(a.calcPrefill(d).read,false);
  }
  for(const extra of [{qa:["0","not measurable"]},{lvh:"1"},{qrs_ms:140,fl:[null,0,0,0,0,0,"1"]}]){
    const d=await a.settleReads([raw(extra)]);
    assert.equal(d.stemi.decision,"consult");
  }
  assert.equal((await a.settleReads([F({},{qa:["0","not measurable"]})])).stemi.retake,true);
  assert.equal((await a.settleReads([raw({same:"u",lvh:"0",qa:["1",""]})])).stemi.decision,"met");
});

await kase("V712-33","minus signs survive compact J-point parsing",async()=>{
  const a=app({age:55});
  for(const v of ["−1","–1.0","− 1","-1",-1]){
    const d=await a.settleReads([F({L:{V1:lead(v),V2:lead(v)}})]);
    assert.equal(d.stemi.J("V1"),-1);
    assert.equal(d.stemi.J("V2"),-1);
    assert.equal(d.stemi.decision,"consult");
  }
  assert.equal((await a.settleReads([F()])).stemi.decision,"not_met");
});

const source=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const section=(start,end)=>{
  const i=source.indexOf("  "+start),j=source.indexOf("\n  "+end,i+1);
  assert.ok(i>=0&&j>i);
  return source.slice(i,j);
};
await kase("V712-34","only the measured serial photo gets result labels",async()=>{
  const ui={},get=k=>ui[k]??={style:{},setAttribute(){},naturalWidth:800,naturalHeight:600};
  const tile={querySelector:s=>({textContent:s==="b"?"V4":"+2"}),classList:["lead","ste"]};
  const run=new Function("$","tile",`
    const files=["A","B"], window={}, report={querySelectorAll:()=>[tile]}, LV={};
    let lastReport={measured_image:2},stripsImgs={};
    const layGet=()=>({pages:lastReport.layoutPages??1}),URL={createObjectURL:f=>f,revokeObjectURL(){}};
    const noop=()=>{},lvDrawCells=noop,lvFitView=noop,lvCalRun=noop,lvChips=noop,lvGo=noop,lvView=noop,lvCells=()=>[],paperArea=noop,setTimeout=noop;
    ${section("function lvPageOf(","function lvChips(")}
    ${section("async function lvOpen(","window.__lvOpen=")}
    return {LV,lvOpen,lvLoad,lastReport};
  `)(get,tile);
  const load=async p=>{get("lvImg").onload();await p};
  await load(run.lvOpen("V4"));
  assert.equal(get("lvImg").src,"B");
  assert.equal(run.LV.tiles[0].val,"+2");
  await load(run.lvLoad(0));
  assert.equal(run.LV.tiles.length,0);
  await load(run.lvLoad(1));
  assert.equal(run.LV.tiles[0].val,"+2");
  run.lastReport.layoutPages=0;
  await load(run.lvOpen(null));
  assert.equal(get("lvImg").src,"B");
  run.lastReport.measured_image=0;
  await load(run.lvOpen(null));
  assert.equal(get("lvImg").src,"A");
  assert.equal(run.LV.tiles[0].val,"+2");
});

await kase("V712-35","an open viewer drops old values on a replacement report",async()=>{
  const LV={on:true,tiles:[{k:"V4",val:"+2"}]};
  const render=new Function("LV",`
    const window={},report={appendChild(){}},testOnly=()=>{},card=()=>{},el=()=>{};
    const lvClose=()=>{LV.on=false;},toast=()=>{};
    ${section("function render(d)","  // 7.2: order of the top")}
    }
    return render;
  `)(LV);
  render({_serialMismatch:true,stemi:{criterion:"Different recordings",reasoning:"No reading"}});
  assert.equal(LV.on,false);
});
