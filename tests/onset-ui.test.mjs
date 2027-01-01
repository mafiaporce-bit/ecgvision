// Offline regression: the reader can name a block, but two reads of one
// recording cannot establish when it first appeared.
import assert from "node:assert/strict";
import { start, report } from "./harness.mjs";

const fast = report({
  dx: "Sinus rhythm, new-onset bifascicular block, inferior ST elevation", bbb: "bifascicular",
  lvh: true, qrs_ms: 142, L: { II: 1.3, III: 1.8, aVF: 1.6, aVL: -1.1 },
  pm: { interp: ["RBBB with left anterior fascicular block", "Left ventricular hypertrophy"] },
  omi: ["New-onset bifascicular block"]
});
fast.pa[4] = "142";

async function checkReport(page) {
  const { text, all, handover, decision, patterns } = await page.evaluate(() => {
    const r = document.querySelector("#report"), st = window.__last().stemi;
    return { text: r.innerText, all: r.textContent, handover: window.__handover(),
      decision: st.decision, patterns: st.omi };
  });
  assert.equal(decision, "consult");
  assert.match(text, /consult UMOC/i);
  assert.doesNotMatch(handover, /CODE OMI|OMI pattern confirmed|new[- ]onset bifascicular/i);
  assert.match(handover, /consult UMOC/i);
  assert.doesNotMatch(all, /CODE OMI|OMI pattern confirmed|new[- ]onset bifascicular|Can activate via UMOC/i);
  assert.match(text, /onset unknown/i);
  assert.match(text, /inferior ST elevation/i);
  assert.match(handover, /onset unknown/i);
  assert.ok(patterns.some(x => /bifascicular/i.test(x.n) && x.confirmed === false));
}

const h = await start();
try {
  const { page, ctx, log } = await h.open({ fast, thorough: fast });
  await h.analyze(page, "52", "Female");
  await h.settle(page);
  await checkReport(page);

  // Same-version restores must still return the saved result.
  await page.reload();
  await page.waitForFunction(() => window.__last?.()?.stemi && !document.querySelector("#report").hidden);
  await checkReport(page);

  // Recreate a 7.13.2 session with the old false confirmation. Loading it
  // must retain the photo, but never put the old alert back on screen.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("eqg-sess"));
    const { at, data } = s.report;
    data.stemi.omi = [{ n: "New-onset bifascicular block", confirmed: true, tag: "✔ PRESENT · onset not known" }];
    if (data._fpKey) data._fpKey = JSON.stringify({ ...JSON.parse(data._fpKey), v: "7.13.2" });
    s.report = { at, data };
    localStorage.setItem("eqg-sess", JSON.stringify(s));
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#thumbs img") &&
    (window.__last?.()?.stemi || !JSON.parse(localStorage.getItem("eqg-sess")).report));
  if (await page.evaluate(() => !!window.__last())) await checkReport(page);
  else assert.equal(await page.locator("#report").isVisible(), false);
  assert.deepEqual(log.errors, []);
  await ctx.close();
  console.log("PASS bifascicular onset in report, handover and restored session");
} finally {
  await h.close();
}
