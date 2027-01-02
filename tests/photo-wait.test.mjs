// Offline reproduction of the LIFEPAK 15 photo wait on a narrow phone.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {start,ROOT,PHOTO,report} from "./harness.mjs";

const app=await start(process.argv[2]||ROOT);
const sample=readFileSync(PHOTO);
async function check(mode,count=1){
  const {page,ctx,log}=await app.open({fast:report(),viewport:{width:393,height:851},
    storage:{"eqg-layout":JSON.stringify({id:"auto",brand:"LIFEPAK 15"})}});
  const at=sel=>page.locator(sel);
  page.setDefaultTimeout(10000);
  try{
    await page.evaluate(mode=>{
      for(const [id,value] of [["age","48"],["sex","Male"]]){
        const field=document.getElementById(id);field.value=value;
        field.dispatchEvent(new Event("change",{bubbles:true}));
      }
      const state=window.__waitTest={reviews:[],revoked:[],started:0};
      const revoke=URL.revokeObjectURL.bind(URL);
      URL.revokeObjectURL=url=>{state.revoked.push(url);revoke(url);};
      // Keep elapsed-time rendering and every other app timer on real time.
      const schedule=window.setTimeout.bind(window);
      window.setTimeout=(cb,ms,...args)=>{
        if(ms!==25000)return schedule(cb,ms,...args);
        state.started++;
        const id=schedule(cb,ms,...args);
        state.expire=()=>{clearTimeout(id);cb(...args);};
        return id;
      };
      const rectify=window.__ecgRectify;
      window.__ecgRectify=(...args)=>{
        if(mode==="geometry"&&!state.release)return new Promise(resolve=>{
          state.release=()=>resolve({kind:"original",blob:null,caution:"Stale geometry"});
        });
        return rectify(...args);
      };
      // Ignore the first AbortSignal on purpose. A late result must not
      // overwrite a successful retry or reopen a cancelled review.
      const send=window.fetch.bind(window);
      window.fetch=async(url,init)=>{
        if(url!=="/api/read"||init?.method!=="POST")return send(url,init);
        const body=JSON.parse(init.body);
        if(!body.photoReview)return send(url,init);
        const first=!state.reviews.length;
        state.reviews.push(body.images);
        const photos=body.images.map(()=>({rotation:0,corners:null,layout:"s34",speed:25,gain:10,
          quality:"ok",kind:"full",group:1,time:null,date:null}));
        if(first&&(mode==="upload"||mode==="cancel")){
          state.signal=init.signal;
          return new Promise(resolve=>{
            state.release=()=>resolve(Response.json({photos,checked:2,patient:"conflict"}));
          });
        }
        return Response.json({photos,checked:first&&mode==="empty"?0:2,patient:"unknown"});
      };
    },mode);
    await page.setInputFiles("#fileInput",Array.from({length:count},(_,i)=>({
      name:"test-"+i+".jpg",mimeType:"image/jpeg",buffer:sample
    })));
    await at("#analyzeBtn").click();
    if(mode!=="empty"){
      await page.waitForFunction(()=>!!window.__waitTest.release);
      await at("#prWaiting").waitFor();
      assert.ok(await at("#prUse").isHidden());
      assert.equal(await at("#prOriginals img").count(),count);
      const urls=await at("#prOriginals img").evaluateAll(async imgs=>Promise.all(imgs.map(async i=>{
        await i.decode();return i.src;
      })));
      assert.equal(await page.evaluate(()=>window.__waitTest.started),1);
      if(mode==="upload")await at("#prElapsed").filter({hasText:/[1-9]\d*\s*s/}).waitFor();
      if(mode==="cancel"){
        await at("#prCancel").click();
        await page.evaluate(()=>window.__waitTest.release());
        await page.waitForTimeout(100);
        assert.ok(await at("#prSheet").isHidden());
        assert.equal(await at("#prOriginals img").count(),0);
        assert.equal(await at("#thumbs .thumb").count(),count);
        const revoked=await page.evaluate(()=>window.__waitTest.revoked);
        for(const url of urls)if(url.startsWith("blob:"))assert.ok(revoked.includes(url));
        assert.equal(await page.evaluate(()=>window.__waitTest.reviews.length),1);
      }else{
        await page.evaluate(()=>window.__waitTest.expire());
        await at("#prProblem").filter({hasText:/timed out/i}).waitFor();
      }
    }
    if(mode!=="cancel"){
      await at("#prRetry").waitFor();
      assert.ok(await at("#prProblem").isVisible());
      assert.ok(await at("#prUse").isHidden()||await at("#prUse").isDisabled());
      assert.equal(log.posts.length,0);
      await at("#prRetry").click();
      await at("#prList .pr-photo").first().waitFor();
      await page.evaluate(()=>window.__waitTest.release?.());
      await page.waitForTimeout(150);
      const state=await page.evaluate(()=>{
        const {reviews,started}=window.__waitTest;
        return {started,n:reviews.length,same:JSON.stringify(reviews[0])===JSON.stringify(reviews[1])};
      });
      assert.deepEqual(state,{started:2,n:2,same:true});
      assert.ok(await at("#prWaiting").isHidden());
      assert.ok(await at("#prProblem").isHidden());
      assert.doesNotMatch(await at("#prList").innerText(),/Stale geometry/);
      assert.equal(await at("#prList .pr-photo").count(),count);
      assert.ok(await at("#prUse").isDisabled());
      await at("#prCheck").check();
      assert.ok(await at("#prUse").isEnabled());
    }
    // 7.15, decision D2: the photo upload may start while the review is open. Before Confirm the ONLY requests allowed are
    // the online photo check and the photo upload: any read, lead check, printed-table check or close-up still fails here.
    assert.deepEqual(log.posts.filter(p=>!p.upload),[],"No clinical request before explicit confirmation (only the photo upload is allowed)");
    // A review that was cancelled (its late answer here is "possible different patients") uploads nothing at all.
    if(mode==="cancel")assert.deepEqual(log.posts,[],"A cancelled review, and a conflict answer, upload nothing");
    assert.deepEqual(log.errors,[]);
    console.log("PASS photo review",mode);
  }finally{await ctx.close();}
}
try{
  await check("upload");
  await check("geometry");
  await check("empty");
  await check("cancel",3);
}finally{await app.close();}
