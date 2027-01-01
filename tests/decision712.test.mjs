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
