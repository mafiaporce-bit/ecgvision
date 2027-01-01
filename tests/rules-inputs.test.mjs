// Synthetic reads only. Pass a source directory as argv[2] to replay against that revision.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {app,F,LEADS} from './probe711.mjs';

const page=readFileSync(process.argv[2]?process.argv[2]+'/index.html':new URL('../index.html',import.meta.url),'utf8');
const start=page.indexOf('    {const pr=d.printed||{},pa=parseInt(pr.age,10)');
const end=page.indexOf('    if(d._lowv&&',start);
assert.ok(start>0 && end>start);
const warnings=new Function('d','$','S','v23Of','const st=d.stemi;\n'+page.slice(start,end));
const pair=(a,b)=>[[a,b],[b,a]];
const L={V4:2,V5:2};
const fill=leads=>Object.fromEntries(LEADS.map(k=>[k,leads[k]??0]));
const t=fill(L);
const verified=v=>({stj:{found:true,img:0,a:v,b:v,stj:v}});
const device={...verified(t),pacer:'Pacemaker'};
const raw=({rate=72,q=90,hr=rate,qr=q,qt='400/420',...o}={})=>
  F(o,{rate,qrs_ms:q,pa:[String(hr??''),'regular','present','150',String(qr??''),qt,'normal']});
async function read(a,p,third=p[0]){
  const fast=await a.settleReads(structuredClone(p));
  return a.needsThorough(fast)?a.confirm(fast,structuredClone(third)):fast;
}

test('C01 • a 148/152 disagreement cannot bypass the selected device rule',async()=>{
  const a=app(device), one=rate=>raw({L,rate,q:145,rc:'sinus_tach',pm:{stj:t}});
  for(const p of pair(one(148),one(152))){
    const d=await read(a,p,one(152));
    assert.equal(d.stemi.decision,'consult');
    assert.match(a.handoverText(d),/disagree.*148.*152/i);
  }
});
test('C01 • preserve the alert side of each rate boundary in both orders',async()=>{
  const a=app();
  for(const [rc,lo,hi,level] of [['svt',148,152,'critical'],['sinus_brady',38,42,'critical'],['afib',118,125,'caution'],['sinus_tach',130,131,'caution']]){
    for(const p of pair(raw({rc,rate:lo}),raw({rc,rate:hi}))){
      const d=await read(a,p);
      assert.equal(d._rhythm.level,level,rc);
      assert.match(a.handoverText(d),/rates disagree/i);
    }
  }
  const far=await read(a,[raw({rc:'sinus_brady',rate:30}),raw({rc:'sinus_brady',rate:55})]);
  assert.match(far._rhythm.title,/55\/min/);
});
test('C02 • QRS seconds, milliseconds and decimals agree',async()=>{
  const a=app({pacer:'Pacemaker'});
  for(const qrs of ['0.15 s','0.150 s','150 ms','0,15 s','QRS .15 s']){
    const r=raw({L,q:null,pm:{qrs}});
    const d=await read(a,[r,r]);
    assert.equal(d.conduction.qrs_ms,150,qrs);
    assert.equal(d.stemi.decision,'consult',qrs);
  }
  assert.equal((await read(a,[raw({q:null,qr:'0.09 s'})])).conduction.qrs_ms,90);
});
test('C29 • conflicting widths survive all copies and reader order',async()=>{
  const a=app(device), wide=raw({L,q:90,qr:'140 ms',pm:{qrs:'140 ms',stj:t}}),narrow=raw({L,q:90,pm:{stj:t}});
  for(const p of [[wide,wide],...pair(wide,narrow)]){
    const d=await read(a,p);
    assert.equal(d.stemi.decision,'consult');
    assert.equal(d.conduction.qrs_ms,140);
    assert.match(a.handoverText(d),/QRS.*disagree.*90.*140/i);
  }
  assert.equal((await read(a,[narrow,narrow])).stemi.decision,'met');
});
test('H13 • device rule and alert use the same unambiguous rate',async()=>{
  const a=app({pacer:'Pacemaker'});
  for(const [rate,hr,printed] of [[null,'','160'],[null,'160',''],[160,'160','160']]){
    const r=raw({L,rc:'sinus_tach',q:145,rate,hr,pm:{hr:printed}});
    const d=await read(a,[r,r]);
    assert.equal(d._rhythm.level,'critical');
    assert.equal(d.stemi.decision,'met');
  }
});
test('H18 • confirming ST findings cannot dismiss a critical rhythm or capture flag',async()=>{
  const a=app(),block=raw({L,rc:'complete_block',rate:35});block.pa[3]='';
  for(const [r,what] of [[block,/complete.*block/i],[raw({L,fl:[null,0,0,0,0,0,1,1,0]}),/capture/i]]){
    const d=await read(a,[r,r],raw({L}));
    assert.equal(d._rhythm.level,'critical');
    assert.match(JSON.stringify(d._rhythm),what);
    assert.match(JSON.stringify(d._rhythm),/disagree|unconfirmed|verify|earlier/i);
    assert.deepEqual(d._rhythm.actions,[]);
  }
});
test('H19 • retain disputed critical alert text in both orders and through confirmation',async()=>{
  const a=app(),msg='Runs of wide-complex tachycardia. Check monitor.';
  for(const leads of [{},L]){
    const one=raw({L:leads}),two={...one,al:['critical',msg]};
    for(const p of pair(one,two)){
      const d=await read(a,p,one);
      assert.equal(d.alert.level,'critical');
      assert.match(JSON.stringify(d.alert),/wide-complex/);
      assert.match(d.alert.headline,/disagree|unconfirmed|verify/i);
    }
  }
});
test('H20 • noncritical rhythm disagreement reaches the handover in both orders',async()=>{
  const a=app();
  for(const p of pair(raw(),raw({rc:'afib',dx:'Atrial fibrillation'}))){
    const d=await read(a,p);
    assert.match(a.handoverText(d),/Rhythm: Readers disagree.*atrial fibrillation.*sinus rhythm/i);
    assert.notEqual(d._rhythm.level,'critical');
  }
});
test('H37 • both printed patient copies are checked against entered values',async()=>{
  const env={age:40,sex:'Male'};
  for(const [other,leads,expected] of [[{sex:'F',age:'40'},{V2:1.5,V3:1.5},/Printout shows sex F/],[{sex:'M',age:'39'},{V2:2,V3:2},/Printout shows age 39/]]){
    const stj=fill(leads),a=app({...env,...verified(stj)}), make=pm=>raw({L:leads,pm:{...pm,stj}});
    const same=make({age:'40',sex:'M'});
    for(const p of pair(same,make(other))){
      const d=await read(a,p,same);
      warnings(d,k=>({value:String(env[k])}),String,a.v23Of);
      assert.match(d.stemi.warnings.join(' '),expected);
      assert.equal(Number(d._pt.age),40);
      assert.equal(d._pt.sex,'Male');
    }
  }
});
test('H38 • equivalent printed rates are retained',async()=>{
  const a=app(),make=hr=>raw({rc:'svt',q:140,rate:null,pm:{hr}});
  for(const p of pair(make('160'),make('160 bpm'))){
    const d=await read(a,p);
    assert.equal(d._rhythm.level,'critical');
    assert.equal(a.printedRate(d),160);
  }
});
test('H39 • use ventricular rate regardless of label order',async()=>{
  const a=app();
  for(const hr of ['Atrial rate 240, ventricular rate 80','Ventricular rate 80, atrial rate 240']){
    const r=raw({rc:'aflutter',rate:80,q:140,pm:{hr:'80'},hr});
    const d=await read(a,[r,r]);
    assert.equal(d._rhythm.level,'none');
    assert.match(d._rhythm.title,/80\/min/);
  }
  assert.equal(a.printedRate({printed:{hr:'Atrial rate 240'}}),0);
});
test('H40 • QT/QTc decimal comma in seconds preserves the QTc alert',async()=>{
  const a=app();
  for(const qtc of ['0,400/0,511 s','0.400/0.511 s']){
    const r=raw({rate:98,qt:'',pm:{qtc}});
    const d=await read(a,[r,r]);
    assert.equal(d._rhythm.level,'caution');
    assert.deepEqual(a.qtParse(qtc),{qt:400,qtc:511});
  }
});
test('H38b • two distinct printed rates above the same cutoff still preserve the alert',async()=>{
  const a=app(),make=hr=>raw({rc:'svt',q:140,rate:null,pm:{hr}});
  for(const other of ['161','unreadable']){
    for(const p of pair(make('160'),make(other))){
      const d=await read(a,p);
      assert.equal(d._rhythm.level,'critical');
      assert.ok(d._disagree.some(x=>x.includes('printed heart rate')));
      if(other==='161')assert.match(a.handoverText(d),/Rates disagree.*160.*161/);
    }
  }
  const parameter=hr=>raw({rc:'svt',q:140,rate:null,hr});
  for(const p of pair(parameter('160'),parameter('unknown'))){
    assert.equal((await read(a,p))._rhythm.level,'critical');
  }
});

test('C02 • fast QRS values in seconds reach the same device guard as printed widths',async()=>{
  for(const pacer of ['Pacemaker','ICD'])for(const ms of [90,119,120,125,150,210]){
    for(const q of [ms,ms+' ms',ms/1000+' s',(ms/1000+' s').replace('.',',')]){
      const a=app({...verified(t),pacer}),r=raw({L,q,qr:'',pm:{stj:t}}),d=await read(a,[r,r]);
      assert.equal(d.conduction.qrs_ms,ms,q);
      assert.equal(d.stemi.decision,ms>=120?'consult':'met',q);
    }
  }
});
