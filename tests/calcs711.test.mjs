// Synthetic readings and manual calculator edits. Run with node tests/calcs711.test.mjs.
import { archived } from "./archived-scores.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from 'node:assert/strict';
import { app, F, lead } from './probe711.mjs';

async function kase(id, title, run) {
  try {
    await run(app());
    console.log('PASS', id, title);
  } catch (e) {
    console.error('FAIL', id, title, e);
    process.exitCode = 1;
  }
}

await kase('V711-12', 'negative beat median is not lost', async a => {
  for (const j of [0.5, -1]) {
    const raw = F({ rate: 70, L: { V1: 0.5, V2: -1 } });
    raw.pa[0] = '70';
    const d = await a.settleReads([raw]);
    assert.equal(d.stemi.decision, 'not_met');
    a.applyLook(d, a.lookLeads(d), { cal: 10, L: { V1: { n: 2, b: [-1, -1], j, q: 'c', w: '' } } });
    a.lookDecide(d);
    assert.equal(d.stemi.decision, 'consult');
    assert.match(d.stemi.reasoning, /V1 \+0.5 mm.*V1 -1 mm/);
    assert.doesNotMatch(d.stemi.criterion, /more ST elevation/);
    assert.deepEqual(d._look.agree, []);
  }
});

await kase('V711-19', 'rate spread reaches alerts and calculators', async a => {
  const af = (rate, hr = rate, param = rate, L = {}) => F({ rc: 'afib', rate, pm: { hr: String(hr) }, L },
    { pa: [String(param), 'irregular', 'absent', '', '90', '', 'normal'] });
  const check = (d, high) => {
    assert.match(d._rhythm.title, new RegExp('~' + high + '/min'));
    assert.equal(d._rhythm.level, 'caution');
    assert.equal(a.calcPrefill(d).rate, null);
    assert.ok(a.calcPrefill(d).rateClash);
  };
  check(await a.settleReads([af(115, 105, 125)]), 125);
  for (const b of [af(80, 160), af(80, 80, 160)]) {
    check(await a.settleReads([af(80), b]), 160);
    check(await a.settleReads([b, af(80)]), 160);
  }
  const L = { V4: 2, V5: 2 };
  const fast = await a.settleReads([af(160, 160, 160, L)]);
  check(await a.confirm(fast, af(80, 80, 80, L)), 160);
  const control = await a.settleReads([af(115, 110, 120)]);
  assert.equal(a.calcPrefill(control).rate, 115);
});

await kase('V711-20', 'higher QTc survives mixed sources', async a => {
  const qt = (pm, pa, flag = null) => F({ rate: 94, pm: { qtc: pm }, fl: [flag] },
    { pa: ['94', 'regular', 'present', '150', '90', pa, 'normal'] });
  const check = d => assert.match(d._rhythm.flags.map(x => x.t).join(' '), /Prolonged QTc \(~501 ms/);
  const conflict = await a.settleReads([qt('400/501', '400/501', 410)]);
  check(conflict);
  assert.ok(!a.calcPrefill(conflict).qtcPrinted && !a.calcPrefill(conflict).qtc);
  const split = await a.settleReads([qt('QT 400 ms', '400/501')]);
  check(split);
  assert.equal(a.calcPrefill(split).qt, 400);
  assert.equal(a.calcPrefill(split).qtcPrinted, 501);
  const dbl = await a.settleReads([qt('380/410', '380/410'), qt('400/501', '400/501')]);
  check(dbl);
  assert.ok(!a.calcPrefill(dbl).qtcPrinted);
  const both = await a.settleReads([qt('400/400', '400/400'), qt('510/510', '510/510', 510)]);
  assert.equal(a.calcPrefill(both).qtc, 510);
  assert.ok(!a.calcPrefill(both).qt);
});

await kase('V711-21', 'unit-labelled QT stays uncorrected', async a => {
  for (const qtc of ['QT (ms) 520', 'QT 520 ms', 'QT [ms]: 520']) {
    const raw = F({ pm: { qtc } });
    raw.pa[5] = '';
    const d = await a.settleReads([raw]);
    assert.deepEqual(a.printedQt(d), { qt: 520, qtc: 0 });
    assert.equal(d._rhythm.flags.some(x => x.t.includes('Prolonged QTc')), false);
  }
  assert.deepEqual(a.qtParse('QT (ms) 400 QTc (ms) 501'), { qt: 400, qtc: 501 });
});

await kase('V711-22', 'rejected ECG cannot prefill scores', async a => {
  const raw = F({}, { ok: 0 });
  raw.pa[5] = '400/438';
  const p = a.calcPrefill(await a.settleReads([raw]));
  assert.equal(p.read, false);
  for (const k of ['qt', 'rate', 'ecg', 'qtcPrinted']) assert.equal(p[k], undefined);
  assert.equal(p.age, 60);
  assert.equal(p.sex, 'Male');
});

await kase('V711-23', 'S depth retains precision', async a => {
  for (const depth of [4.04, 4]) {
    const d = await a.settleReads([F({ bbb: 'LBBB', qrs_ms: 150, L: { V1: lead(1, 'u', '-', depth) } })]);
    const p = a.calcPrefill(d);
    assert.equal(p.exc.s, depth);
    assert.equal(p.sg[2], depth === 4);
    assert.equal(p.exc.r, 1 / depth);
  }
});

// Capture the controls created by the real calculator and drive its input callbacks.
function calculator(name) {
  const dir = process.argv[2] || fileURLToPath(new URL('../', import.meta.url));
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const page = html.includes('  function ' + name + '(') ? html : archived;
  const start = page.indexOf('  function ' + name + '(');
  const source = page.slice(start, page.indexOf('\n  function ', start + 1));
  const state = { questions: [], inputs: [] };
  const cQ = (_, label, sub, options, selected, pick) => {
    const item = { selected, pick, set(v) { this.selected = v; } };
    state.questions.push(item);
    return item;
  };
  const cNum = (_, inputs) => (state.inputs = inputs);
  const cRes = () => (level, title) => { state.title = title; };
  const card = () => ({ appendChild() {} });
  const run = new Function('cQ', 'cNum', 'cRes', 'cCard', 'el', 'paperGet', source + '\nreturn ' + name + '({});');
  run(cQ, cNum, cRes, card, card, () => ({ speed: 25 }));
  return state;
}

await kase('V711-24', 'invalid depth clears numeric criterion', async () => {
  const ui = calculator('calcSgarbossa');
  const [a, b, c] = ui.questions;
  const [st, depth] = ui.inputs;
  a.pick(0); b.pick(0); st.on(3); depth.on(10);
  assert.match(ui.title, /POSITIVE/);
  for (const value of [0, NaN]) {
    depth.on(value);
    assert.match(ui.title, /Answer the three criteria/);
    assert.equal(c.selected, null);
  }
  c.pick(0);
  assert.match(ui.title, /Negative/);
  c.pick(1);
  assert.match(ui.title, /POSITIVE/);
});

await kase('V711-37', 'zero beats cannot confirm a lead', async a => {
  for (const [n, b] of [[0, []], [2, [0.5]], [0, [0.5, 0.5]], [2, [0.5, 0.5]]]) {
    const d = await a.settleReads([F({ L: { V4: 0.5, V5: 0.5 } })]);
    const reply = { n, b, j: 0.5, q: 'c', w: 'test' };
    const look = a.applyLook(d, a.lookLeads(d), { cal: 10, L: { V4: reply, V5: reply } });
    const enough = n === 2 && b.length === 2;
    assert.deepEqual(look.agree, enough ? ['V4', 'V5'] : []);
    assert.deepEqual(look.unclear, enough ? [] : ['V4', 'V5']);
    assert.equal(!!d.leads.V4.look_ok, enough);
    assert.equal(a.leadMap(d).textContent.includes('Confirmed on complete beats'), enough);
  }
});

await kase('V711-26', 'edge lead recognises a stronger neighbour', async a => {
  for (const withExtra of [false, true]) {
    const raw = F({ L: { V4: withExtra ? 1 : 2, V5: 1 }, fl: [null, 0, 0, 0, 0, 1] });
    if (withExtra) raw.xl = { V3R: [2, 'u'], V4R: [2, 'u'] };
    const d = await a.settleReads([raw]);
    assert.equal(d.stemi.decision, withExtra ? 'met' : 'consult');
    const evidence = d.evidence.map(x => x.claim + ' ' + x.criterion).join(' ');
    assert.doesNotMatch(evidence + a.leadMap(d).textContent, /lone lead|no neighbouring lead elevated/);
    assert.match(evidence, /neighbour/);
  }
  const lone = await a.settleReads([F({ L: { V4: 1 } })]);
  assert.match(a.leadMap(lone).textContent, /lone lead/);
});

await kase('V711-27', 'posterior text names one measured lead', async a => {
  const raw = () => F({ L: { V1: -1 }, omi: ['Posterior OMI'] });
  const d = await a.confirm(await a.settleReads([raw()]), raw());
  const text = a.nextSteps(d).join(' ');
  assert.match(text, /ST depression in V1 only/);
  assert.doesNotMatch(text, /no ST depression was measured/);
  assert.equal(d.stemi.decision, 'not_met');
});

await kase('V711-28', 'posterior note uses extra values', async a => {
  const d = await a.settleReads([F({ qa: [0, 'Severe noise'] }, { xl: { V7: [1, 'u'], V8: [1, 'u'] } })]);
  assert.equal(d.stemi.decision, 'consult');
  const text = a.leadMap(d).textContent;
  assert.match(text, /V7 \+1 mm \(needs ≥0\.5\), V8 \+1 mm \(needs ≥0\.5\)/);
  assert.doesNotMatch(text, /null mm/);
});

await kase('V711-29', 'partial dispute retains both values', async a => {
  const fast = await a.settleReads([F({ L: { V4: 1, V5: 2 } })]);
  const d = await a.confirm(fast, F({ L: { V4: 2, V5: 2 } }));
  const text = a.leadMap(d).textContent;
  assert.equal(d.stemi.decision, 'met');
  assert.match(text, /2 leads meet threshold/);
  assert.match(text, /1 to check on the paper/);
  assert.deepEqual(d._look.disagree, ['V4']);
});

await kase('V711-30', 'Smith display respects the comparison', async () => {
  const ui = calculator('calcSmith');
  const fill = values => values.forEach((v, k) => ui.inputs[k].on(v));
  fill([410, 10, 8, 0.5]);
  assert.match(ui.title, /Formula 18\.197 · < 18\.2/);
  fill([399, 15, 7, 1.5]);
  assert.match(ui.title, /Formula 18\.20 · ≥ 18\.2/);
});
