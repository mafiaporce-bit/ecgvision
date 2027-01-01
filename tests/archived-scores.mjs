// Manual scores from draft c5ca935, retained solely for the historical calculator tests.
// No route, imports or runtime hooks in the app. Never use this file for clinical checks.
import fs from "node:fs";

export const archived = fs.readFileSync(new URL("./fixtures/manual-scores.txt", import.meta.url), "utf8");
export const archivedPrefill = archived.slice(archived.indexOf("  function calcPrefill("), archived.indexOf("  function calcHeart("));

// Old mixed tests still check the actual current ECG result before inspecting the
// retired component. Only these explicit calls mount it, with a separate test heading.
export async function openArchivedScores(page) {
  if (await page.locator("#page-calc:not([data-archived])").count()) {
    await page.evaluate(() => window.goPage("calc")); // inspecting an older checkout
    return;
  }
  console.log("  [archive] Retired manual scores on synthetic data");
  await page.evaluate(source => {
    const app = [...document.scripts].find(s => s.text.includes("function evaluate(d,pt)")).text;
    const block = (start, stop="\n") => {
      const i = app.indexOf("  " + start), j = app.indexOf(stop, i + 2);
      if (i < 0 || j < 0) throw Error("Missing ECG helper " + start);
      return app.slice(i,j);
    };
    const helpers = [block("const $="),block("const el="),block("const S=x=>"),block("const LEADS="),
      block("const blocked="),block("function tExpected(", "  function leadMap("),
      block("const rateNum=", "  // ---------- Offline mode")].join("\n");
    const mount = document.createElement("section");
    mount.id="page-calc";
    mount.dataset.archived="true";
    mount.innerHTML='<h2>Archived calculator tests</h2><p id="calcNote"></p>';
    mount.insertAdjacentHTML("afterbegin", `<div class="testonly" role="note" data-testonly><b>TESTING ONLY</b><p>Do not use this app's answers for patient decisions. Known errors in the calculators are being fixed. Follow the STEMI protocol, read the paper ECG and call UMOC <a href="tel:+97125048555">02 504 8555</a>.</p></div>`);
    document.querySelector("main").appendChild(mount);
    const draw = new Function("lastReport","paperGet","files", helpers + "\n" + source + "\nrenderScores();");
    const refresh = () => draw(window.__last(),window.__paper,document.querySelector("#fileInput").files);
    refresh();
    new MutationObserver(refresh).observe(document.querySelector("#report"), {childList:true});
  }, archived);
}
