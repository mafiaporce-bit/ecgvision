// Offline, synthetic calculator, rhythm, and result tests. No server calls.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {app, F, lead} from './probe711.mjs';

const root = process.argv[2] || fileURLToPath(new URL('../', import.meta.url));
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
async function check(id, title, run) {
  try {
    await run(app());
    console.log('PASS', id, title);
  } catch (error) {
    console.error('FAIL', id, title, error);
    process.exitCode = 1;
  }
}
const qt = (qtc, flag = null, L = {}) => F({L, rate:94, pm:{qtc}, fl:[flag]},
  {pa:['94','regular','present','150','90','','normal']});
const flags = d => d._rhythm.flags.map(x => x.t).join(' ');

await check('V712-26', 'Double-check rejects non-ECG replies in either order', async a => {
  const one = F(), two = F({}, {ok:0});
  for (const pair of [[one,two],[two,one]]) {
    const d = await a.settleReads(pair);
    assert.ok(d.stemi.unreadable);
    assert.ok(!a.calcPrefill(d).read);
    assert.ok(!a.needsThorough(d));
    assert.doesNotMatch(a.handoverText(d), /NOT met \(NO\)|MET \(YES/);
  }
  const mixed = await app({nPhotos:2}).settleReads([one,F({}, {ok:0,same:0})]);
  assert.equal(mixed.same_patient, false);
  assert.ok(mixed.stemi.blocked);
  assert.equal((await a.settleReads([one,one])).stemi.decision, 'not_met');
  const high = F({L:{V4:2,V5:2}});
  const rejectedHigh = F({L:{V4:2,V5:2}}, {ok:0});
  for (const pair of [[high,rejectedHigh],[rejectedHigh,high]]) {
    const out = await a.settleReads(pair);
    assert.equal(a.needsThorough(out), false);
    assert.ok(a.decideAgain(out,{age:55,sex:'Male'}).unreadable);
  }
});

await check('V712-21', 'critical rhythm disagreement survives reader order', async a => {
  const one = F(), two = F({rc:'complete_block', dx:'complete AV block'});
  for (const pair of [[one,two],[two,one]]) {
    const d = await a.settleReads(pair);
    assert.equal(d._rhythm.level, 'critical');
    assert.match(flags(d), /complete.*block/i);
    assert.match(flags(d), /disagree|conflict|check/i);
    assert.equal(d._rhythm.actions.length, 0);
    assert.match(a.handoverText(d), /disagree|conflict/i);
    assert.equal(d.stemi.decision, 'not_met');
  }
  assert.equal((await a.settleReads([one,one]))._rhythm.level, 'none');
  const paced = F({rc:'paced',bbb:'paced',qrs_ms:150,fl:[null,0,0,0,0,0,1,1,0]});
  for (const pair of [[paced,one],[one,paced]]) {
    const d = await a.settleReads(pair);
    assert.match(flags(d), /disagree/i);
    assert.match(flags(d), /failure to capture/i);
    assert.equal(d.stemi.decision, 'consult');
  }
});

await check('V712-22', 'handover identifies conflicting heart rates', async a => {
  const af = F({rc:'afib',rate:80,pm:{hr:'160'},qrs_ms:140},
    {pa:['80','irregular','absent','','140','','normal']});
  const d = await a.settleReads([af]);
  assert.equal(d._rhythm.level, 'critical');
  assert.match(d._rhythm.title, /160\/min/);
  assert.match(a.handoverText(d), /80.*160|160.*80/);
  assert.match(a.handoverText(d), /disagree|conflict|verify|check rate/i);
  assert.equal(a.calcPrefill(d).rate, null);
  for (const rate of [null,160]) {
    const lbbb = F({rc:'afib',bbb:'LBBB',qrs_ms:150,pm:{hr:'160'}},
      {rate,pa:['','irregular','absent','','150','','normal']});
    assert.equal((await a.settleReads([lbbb]))._conf.score, 55);
  }
  const normal = await a.settleReads([F()]);
  assert.match(a.handoverText(normal), /Sinus rhythm 72\/min/);
});

await check('V712-23', 'QTc label accepts the correction method', async a => {
  for (const value of ['QT 400 ms QTc (Bazett) 501 ms', 'QT 400 ms QTc 501 ms']) {
    const d = await a.settleReads([qt(value)]);
    assert.match(flags(d), /Prolonged QTc \(~501 ms/);
    assert.equal(a.calcPrefill(d).qtcPrinted, 501);
    assert.equal(a.calcPrefill(d).qt, 400);
  }
});

await check('V712-24', 'printed QTc and QT follow explicit label order', async a => {
  for (const value of ['QTc/QT 501/400 ms', 'QT/QTc 400/501 ms', '400/501 ms']) {
    const d = await a.settleReads([qt(value)]);
    assert.match(flags(d), /Prolonged QTc \(~501 ms/);
    assert.equal(a.calcPrefill(d).qtcPrinted, 501);
    assert.equal(a.calcPrefill(d).qt, 400);
  }
});

await check('V712-25', 'automatic confirmation keeps earlier QTc conflict', async a => {
  const L = {V4:2, V5:2}, one = qt('400/510',510,L), two = qt('400/400',400,L);
  for (const [first,second] of [[one,two],[two,one]]) {
    const fast = await a.settleReads([first]);
    assert.ok(a.needsThorough(fast));
    const d = await a.confirm(fast,second);
    assert.match(flags(d), /Prolonged QTc \(~510 ms/);
    assert.match(d.stemi.warnings.join(' '), /QTc values disagree.*400.*510/);
    assert.ok(!a.calcPrefill(d).qtcPrinted && !a.calcPrefill(d).qtc);
    assert.equal(d.stemi.decision, 'met');
  }
  const control = await a.confirm(await a.settleReads([one]),one);
  assert.equal(a.calcPrefill(control).qtcPrinted, 510);
});

await check('V712-27', 'a lead from one reader retains its QRS data', async a => {
  const base = {bbb:'LBBB',qrs_ms:150};
  for (const gain of [10,20]) {
    const f = gain / 10;
    const one = F({...base,L:{V1:null,V4:null}});
    const two = F({...base,L:{V1:lead(f,'u','-',3*f),V4:lead(0,'u','+',11*f)}},{cal:gain});
    for (const pair of [[one,two],[two,one]]) {
      const d = await a.settleReads(pair);
      assert.equal(a.calcPrefill(d).sg[2], true);
      assert.equal(a.calcPrefill(d).v4, 11);
      assert.ok(d.stemi.omi.some(x => /Sgarbossa/.test(x.n) && !x.confirmed));
      assert.equal(d.stemi.decision, 'consult');
    }
  }
});

await check('V712-28', 'a lone rate and QT parameter survive Double-check', async a => {
  const af = (hr,intervals) => F({rc:'afib'},{rate:null,pa:[hr,'irregular','absent','','90',intervals,'normal']});
  const one = af('',''), two = af('175','400/501');
  for (const pair of [[one,two],[two,one]]) {
    const d = await a.settleReads(pair);
    assert.match(d._rhythm.title, /175\/min/);
    assert.equal(a.calcPrefill(d).rate, 175);
    assert.equal(a.calcPrefill(d).qt, 400);
    assert.equal(a.calcPrefill(d).qtcPrinted, 501);
  }
});

await check('V712-29', 'age mismatch warns across the under-16 boundary', async () => {
  const start = page.indexOf('    {const pr=d.printed||{},pa=parseInt(pr.age,10)');
  const end = page.indexOf('    if(d._lowv&&',start);
  assert.ok(start > 0 && end > start);
  const renderWarning = new Function('d','$','S','v23Of','const st=d.stemi;\n' + page.slice(start,end));
  for (const [age,printed,warning] of [[16,15,true],[15,16,true],[17,16,false]]) {
    const env = {age,sex:'Female'}, a = app(env);
    const raw = F({L:{V4:2,V5:2},pm:{age:String(printed),sex:'F'}});
    const d = await a.confirm(await a.settleReads([raw]),raw);
    assert.equal(d.stemi.decision, age < 16 ? 'consult' : 'met');
    renderWarning(d, k => ({value:String(env[k])}), String, a.v23Of);
    assert.equal(d.stemi.warnings.some(x=>x.includes('Printout shows age')),warning);
  }
});

await check('V712-30', 'disputed QRS polarity cannot prefill modified Sgarbossa', async a => {
  const data = sign => F({bbb:'LBBB',qrs_ms:150,L:{V1:lead(1,'u',sign,10)}});
  for (const pair of [['+','-'],['-','+']]) {
    const d = await a.settleReads(pair.map(data));
    assert.ok(d._disagree.some(x => /V1 QRS/.test(x)));
    assert.doesNotMatch(d._conf.why.join(' '), /agreed on every lead/);
    assert.equal(a.calcPrefill(d).sgOK, false);
    assert.equal(d.stemi.decision, 'consult');
  }
  assert.ok(a.calcPrefill(await a.settleReads([data('+'),data('+')])).sgOK);
});
