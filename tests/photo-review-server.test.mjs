// Offline edge-function checks. No ECG photos, real codes or external requests.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(process.argv[2] || path.join(here, ".."));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),"eqg-photos-"));
const env = {APP_ACCESS_CODE:"team", ANTHROPIC_API_KEY:"stand-in", CLAUDE_MODEL:"main", CLAUDE_ORIENT_MODEL:"fast"};
globalThis.Netlify = { env: {get:k=>env[k]} };
const calls = [], replies = {};
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body), response = replies[body.model];
  calls.push({url, model:body.model, data:body.messages[0].content.filter(x=>x.type==="image").map(x=>x.source.data)});
  if (typeof response==="function") return response(body,init.signal);
  if (response === false) return new Response("upstream detail",{status:503});
  return Response.json({content:[{type:"text",text:typeof response==="string"?response:JSON.stringify(response)}]});
};
const images = ["AAAA","BBBB","CCCC","DDDD","EEEE"].map(data=>({media_type:"image/jpeg",data}));
const corners = [[0.06,0.08],[0.88,0.06],[0.94,0.81],[0.09,0.91]];
const sample = {rotation:0, corners, speed:25, gain:10, layout:"s61", kind:"limb", date:"2027-01-01",time:"14:20",group:1,quality:"ok"};
const set = (entries, patient="same") => ({patient, photos:entries.map((x,i)=>({...sample, ...x, photo:i+1}))});
let n=0;
async function check(name,fn){await fn();console.log("PASS",name);n++;}
try {
  fs.cpSync(path.join(here,"stubs/blobs"),path.join(tmp,"node_modules/@netlify/blobs"),{recursive:true});
  fs.copyFileSync(path.join(source,"netlify/edge-functions/read.js"),path.join(tmp,"read.mjs"));
  const edge=(await import(pathToFileURL(path.join(tmp,"read.mjs")))).default;
  async function post(ims,code="team"){
    const r=await edge(new Request("http://app.test/api/read",{method:"POST",headers:{"content-type":"application/json","x-access-code":code},body:JSON.stringify({photoReview:true,images:ims})}));
    return {status:r.status,data:await r.json()};
  }
  async function review(a,b,count=a.photos?.length||1){
    calls.length=0;
    replies.fast=a;replies.main=b;
    const r=await post(images.slice(0,count));
    assert.equal(r.status,200);
    assert.equal(calls.length,2);
    assert.deepEqual(calls.map(x=>x.model),["fast","main"]);
    assert.deepEqual(calls[1].data,calls[0].data.slice().reverse());
    assert.ok(calls.every(x=>x.url==="https://api.anthropic.com/v1/messages"));
    return r.data;
  }
  await check("one to five thumbnails, access code required", async()=>{
    assert.equal((await post(images,"")).status,401);
    for(const bad of [null, [], images.concat(images[0]), [{media_type:"image/jpeg",data:""}]])assert.equal((await post(bad)).status,400);
    assert.equal(calls.length,0);
  });
  await check("two pages in reverse order plus a later ECG, independent turns", async()=>{
    const chest={kind:"chest",rotation:90}, limb={rotation:180};
    const latest={kind:"full",rotation:270,time:"14:35:01",group:2,layout:"s34",speed:50,gain:20};
    const r=await review(set([chest,limb,latest]),set([{...latest,group:1},{...limb,group:2},{...chest,group:2}]));
    assert.equal(r.checked,2);assert.equal(r.patient,"same");
    assert.deepEqual(r.photos.map(p=>p.group),[1,1,3]);
    assert.deepEqual(r.photos.map(p=>p.rotation),[90,180,270]);
    assert.deepEqual(r.photos.map(p=>p.time),["14:20","14:20","14:35:01"]);
    assert.deepEqual(r.photos[2],{...sample,...latest,group:3});
  });
  await check("five overlapping photos grouped without exposing identifiers",async()=>{
    const rows=[{}, {kind:"chest"},...Array(3).fill({kind:"detail",time:null,corners:null})];
    const a=set(rows,"unknown");a.name="SYNTHETIC";a.photos[1].patientID="SYNTHETIC";
    const r=await review(a,set(rows.slice().reverse()));
    assert.equal(r.patient,"unknown");assert.deepEqual(r.photos.map(p=>p.group),[1,1,1,1,1]);
    assert.equal(r.photos[2].time,null);
    assert.ok(!JSON.stringify(r).includes("SYNTHETIC"));
  });
  await check("a single patient conflict blocks even when the second answer is missing",async()=>{
    for(const b of [false,set([{},{}])]){
      const r=await review(set([{},{}],"conflict"),b);
      assert.equal(r.patient,"conflict");
      assert.ok(r.photos.every(p=>p.group===null && p.rotation===null && p.speed===null && p.corners===null));
    }
  });
  await check("a disagreement on turn or paper settings never yields an automatic suggestion",async()=>{
    const r=await review(set([{}]),set([{rotation:180,speed:50,gain:20,layout:"c34"}]));
    for(const field of ["rotation","speed","gain","layout","corners"])assert.equal(r.photos[0][field],null);
  });
  await check("unrecognized values and invalid date and time are excluded",async()=>{
    const a=set([{rotation:"0", speed:"25", gain:7, layout:"other", kind:"text", time:"24:03",date:"2027-02-29",group:0}]);
    const p=(await review(a,a)).photos[0];
    for(const key of ["rotation","speed","gain","layout","time","date","group"])assert.equal(p[key],null);
    assert.equal(p.kind,"unknown");
  });
  await check("interleaved recordings and contradictory groups cannot become one reading",async()=>{
    const a=set([{}, {time:"14:31",group:2}, {}]);
    assert.deepEqual((await review(a,a)).photos.map(p=>p.group),[1,2,1]);
    for(const field of [{time:"15:33"},{date:"2027-01-02"},{gain:20},{speed:50},{layout:"s32"}]){
      const r=await review(set([{},field]),set([field,{}]));
      assert.ok(r.photos.every(p=>p.group===null));
      const disagreement=await review(set([{},field]),set([{},{}]));
      assert.ok(disagreement.photos.every(p=>p.group===null));
    }
    const r=await review(set([{},{}]),set([{},{group:2}]));
    assert.ok(r.photos.every(p=>p.group===null));
  });
  await check("glare and unreadable warnings survive and do not authorize a transform",async()=>{
    for(const quality of ["glare","unreadable"]){
      const p=(await review(set([{}]),set([{quality}]))).photos[0];
      assert.equal(p.quality,quality);assert.equal(p.rotation,null);assert.equal(p.group,null);
    }
  });
  await check("blur is advisory and preserves agreed paper settings and orientation",async()=>{
    for(const [left,right] of [["blur","ok"],["ok","blur"],["blur","blur"]]){
      const photo={...sample,rotation:90,speed:50,gain:20,layout:"s34",kind:"full"};
      const r=await review(set([{...photo,quality:left}]),set([{...photo,quality:right}]));
      assert.equal(r.checked,2);
      assert.deepEqual(r.photos[0],{...photo,quality:"blur",group:null});
    }
  });
  await check("blur never supplies a missing or uncertain reader's metadata",async()=>{
    const blur=set([{quality:"blur"}]);
    for(const other of [false,set([{quality:"unknown"}]),set([{quality:null}])]){
      const r=await review(blur,other);
      assert.equal(r.checked,other?2:1);
      assert.deepEqual(r.photos[0],{quality:"blur",rotation:null,corners:null,kind:"unknown",speed:null,gain:null,
        group:null,layout:null,time:null,date:null});
    }
    const p=(await review(blur,set([{rotation:270,speed:50,layout:"c34",time:"16:30"}]))).photos[0];
    assert.equal(p.quality,"blur");assert.equal(p.gain,10);
    for(const key of ["rotation","corners","speed","layout","time","group"])assert.equal(p[key],null);
  });
  await check("blur cannot conceal glare, unreadability or a patient conflict",async()=>{
    const blur=set([{quality:"blur"}]);
    for(const quality of ["glare","unreadable"]){
      const block=set([{quality}]);
      for(const pair of [[blur,block],[block,blur]]){
        const p=(await review(...pair)).photos[0];
        assert.equal(p.quality,quality);assert.equal(p.rotation,null);assert.equal(p.gain,null);assert.equal(p.corners,null);
      }
    }
    const mismatch=await review(set([{},{}],"conflict"),set([{quality:"blur"},{}]));
    assert.equal(mismatch.patient,"conflict");
    assert.ok(mismatch.photos.every(p=>p.group===null&&p.rotation===null&&p.layout===null));
  });
  await check("a blur warning stays with its page and asks for manual grouping",async()=>{
    const r=await review(set([{}, {kind:"chest",rotation:180}]),set([{kind:"chest",rotation:180,quality:"blur"},{}]));
    assert.deepEqual(r.photos.map(p=>[p.quality,p.rotation,p.group]),[["ok",0,null],["blur",180,null]]);
  });
  await check("quadrilateral agreement, screen order, geometry and bounds",async()=>{
    const a=set([{}]);
    const close=corners.map(([x,y])=>[x+.01,y]);
    assert.ok((await review(a,set([{corners:close}]))).photos[0].corners);
    assert.equal((await review(a,set([{corners:corners.map(([x,y])=>[x+.04,y])}]))).photos[0].corners,null);
    for(const bad of [null, [],[...corners].reverse(),[[0,.1],...corners.slice(1)],[[.1,.1],[.1,.2],[.2,.2],[.2,.1]],[corners[2],corners[3],corners[0],corners[1]]]){
      const b=set([{corners:bad}]);assert.equal((await review(b,b)).photos[0].corners,null);
    }
  });
  await check("missing or duplicate rows cannot shift a suggestion to another photo",async()=>{
    const a=set([{},{}]);
    for(const bad of [false,"invalid response",set([{}]),{photos:[a.photos[0],a.photos[0]]}]){
      const r=await review(a,bad);
      assert.equal(r.checked,1);assert.equal(r.patient,"unknown");
      assert.ok(r.photos.every(p=>p.rotation===null && p.group===null && p.corners===null));
      assert.ok(!JSON.stringify(r).includes("upstream detail"));
    }
    assert.equal((await review(false,false)).checked,0);
  });
  // Fire the real deadline callbacks without waiting 18 s. A stalled response
  // deliberately ignores AbortSignal to test the upper bound on the whole check.
  async function deadline(fast,main,attempts){
    const {setTimeout,clearTimeout}=globalThis,timers=new Set(),created=[];
    globalThis.setTimeout=(fn,ms)=>{const timer={fn,ms};created.push(timer);timers.add(timer);return timer;};
    globalThis.clearTimeout=timer=>timers.delete(timer);
    try{
      replies.fast=fast;replies.main=main;calls.length=0;
      const request=post(images.slice(0,2));
      await new Promise(setImmediate);
      assert.equal(calls.length,attempts);
      assert.deepEqual(created.map(t=>t.ms),[18000,18000],"One deadline per reader, including retries");
      for(const t of [...timers])t.fn();
      await new Promise(setImmediate);
      const result=await Promise.race([request,Promise.resolve(null)]);
      assert.ok(result,"Review must settle even when a response body hangs");
      assert.equal(result.status,200);
      assert.equal(timers.size,0,"All timers cleared after completion or timeout");
      return result.data;
    }finally{Object.assign(globalThis,{setTimeout,clearTimeout});}
  }
  const hang=()=>new Promise(()=>{});
  await check("a hung JSON body cannot hide the other reader's patient conflict",async()=>{
    let pending;
    const r=await deadline(set([{},{}],"conflict"),(_,signal)=>{pending=signal;return {status:200,ok:true,json:hang};},2);
    assert.ok(pending.aborted);
    assert.equal(r.patient,"conflict");assert.equal(r.checked,1);
    assert.ok(r.photos.every(p=>p.rotation===null&&p.group===null));
  });
  await check("an effort retry reuses the original deadline and preserves the other reader's warning",async()=>{
    const signals=[];
    const r=await deadline((body,signal)=>{
      signals.push(signal);
      return body.output_config?new Response("unsupported effort",{status:400}):hang();
    },set([{quality:"glare"},{}]),3);
    assert.equal(signals[0],signals[1]);assert.ok(signals[0].aborted);
    assert.equal(r.checked,1);assert.equal(r.photos[1].quality,"glare");
    assert.ok(r.photos.every(p=>p.group===null&&p.gain===null));
  });
  await check("both checks time out without authorizing defaults or leaking a timer",async()=>{
    const r=await deadline(hang,()=>({status:400,text:hang}),2);
    assert.equal(r.checked,0);assert.equal(r.patient,"unknown");
    assert.ok(r.photos.every(p=>p.group===null&&p.speed===null&&p.rotation===null));
  });
  assert.equal(globalThis.__BLOBS.size,0,"No photos or answers saved");
  console.log(n,"photo review tests passed");
} finally {
  fs.rmSync(tmp,{recursive:true,force:true});
}
