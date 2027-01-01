// Synthetic single and double reads. Run with node tests/onset.test.mjs.
import assert from 'node:assert/strict';
import {app, F} from './probe711.mjs';

const named = 'New-onset bifascicular block';
const block = x => /bifascicular/i.test(x.n);
async function read(options, count=2) {
  const a = app();
  const inputs = Array.from({length:count}, () => F({bbb:'bifascicular', qrs_ms:140, ...options}));
  const d = await a.settleReads(inputs);
  const st = d.stemi;
  assert.ok(!st.cands.some(n=>/bifascicular/i.test(n)));
  assert.ok(!st.omi.some(x=>block(x) && x.confirmed));
  return {st, triage:a.omniTriage(d), hand:a.handoverText(d)};
}

for (const [label, opts, count] of [
  ['one read, no pattern named', {}, 1],
  ['two reads naming the same pattern', {omi:[named]}, 2],
  ['no comparison available', {bbb:'RBBB + LAFB', pm:{interp:['No previous ECG available']}}, 2],
  ['LVH with inferior ST elevation', {lvh:true, L:{II:1.5,III:2,aVF:1.5,aVL:-1}}, 2],
]) {
  const {st,triage,hand} = await read(opts,count);
  assert.equal(st.decision,'consult');
  assert.ok(st.omi.some(x=>block(x) && x.confirmed===false && /onset unknown/i.test(x.n)));
  assert.equal(triage.lv,'amber');
  assert.match(triage.action,/Call UMOC/);
  assert.match(hand,/onset unknown/i);
  assert.doesNotMatch(hand,/OMI pattern confirmed|new-onset bifascicular/i);
  console.log('PASS',label);
}

const prior = await read({pm:{interp:['Bifascicular block unchanged from prior ECG']},omi:[named]});
assert.equal(prior.st.decision,'consult');
assert.ok(!prior.st.omi.some(block));
console.log('PASS unchanged block stays out of the OMI list');

const met = await read({L:{V4:2,V5:2}});
assert.equal(met.st.decision,'met');
assert.match(met.triage.label,/STEMI PPCI criteria met/);
assert.equal(met.triage.lv,'red');
console.log('PASS independent standard activation is preserved');

const other = await read({L:{V1:-2,V2:-2}});
assert.deepEqual(other.st.omi.filter(x=>x.confirmed).map(x=>x.n),['Posterior OMI']);
assert.match(other.triage.action,/Posterior OMI/);
assert.doesNotMatch(other.triage.action,/bifascicular/i);
assert.equal(other.triage.lv,'red');
console.log('PASS independent OMI alert names only the qualifying pattern');
