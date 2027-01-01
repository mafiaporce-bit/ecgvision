// Offline tests for the simplified app. Compare with an earlier checkout by passing its directory.
import assert from 'node:assert/strict';
import { start, report, lead, ROOT } from './harness.mjs';

const previous=process.argv[2];
const cases=[
  ['normal',55,{},'not_met'],
  ['ST elevation',55,{L:{II:2,III:3,aVF:2.5}},'met',/confirmed by 2 reads/i],
  ['LBBB',55,{bbb:'LBBB',qrs_ms:150},'consult'],
  ['modified Sgarbossa',55,{bbb:'LBBB',qrs_ms:150,omi:['Modified Sgarbossa'],L:{V1:lead(3,'u','-',10)}},'consult',/Sgarbossa/i],
  ['rate conflict',55,{rc:'afib',rate:80,qrs_ms:140,pm:{hr:'160'}},'not_met',/Wide-complex tachycardia at ~160/i],
  ['QTc alert',55,{pm:{qtc:'QT 400 ms QTc (Bazett) 501 ms'}},'not_met',/Prolonged QTc \(~501 ms/],
  ['capture failure',55,{rc:'paced',bbb:'paced',qrs_ms:150,fl:[null,0,0,0,0,0,1,1,0]},'consult',/FAILURE TO CAPTURE/i],
  ['under 16',15,{L:{II:2,III:3,aVF:2.5}},'consult',/Age under 16/i],
  ['multiple flags',55,{fl:[null,1,1,1,0,0,0,0,0]},'not_met',/Hyperkalaemia pattern/i]
];
async function navigate(h,width){
  const {page,ctx,log}=await h.open({viewport:{width,height:800}});
  try{
    const removed='#page-calc,#page-learnecg,[data-go="calc"],[data-go="learnecg"],[data-stamp-short],.foot,#stripCv';
    assert.equal(await page.locator(removed).count(),0);
    assert.doesNotMatch(await page.locator('body').innerText(),/Clinical tool for educational and supportive use|Always correlate with clinical presentation|Follows STEMI PPCI Pathway|Learn ECG|Calculators/i);
    assert.equal(await page.locator('#page-analyze > .testonly, #page-analyze [data-testonly]').count(),0);
    assert.ok(await page.locator('#page-analyze > .toprow:first-child #ageBtn').isVisible());
    const note=page.locator('#page-analyze > .development-note');
    assert.ok(await note.isVisible());
    assert.equal(await note.innerText(),'Still in development. Don’t rely on this app alone.');
    assert.ok(await note.evaluate(n=>{
      const s=getComputedStyle(n);
      return s.backgroundColor==='rgba(0, 0, 0, 0)' && s.borderTopWidth==='0px' && parseFloat(s.fontSize)<parseFloat(getComputedStyle(document.body).fontSize);
    }));
    assert.ok(await note.evaluate(n=>n.scrollWidth<=n.clientWidth && n.offsetHeight<=2*parseFloat(getComputedStyle(n).lineHeight)+1));
    assert.ok(await page.locator('.qa a[data-call]').isVisible());
    assert.deepEqual(await page.locator('nav.bottom button').evaluateAll(bs=>bs.map(b=>b.dataset.go)),['analyze','criteria','pathway','learning']);
    assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('[data-go]'),e=>e.dataset.go).filter(p=>!document.getElementById('page-'+p))),[]);
    await page.evaluate(()=>{window.goPage('calc');window.goPage('learnecg');});
    assert.equal(await page.evaluate(()=>window.__page()),'analyze');
    await page.locator('.qa [data-go="rhythms"]').click();
    assert.equal(await page.locator('#rhList .rh-card').count(),9);
    assert.equal(await page.locator('#rhList [data-ecg] svg').count(),10);
    await page.locator('[data-rh="vt"]').click();
    assert.match(await page.locator('#rhName').innerText(),/ventricular tachycardia|VT/i);
    await page.locator('#backBtn').click();
    for(const dest of ['criteria','pathway','learning','analyze']){
      await page.locator('nav.bottom [data-go="'+dest+'"]').click();
      assert.ok(await page.locator('#page-'+dest).isVisible());
      assert.equal(await page.locator('nav.bottom [aria-current="page"]').getAttribute('data-go'),dest);
    }
    assert.deepEqual(log.errors,[]);
    console.log('PASS navigation and rhythm drawings',width);
  }finally{await ctx.close();}
}
async function read(h,[name,age,options,decision,alert],current){
  const fast=report(options);
  if(name==='rate conflict')fast.pa=['80','irregular','absent','','140','','normal'];
  const {page,ctx,log}=await h.open({fast,thorough:fast});
  try{
    await h.analyze(page,String(age),'Male');
    await page.waitForFunction(()=>document.querySelector('#stopBtn').hidden && !document.querySelector('#bgCard') && window.__last()?.stemi,null,{timeout:45000});
    const data=await page.evaluate(()=>{
      const d=window.__last();
      return JSON.parse(JSON.stringify({decision:d.stemi.decision,criterion:d.stemi.criterion,checks:d.stemi.checks,
        warnings:d.stemi.warnings,omi:d.stemi.omi,rhythm:d._rhythm,triage:window.__omniTriage(d),
        header:document.querySelector('#report .stemi .a')?.innerText,hand:window.__handover().split(' · Patient ').pop()}));
    });
    assert.equal(data.decision,decision,name);
    const text=await page.locator('#report').innerText();
    if(alert)assert.match(text,alert,name);
    if(name==='multiple flags')for(const flag of [/Delta wave/,/Brugada pattern/])assert.match(text,flag);
    if(name==='modified Sgarbossa')assert.ok(data.omi.some(m=>/Sgarbossa/i.test(m.n)));
    if(current){
      assert.doesNotMatch(text,/Risk scores for this patient|in the calculator|Clinical tool for educational/i);
      assert.ok(await page.locator('#report > .testonly').isVisible());
      assert.match(data.hand,/TESTING VERSION/);
    }
    assert.deepEqual(log.errors,[]);
    return data;
  }finally{await ctx.close();}
}
// This warning used to offer a manual calculator after a disagreement.
async function conflictingQtc(h){
  const trace=qtc=>({...report({L:{V4:2,V5:2},rate:94,pm:{qtc:'400/'+qtc},fl:[qtc]}),
    pa:['94','regular','present','150','90','','normal']});
  const {page,ctx,log}=await h.open({fast:trace(510),thorough:trace(400)});
  try{
    await h.analyze(page,'55','Male');
    await page.waitForFunction(()=>window.__last()?._mode==='thorough',null,{timeout:45000});
    const result=await page.evaluate(()=>({decision:window.__last().stemi.decision,
      warnings:window.__last().stemi.warnings.join(' '),text:document.querySelector('#report').textContent}));
    assert.equal(result.decision,'met');
    assert.match(result.warnings,/QTc values disagree.*400.*510.*Check the printout/);
    assert.match(result.text,/Prolonged QTc \(~510 ms/);
    assert.doesNotMatch(result.text,/calculator|Risk scores for this patient/i);
    assert.deepEqual(log.errors,[]);
    console.log('PASS QTc conflict keeps both the disagreement and high-value alert');
  }finally{await ctx.close();}
}
const h=await start(ROOT),base=previous?await start(previous):null;
try{
  await conflictingQtc(h);
  for(const width of [360,420])await navigate(h,width);
  for(const c of cases){
    const out=await read(h,c,true);
    if(base)assert.deepEqual(out,await read(base,c,false),c[0]);
    console.log('PASS',c[0],out.decision,base?'matches prior build':'');
  }
}finally{await h.close();if(base)await base.close();}
