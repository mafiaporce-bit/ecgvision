// Offline session tests. Use the actual page functions with synthetic files and a
// local substitute for storage, camera events, job replies and display updates.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { File } from "node:buffer";
import { webcrypto as crypto } from "node:crypto";
import { report as answer, LEADS } from "./harness.mjs";

const lines = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8")
  .split("<script>")[1].split("</script>")[0].split("\n");
function block(name) {
  const start = lines.findIndex(s => ["  function "+name+"(", "  async function "+name+"(",
    "  const "+name+"=", "  let "+name+"=", "  "+name+"="].some(prefix => s.startsWith(prefix)));
  assert.ok(start >= 0, "Missing page declaration " + name);
  let code = "";
  for (const line of lines.slice(start)) {
    code += line + "\n";
    if (!/[};]/.test(line)) continue;
    try { new vm.Script(code); } catch { continue; }
    return code;
  }
  throw Error("Incomplete declaration " + name);
}
const mocks = new Set(("buildPrompt render refresh setStatus monStart monUpdate monStop syncPick track logRead logUpdate " +
  "bgThorough lookStart lookCancel bgCancel renderThumbs pollJob leadInventory stjCheck toast zoomFor dropUpload codeForPhotos " +
  "askName prewarm gate upUI uploadPct").split(" "));
const functions = lines.map(s => s.match(/^  (?:async )?function (\w+)\(/)?.[1]).filter(n => n && !mocks.has(n));
const names = ("APP_VERSION refreshHook store mmTxt OMNI Q_BAD RC_TXT RID_CH PRICE rateNum drop files fileEpoch FID ptNow " +
  "samePt cfgNow hashOf blocked LEADS EIN TC CG MIMIC_RE CONTIG TERR soloInfo readMode forceRead FP timeTxt LEAD_RE normLead " +
  "lateDone DEC_TXT lookF S arr el SESS TAB sessLive withinMs photoSave orienting readClock reEvalHook window.__settingsChanged " +
  "window.__fpCarry clearBtn.onclick").split(" ");
// These reading helpers were added in 7.13.4 (and qrsTxt, stjWait, and the Undo state of New patient in 7.15). Load them when
// testing a revision that defines them.
for (const name of ["decimalSeconds","clearQrs","qrsTxt","stjWait","pageEmpty"]) if (lines.some(l=>l.startsWith("  const "+name+"="))) names.push(name);
if (lines.some(l=>l.startsWith("  let undoSnap="))) names.unshift("undoSnap");
const script = new vm.Script([...new Set(functions),...names].map(block).join("\n"));
const wait = () => new Promise(resolve => setImmediate(resolve));
function gate() {
  let release;
  const promise = new Promise(done => { release = done; });
  return { release, promise };
}
const file = tag => new File([tag], tag+".jpg", {type:"image/jpeg"});
function open({mem = new Map(), storage = new Map(), raw = answer(), age = "55", sex = "Male", dbl = false} = {}) {
  const ui = {}, log = [], noop = () => {};
  const $ = k => ui[k] ??= {hidden:true, value:"", checked:false, classList:{toggle:noop}, appendChild:noop,
    append:noop, insertBefore:noop, scrollIntoView:noop, querySelectorAll:()=>[], remove:noop};
  const env = vm.createContext({
    localStorage:{getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)},
    idb:{get:async k=>mem.get(k), set:async(k,v)=>mem.set(k,v), del:async k=>mem.delete(k)},
    window:{scrollTo:noop, __restored:noop, crypto}, crypto, File, Blob, AbortController, navigator:{onLine:true},
    document:{getElementById:$, createElement:()=>$("element"), querySelectorAll:()=>[]},
    setTimeout:(f,n)=>setTimeout(f,n).unref(), clearTimeout, clearInterval, setInterval:noop, $, cx:{}, isNetlify:true,
    buildPrompt:()=>"scripted", log, raw, fa:file("A"), fb:file("B"), refresh:noop, setStatus:s=>log.push(s),
    monStart:noop, monUpdate:noop, monStop:noop, syncPick:noop, track:noop, logRead:noop, logUpdate:noop,
    bgThorough:fast=>{ env.bg={fast}; log.push("thorough"); }, lookStart:noop, lookCancel:noop, bgCancel:()=>{env.bg=null;},
    renderThumbs:noop, pollJob:async()=>structuredClone(raw), leadInventory:async()=>LEADS, stjCheck:async()=>({none:true,found:false}),
    toast:noop, zoomFor:async()=>({imgs:[]}), dropUpload:noop, askName:noop, upUI:noop, uploadPct:()=>null, gate:noop,
    prewarm:noop, bg:null, lk:null, zoomCache:null, stjCache:null, invCache:null,
    render:d=>{$("report").hidden=false; log.push("render "+d.stemi.decision);}
  });
  const js = s => vm.runInContext(s,env);
  script.runInContext(env);
  storage.set("eqg-code","team");
  $("age").value=age; $("sex").value=sex; $("dblChk").checked=dbl;
  js('sample={async json(){log.push("read");return structuredAnswer();}}; imagesOK=true;');
  env.structuredAnswer=()=>structuredClone(env.raw);
  return { $,js,mem,storage,env,log };
}
async function pending(opts) {
  const x=open(opts), h=[await x.js("fpOf(fa)")];
  x.mem.set("photos",{owner:"initial",files:[x.env.fa],h});
  x.storage.set("eqg-sess",JSON.stringify({age:"55",sex:"Male",owner:"initial",at:Date.now(),
    pend:{ids:["jobAAA"],run:"A",startedAt:Date.now(),mode:"fast",dbl:false,h}}));
  return x;
}
async function kase(id,title,test) {
  if (process.argv[2] && process.argv[2]!==id) return;
  await test();
  console.log("PASS", id, title);
}

await kase("V711-01", "recovery rejects a replaced photo", async () => {
  const x=await pending(), stj=gate(), entered=gate();
  x.env.stjCheck=()=>{entered.release();return stj.promise;};
  const reading=x.js("restoreSession()");
  await entered.promise;
  x.js("files.splice(0,1);photosChanged();files.push(fb);photosChanged()");
  stj.release({none:true,found:false});
  await reading;
  assert.equal(x.js("files[0].name"),"B.jpg");
  assert.ok(x.js("!lastReport && report.hidden && !sessGet().report"),"A was published on B");
});

await kase("V711-02", "pending side checks never enter the cache", async () => {
  const x=open(), delayed=gate();
  x.env.stjCheck=()=>delayed.promise;
  // Keep the shortened table deadline alive even if the scripted reply arrives late.
  x.env.setTimeout=(f,n)=>n===6000?setTimeout(f,5):setTimeout(f,n).unref();
  const read=x.js('sessReady=true;files.push(fa);runRead("fast")');
  await read; await new Promise(r=>setTimeout(r,10));
  const d=x.js("lastReport"), key=d._fpKey;
  assert.ok(d._late.includes("stj"));
  assert.ok(!await x.js("cacheGet(lastReport._fpKey)"), "provisional NO was cached");
  x.mem.set("readcache",[{k:key,at:Date.now(),data:d}]);
  assert.ok(!await x.js("cacheGet(lastReport._fpKey)"),"old pending entry was reused");
  x.js('clearBtn.onclick();$("age").value="55";$("sex").value="Male";files.push(fa);photosChanged()');
  const t=Object.fromEntries(LEADS.map(k=>[k,["V4","V5"].includes(k)?2:0]));
  const check={found:true,img:0,stj:t,a:t,b:t,same:false};
  delayed.release(check); x.env.stjCheck=async()=>check;
  await x.js('runRead("fast")');
  assert.equal(x.js("lastReport.stemi.decision"),"met");
  assert.equal(x.js("lastReport._stjVerified.length"),12);
});

await kase("V711-03", "retry hides stale answers and restores checks", async () => {
  for(const edit of [false,true]){
    const x=open({age:edit?"45":"55",raw:answer({L:edit?{V2:2,V3:2}:{II:1,III:1}})});
    await x.js('sessReady=true;files.push(fa);runRead("fast")');
    if(edit){
      x.env.thor=await x.js('settleReads([structuredAnswer()],"thorough",Date.now())');
      x.js("bgCancel();joinFast(thor,lastReport);thor._key=lastReport._key;lastReport=thor;render(lastReport)");
      assert.equal(x.js("lastReport._confirmedYes"),true);
    }else assert.match(x.js("handoverText(lastReport)"),/POSSIBLE STEMI/);
    const entered=gate(), slow=gate();
    x.env.submit=async()=>{entered.release();await slow.promise;throw {code:"server"};};
    const pending=x.js('forceRead=true;sample.json=submit;runRead("fast")');
    await entered.promise;
    if(edit)x.js('$("age").value="35";reEvalHook()');
    assert.ok(x.js("report.hidden && !lastReport"),"old decision still available while replacing");
    slow.release();await pending;
    assert.equal(x.$("report").hidden,false);
    if(edit)assert.notEqual(x.js("lastReport.stemi.decision"),"met");
    else assert.match(x.js("handoverText(lastReport)"),/POSSIBLE STEMI/);
  }
});

await kase("V711-32", "blank age survives reopening", async () => {
  const x=await pending();
  x.js([block("window.__claim"),block("gate"),block("syncPick"),block('$("ageDone").onclick'),
    'const MALE="M",FEMALE="F",draft="";sheetClose=()=>{};sessReady=true;busy=true;',
    'sessPut({...sessGet(),owner:TAB});$("ageDone").onclick()'].join("\n"));
  x.mem.get("photos").owner=x.js("TAB");
  assert.equal(x.$("age").value,"");
  const y=open({...x,age:"",sex:"",raw:answer({L:{V2:2,V3:2}})});
  await y.js("restoreSession()");
  assert.equal(y.$("age").value,"");
  assert.ok(y.js("!lastReport && report.hidden"));
});

await kase("V711-36", "cancelled capture cannot replace the new preview", async () => {
  const x=open(), waiting=[];
  x.env.Image=class {constructor(){waiting.push(this);}};
  x.env.URL=URL;
  x.env.window.__rdQueue=()=>{};
  x.js(["camStream=null;lvlH=null;", ...["gc","LIMB6","LAYOUTS","pageLeads","leadTxt","gcPgTxt",'$("camUse").onclick'].map(block),
    'gcPreview=()=>{};quality=()=>({});store.set("eqg-layout",JSON.stringify({id:"s34"}));'].join("\n"));
  x.js('files.push(fa);gcOpen(true);gcGot(fa,null);camClose();clearBtn.onclick();$("age").value="35";$("sex").value="Female";gcOpen(true);gcGot(fb,null)');
  waiting[1].onload(); waiting[0].onload();
  x.js('gcAccept();$("camUse").onclick()');
  assert.equal(x.js("files[0].name"),"B.jpg");
});

await kase("V711-14", "a second reopen retains the job", async () => {
  // A second tab changes the photos. The first tab then starts a new patient and
  // closes before its delayed photo save. The old tab ID alone cannot identify a photo.
  // Observe the first photo write, including a wrong one. A 360 ms delay can expire mid-save.
  const deadline=async promise=>{
    let timer;
    try { await Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error("photo operation timed out")),10000);
    })]); } finally { clearTimeout(timer); }
  };
  const photoWrite=x=>{
    const done=gate(), put=x.env.idb.set;
    x.env.idb.set=async(k,v)=>{
      const result=await put(k,v);
      if(k==="photos"){x.env.idb.set=put;done.release();}
      return result;
    };
    return done.promise;
  };
  const a=open(), b=open({...a,age:"",sex:""});
  const savedA=photoWrite(a);
  a.js('sessReady=true;sessPatient();files.push(fa);photosChanged();sessPhotos()');
  await deadline(savedA);
  await b.js("restoreSession()");
  assert.equal(b.js("files[0].name"),"A.jpg");
  const savedB=photoWrite(b);
  b.js("sessReady=true;files.splice(0,1);photosChanged();files.push(fb);photosChanged();sessPhotos()");
  await deadline(savedB);
  assert.equal(a.mem.get("photos").files[0].name,"B.jpg");
  a.js('clearBtn.onclick();$("age").value="35";$("sex").value="Female";sessClaim();sessPatient()');
  const c=open({...a,age:"",sex:""});
  await c.js("restoreSession()");
  assert.equal(c.$("age").value,"35");
  assert.equal(c.js("files.length"),0,"stale photo came back under a new patient");

  // An old hash callback must not label its file with the new set's owner.
  const old=open(), hash=gate(), computing=gate();
  old.env.waitHash=()=>{computing.release();return hash.promise;};
  old.js('sessReady=true;sessPatient();files.push(fa);photosChanged();fpOf=waitHash;sessPhotos()');
  await deadline(computing.promise);
  old.js('files.splice(0,1,fb);photosChanged();sessPhotos()');
  hash.release("A");await wait();
  assert.ok(!old.mem.has("photos"),"late save wrote the replaced file");

  // Clear age while polling, close before the job returns, then reopen again.
  const p=await pending(), entered=gate(), held=gate();
  p.env.pollJob=()=>{entered.release();return held.promise;};
  p.js([block("window.__claim"),block("gate"),block("syncPick"),block('$("ageDone").onclick'),
    'const MALE="M",FEMALE="F",draft="";sheetClose=()=>{};'].join("\n"));
  const inFlight=p.js("restoreSession()");
  await entered.promise;
  p.js('$("ageDone").onclick()');
  const reopened=open({...p,age:"",sex:"",raw:answer({L:{V2:2,V3:2}})});
  await reopened.js("restoreSession()");
  assert.equal(reopened.$("age").value,"","cleared age returned during repeated pickup");
  assert.ok(reopened.js("!lastReport && report.hidden"));
  held.release(answer());await inFlight;

  const x=await pending(), delayed=gate(), polling=gate();
  x.env.pollJob=()=>{polling.release();return delayed.promise;};
  const first=x.js("restoreSession()");
  await polling.promise;
  const y=open(x);
  await y.js("restoreSession()");
  assert.equal(y.js("files.length"),1);
  assert.equal(y.js("lastReport?.stemi.decision"),"not_met");
  delayed.release(answer());await first;
  assert.equal(y.js("sessGet().owner===TAB"),true);
});

await kase("V711-15", "single read cannot impersonate Double-check", async () => {
  for(const pickup of [true,false]){
    const x=await pending({dbl:pickup});
    if(pickup)await x.js("restoreSession()");
    else{
      await x.js('sessReady=true;files.push(fa);runRead("fast")');
      x.$("dblChk").checked=true;
      x.js("reEvalHook()");
    }
    assert.equal(x.js("JSON.parse(lastReport._key).dbl"),false);
    x.log.length=0;
    await x.js('runRead("fast")');
    assert.equal(x.log.filter(v=>v==="read").length,2);
    assert.ok(x.js("lastReport._double"));
  }
});

await kase("V711-16", "finished pickup is reusable", async () => {
  const x=await pending();
  await x.js("restoreSession()");
  const rid=x.js("lastReport._rid");
  await new Promise(r=>setTimeout(r,15));
  x.env.raw=answer({L:{II:2,III:2}});
  x.env.again=file("A");
  await x.js('sessReady=true;clearBtn.onclick();$("age").value="55";$("sex").value="Male";files.push(again);photosChanged();runRead("fast")');
  assert.ok(!x.log.includes("read"),"recovery caused another job");
  assert.equal(x.js("lastReport._rid"),rid);
  assert.equal(x.js("lastReport.stemi.decision"),"not_met");
});

await kase("V711-17", "manual rotation invalidates the old reading", async () => {
  for(const auto of [false,true]){
    const x=open();
    x.js([block("cleared"),block("upright")].join("\n"));
    await x.js('sessReady=true;files.push(fa);runRead("fast")');
    await new Promise(r=>setTimeout(r,15));
    const old=await x.js("fpOf(fa)");
    x.env.document.createElement=()=>({
      getContext:()=>({translate(){},rotate(){},drawImage(){}}),
      toBlob:fn=>fn(new Blob(["rotated"]))
    });
    x.env.auto=auto;
    await x.js("rotateFile(fa,{width:2,height:1},90,auto)");
    const current=await x.js("fpOf(files[0])");
    if(auto){assert.equal(current,old);continue;}
    assert.ok(x.js("!lastReport && report.hidden"),"old answer visible after correction");
    assert.notEqual(current,old);
    x.env.raw=answer({L:{II:2,III:2}});
    await x.js('runRead("fast")');
    assert.equal(x.log.filter(v=>v==="read").length,2);
    assert.equal(x.js("lastReport.stemi.decision"),"met");
  }
});

await kase("V711-18", "patient details required at dispatch", async () => {
  for(const upload of [false,true]){
    const x=open(), entered=gate(), held=gate();
    const pause=()=>{entered.release();return held.promise;};
    if(upload){
      Object.assign(x.env.document,{addEventListener(){},removeEventListener(){}});
      x.env.fetch=async()=>{x.log.push("read");return {status:503,ok:false,json:async()=>({})};};
      x.env.up=pause;
      x.js(block("raceAbort")+";shrinkCached=async img=>img;uploadImgs=up;sample=netlifySample();");
    }else x.env.zoomFor=pause;
    const read=x.js('sessReady=true;files.push(fa);runRead("fast")');
    await entered.promise;
    x.$("age").value="";held.release(upload?"uploadA":{imgs:[]});await read;
    assert.ok(!x.log.includes("read"),"read dispatched with no age");
  }
  const x=await pending({raw:answer({L:{II:2,III:2}})});
  await x.js("restoreSession()");
  x.js('sessPut({...sessGet(),age:""})');
  const y=open({...x,age:"",sex:""});
  await y.js("restoreSession()");
  assert.ok(!y.log.includes("thorough") && y.$("report").hidden);
  y.js('$("age").value="55";reEvalHook()');
  assert.ok(y.log.includes("thorough"),"check did not resume when age returned");
});

await kase("V712-04", "an edit keeps the safer nested Double-check result", async () => {
  const x = open({age: "35", dbl: true});
  x.env.raws = [answer({L: {V2: 2.5, V3: 2.5, V5: -1}, omi: ["Precordial swirl"]}), answer({L: {V5: -1}})];
  x.env.th = answer();
  x.js('files.push(fa);sessReady=true');
  x.env.fast = await x.js('settleReads(raws,"fast",Date.now())');
  assert.ok(x.js("needsThorough(fast)"));
  x.js('lastReport=finishRead(expandCompact(th),"thorough",Date.now());joinFast(lastReport,fast);report.hidden=false');
  assert.equal(x.js("lastReport.stemi.decision"), "consult");
  x.$("age").value = "36";
  x.js("reEvalHook()");
  assert.equal(x.js("lastReport.stemi.decision"), "consult");
});

await kase("V712-11", "rotation cannot copy old pixels into a replacement file", async()=>{
  const x=open(), queue=[];
  x.env.URL=URL;
  x.env.Image=class {constructor(){this.tag=queue.length?"B":"A";this.width=2;this.height=1;queue.push(this);}};
  x.js(["rotFile","rotPre","cleared","upright",'$("rotDone").onclick'].map(block).join("\n")+";rotDraw=()=>{};");
  x.env.document.createElement=()=>{let seen;return {
    getContext:()=>({translate(){},rotate(){},drawImage(img){seen=img.tag;}}),
    toBlob:fn=>fn(new Blob([seen]))
  }};
  x.js('sessReady=true;files.push(fa);rotOpen(fa,false);clearBtn.onclick();$("age").value="35";$("sex").value="Female";files.push(fb);photosChanged();rotOpen(fb,false);');
  queue[1].onload();queue[0].onload();
  x.js('rotDeg=90;$("rotDone").onclick();');
  await wait();
  assert.equal(await x.js("files[0].text()"),"B");
});

await kase("V712-12","provisional photo YES stays out of the cache after New patient",async()=>{
  const x=open({raw:answer({L:{II:2,III:2}})}), run=[];
  x.env.setTimeout=(f,n)=>{if(n===0){run.push(f);return 0;}return setTimeout(f,n).unref();};
  await x.js('sessReady=true;files.push(fa);runRead("fast")');
  assert.match(x.js("handoverText(lastReport)"),/POSSIBLE STEMI/);
  x.js('clearBtn.onclick()');
  while(run.length)await run.shift()();
  await x.js('$("age").value="55";$("sex").value="Male";files.push(fa);photosChanged();runRead("fast")');
  assert.match(x.js("handoverText(lastReport)"),/POSSIBLE STEMI/);
  assert.equal(x.log.filter(t=>t==="thorough").length,2);
});

await kase("V712-13","restored result requires matching paper settings",async()=>{
  const raw={...answer({L:{V4:1,V5:1}}),cal:null};
  const x=open({raw,dbl:true}),b=open({...x,dbl:true});
  x.storage.set("eqg-paper",JSON.stringify({speed:25,gain:20}));
  await x.js('sessReady=true;files.push(fa);photosChanged();sessPhotos();runRead("fast")');
  await new Promise(r=>setTimeout(r,340));
  assert.equal(x.js("lastReport.stemi.decision"),"not_met");
  b.js('sessReady=true;store.set("eqg-paper",JSON.stringify({speed:25,gain:10}));window.__settingsChanged()');
  const y=open({...x,age:"",sex:"",raw,dbl:true});
  await y.js("restoreSession()");
  assert.equal(y.js("paperGet().gain"),10);
  assert.ok(y.js("!lastReport && report.hidden"),"stale gain result was recovered");
  await y.js('sessReady=true;runRead("fast")');
  assert.equal(y.js("lastReport.stemi.decision"),"met");
});

await kase("V712-14", "a cache hit retains the original log entry",async()=>{
  const x=open(), sent=[],nodes=[];
  x.env.record=async(method,body)=>{sent.push(body);return {id:"log"+sent.length};};
  x.env.document.createElement=()=>{const n={appendChild(){},append(){},insertBefore(){},setAttribute(){},querySelectorAll:()=>[]}; nodes.push(n);return n;};
  x.js(block("logRead")+";api=record;");
  await x.js('sessReady=true;files.push(fa);runRead("fast")');
  await new Promise(r=>setTimeout(r,15));
  assert.equal(x.js("lastReport._logId"),"log1");
  const id=x.js("lastReport._rid");
  await x.js('clearBtn.onclick();$("age").value="55";$("sex").value="Male";files.push(fa);photosChanged();runRead("fast")');
  assert.equal(x.js("lastReport._rid"),id);
  x.js("reviewCard(lastReport)");
  await nodes.find(n=>n.textContent==="Not STEMI").onclick();
  assert.deepEqual(sent.map(s=>s.verdict),["log","reference"]);
  assert.equal(sent.at(-1).id,"log1");
  // A late successful log must update the stored copy even after the timer has fired.
  const y=open(), delayed=gate();
  y.env.record=()=>delayed.promise;
  y.env.idb.linkLog=(rid,at,id)=>{ // run the page's update with a local stand-in for one read/write transaction
    const code=block("idb"),start=code.indexOf("const linkLog="),end=code.indexOf("return {linkLog",start);
    const tx=async(mode,edit)=>{
      assert.equal(mode,"readwrite");
      const q={result:structuredClone(y.mem.get("readcache"))};
      edit({get:()=>q,put:(v,k)=>y.mem.set(k,v)});
      q.onsuccess();
    };
    return new Function("tx","RC",code.slice(start,end)+";return linkLog;")(tx,"readcache")(rid,at,id);
  };
  y.js(block("logRead")+";api=record;");
  await y.js('sessReady=true;files.push(fa);runRead("fast")');
  await new Promise(r=>setTimeout(r,15));
  const old=y.mem.get("readcache")[0];
  assert.ok(!old.data._logId);
  y.js('lastReport._fpKey=null'); // an age edit detaches the original result from its cache key
  const original=y.js('lastReport._logP');
  await y.js('clearBtn.onclick();$("age").value="55";$("sex").value="Male";files.push(fa);photosChanged();runRead("fast")');
  assert.equal(y.js("lastReport._rid"),old.data._rid);
  delayed.release({id:"late"});
  await original;
  await y.js('lastReport._logP');
  assert.equal(y.mem.get("readcache")[0].at,old.at);
  assert.equal(y.mem.get("readcache")[0].data._logId,"late");
  assert.equal(y.js("sessGet().report.data._logId"),"late");
  assert.equal(y.js("lastReport._logId"),"late");
  // A cache lookup can already be in flight when the log response arrives.
  const z=open(), reply=gate(), link=gate();
  z.env.record=()=>reply.promise;
  z.env.idb.linkLog=()=>link.promise;
  z.js(block("logRead")+";api=record;");
  await z.js('sessReady=true;files.push(fa);runRead("fast")');
  await new Promise(r=>setTimeout(r,15));
  z.env.entry=structuredClone(z.mem.get("readcache")[0]);
  assert.ok(!z.env.entry.data._logId);
  const done=z.js('lastReport._logP');
  reply.release({id:"linking"});
  await wait();
  z.js("showCached(entry,entry.k)");
  assert.equal(z.js("lastReport._logId"),"linking");
  assert.equal(z.js("sessGet().report.data._logId"),"linking");
  link.release();
  await done;
  assert.equal(z.js("logRead.pending.size"),0);
});

await kase("V712-36", "a completed table survives a long hold without age", async () => {
  const t=Object.fromEntries(LEADS.map(k=>[k,["V4","V5"].includes(k)?2:0]));
  const table={found:true, img:0, stj:t, a:t, b:t, same:false};
  for (const replaced of [false,true]) {
    const x=open(), late=gate(), due=[];
    x.env.stjCheck=()=>late.promise;
    x.env.setTimeout=(fn,ms)=>{
      if(ms===6000)return setImmediate(fn);
      if(ms===1500){due.push(fn);return 0;}
      return setTimeout(fn,ms).unref();
    };
    await x.js('sessReady=true;files.push(fa);runRead("fast")');
    assert.equal(x.js('lastReport.stemi.decision'),'not_met');
    assert.ok(x.js('lastReport._late.includes("stj")'));
    x.js('$("age").value="";reEvalHook()');
    late.release(table);
    await wait();
    for(let i=0;i<400&&due.length;i++)due.shift()();
    assert.ok(x.js("report.hidden"));
    assert.equal(x.log.filter(v=>v==="read").length,1);
    if(replaced)x.js('files.splice(0,1,fb);photosChanged()');
    x.js('$("age").value="55";reEvalHook()');
    for(const fn of due.splice(0))fn();
    for(let i=0;i<50;i++){
      await wait();
      if(!x.js("busy")&&(replaced||x.js("lastReport?.stemi.decision")==="met"))break;
    }
    if(replaced){
      assert.equal(x.log.filter(v=>v==="read").length,1);
      assert.ok(x.js("report.hidden && !lastReport"));
    }else{
      assert.equal(x.js("lastReport?.stemi.decision"),"met");
      assert.equal(x.js("lastReport._stjVerified.length"),12);
      assert.equal(x.log.filter(v=>v==="read").length,2);
    }
  }
  // A failed replacement may restore the earlier report after over 42 seconds.
  const y=open(), late=gate(), due=[], waitRetry=gate(), started=gate();
  y.env.stjCheck=()=>late.promise;
  y.env.setTimeout=(fn,ms)=>{
    if(ms===6000)return setImmediate(fn);
    if(ms===700){due.push(fn);return 0;}
    return setTimeout(fn,ms).unref();
  };
  await y.js('sessReady=true;files.push(fa);runRead("fast")');
  assert.equal(y.js("lastReport.stemi.decision"),"not_met");
  y.env.interrupt=async()=>{started.release();await waitRetry.promise;throw {code:"cancelled"};};
  const retry=y.js('const first=sample;sample={json:interrupt};forceRead=true;runRead("fast")');
  await started.promise;
  late.release(table);await wait();
  for(let i=0;i<60&&due.length;i++)due.shift()();
  assert.ok(y.js("busy && report.hidden"));
  y.js("sample=first");
  waitRetry.release();await retry;
  for(const fn of due.splice(0))fn();
  for(let i=0;i<50;i++){
    await wait();
    if(!y.js("busy")&&y.js("lastReport?.stemi.decision")==="met")break;
  }
  assert.equal(y.js("lastReport?.stemi.decision"),"met");
  assert.equal(y.js("lastReport._stjVerified.length"),12);
});

await kase("V7134-01","a saved verdict cannot override updated rules, even with identical photos",async()=>{
  const x=open({dbl:true}), h=[await x.js("fpOf(fa)")];
  await x.js('sessReady=true;files.push(fa);runRead("fast")');
  x.mem.set("photos",{owner:x.js("sessGet().photoOwner||TAB"),files:[x.env.fa],h});
  const current=JSON.parse(x.storage.get("eqg-sess"));
  assert.equal(current.report.data.stemi.decision,"not_met");
  // A same-version result still restores without another reader request.
  const y=open({...x,dbl:true});
  await y.js("restoreSession()");
  assert.equal(y.js("lastReport?.stemi.decision"),"not_met");
  assert.ok(!y.log.includes("read"));
  for(const version of [undefined,"7.13.2"]) for(const verdict of ["met","not_met"]){
    const saved=structuredClone(current);
    if(version===undefined)delete saved.report.v;else saved.report.v=version;
    const data=saved.report.data;
    data.stemi.decision=verdict;
    if(data._fpKey)data._fpKey=JSON.stringify({...JSON.parse(data._fpKey),v:"7.13.2"});
    x.storage.set("eqg-sess",JSON.stringify(saved));
    const z=open({...x,dbl:true});
    await z.js("restoreSession()");
    assert.equal(z.js("files.length"),1);
    assert.ok(z.js("!lastReport && report.hidden && !sessGet().report"),"restored an old "+verdict+" result");
    assert.ok(z.log.some(t=>/updated|previous version/i.test(t)));
    assert.ok(!z.log.includes("read"));
  }
  // Patient edits and a change of tab can each write a new saved snapshot.
  const v=x.js("APP_VERSION");
  assert.equal(current.report.v,v);
  x.storage.set("eqg-sess",JSON.stringify(current));
  x.$("age").value="56";x.js("reEvalHook()");
  assert.equal(x.js("sessGet().report.v"),v);
  x.storage.delete("eqg-sess");x.js("sessClaim()");
  assert.equal(x.js("sessGet().report.v"),v);
});
