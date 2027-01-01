// Synthetic readings and manual calculator edits. Run with node tests/calcs711.test.mjs.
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
