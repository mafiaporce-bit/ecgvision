// Exercise the actual poll loops with a local response stream. Never use the network.
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
function part(from,to){
  const start=source.indexOf("  "+from),end=source.indexOf("\n  "+to,start);
  assert(start>=0&&end>start);
  return source.slice(start,end);
}
const load=new Function("fetch",`
  const noop=()=>{}, store={get:()=>"local",set:noop};
  const document={visibilityState:"visible",addEventListener:noop,removeEventListener:noop};
  const shrinkCached=async()=>[], uploadImgs=async()=>"fixture", raceAbort=p=>p;
  const patientOK=()=>true, jobTrash=noop, sleep=async()=>{}, readClock={}, withSrv=r=>r, parseReport=JSON.parse;
  ${part("function netlifySample(","async function readStream(")}
  ${part("async function pollJob(","function resumeSide(")}
  return {netlifySample,pollJob};
`);
for(const mode of ["initial","reopen"]){
  for(const fault of ["AbortError","NetworkError","TypeError","401","stop"]){
    const ctl=new AbortController();let gets=0,posts=0;
    const app=load(async (url,opts)=>{
      if(opts.method==="DELETE")return {};
      if(opts.method==="POST"){posts++;return Response.json({id:"same"});}
      assert.equal(url,"/api/read?id=same");
      if(++gets===1){
        if(fault==="401")return new Response(null,{status:401});
        return {status:200,async json(){
          if(fault==="stop")ctl.abort();
          if(fault==="TypeError")throw new TypeError("Interrupted");
          throw new DOMException("Interrupted",fault==="stop"?"AbortError":fault);
        }};
      }
      return Response.json({status:"done",text:'{"ok":1}'});
    });
    const read=mode==="initial"?app.netlifySample().json("local",{signal:ctl.signal}):app.pollJob("same","local",ctl.signal);
    if(fault==="stop"||fault==="401"){
      await assert.rejects(read,{code:fault==="401"?"bad_code":"cancelled"});
      assert.equal(gets,1);
    }else{
      assert.equal((await read).ok,1);assert.equal(gets,2);
    }
    assert.equal(posts,mode==="initial"?1:0);
  }
}
console.log("PASS V712-39 interrupted polls reuse one job and respect stop and rejected access");
