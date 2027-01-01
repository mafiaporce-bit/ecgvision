// Offline scripted replies. Run node tests/rules-consensus.test.mjs [source directory].
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, F, LEADS, lead } from "./probe711.mjs";

function read(L, extra={}, early=false) {
  const d=F({L,dx:"Sinus rhythm"});
  d.fl[5]=+early;
  d.xl=Object.fromEntries(Object.entries(extra).map(([k,v])=>[k,[v,"u"]]));
  return d;
}
async function result(a,first,second=first,later=first) {
  const f=await a.settleReads([first,second]);
  return a.needsThorough(f) ? a.confirm(f,later) : f;
}
async function focused(a,L,reply) {
  const d=await a.settleReads([read(L)]);
  assert.equal(d.stemi.decision,"not_met");
  assert.equal(a.needsThorough(d),false);
  const names=a.lookLeads(d);
  assert.deepEqual(names.sort(),Object.keys(reply).sort());
  a.applyLook(d,names,{cal:10,L:reply});
  a.lookDecide(d);
  a.applyCutoffRule(d);
  return d;
}
const beats=(v,j=v)=>({n:3,b:[v,v,v],j,q:"c",w:""});

test("C05 compares complete beats together when one summary conflicts",async()=>{
  const a=app();
  for(const [j1,j2] of [[.5,-1],[-1,1.5],[-1,-1],[.5,1.5]]) {
    const d=await focused(a,{V1:.5,V2:1.5},{V1:beats(-1,j1),V2:beats(-1,j2)});
    assert.equal(d.stemi.decision,"consult");
    assert.deepEqual(d._look.disagree,["V1","V2"]);
    assert.match(a.handoverText(d),/consult UMOC/);
  }
});

test("C26 a missing seventh depression cannot hide disagreement on aVR or V1",async()=>{
  const a=app();
  for(const up of ["aVR","V1"]) {
    const L={I:-1,II:-1,III:-1,aVL:-1,aVF:-1,V5:-1,V6:-1,[up]:2};
    for(const v of [null,-1]) for(const swap of [false,true]) {
      const x=read(L),y=read({...L,[up]:0,V6:v});
      const d=await result(a,swap?y:x,swap?x:y,x);
      assert.equal(d.stemi.decision,"consult");
      assert.ok(!d._confirmedYes);
    }
    const d=await result(a,read(L),read({...L,V6:null}));
    assert.equal(d.stemi.decision,"met");
    assert.equal(d._confirmedYes,true);
  }
});

test("C28 same side of the standard threshold can still change a pattern check",async()=>{
  const a=app({sex:"Female",age:60});
  for(const t of ["i","b","u"]) {
    const d=await focused(a,{V2:lead(1,t),V3:lead(0,t)},{V2:beats(.5)});
    assert.equal(d.stemi.decision,t==="u"?"not_met":"consult");
    assert.deepEqual(d._look.agree,t==="u"?["V2"]:[]);
    if(t!=="u") {
      assert.ok(!d.leads.V2.look_ok);
      assert.match(d.stemi.reasoning,/Wellens/);
    }
  }
  const mixed=await focused(a,{V4:.5,V5:.5},{V4:beats(1),V5:beats(0)});
  assert.equal(mixed.stemi.decision,"consult");
});

test("C31 two standard leads give no reading and preserve the measured elevation",async()=>{
  const a=app(),missing=Object.fromEntries(LEADS.map(k=>[k,null]));
  for(const j of [2,0]) {
    const r=read({...missing,V4:j,V5:j});
    const d=await result(a,r);
    assert.equal(d.stemi.decision,"consult");
    assert.equal(d.stemi.unreadable,true);
    assert.ok(!d._confirmedYes);
    assert.match(a.handoverText(d),/NO READING/);
    if(j) assert.match(d.stemi.reasoning,/V4 \+2.*V5 \+2/);
  }
  const d=await result(a,read({...missing,V4:2,V5:2,V6:0}));
  assert.equal(d.stemi.decision,"met");
});

const rv={V3R:2,V4R:2},post={V7:2,V8:2},weak={V1:-2,V2:-2,V4:1,V5:1};
test("H34 every alternative passing its own margin reaches the comparison",async()=>{
  const a=app(),x=read(weak,{...rv,...post},true),y=read(weak,{...rv,V7:0,V8:0},true);
  for(const [p,q] of [[x,y],[y,x]]) {
    const d=await result(a,p,q,x);
    assert.equal(d.stemi.decision,"met");
    assert.equal(d._confirmedYes,true);
    assert.deepEqual(d.stemi.basis.extra,["V3R","V4R"]);
    assert.match(d.stemi.criterion,/right ventricular/i);
    assert.ok(!d.stemi.warnings.some(w=>/YES rests on .*Posterior/.test(w)));
  }
});

test("H35 a third depression cannot disqualify two that pass the margin",async()=>{
  const a=app();
  for(const V3 of [-1,0]) {
    const d=await result(a,read({...weak,V3},post,true));
    assert.equal(d.stemi.decision,"met");
    assert.deepEqual(d.stemi.basis.leads,["V1","V2"]);
    assert.equal(d._confirmedYes,true);
  }
  for(const r of [read({...weak,V2:-1,V3:-1},post,true),read(weak,{V7:.5,V8:2},true)])
    assert.equal((await result(a,r)).stemi.decision,"consult");
});

test("H36 the handover and checks confirm only the shared extra territory",async()=>{
  const a=app(),both=read({},{...rv,...post});
  for(const [extra,want,other] of [[{...rv,V7:0,V8:0},rv,/LCx/],[{...post,V3R:0,V4R:0},post,/RV MI|right ventricular/i]]) {
    const f=read({},extra),d=await result(a,f,f,both);
    assert.equal(d._confirmedYes,true);
    assert.deepEqual(d.stemi.basis.extra,Object.keys(want));
    assert.doesNotMatch(a.handoverText(d),other);
    assert.match(a.handoverText(d),/unconfirmed|not confirmed/i);
    assert.ok(!d.stemi.checks.some(x=>x.ok===true&&other.test(x.t)));
  }
  assert.match(a.handoverText(await result(a,both)),/LCx occlusion and right ventricular MI/);
});

test("C28b conflicting summaries cannot hide a nonnegative complete-beat median",async()=>{
  const a=app({sex:"Female",age:60});
  for(const t of ["i","b"]) for(const v of [0,.5]) {
    const d=await focused(a,{V2:lead(1,t),V3:lead(0,t)},{V2:beats(v,1)});
    assert.equal(d.stemi.decision,"consult");
    assert.equal(d._look.leads.V2.b,v);
    assert.match(d.stemi.reasoning,/Wellens/);
  }
});
