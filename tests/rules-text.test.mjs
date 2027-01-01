// Offline. Two identical synthetic reads and, where requested, the same thorough read.
// Run with node tests/rules-text.test.mjs [source-dir].
import assert from "node:assert/strict";
import test from "node:test";
import {app, F, lead, LEADS} from "./probe711.mjs";

const pair={V4:2,V5:2}, bif={bbb:"bifascicular",qrs_ms:150};
async function read(line, opts={}, verified=null) {
  const interp=Array.isArray(line)?line:[line];
  const table=verified&&Object.fromEntries(LEADS.map(k=>[k,verified[k]??0]));
  const a=app({stj:table&&{found:true,img:0,a:table,b:table,stj:table}});
  const input=()=>F({...opts,pm:{interp,stj:table||{}}},
    {pa:["72","regular","present",String(opts.pr||160),String(opts.qrs_ms||90),"","normal"]});
  let d=await a.settleReads([input(),input()]);
  if(a.needsThorough(d))d=await a.confirm(d,input());
  return {d,st:d.stemi,tri:a.omniTriage(d),hl:a.headline(d),hand:a.handoverText(d)};
}
const decision=async (line,opts)=> (await read(line,opts)).st.decision;
test("C06 qualifiers belong to their own finding",async()=>{
  for(const line of ["LVH with possible strain","LVH","Old LBBB","Known LBBB"])
    assert.equal(await decision(line,{L:pair,qrs_ms:150}),"consult",line);
  for(const line of ["STEMI, possible right ventricular involvement","STEMI"])
    assert.equal(await decision(line),"consult",line);
  for(const line of ["Possible LVH","No LVH","LVH unlikely"])
    assert.equal(await decision(line,{L:pair}),"met",line);
  for(const line of ["Old MI","Old STEMI"])assert.equal(await decision(line),"not_met",line);
});
test("C07 distinguish unchanged from resolved findings",async()=>{
  for(const line of ["No significant change in LBBB","Left bundle branch block unchanged"])
    assert.equal(await decision(line,{L:pair,qrs_ms:140}),"consult",line);
  for(const line of ["No significant change in RBBB","Right bundle branch block unchanged"])
    assert.equal(await decision(line,{qrs_ms:140}),"consult",line);
  for(const line of ["LBBB no longer present","No LBBB","No longer meets criteria for LBBB"])
    assert.equal(await decision(line,{L:pair,qrs_ms:140}),"met",line);
  assert.equal(await decision("STEMI criteria no longer met"),"not_met");
});
test("C08 retain wrapped phrases and separate unrelated lines",async()=>{
  for(const line of [["Left ventricular","hypertrophy"],"Left ventricular hypertrophy",["No prior ECG","Left ventricular","hypertrophy"]])
    assert.equal(await decision(line,{L:pair}),"consult",String(line));
  for(const line of [["ST ELEVATION","MI CRITERIA MET"],"ST ELEVATION MI CRITERIA MET"])
    assert.equal(await decision(line),"consult",String(line));
  assert.equal(await decision(["No left ventricular","hypertrophy"],{L:pair}),"met");
  assert.equal(await decision(["ST ELEVATION","MI CRITERIA NOT MET"]),"not_met");
});
test("C09 equivalent printed acute infarction statements require review",async()=>{
  for(const line of ["Acute inferior MI","Acute inferior myocardial infarction","Inferior infarct, acute","Acute inferior infarct","Acute MI"])
    assert.equal(await decision(line),"consult",line);
  for(const line of ["No acute inferior MI","Subacute inferior MI","Acute MI ruled out","Old inferior infarct"])
    assert.equal(await decision(line),"not_met",line);
});
test("C10 printed bifascicular block prompts review without dating it",async()=>{
  for(const line of ["Bifascicular block","Right bundle branch block with left anterior fascicular block","RBBB + LAFB"]){
    const {d,st}=await read(line,{qrs_ms:150});
    assert.equal(st.decision,"consult",line);
    assert.equal(d.conduction.bbb,"bifascicular",line);
    assert.ok(st.omi.some(x=>x.onsetUnknown&&!x.confirmed),line);
  }
  assert.equal(await decision("No bifascicular block",{qrs_ms:150}),"not_met");
  assert.equal((await read("Bifascicular block",{bbb:"LBBB",qrs_ms:150})).d.conduction.bbb,"LBBB");
});
test("H11 only affirmative Normal ECG triggers the guard",async()=>{
  for(const line of ["Not a normal ECG","No longer a normal ECG","Abnormal ECG",""])
    assert.equal(await decision(line,{L:pair}),"met",line);
  assert.equal(await decision(["Normal ECG","No abnormal ST findings"],{L:pair}),"consult");
});
test("H12 preserve urgent review without relabeling acute non-ST as STEMI",async()=>{
  for(const line of ["Acute non-ST elevation myocardial infarction","Acute non-ST-elevation MI","Acute NSTEMI"]){
    const {st,hand}=await read(line);
    assert.equal(st.decision,"consult",line);
    assert.doesNotMatch(st.criterion+hand,/reports STEMI/i);
    assert.ok(st.reasoning.includes(line));
  }
  assert.equal((await read("Acute ST elevation myocardial infarction")).st._mon,"stemi");
  assert.equal(await decision("Non-ST elevation myocardial infarction"),"not_met");
  assert.equal(await decision("No acute non-ST elevation MI"),"not_met");
});
test("H21 only unchanged complete bifascicular block resolves onset review",async()=>{
  for(const line of [["First degree AV block unchanged","New bifascicular block"],["Old RBBB","New LAFB"],"Old RBBB","New bifascicular block"]){
    const {st}=await read(line,{...bif,pr:240});
    assert.ok(st.omi.some(x=>x.onsetUnknown),String(line));
    assert.ok(!st.checks.some(x=>/unchanged from an earlier/.test(x.t)));
  }
  const {st}=await read("Bifascicular block unchanged from prior ECG",bif);
  assert.ok(!st.omi.some(x=>x.onsetUnknown));
  assert.ok(st.checks.some(x=>/unchanged from an earlier/.test(x.t)));
});
test("H22 headline timing comes from evaluated status even mid-sentence",async()=>{
  for(const dx of ["Sinus rhythm with new-onset bifascicular block","Sinus rhythm, new-onset bifascicular block","New-onset bifascicular block"]){
    for(const line of ["","Bifascicular block unchanged"]){
      const {hl,d,hand}=await read(line,{...bif,dx,omi:["New-onset bifascicular block"]});
      assert.doesNotMatch(hl.text+hand,/new[- ]onset bifascicular/i);
      assert.match(hl.text,line?/unchanged/i:/onset unknown/i);
      assert.equal(d.primary.rhythm,dx);
    }
  }
  const dx="No new-onset bifascicular block";
  assert.equal((await read("",{...bif,dx})).hl.text,dx);
});
test("C30 ventricular pacing applies in either word order",async()=>{
  for(const line of ["Paced ventricular rhythm","Ventricular paced rhythm"]){
    const {d,st}=await read(line,{L:pair,qrs_ms:140},pair);
    assert.equal(st.decision,"consult",line);
    assert.equal(d.conduction.bbb,"paced");
    assert.equal(d._stjVerified.length,12);
  }
  for(const line of ["No paced ventricular rhythm","Atrial paced rhythm","Atrial paced rhythm with premature ventricular complexes"])
    assert.equal(await decision(line,{L:pair}),"met",line);
});
test("H41 headline names final verified leads after a territory change",async()=>{
  const dx="Sinus rhythm with inferior ST elevation in II, III, aVF",L={II:2,III:2,aVF:2};
  const {hl,st}=await read("",{L,dx},pair);
  assert.equal(st.decision,"met");
  assert.match(hl.text,/V4.*V5/);
  assert.doesNotMatch(hl.text,/inferior|aVF/);
  assert.ok(hl.note.includes(dx));
  assert.equal((await read("",{L,dx})).hl.text,dx);
});
test("H42 a crease is a word, not a substring of increased",async()=>{
  for(const t of ["increased voltage","higher voltage","decreased voltage","paper crease","creased paper","paper creases"]){
    const {tri,st}=await read("",{L:{V4:1,V5:1},qa:[1,"Clear tracing, "+t]});
    assert.equal(tri.sig,t.includes("voltage")?"OPTIMAL":"SUB-OPTIMAL",t);
    assert.equal(st.decision,t.includes("voltage")?"met":"consult",t);
  }
});
test("H43 negative reversal statements agree in signal, triage and handover",async()=>{
  for(const t of ["Clear tracing, no lead reversal","Clear tracing","Lead reversal not seen","No evidence of lead reversal","No suspected lead reversal","Lead reversal not suspected"]){
    const {tri,hand}=await read("",{qa:[1,t]});
    assert.equal(tri.lv,"green",t);
    assert.equal(tri.sig,"OPTIMAL",t);
    assert.doesNotMatch(hand,/HIGH-RISK/);
  }
  for(const t of ["Lead reversal","Possible lead reversal","No noise but possible lead reversal","Cannot rule out lead reversal","Could not exclude lead reversal"]){
    const {tri}=await read("",{qa:[1,t]});
    assert.equal(tri.lv,"amber",t);
    assert.match(tri.why.join(" "),/lead reversal/i);
  }
});
test("M45 posterior explanation preserves each measured T polarity",async()=>{
  for(const t of ["u","i"]){
    const {st}=await read("",{L:{V1:lead(-1,"i"),V2:lead(-1,t)}});
    assert.equal(st.decision,"consult");
    for(const text of [st.reasoning,st.checks.find(x=>/^\(ii\)/.test(x.t)).t])
      assert.match(text,t==="u"?/V1 inverted.*V2 upright/i:/V1, V2 with inverted T/i);
  }
});

test("H11 same-line unrelated negatives do not suppress a normal statement",async()=>{
  for(const line of ["Normal ECG, no abnormal ST findings","No abnormal ST findings, Normal ECG","Normal ECG with no abnormal ST findings"])
    assert.equal(await decision(line,{L:pair}),"consult",line);
  for(const line of ["Otherwise normal ECG","Borderline ECG, Normal ECG","Normal ECG, abnormal rhythm","Not a normal ECG, no abnormal ST findings"])
    assert.equal(await decision(line,{L:pair}),"met",line);
});

test("C07 keep negatives scoped to one printed finding",async()=>{
  for(const line of ["STEMI, ruled out","Acute MI, excluded","STEMI criteria, no longer met","Acute inferior MI, now ruled out"])
    assert.equal(await decision(line),"not_met",line);
  const a=app();
  const flags=line=>a.monFlags({printed:{interpretation:[line]}});
  for(const [finding,key] of [["STEMI","stemi"],["Acute inferior MI","acuteMI"],["Acute NSTEMI","acuteNonST"],
    ["LVH","lvh"],["LBBB","lbbb"],["RBBB","rbbb"],["Bifascicular block","bif"],["Paced ventricular rhythm","paced"]]){
    for(const line of [finding+", no Q waves","No Q waves, "+finding,finding+" with possible strain",finding+", no previous ECG available"])
      assert.ok(flags(line)[key]?.hard,line);
    for(const line of ["No "+finding,finding+", ruled out",finding+" no longer present","Possible "+finding])
      assert.ok(!flags(line)[key]?.hard,line);
  }
  assert.equal(await decision("STEMI, ruled out. LVH",{L:pair}),"consult");
});

test("H12 non-ST segment and territory variants retain the correct alert",async()=>{
  for(const line of ["Acute non-ST segment elevation myocardial infarction","Acute non-ST-segment elevation MI","Acute inferior NSTEMI"]){
    const {st}=await read(line);
    assert.equal(st.decision,"consult",line);
    assert.equal(st._mon,"acuteNonST",line);
    assert.ok(st.reasoning.includes(line));
    assert.equal(await decision("No "+line),"not_met");
    assert.equal(await decision(line+", ruled out"),"not_met");
  }
  assert.equal((await read(["No acute inferior NSTEMI","STEMI"])).st._mon,"stemi");
});

test("H21 a prior RBBB does not establish both components were present",async()=>{
  for(const line of ["Old RBBB with left anterior fascicular block","Known RBBB + LAFB",["Bifascicular block unchanged","New bifascicular block"]])
    assert.ok((await read(line,bif)).st.omi.some(x=>x.onsetUnknown),String(line));
  for(const line of ["Known bifascicular block","No significant change in RBBB with LAFB","RBBB with LAFB unchanged"])
    assert.ok((await read(line,bif)).st.bifUnchanged,line);
});

test("H12 preserve the review safeguard for every acute monitor alert",async()=>{
  const ref=(await read("STEMI")).d._conf.score;
  assert.ok(ref<(await read("")).d._conf.score);
  for(const line of ["Acute inferior MI","Acute non-ST elevation MI","Acute NSTEMI"]){
    const {d,st}=await read(line);
    assert.equal(st.decision,"consult",line);
    assert.equal(d._conf.score,ref,line);
    assert.ok(d._conf.why.some(x=>/monitor.*review/i.test(x)),line);
  }
});
