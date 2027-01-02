// Offline reproductions from the two v7.13.3 reading audits. Pass a source directory to check an older build.
import test from 'node:test';
import assert from 'node:assert/strict';
import {app,F,lead,LEADS} from './probe711.mjs';
const fill=p=>Object.fromEntries(LEADS.map(k=>[k,p[k]??0]));
const S={V4:2,V5:2},T=fill(S);
const table=(a,b=a,img=0)=>({stj:{found:true,img,a,b,stj:Object.fromEntries(Object.entries(a).filter(([k,v])=>b[k]===v))}});
const read=(L={},o={},extra={})=>F({L,dx:'Sinus rhythm',...o},extra);
const run=async(A,B=A,C=A,env={})=>{
  const api=app({...env}),fast=await api.settleReads(structuredClone(B?[A,B]:[A]));
  const full=api.expandCompact(structuredClone(C));delete full._fast;
  const d=api.needsThorough(fast)?await api.confirm(fast,full):fast;
  return {api,fast,d,s:d.stemi,dec:d.stemi.decision,tri:api.omniTriage(d),hand:api.handoverText(d)};
};
const eq=assert.equal;
test('C03 Verified STJ values do not resolve a block disagreement',async()=>{
  const f=read(T,{bbb:'LBBB',pm:{stj:T,interp:['Left bundle branch block']},omi:['Modified Sgarbossa'],qrs_ms:144});
  const t=read(T,{bbb:'IVCD',pm:{stj:T},qrs_ms:144});
  for(const env of [table(T),{}]){
    const x=await run(f,null,t,env);eq(x.fast.stemi.decision,'consult');eq(x.dec,'consult');
    assert.doesNotMatch(x.hand,/met \(YES\)/i);
  }
  eq((await run(t,t,t,table(T))).dec,'met');
});
test('C04 Opposing main copies cannot independently break the same close-up tie',async()=>{
  const A=fill({V1:1,V6:-.5}), B={...A,...S},mk=t=>read(t,{pm:{stj:t},omi:['Precordial swirl']});
  const x=await run(mk(A),null,mk(B),table(A,B));eq(x.dec,'consult');eq(x.d._stjVerified.length,10);
  assert.deepEqual(x.d._stjUnclear,['V4','V5']);eq(x.d.printed.stj.V4,'?');
  const y=await app(table(A,B)).settleReads([mk(A),mk(B)]);eq(y.stemi.decision,'consult');eq(y._stjVerified.length,10);
});
test('C25 One recording over 2 or 3 pages accepts numeric and text zero equally',async()=>{
  const a=read({},{},{mi:0}),b=read({},{},{mi:'0'});
  for(const nPhotos of [2,3])for(const [A,B] of [[a,b],[b,a],[a,a]]){
    const r=await run(A,B,a,{nPhotos,...table(T,T,nPhotos-1)});eq(r.dec,'met');eq(r.d._stjVerified.length,12);
  }
  // 7.14 (bug A3, 2 Jan 2027): a reader that leaves the page marker out does not choose another recording. Before, this pair was
  // stopped with "no reading" although both readers measured the same ST elevation.
  const m=read(T,{},{mi:0}),n=read(T);
  for(const pair of [[m,n],[n,m]]){const z=await app({nPhotos:2}).settleReads(pair);assert.ok(!z.stemi.blocked);eq(z.stemi.decision,'met');}
});
test('C27 Compare disputed rows against the original photo as well as defaults',async()=>{
  const env=table({V5:1},{V5:0}),a=read({V4:1},{pm:{stj:{V4:.4}}});
  for(const b of [a,null]){const r=await run(a,b,a,env);eq(r.dec,'consult');eq(r.s._stjAlt.alt,'met');assert.notEqual(r.tri.lv,'green');}
});
test('C32 Cabrera visibility aliases refer to the already mirrored measurement',async()=>{
  const L={I:-2,II:-2,aVL:-1,aVF:-1,aVR:2,V5:-1,V6:-1};
  for(const tag of ['aVR','-aVR','−aVR']){const r=await run(read(L,{vis:LEADS.map(k=>k==='aVR'?tag:k)}));
    eq(r.dec,'met');eq(r.s.J('aVR'),2);}
});
test('C33 Decimal comma in posterior measurements preserves the whole value',async()=>{
  for(const v of ['0,5','0.5',.5]){const r=await run(read({},{},{xl:{V7:[v,'u'],V8:[v,'u']}}));eq(r.dec,'met');eq(r.s.X('V7'),.5);}
  eq(app().expandCompact(read({V4:lead('1,2.4')})).leads.V4.j_mm,null);
});
test('H14 Two negative readings cannot average into confirmed posterior OMI',async()=>{
  const a=read({V1:-1.5,V2:-.5}),b=read({V1:-.5,V2:-1.5});
  for(const x of [a,b])eq((await run(x)).dec,'not_met');
  for(const pair of [[a,b],[b,a]]){const r=await run(...pair);eq(r.dec,'consult');eq(r.tri.lv,'amber');assert.ok(!r.s.omi.some(x=>x.confirmed));}
});
test('H15 Do not borrow S waves or QS morphology from the first reader',async()=>{
  const a=read({V2:[0,'u','i','n',0,0,'+',8]}),b=read({V2:[2,'u','c','n',1,0,'+',8]});
  const v3=lead(0,'i','-'),c=read({V2:lead(1,'i','-',8,'s'),V3:v3}),d=read({V2:[.5,'i','s','Q',0,0,'-',8],V3:v3});
  for(const [A,B,C] of [[a,b,b],[c,d,c]])for(const pair of [[A,B],[B,A]]){
    const r=await run(...pair,C);eq(r.dec,'consult');assert.ok(!r.fast.stemi.omi.some(x=>x.confirmed));assert.notEqual(r.tri.lv,'red');
  }
});
test('H16 Sgarbossa confirmation needs a common lead and a common rule',async()=>{
  const mk=(q,v)=>read({V2:lead(2,'u','-',q,'s'),V5:lead(v,'u','+',8,'s')},{bbb:'LBBB',omi:['Modified Sgarbossa'],qrs_ms:150});
  const a=mk(8,.5),b=mk(9,1);
  for(const x of [a,b])eq((await run(x)).tri.lv,'red');
  for(const pair of [[a,b],[b,a]]){const r=await run(...pair,mk(9,.5));eq(r.dec,'consult');eq(r.tri.lv,'amber');
    assert.ok(r.fast.stemi.omi.some(x=>/Sgarbossa/.test(x.n)&&!x.confirmed));}
});
test('H17 Conflicting T axes cannot rewrite polarity even with verified STJ',async()=>{
  const t=fill({aVR:1,aVL:1,II:-2,III:-2,aVF:-2,V4:-1,V2:-.5,V3:-.5});
  const mk=ax=>read({...t,aVR:lead(1,'i'),aVL:lead(1,'i')},{pm:{stj:t,axes:'60/20/'+ax},omi:['Northern OMI']});
  for(const x of [90,-90]){const r=await run(mk(x),mk(-x),mk(x),table(t));eq(r.tri.lv,'amber');assert.match(r.d._disagree.join(' '),/axis/i);}
});
test('H23 The map and evaluation use the same minimum QRS depth',async()=>{
  for(const q of [2,3]){
    const a=read({V2:lead(2,'u','-',q,'s')},{bbb:'LBBB',omi:['Modified Sgarbossa'],qrs_ms:150});
    const r=await run(a);eq(/1 lead Sgarbossa-positive/.test(r.api.leadMap(r.d).textContent),q===3);eq(r.s.omi.some(x=>x.confirmed),q===3);}
});
test('H24 LVH measurements are neither a borderline nor an eligible standard pair',async()=>{
  const r=await run(read({V4:3,V5:4},{lvh:true}));eq(r.dec,'consult');assert.deepEqual(r.s.edge,[]);
  assert.doesNotMatch(r.api.leadMap(r.d).textContent,/at cut-off/);
  assert.ok(!r.d.evidence.some(x=>x.criterion==="meets this patient's threshold"));
});
test('H44 A flat and upright T wave disagree despite confirmed J measurements',async()=>{
  const t=fill({I:-1,III:1,aVR:.5,aVL:-1,aVF:.5,V2:-.5,V4:-1});
  const mk=p=>read({...t,V4:lead(-1,p)},{omi:p==='u'?['Aslanger pattern']:[]},{xl:{V3R:[1,'u']}});
  for(const [x,y] of [['u','f'],['f','u']]){
    const r=await run(mk(x),mk(y),mk('f'),table(t));eq(r.tri.lv,'amber');assert.match(r.d._disagree.join(' '),/V4 T/);
    assert.ok(!r.d._conf.why.some(x=>x.includes('agreed on every lead')));}
});

test('H16 Both readers agree on the ratio in one lead despite different QRS depths',async()=>{
  const mk=(j,q,cal=10)=>read({V3:lead(j,'u','-',q,'s')},{bbb:'LBBB',omi:['Modified Sgarbossa'],qrs_ms:150},{cal});
  const a=mk(1,3),b=mk(2,8);
  for(const [x,y] of [[a,b],[b,a],[a,mk(4,16,20)],[mk(4,16,20),a]]){
    const r=await run(x,y);eq(r.dec,'consult');
    const pattern=r.fast.stemi.omi.find(o=>/Sgarbossa/.test(o.n));
    assert.ok(pattern?.confirmed);assert.match(pattern.why,/V3/);
    assert.match(r.api.leadMap(r.fast).textContent,/1 lead Sgarbossa-positive/);
  }
  for(const pair of [[a,mk(2,9)],[mk(2,9),a]])assert.ok(!(await run(...pair)).fast.stemi.omi.some(o=>o.confirmed));
});

test('H14 Preserve the second look for small patterns found only in a blend',async()=>{
  const mk=L=>read(L,{omi:['Aslanger']});
  const a=mk({III:1,V1:1}),b=mk({III:1,V4:-1}),c=mk({III:1,V1:.5,V4:-.5});
  for(const pair of [[a,b],[b,a]]){
    const r=await run(...pair,c);
    assert.ok(r.api.needsThorough(r.fast));
    const p=r.s.omi.find(x=>/Aslanger/.test(x.n));
    assert.ok(p&&!p.confirmed);assert.match(p.why,/found by one read only/);eq(r.dec,'not_met');
  }
  assert.ok((await run(c,c,c)).s.omi.some(x=>/Aslanger/.test(x.n)&&x.confirmed));
});
