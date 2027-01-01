// Synthetic UI callbacks and side checks. No browser, server, network or real photos.
// Pass an app directory as argv[2] to test a different revision.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.argv[2] || fileURLToPath(new URL("../", import.meta.url));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const section = (start, end) => {
  const a = html.indexOf("  " + start), b = html.indexOf("\n  " + end, a + 1);
  assert.ok(a >= 0 && b > a, "Missing source for " + start);
  return html.slice(a, b);
};
async function kase(id, name, fn) {
  try { await fn(); console.log("PASS", id, name); }
  catch (e) { console.error("FAIL", id, name, e); process.exitCode = 1; }
}

await kase("V711-04", "late strips cannot overwrite the current photo", async () => {
  const drawn = [], files = ["A"];
  const LV = { on: true, view: "strips", fi: 0, lay: {pages:1, pg:[{cols:[["I"]]}]}, tiles:[] };
  const ctx = { scale(){}, fillRect(){}, measureText(){return {width:10};},
    fillText(){}, drawImage(img){ drawn.push(img.name); } };
  const ui = { lvStripsCv:{style:{}, getContext:()=>ctx}, lvStripsNote:{}, lvStrips:{clientWidth:420} };
  const image = name => ({img:{name,naturalWidth:1200,naturalHeight:900},pa:{x0:0,x1:1,y0:0,y1:1}});
  let finishA;
  const load = i => files[i] === "A" ? new Promise(r => {finishA=()=>r(image("A"));}) : Promise.resolve(image("B"));
  const draw = new Function("LV","files","lvLoadImg","$","window",
    [section("function lvCells(", "const LV="), section("const ORDER34=", "let stripsImgs="),
     section("async function lvStripsDraw(", "function lvView("), "return lvStripsDraw;"].join("\n"))
    (LV, files, load, k=>ui[k], {});
  const a = draw();
  LV.on = false;
  files[0] = "B";
  LV.on = true;
  await draw();
  finishA();
  await a;
  assert.deepEqual(drawn, ["B"]);
});

