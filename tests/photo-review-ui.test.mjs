// Synthetic printouts, scripted metadata and reports, offline only.
import assert from "node:assert/strict";
import { start, ROOT, PHOTO, report } from "./harness.mjs";
import {readFileSync} from "node:fs";
const app=await start(process.argv[2]||ROOT);
const file=i=>({name:"print"+i+".jpg",mimeType:"image/jpeg",buffer:Buffer.concat([readFileSync(PHOTO),Buffer.alloc(i,i)])});
const photo={kind:"full",rotation:0,speed:50,gain:5,layout:"s34",group:1,quality:"ok",date:null,time:null};
const check=async (name,initial,test,extra={})=>{
  const {ctx,page:p,log}=await app.open({storage:{"eqg-layout":JSON.stringify({brand:"corpuls",id:"auto"})},
    viewport:{width:360,height:801},fast:report(),...extra});
  const shot=async label=>{if(process.env.SHOW)await p.screenshot({path:process.env.SHOW+"/"+label+".png"});};
  const $=sel=>p.locator(sel),click=sel=>$(sel).click(),reviews=[];
  let photos=initial;
  try{
    p.setDefaultTimeout(12000);
    await p.route("**/api/read",async route=>{
      const req=route.request();
      if(req.method()!=="POST"||!req.postDataJSON()?.photoReview)return route.fallback();
      reviews.push(req.postDataJSON().images.map(x=>x.data));
      await route.fulfill({json:{photos,checked:2,patient:"unknown"}});
    });
    await p.evaluate(()=>{for(const [id,v] of [["age","42"],["sex","Male"]]){const x=document.getElementById(id);x.value=v;x.dispatchEvent(new Event("change",{bubbles:true}));}});
    await p.setInputFiles("#fileInput",photos.map((_,i)=>file(i+1)));
    await click("#analyzeBtn");await $(".pr-photo").last().waitFor();
    assert.equal(await $(".pr-photo").count(),initial.length);
    assert.equal(log.posts.filter(b=>b.prompt||b.leads||b.stj||b.upload).length,0);
    assert.ok(await p.evaluate(()=>{const x=document.querySelector("#prScroll");return x.scrollWidth<=x.clientWidth+1;}));
    const accept=async()=>{
      await $("#prCheck").check();await click("#prUse");
      await p.waitForFunction(()=>window.__last()?.stemi,null,{timeout:40000});
    };
    await test({p,$,click,shot,accept,reviews,set:v=>photos=v});
    assert.deepEqual(log.errors,[]);
    console.log("PASS",name);
  } finally{await ctx.close();}
};
try{
  await check("Ambiguous grouping, manual selection and midnight",[{...photo,group:null,time:"00:01"},{...photo,group:null,time:"23:55"}],
    async({p,$,click,shot})=>{
      await shot("unknown");await click('button:text-is("Unsure")');assert.ok(await $("#prUse").isDisabled());
      await click('button:text-is("Same ECG")');assert.match(await $("#prProblem").innerText(),/disagree/);assert.ok(await $("#prUse").isDisabled());
      await click('button:text-is("Change grouping")');await click('button:text-is("Different ECGs")');
      assert.equal(await $("#prLatest").inputValue(),"");assert.ok(await $("#prUse").isDisabled());
      await $("#prLatest").selectOption("0");await $("#prCheck").check();assert.ok(await $("#prUse").isEnabled());
      await $("#prLatest").selectOption("1");assert.ok(await $("#prUse").isDisabled());
      await click("#prCancel");assert.equal(await $("#thumbs .thumb").count(),2);
    });
  await check("Manual orientation and missing paper settings",[{...photo,rotation:90,layout:null,gain:null,speed:null}],async({p,$,click,shot})=>{
    await shot("manual");assert.ok(await $("#prUse").isDisabled());
    const size=()=>$(".pr-photo img").evaluate(i=>[i.naturalWidth,i.naturalHeight]);
    await p.waitForFunction(()=>document.querySelector(".pr-photo img").naturalHeight>0);
    const before=await size();await click('button:text-is("Show original")');
    await p.waitForFunction(w=>{const i=document.querySelector(".pr-photo img");return i.naturalWidth>0&&i.naturalWidth!==w;},before[0]);
    assert.deepEqual(await size(),[before[1],before[0]]);
    await click(".pr-turn");await $(".pr-photo small").filter({hasText:"Turned by hand"}).waitFor();
    for(const [id,v] of [["layout","s34"],["speed","25"],["gain","10"]]){assert.ok(await $("#prUse").isDisabled());await $("#pr-"+id).selectOption(v);}
    await $("#prCheck").check();assert.ok(await $("#prUse").isEnabled());await click("#prCancel");
    assert.equal(await p.evaluate(()=>window.__ecgMonitor().detected),false);
  });
  await check("Blur and uncertain settings allow confirmation only after manual paper review",[{...photo,quality:"blur",kind:"unknown",rotation:null,layout:null,speed:null,gain:null,group:null}],async({p,$,click,reviews,shot})=>{
    const dims=await p.evaluate(async data=>{
      const img=new Image();img.src="data:image/jpeg;base64,"+data;await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    },reviews[0][0]);
    assert.deepEqual(dims,[1440,Math.round(1440*997/2576)]);
    assert.ok(await $(".pr-blur").isVisible());assert.ok(await $("#prProblem").isHidden());
    for(const [id,v] of [["layout","s34"],["speed","25"],["gain","10"]]){
      assert.ok(await $("#prUse").isDisabled());await $("#pr-"+id).selectOption(v);
    }
    await $("#prCheck").check();assert.ok(await $("#prUse").isEnabled());
    await shot("blur-paper");await click("#prCancel");
  });
  await check("Blur stays advisory after manual turns and page grouping",[{...photo,kind:"limb",layout:"s61",group:null},{...photo,kind:"chest",layout:"s61",quality:"blur",group:null}],async({p,$,click})=>{
    assert.equal(await $(".pr-blur").count(),1);assert.ok(await $("#prUse").isDisabled());
    await click('button:text-is("Same ECG")');await $("#prCheck").check();assert.ok(await $("#prUse").isEnabled());
    await $(".pr-turn").nth(1).click();await $(".pr-photo small").filter({hasText:"Turned by hand"}).waitFor();
    assert.ok(await $("#prUse").isDisabled());assert.ok(await $(".pr-blur").isVisible());
    await $("#prCheck").check();assert.ok(await $("#prUse").isEnabled());await click("#prCancel");
  });
  await check("Optional retake after blur keeps the other photos and isolates the new recording",[{...photo,kind:"limb",layout:"s61"},{...photo,kind:"chest",quality:"blur",layout:"s61"},{...photo,group:3}],
    async({p,$,click,set,reviews,shot})=>{
      assert.ok(await $("#prUse").isDisabled());assert.ok(await $(".pr-blur").isVisible());await shot("retake");
      set([{...photo,kind:"limb",layout:"s61",time:"23:59",date:"2026-12-31"},{...photo,kind:"chest",layout:"s61",time:"23:59",date:"2026-12-31"},{...photo,group:3,time:"00:10",date:"2027-01-01"}]);
      const event=p.waitForEvent("filechooser");await $(".pr-retake").nth(1).click();await (await event).setFiles(file(4));
      await $("#prLatest").waitFor();assert.equal(await $("#prLatest").inputValue(),"1");assert.equal(await $(".pr-blur").count(),0);
      assert.equal(reviews.length,2);assert.equal(reviews[0][0],reviews[1][0]);assert.equal(reviews[0][2],reviews[1][2]);
      await shot("mixed");await click("#prCancel");
    });
  await check("Confirmed settings and result survive reload, New patient clears them", [photo], async({p,$,click,shot,accept})=>{
    await shot("review");await accept();
    const mon=()=>p.evaluate(()=>window.__ecgMonitor());const expected=await mon();assert.equal(expected.gain,5);
    assert.equal(expected.speed,50);assert.equal(expected.detected,true);
    await p.reload();await p.waitForFunction(()=>window.__last?.()?.stemi,null,{timeout:17000});assert.deepEqual(await mon(),expected);
    await click("#clearBtn");assert.equal((await mon()).detected,false);assert.equal(await $(".thumb").count(),0);
    assert.ok(await $("#prSummary").isHidden());assert.equal(await p.evaluate(()=>window.__last()),null);
  });
  await check("Close-up alone cannot become a complete ECG",[{...photo,kind:"detail"}],async({$})=>{
    assert.ok(await $("#prUse").isDisabled());assert.match(await $("#prProblem").innerText(),/complete ECG/);
  });
  await check("Manual monitor settings disagree with print", [photo],async({$,click})=>{
    assert.ok(await $("#prUse").isDisabled());assert.match(await $("#prProblem").innerText(),/differs/);
    await click('button:text-is("Change settings")');assert.ok(await $("#laySheet").isVisible());
  },{storage:{"eqg-layout":JSON.stringify({brand:"corpuls",id:"s34"}),"eqg-paper":JSON.stringify({speed:25,gain:10})}});
  await check("Previously saved layout cannot skip multiple-photo review",[{...photo,speed:25,gain:10},{...photo,kind:"detail",speed:25,gain:10}],async({$,click})=>{
    assert.match(await $("#prGroups").innerText(),/supporting views/);
    assert.ok(await $("#prUse").isDisabled());await click("#prCancel");assert.match(await $("#analyzeBtn").innerText(),/Review photos/);
  },{storage:{"eqg-layout":JSON.stringify({id:"s34"})}});
  await check("Clinical reader that selects another recording is held", [photo,{...photo,kind:"detail"}],async({p,accept})=>{
    await accept();assert.equal(await p.evaluate(()=>window.__last()?.stemi?.blocked),true);
  },{fast:{...report(),mi:2}});
} finally{await app.close();}
