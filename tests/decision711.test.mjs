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
