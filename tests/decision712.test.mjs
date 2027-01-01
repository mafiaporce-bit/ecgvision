// Offline decision checks. Run node tests/decision712.test.mjs [source dir] [case ID].
import assert from "node:assert/strict";
import { app, F, LEADS } from "./probe711.mjs";
async function kase(id, title, run) {
  if (process.argv[3] && process.argv[3] !== id) return;
  try { await run(); console.log("PASS", id, title); }
  catch (e) { console.error("FAIL", id, title, e); process.exitCode = 1; }
}
const pair = n => ({ V4: n, V5: n });
const table = overrides => Object.fromEntries(LEADS.map(k => [k, overrides[k] ?? 0]));
const close = (a, b = a) => ({ found: true, img: 0, a, b,
  stj: Object.fromEntries(Object.entries(a).filter(([k, v]) => v === b[k])) });
const page = (opts = {}) => app({ age: 55, sex: "Male", ...opts });

await kase("V712-01", "a single printed copy stays together across disagreement types", async () => {
  const raw = F({ pm: { stj: pair(2) } });
  for (const stj of [null, close({V4: 0}, {V4: 1}), close({V5: 1}, {V5: 0})]) {
    const d = await page({stj}).settleReads([raw]);
    assert.equal(d.stemi.decision, "consult");
    assert.deepEqual(d.stemi._stjAlt.leads.slice().sort(), ["V4", "V5"]);
  }
  // Never use the unverified copy to override an agreed value or join unrelated copies.
  const agreed = await page({stj: close({V4: 0})}).settleReads([raw]);
  assert.equal(agreed.stemi.decision, "not_met");
  const split = await page({stj: close({V4: 2}, {V5: 2})}).settleReads([F()]);
  assert.equal(split.stemi.decision, "not_met");
});

await kase("V712-02", "combined pages cannot confirm a selected serial tracing", async () => {
  const api = page({ nPhotos: 2, stj: close(table(pair(2))) });
  const pages = F({}, {mi: 0}), latest = F({}, {mi: 2, ser: ["serial"]});
  for (const reads of [[pages, latest], [latest, pages]]) {
    const d = await api.settleReads(reads);
    assert.equal(d.stemi.blocked, true);
    assert.equal(api.needsThorough(d), false);
    assert.equal(api.calcPrefill(d).read, false);
  }
  assert.equal((await api.settleReads([pages, pages])).stemi.decision, "met");
  assert.equal((await api.settleReads([latest, latest])).stemi.decision, "not_met");
  const photo = page({nPhotos: 2});
  const a = F({ L: pair(2) }, { mi: 0 });
  assert.equal((await photo.confirm(await photo.settleReads([a]), latest)).stemi.blocked, true);
});

await kase("V712-03", "a follow-up cannot dismiss an unresolved printed conflict", async () => {
  const api = page();
  for (const pm of [{interp: ["Normal ECG"]}, {stj: pair(0)}, {}]) {
    const raw = F({ L: {...pair(2), III: 1, V1: 0.5, V6: -1}, omi: ["Aslanger"], pm });
    const fast = await api.settleReads([raw]), expected = Object.keys(pm).length ? "consult" : "met";
    assert.equal(fast.stemi.decision, expected);
    assert.ok(api.needsThorough(fast));
    const final = await api.confirm(fast, F({L: pair(2)}));
    assert.equal(final.stemi.decision, expected);
    assert.equal(final._confirmedYes, expected === "met");
  }
});

await kase("V712-05", "the shared pair itself must meet the margin", async () => {
  const api = page();
  const er = L => { const d = F({L}); d.fl[5] = 1; return d; };
  assert.equal((await api.settleReads([er(pair(1))])).stemi.decision, "consult");
  for (const shared of [1, 1.5]) {
    const a = er({...pair(shared), V1: 4, V2: 6}), b = er({...pair(shared), II: 4, III: 4});
    for (const [first, second] of [[[a], b], [[a, b], a], [[b, a], b]]) {
      const fast = await api.settleReads(first);
      const final = api.needsThorough(fast) ? await api.confirm(fast, second) : fast;
      assert.equal(final.stemi.decision, shared === 1 ? "consult" : "met");
      assert.equal(!!final._confirmedYes, shared === 1.5);
    }
  }
});

await kase("V712-06", "independent pattern votes use the confirmed table", async () => {
  const api = page({ stj: close({V1: 0.5, V2: 0}) });
  const a = F({ L: {III: 1, V6: -1}, omi: ["Aslanger"] });
  for (const reads of [[a], [a,a]]) {
    const fast = await api.settleReads(reads);
    const final = api.needsThorough(fast) ? await api.confirm(fast, a) : fast;
    assert.equal(final.stemi.decision, "consult");
    assert.ok(final.stemi.omi.some(x => x.confirmed && x.n === "Aslanger pattern"));
  }
  const flat = page({ stj: close({V1: 0, V2: 0}) });
  const b = F({ L: {III: 1, V1: 0.5, V6: -1}, omi: ["Aslanger"] });
  const rejected = await flat.settleReads([b, b]);
  assert.equal(rejected.stemi.decision, "not_met");
  assert.ok(!rejected._soloCands.includes("Aslanger pattern"));
});

await kase("V712-07", "unknown width pacing survives another narrow measurement", async () => {
  const api = page({ stj: close(table(pair(2))) });
  const a = F({L: pair(2)}, {qrs_ms: null}), b = F({L: pair(2)});
  a.fl[6] = 1; a.pa[4] = "";
  for (const reads of [[a], [a,b], [b,a]]) {
    const d = await api.settleReads(reads);
    assert.equal(d.stemi.decision, "consult");
    assert.equal(d.stemi.wide, true);
  }
  const rbbb = structuredClone(a);
  rbbb.pm.interp = ["Right bundle branch block"];
  for (const reads of [[rbbb],[rbbb,rbbb]]) {
    const d = await api.settleReads(reads);
    assert.equal(d.stemi.wide, false);
    assert.equal(d.stemi.decision, "met");
  }
  a.pa[4] = "90";
  assert.equal((await api.settleReads([a,b])).stemi.decision, "met");
});
