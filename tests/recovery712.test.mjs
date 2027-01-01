// Run with node tests/recovery712.test.mjs [app directory] [case ID].
// All responses, interruptions and ECG data are synthetic and local.
import assert from "node:assert/strict";
import { start, report, ROOT } from "./harness.mjs";

const keep = process.argv[3];
const h = await start(process.argv[2] || ROOT);
const options = kind => kind === "look"
  ? {fast:report({L:{II:0.5,III:0.5}}), look:{cal:10,L:Object.fromEntries(["II","III"].map(k=>[k,{n:3,b:[1.5,1.5,1.5],j:1.5,q:"c",w:""}]))}}
  : {fast:report({omi:["Wellens"]}), thorough:report({L:{II:2,III:2}})};

async function check(id, name, fn, kinds=["look","thorough"]) {
  if (keep && keep !== id) return;
  for(const kind of kinds){
    const sc=options(kind);
    if(id==="V712-41")sc.storage={"eqg-code":""};
    const {page,log,ctx}=await h.open(sc);
    try {
      await fn({page,log,sc,kind});
      assert.deepEqual(log.errors,[]);
      console.log("PASS",id,kind,name);
    }catch(e){console.error("FAIL",id,kind,e);process.exitCode=1;}
    finally{await ctx.close();}
  }
}
try {
  await check("V712-37","closing during a follow-up must not save a failed check",async ({page,log,kind})=>{
    // Deliver the server's start response but interrupt its body as the page closes.
    await page.evaluate(()=>{
      const original=window.fetch;
      let starts=0;
      window.fetch=async (url,opts)=>{
        const response=await original(url,opts);
        if(opts?.method==="POST" && String(url)==="/api/read" && JSON.parse(opts.body).prompt && ++starts===2){
          response.json=()=>new Promise((resolve,reject)=>{
            window.addEventListener("pagehide",()=>reject(new TypeError("Failed to fetch")),{once:true});
            window.bodyHeld=true;
          });
        }
        return response;
      };
    });
    await h.analyze(page,"55","Male");
    await page.waitForFunction(()=>window.bodyHeld);
    // Control the order of pagehide, fetch rejection and document disposal.
    await page.evaluate(async()=>{
      window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:false}));
      await new Promise(resolve=>setTimeout(resolve,0));
    });
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("eqg-sess")).report.data);
    assert.ok(!saved._bgFailed && !saved._look?.failed,"navigation was recorded as a failed check");
    await page.reload({waitUntil:"load"});
    await page.waitForFunction(()=>window.__last?.()?.stemi?.decision==="consult",null,{timeout:40000});
    assert.deepEqual(log.posts.filter(x=>x.kind).map(x=>x.kind),["fast",kind,kind]);
    assert.match(await page.locator("#report .stemi .a").innerText(),/Consult/);
  });
  await check("V712-38","NO stays provisional during a second check",async ({page,sc,kind})=>{
    sc.hold={[kind]:true};
    await h.analyze(page,"55","Male");
    const pending=async()=>{
      await page.waitForSelector("#bgCard");
      assert.equal(await page.evaluate(()=>window.__last().stemi.decision),"not_met");
      assert.match(await page.locator("#report .stemi .a").innerText(),/checking|pending/i);
      const hand=await page.evaluate(()=>window.__handover());
      assert.match(hand,/Decision: (pending|checking)/i);
      assert.doesNotMatch(hand,/NOT met \(NO\)|No activation criterion met/i);
      assert.doesNotMatch(await page.locator("#report .stemi").textContent(),/No activation criterion met/i);
      assert.doesNotMatch(await page.locator("#bgCard").innerText(),/act on the result above now/i);
      assert.equal(await page.locator("#report .omni.green").count(),0);
      assert.doesNotMatch(await page.locator('[data-fold="actions"]').textContent(),/Transport to the nearest appropriate/);
    };
    await pending();
    await page.reload({waitUntil:"load"});
    await pending();
    sc.hold[kind]=false;
    await page.waitForFunction(()=>window.__last()?.stemi?.decision==="consult",null,{timeout:40000});
    assert.match(await page.locator("#report .stemi .a").innerText(),/Consult/);
    assert.match(await page.evaluate(()=>window.__handover()),/Decision: .*consult/i);
  });
  await check("V712-38","a pending result still names missing leads",async ({page,sc})=>{
    sc.fast=report({L:{II:0.5,III:0.5,V6:null}});
    sc.hold={look:true};
    await h.analyze(page);
    await page.waitForSelector("#bgCard");
    assert.equal(await page.evaluate(()=>window.__last()._look.pending),true);
    assert.match(await page.locator("#report .stemi .a").innerText(),/checking|pending/i);
    const hand=await page.evaluate(()=>window.__handover());
    assert.match(hand,/Decision: PENDING[^·]*.*missing [^·]*V6/i);
  },["look"]);
  await check("V712-41","dismissing the code prompt ends the restored check",async ({page,sc,kind})=>{
    sc.hold={[kind]:true};
    // The harness restores an empty code on the next page load.
    await page.evaluate(()=>localStorage.setItem("eqg-code","team"));
    await h.analyze(page);
    await page.waitForSelector("#bgCard");
    await page.reload({waitUntil:"load"});
    await page.locator("#codeSheet [data-close]").click();
    await page.waitForSelector("#codeSheet",{state:"hidden"});
    const state=await page.evaluate(()=>{
      const d=window.__last();
      return [!!(d._look?.failed||d._bgFailed),!!document.querySelector("#lkSecs,#bgSecs"),
        document.querySelector("#report .stemi .a").innerText,window.__handover().includes("Decision: PENDING")];
    });
    assert.deepEqual(state,[true,false,"NO",false]);
  });
  await check("V712-40","an explicit cancellation survives reopening",async ({page,sc,log,kind})=>{
    sc.hold={[kind]:true};
    let starts=0;
    const started=page.waitForRequest(req=>req.method()==="POST" && new URL(req.url()).pathname==="/api/read" &&
      req.postDataJSON()?.prompt && ++starts===2,{timeout:40000});
    await Promise.all([h.analyze(page),started]);
    await page.locator("#bgCard button").click();
    await page.waitForFunction(()=>window.__last()?._look?.failed || window.__last()?._bgFailed);
    await page.reload({waitUntil:"load"});
    await page.waitForSelector("#report .stemi .a");
    const state=await page.evaluate(()=>{
      const d=window.__last();
      return [!!(d._look?.failed||d._bgFailed),!!document.querySelector("#lkSecs,#bgSecs")];
    });
    assert.deepEqual(state,[true,false]);
    assert.deepEqual(log.posts.filter(x=>x.kind).map(x=>x.kind),["fast",kind]);
  });
} finally { await h.close(); }
