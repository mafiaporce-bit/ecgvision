// Synthetic decision tests. Run node tests/decision711.test.mjs [app dir] [ID].
import assert from "node:assert/strict";
import { app, F, LEADS } from "./probe711.mjs";

async function kase(id, title, fn) {
  if (process.argv[3] && id !== process.argv[3]) return;
  try { await fn(); console.log("PASS", id, title); }
  catch (error) { console.error("FAIL", id, title, error); process.exitCode = 1; }
}
const pair = v => ({ V4: v, V5: v });
const table = L => Object.fromEntries(LEADS.map(k => [k, L[k] ?? 0]));
const close = (a, b = a) => ({ found: true, img: 0, a, b,
  stj: Object.fromEntries(Object.entries(a).filter(([k, v]) => b[k] === v)) });

await kase("V711-05", "printed QRS survives the merge", async () => {
  const api = app({ stj: close(table(pair(2))) });
  const A = F({ L: pair(2) });
  const B = F({ L: pair(2), pm: { qrs: "150" } }, { qrs_ms: null });
  B.pa[4] = "150"; B.fl[6] = 1;
  for (const readers of [[A, B], [B, A]]) {
    const d = await api.settleReads(readers);
    assert.equal(d.stemi.decision, "consult");
    assert.equal(d.conduction.qrs_ms, 150);
    assert.equal(d.stemi.wide, true);
  }
  assert.equal((await api.settleReads([A, A])).stemi.decision, "met");
});

await kase("V711-06", "photo confirmation requires matching support", async () => {
  const api = app();
  const A = F({ L: pair(3) }), B = F({}), C = F({ L: { II: 3, III: 3 } });
  for (const [a, b] of [[A, B], [A, C], [F({ L: pair(2) }), B],
    [F({ L: { ...pair(3), V6: 3 } }), F({ L: { V6: null } })]]) {
    for (const readers of [[a, b], [b, a]]) {
      const first = await api.settleReads(readers);
      assert.equal(first.stemi.decision, "consult");
      const result = await api.confirm(first, a);
      assert.equal(result.stemi.decision, "consult");
      assert.match(result.stemi.criterion, /reads disagree/i);
      assert.ok(!result._confirmedYes);
      const prior = JSON.parse(JSON.stringify(result._alts[0]));
      const pt = { age: 52, sex: "Male" };
      for (const x of [result, prior, ...prior._dbl]) api.decideAgain(x, pt);
      api.dblRule(prior, ...prior._dbl);
      api.tailFast(result, prior);
      assert.equal(result.stemi.decision, "consult");
    }
  }
  const mismatch = await api.confirm(await api.settleReads([A]), C);
  assert.equal(mismatch.stemi.decision, "consult");
  assert.ok(!mismatch._confirmedYes);
  const extra = F({}, { xl: { V3R: [2, "u"], V4R: [2, "u"] } });
  // A common qualifying finding can appear second. Extra findings do not invalidate it.
  const alsoRV = F({ L: pair(3) }, { xl: extra.xl });
  const six = { I: -1, II: -1, III: -1, V4: -1, V5: -1, V6: -1, aVR: 1 };
  const iv = F({ L: six }), seven = F({ L: { ...six, aVL: -1 } });
  for (const [a, b] of [[extra, alsoRV], [alsoRV, extra], [iv, seven], [seven, iv]]) {
    for (const initial of [[a], [a, b]]) {
      const first = await api.settleReads(initial);
      const checked = await api.confirm(first, b);
      assert.equal(checked.stemi.decision, "met");
      assert.equal(checked._confirmedYes, true);
      if (a === extra || b === extra) assert.match(checked.stemi.criterion, /right ventricular/i);
    }
  }
  const weak = F({ L: pair(1) }, { xl: extra.xl }); weak.fl[5] = 1;
  const other = F({ L: pair(1) }, { xl: { V7: [2, "u"], V8: [2, "u"] } }); other.fl[5] = 1;
  const five = F({ L: { ...six, I: 0, aVL: -1 } });
  const otherRaise = F({ L: { ...six, aVR: 0, V1: 1 } });
  const denied = F({ L: { II: 3, III: 3 } }, { xl: { V3R: [0, "u"], V4R: [0, "u"] } });
  for (const [a, b] of [[weak, other], [iv, five], [iv, otherRaise], [alsoRV, denied]]) {
    const result = await api.confirm(await api.settleReads([a]), b);
    assert.equal(result.stemi.decision, "consult");
    assert.ok(!result._confirmedYes);
  }
  for (const [a, b] of [[B, extra], [extra, B], [A, A]]) {
    const first = await api.settleReads([a, b]);
    assert.equal(first.stemi.decision, "met");
    assert.equal(api.needsThorough(first), true);
    assert.equal((await api.confirm(first, a === A ? A : extra))._confirmedYes, true);
  }
});

await kase("V711-07", "two versus two STJ stays unresolved", async () => {
  const a = table({}), b = table(pair(1)), api = app({ stj: close(a, b) });
  const copy = stj => F({ L: pair(1), pm: { stj } });
  for (const mains of [[b, a], [a, b]]) {
    const d = await api.settleReads(mains.map(copy));
    assert.equal(d.stemi.decision, "consult");
    assert.equal(d._stjVerified.length, 10);
    assert.deepEqual(d.stemi._stjAlt.leads, ["V4", "V5"]);
  }
  const control = await api.settleReads([copy(b), copy(b)]);
  assert.equal(control.stemi.decision, "met");
  assert.equal(control._stjVerified.length, 12);
});

await kase("V711-08", "limb fit cannot round up a disputed pair", async () => {
  const api = app({ stj: close({ I: 0, II: 0.99 }) });
  const copy = v => F({ pm: { stj: { I: 0, II: 0.99, III: v, aVR: -0.50, aVL: -0.50, aVF: v } } });
  const d = await api.settleReads([copy(1)]);
  assert.equal(d.stemi.decision, "consult");
  assert.deepEqual(d.stemi._stjAlt.leads, ["III", "aVF"]);
  assert.equal(d.stemi.J("II"), 0.99);
  assert.equal((await api.settleReads([copy(0.99)])).stemi.decision, "not_met");
  const exact = app({ stj: close({ II: 1.2, III: 1.2 }) });
  const control = await exact.settleReads([F({ pm: { stj: { I: 0, II: 1.2, III: 1.2, aVR: -0.6, aVL: -0.6, aVF: 1.2 } } })]);
  assert.equal(control.stemi.decision, "met");
  assert.equal(control._stjVerified.length, 6);
});

await kase("V711-09", "serial readings must refer to one recording", async () => {
  const env = { nPhotos: 2, stj: close(table(pair(2))) }, api = app(env);
  const A = F({ L: pair(2) }, { mi: 1 }), B = F({}, { mi: 2 });
  const check = d => {
    assert.equal(d.stemi.blocked, true);
    assert.equal(api.needsThorough(d), false);
    assert.equal(api.calcPrefill(d).read, false);
    assert.match(d.stemi.criterion, /recording/i);
    assert.doesNotMatch(api.handoverText(d), /activate|different patients|criteria MET/i);
    const saved = JSON.parse(JSON.stringify(d));
    api.decideAgain(saved, { age: 33, sex: "Female" });
    assert.equal(saved.stemi.blocked, true);
    assert.equal(api.calcPrefill(saved).read, false);
  };
  for (const reads of [[A, B], [B, A]]) check(await api.settleReads(reads));
  const mixed = await api.settleReads([A, { ...B, same: 0 }]);
  assert.equal(mixed.stemi.blocked, true);
  assert.match(mixed.stemi.criterion, /mixed patients/i);
  const pages = await api.settleReads([{ ...A, mi: 0 }, { ...A, mi: 0 }]);
  assert.equal(pages.stemi.decision, "met");
  env.stj = null;
  const fast = await api.settleReads([A]);
  assert.equal(api.needsThorough(fast), true);
  check(await api.confirm(fast, { ...A, mi: 2 }));
  assert.equal((await api.confirm(fast, A))._confirmedYes, true);
});

await kase("V711-10", "normal statement needs criterion-specific proof", async () => {
  const pm = { interp: ["Normal ECG"] };
  const iv = { I: -1, II: -1, III: -1, V4: -1, V5: -1, V6: -1, aVR: 1 };
  const extra = { V3R: [2, "u"], V4R: [2, "u"] };
  for (const [raw, stj] of [
    [F({ L: iv, pm }), close({ II: -1, III: -1 })],
    [F({ pm }, { xl: extra }), null],
    [F({ L: { V1: -1, V2: -1 }, pm }, { xl: { V7: [1, "u"], V8: [1, "u"] } }), close({ V1: -1, V2: -1 })]
  ]) {
    const api = app({ stj });
    const d = await api.settleReads([raw]);
    assert.equal(d.stemi.decision, "consult");
    assert.match(d.stemi.criterion, /Normal ECG/);
  }
  const full = table({ I: -1, II: -2, III: -1, aVR: 1.5, aVL: 0, aVF: -1.5, V4: -1, V5: -1 });
  for (const [L, confirmed] of [[{ ...pair(1), II: 2, III: 2 }, pair(1)], [full, full]]) {
    const d = await app({ stj: close(confirmed) }).settleReads([F({ L, pm })]);
    assert.equal(d.stemi.decision, "met");
    assert.ok(d.stemi.warnings.some(x => /Normal ECG/.test(x)));
  }
});

await kase("V711-13", "independent extra pairs keep their own margins", async () => {
  const api = app();
  async function read(rv, post, v9) {
    const xl = { V3R: [rv, "u"], V4R: [rv, "u"] };
    if (post) { xl.V7 = [post, "u"]; xl.V8 = [post, "u"]; }
    if (v9) xl.V9 = [v9, "u"];
    const raw = F({ L: pair(1) }, { xl }); raw.fl[5] = 1;
    const first = await api.settleReads([raw]);
    return (await api.confirm(first, raw)).stemi;
  }
  for (const post of [0.5, 0]) {
    const s = await read(2, post);
    assert.equal(s.decision, "met");
    assert.match(s.criterion, /right ventricular/i);
    assert.deepEqual(s.basis.extra, ["V3R", "V4R"]);
    assert.doesNotMatch(s.reasoning, /V7|V8/);
    assert.ok(!s.checks.some(c => c.ok === true && /LCx/.test(c.t)));
  }
  const posterior = await read(1, 1.5, 0.5);
  assert.equal(posterior.decision, "met");
  assert.deepEqual(posterior.basis.extra, ["V7", "V8"]);
  assert.doesNotMatch(posterior.reasoning, /V9|V3R|V4R/);
  assert.equal((await read(1, 0.5)).decision, "consult");
  assert.equal((await read(2, 1.5)).basis.extra.length, 4);
});
