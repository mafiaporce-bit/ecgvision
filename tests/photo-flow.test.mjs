// Mobile upload flow with a synthetic ECG and scripted responses. No Internet or patient data.
import assert from "node:assert/strict";
import fs from "node:fs";
import { start, ROOT, PHOTO, report } from "./harness.mjs";

// Give each fixture a distinct aspect ratio so we can identify actual uploaded
// pages, even after JPEG recompression. Leave the synthetic tracing unchanged.
let fixtures;
async function files(page, count) {
  if (!fixtures) {
    const encoded = await page.evaluate(async b64 => {
      const img = new Image();
      img.src = "data:image/jpeg;base64," + b64;
      await img.decode();
      return [1000, 900, 800].map(height => {
        const canvas = document.createElement("canvas");
        canvas.width = 1200;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#e8e8e8";
        ctx.fillRect(0, 0, canvas.width, height);
        const h = img.height * canvas.width / img.width;
        ctx.drawImage(img, 0, (height - h) / 2, canvas.width, h);
        return canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
      });
    }, fs.readFileSync(PHOTO, "base64"));
    fixtures = encoded.map((data, i) => ({ name: "fixture-" + (i + 1) + ".jpg", mimeType: "image/jpeg",
      buffer: Buffer.from(data, "base64") }));
  }
  return fixtures.slice(0, count);
}
const limb = { rotation: 0, corners: null, speed: 25, gain: 10, layout: "s61", kind: "limb",
  date: "2027-01-01", time: "14:20", group: 1, quality: "ok" };
const chest = { ...limb, kind: "chest" };
const latest = { ...limb, kind: "full", layout: "s34", time: "14:35", group: 2 };
const unknown = { rotation: null, corners: null, speed: null, gain: null, layout: null, kind: "unknown",
  date: null, time: null, group: null, quality: "ok" };
const h = await start(process.argv[2] || ROOT);

async function scenario(name, photos, run, { patient = "same", hold = false } = {}) {
  const { ctx, page, log } = await h.open({ fast: report(), thorough: report(),
    viewport: { width: 390, height: 844 },
    storage: { "eqg-layout": JSON.stringify({ brand: "LIFEPAK 15", id: "auto" }) } });
  page.setDefaultTimeout(10000);
  const reviews = [];
  let release, complete;
  const waiting = new Promise(resolve => { release = resolve; });
  const sent = new Promise(resolve => { complete = resolve; });
  // 7.15, decision D2: the photo upload may start while the review is open, so the reading starts sooner after Confirm.
  // Before Confirm the ONLY requests allowed are the online photo check and the photo upload. Any read, lead check,
  // printed-table check or close-up still fails here.
  const noPosts = () => assert.deepEqual(log.posts.filter(p => !p.upload).map(p => Object.keys(p)), [],
    "Only photoReview and the photo upload are permitted before confirmation, including after a blocked or cancelled review");
  // A review that cannot go on (possible different patients, a photo to retake) uploads nothing at all.
  const noUploads = () => assert.deepEqual(log.posts.map(p => Object.keys(p)), [],
    "A blocked review (different patients, retake) must not send anything but photoReview, not even the upload");
  try {
    await page.route("**/api/read", async route => {
      const req = route.request();
      if (req.method() !== "POST" || req.postDataJSON()?.photoReview !== true) return route.fallback();
      reviews.push(req.postDataJSON().images.length);
      if (hold) await waiting;
      try { await route.fulfill({ json: { checked: 2, patient, photos } }); }
      catch (err) { if (!hold) throw err; } // Cancel may abort the pending request.
      finally { complete(); }
    });
    await page.evaluate(() => {
      for (const [id, value] of [["age", "55"], ["sex", "Male"]]) {
        const el = document.getElementById(id);
        el.value = value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    await page.setInputFiles("#fileInput", await files(page, photos.length));
    const requested = page.waitForRequest(r => r.url().endsWith("/api/read") &&
      r.method() === "POST" && r.postDataJSON()?.photoReview === true);
    const [request] = await Promise.all([requested, page.click("#analyzeBtn")]);
    // The on-screen preview is narrow. The JPEG for the two checks must
    // retain the input's aspect ratio independently for each photo.
    const sizes = await page.evaluate(images => Promise.all(images.map(async ({data}) => {
      const img = new Image();
      img.src = "data:image/jpeg;base64," + data;
      await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    })), request.postDataJSON().images);
    assert.deepEqual(sizes,[[1200,1000],[1200,900],[1200,800]].slice(0,photos.length));
    await page.locator("#prSheet").waitFor({ state: "visible" });
    if (!hold) {
      await sent;
      await page.locator("#prList .pr-photo").first().waitFor();
      assert.equal(await page.locator("#prList .pr-photo").count(), photos.length);
    }
    assert.deepEqual(reviews, [photos.length]);
    noPosts();
    await run({ page, log, noPosts, noUploads, release, sent });
    assert.deepEqual(log.errors, []);
    console.log("PASS", name);
  } finally {
    release();
    await ctx.close();
  }
}

function confirm(summary, order) {
  return async ({ page, log, noPosts }) => {
    const use = page.locator("#prUse");
    assert.ok(await use.isDisabled(), "Cannot confirm an unchecked review");
    await page.locator("#prCheck").check();
    noPosts();
    await use.click();
    await page.waitForFunction(() => window.__last()?.stemi, null, { timeout: 45000 });
    assert.match(await page.locator("#prSummary").textContent(), summary);
    assert.equal(await page.locator("#thumbs .thumb").count(), order.length);
    assert.ok(log.posts.some(p => p.prompt), "Confirmed photos must reach the clinical read");
    const uploads = log.posts.filter(p => p.upload);
    assert.ok(uploads.length > 0);
    for (const upload of uploads) {
      // A single ECG is followed by zoomed crops. Two compact pages are sent as-is.
      const actual = await page.evaluate(images => Promise.all(images.map(async ({ data }) => {
        const img = new Image();
        img.src = "data:image/jpeg;base64," + data;
        await img.decode();
        return 11 - Math.round(12 * img.height / img.width);
      })), upload.dims.slice(0, order.length));
      assert.deepEqual(actual, order, "The clinical upload must match the confirmed page order");
    }
  };
}
function blocked(problem, retake = false) {
  return async ({ page, noPosts, noUploads }) => {
    await page.locator("#prProblem").filter({ hasText: problem }).waitFor();
    const use = page.locator("#prUse");
    assert.ok(await use.isHidden() || await use.isDisabled());
    if (retake) {
      const [picker] = await Promise.all([page.waitForEvent("filechooser"),
        page.locator("#prList .pr-photo").nth(1).locator(".pr-retake").click()]);
      assert.equal(await picker.element().getAttribute("id"), "prRetake");
    }
    noPosts();
    // 7.15, decision D2: a conflict answer (or a photo that must be retaken) means no upload at all
    await page.waitForTimeout(1200);
    noUploads();
  };
}

try {
  await scenario("One automatic ECG waits for confirmation before any clinical processing",
    [{ ...latest, group: 1 }], confirm(/photo\s+1\b/i, [1]), { patient: "unknown" });
  await scenario("Latest recorded ECG is the middle photo, independent of upload order",
    [limb, latest, chest], confirm(/photo\s+2\b/i, [2]));
  await scenario("A missing date leaves the latest ECG unselected",
    [limb, { ...latest, date: null }, chest], async ({ page, noPosts }) => {
      assert.equal(await page.locator("#prLatest").inputValue(), "");
      assert.ok(await page.locator("#prUse").isDisabled());
      noPosts();
    });
  await scenario("Chest page first, both pages read in limb then chest order",
    [chest, limb], confirm(/photos\s+2\s*\+\s*1\b/i, [2, 1]));
  await scenario("Patient conflict prevents a combined read",
    [unknown, unknown], blocked(/different patients/i), { patient: "conflict" });
  await scenario("Blur warns, still corrects the preview and sends the original for analysis",
    [{...latest,group:null,quality:"blur",rotation:90}], async ctx=>{
      const {page}=ctx;
      assert.ok(await page.locator("#prProblem").isHidden());
      assert.match(await page.locator(".pr-blur").innerText(),/blur/i);
      await page.waitForFunction(()=>document.querySelector(".pr-photo img")?.naturalHeight===1200);
      assert.equal(await page.locator(".pr-photo img").evaluate(i=>i.naturalWidth),1000);
      await confirm(/photo\s+1\b/i,[1])(ctx);
      assert.match(await page.locator("#prSummary").textContent(),/blur/i);
      assert.equal(await page.locator("#thumbs img").evaluate(i=>i.naturalWidth),1200);
    });
  await scenario("Glare still points to a retake of the affected photo",
    [{ ...limb, group: null }, { ...unknown, quality: "glare" }], blocked(/retake photo 2/i, true));
  await scenario("Unreadable photos still block analysis",
    [{ ...unknown, quality: "unreadable" }], blocked(/retake photo 1/i));
  await scenario("Cancel ignores a late review and keeps the original batch",
    [limb, latest, chest], async ({ page, noPosts, release, sent }) => {
      await page.click("#prCancel");
      await page.locator("#prSheet").waitFor({ state: "hidden" });
      release();
      await sent;
      await page.waitForTimeout(250);
      assert.ok(await page.locator("#prSheet").isHidden());
      assert.ok(await page.locator("#prSummary").isHidden() || !(await page.locator("#prSummary").textContent()).trim());
      assert.equal(await page.locator("#thumbs .thumb").count(), 3);
      noPosts();
    }, { hold: true });
} finally { await h.close(); }
