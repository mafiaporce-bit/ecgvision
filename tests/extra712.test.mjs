// Offline ECG result and viewer regressions. No real readings or external requests.
import assert from "node:assert/strict";
import fs from "node:fs";
import {app, F, lead} from "./probe711.mjs";
async function kase(id, title, fn) {
  if (process.argv[3] && process.argv[3]!==id) return;
  try { await fn(); console.log("PASS", id, title); }
  catch(e) { console.error("FAIL", id, title, e); process.exitCode=1; }
}

await kase("V712-31","hyphenation preserves the monitor warning",async()=>{
  const a=app({age:55}), result=async (line,L={})=>a.settleReads([F({L,pm:{interp:[line]}})]);
  for(const line of ["ST-ELEVATION MYOCARDIAL INFARCTION","ST‑ELEVATION MYOCARDIAL INFARCTION","ST ELEVATION MI"]){
    assert.equal((await result(line)).stemi._mon,"stemi",line);
  }
  for(const line of ["NON-ST-ELEVATION MYOCARDIAL INFARCTION","No ST elevation MI criteria met","Possible ST-elevation MI","ST-elevation MI ruled out"]){
    assert.equal((await result(line)).stemi.decision,"not_met",line);
  }
  assert.equal((await result("Left bundle-branch block",{V4:2,V5:2})).stemi.wide,true);
  assert.equal((await result("Incomplete right bundle-branch block")).stemi.decision,"not_met");
});
