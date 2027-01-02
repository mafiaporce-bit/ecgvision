// Browser test: the real app page in Chromium, with a stand-in for the server (/api/*).
// The stand-in returns scripted AI answers, so each case checks what the APP does with a given read.
// Usage: node tests/browser.test.mjs [app dir] [filter]      (PREVIEW=1 also saves preview pictures)
import path from "node:path";
import { ROOT, PHOTO, OUT, LEADS, lead, report, SRV, start } from "./harness.mjs";

const APP = path.resolve(process.argv[2] && process.argv[2] !== "." ? process.argv[2] : ROOT);
const FILTER = process.argv[3] || "";

async function main() {
  const { base, browser, open, analyze, settle, close } = await start(APP);
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log((ok ? "  PASS  " : "  FAIL  ") + name + (detail !== undefined ? "  ->  " + String(detail).slice(0, 260) : "")); };

  const run = async (name, fn) => { if (FILTER && (FILTER[0] === "=" ? name !== FILTER.slice(1) : !name.includes(FILTER))) return; /* "=name" = exactly this test */ console.log("\n# " + name); try { await fn(); } catch (e) { check(name + " (ran without an exception)", false, String(e && e.stack || e).slice(0, 500)); } };

  // ---------- pure checks: Einthoven's law on the service's own printed STJ tables ----------
  await run("einthoven", async () => {
    const { page, ctx, log } = await open({ fast: report() });
    const r = await page.evaluate(() => {
      const E = window.__einthoven, out = {};
      out.t1 = E({ I: 0.29, II: 0.04, III: -0.25, aVR: -0.17, aVL: 0.27, aVF: -0.10 });                  // table printed on the 20-year-old's Normal ECG
      out.m1 = E({ I: 0.29, II: 0.84, III: -0.25, aVR: -0.17, aVL: 0.27, aVF: -0.18 });                  // what the app showed for it
      out.t2 = E({ I: 0.09, II: -0.02, III: -0.12, aVR: -0.03, aVL: 0.11, aVF: -0.07 });                 // table printed on the 28-year-old's RBBB ECG
      out.m2 = E({ I: 0.09, II: 0.02, III: -0.12, aVR: -0.11, aVL: 0.09, aVF: -0.97 });                  // what the app showed for it
      out.few = E({ I: 0.2, II: 0.5, III: 0.3 });
      out.bad = E({ I: 0.29, II: 0.84, III: -0.65, aVR: -0.17, aVL: 0.87, aVF: -0.18 });                 // three wrong: cannot be resolved
      // random tables: exact physics, rounded to 0.01, then 0, 1 or 2 numbers corrupted the way a digit misread does
      let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      const r2 = (v) => Math.round(v * 100) / 100; const K = ["I", "II", "III", "aVR", "aVL", "aVF"];
      const stats = { clean: 0, cleanOk: 0, cleanChanged: 0, one: 0, oneFixed: 0, oneWrongFix: 0, two: 0, twoFixed: 0, twoWrongFix: 0, twoFlagged: 0, oneMax: 0, twoMax: 0, oneFlagged: 0 };
      const maxErr = (fit) => Math.max(...K.map((k) => Math.abs(fit[k] - cur[k])));let cur = null;
      const corrupt = (v) => { const d = [0.8, -0.8, 0.9, 0.6, -0.6, 0.08, -0.08, 0.5, 1, -1][Math.floor(rnd() * 10)]; return r2(v + d); };
      for (let i = 0; i < 4000; i++) {
        const I = (rnd() - 0.5) * 6, II = (rnd() - 0.5) * 6;
        const tr = { I: r2(I), II: r2(II), III: r2(II - I), aVR: r2(-(I + II) / 2), aVL: r2(I - II / 2), aVF: r2(II - I / 2) };
        cur = tr; const same = (fit, keys) => keys.every((k) => Math.abs(fit[k] - tr[k]) <= 0.1);
        const final = (e, t) => { const o = Object.assign({}, t); e.out.forEach((k) => { o[k] = e.fit[k]; }); return o; };
        { stats.clean++; const e = E(Object.assign({}, tr)); if (e.ok) stats.cleanOk++; if (e.ok && e.out.length) stats.cleanChanged++; }
        // what the app would end up using: numbers that fit stay as read, the others are replaced by the fit
        { stats.one++; const t = Object.assign({}, tr), k = K[Math.floor(rnd() * 6)]; t[k] = corrupt(t[k]); const e = E(t); if (!e.ok) stats.oneFlagged++; else { const f = final(e, t); stats.oneMax = Math.max(stats.oneMax, maxErr(f)); if (same(f, K)) stats.oneFixed++; else stats.oneWrongFix++; } }
        { stats.two++; const t = Object.assign({}, tr); const a = Math.floor(rnd() * 6); let b = Math.floor(rnd() * 5); if (b >= a) b++; t[K[a]] = corrupt(t[K[a]]); t[K[b]] = corrupt(t[K[b]]); const e = E(t); if (!e.ok) stats.twoFlagged++; else { const f = final(e, t); stats.twoMax = Math.max(stats.twoMax, maxErr(f)); if (same(f, K)) stats.twoFixed++; else stats.twoWrongFix++; } }
      }
      out.stats = stats; return out;
    });
    check("real table 1 (Normal ECG, 20 F): all six limb numbers add up", r.t1.ok && r.t1.inl.length === 6 && r.t1.out.length === 0, JSON.stringify(r.t1));
    check("the app's misread of table 1 is caught and corrected (II 0.84 -> 0.04, aVF -0.18 -> about -0.10)", r.m1.ok && r.m1.out.includes("II") && r.m1.out.includes("aVF") && Math.abs(r.m1.fit.II - 0.04) <= 0.011 && Math.abs(r.m1.fit.aVF + 0.10) <= 0.011, JSON.stringify({ out: r.m1.out, fit: r.m1.fit }));
    check("real table 2 (RBBB, 28 M): all six limb numbers add up", r.t2.ok && r.t2.inl.length === 6, JSON.stringify(r.t2));
    check("the app's misread of table 2 (aVF -0.97, three more numbers slightly off): either corrected to within 0.1 mm of the paper, or flagged as not adding up", (r.m2.ok && r.m2.out.includes("aVF") && Math.abs(r.m2.fit.aVF + 0.07) <= 0.1) || (!r.m2.ok && r.m2.why === "inconsistent"), JSON.stringify(r.m2));
    check("fewer than four limb numbers: no judgement", !r.few.ok && r.few.why === "few");
    check("three wrong numbers: flagged as inconsistent, nothing 'corrected'", !r.bad.ok && r.bad.why === "inconsistent", JSON.stringify(r.bad));
    const s = r.stats;
    check("4000 random correct tables: every one passes and none is changed", s.cleanOk === s.clean && s.cleanChanged === 0, s.cleanOk + "/" + s.clean + " pass, " + s.cleanChanged + " changed");
    check("4000 tables with ONE misread number: every one ends within 0.1 mm of the true values", s.oneWrongFix === 0 && s.oneFlagged === 0, s.oneFixed + "/" + s.one + " corrected, " + s.oneFlagged + " flagged, " + s.oneWrongFix + " left wrong; worst error " + s.oneMax.toFixed(3) + " mm");
    check("4000 tables with TWO misread numbers: corrected to within 0.1 mm or flagged, never left wrong", s.twoWrongFix === 0, s.twoFixed + " corrected, " + s.twoFlagged + " flagged, " + s.twoWrongFix + " left wrong; worst error " + s.twoMax.toFixed(3) + " mm");
    check("no script errors on the page", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });

  // ---------- pure checks: reading the monitor's own statement ----------
  await run("statements", async () => {
    const { page, ctx } = await open({ fast: report() });
    // Since 7.13.4 an "acute MI" statement has its own field (acuteMI), apart from "STEMI". Both lead to the same answer on screen.
    const f = (lines) => page.evaluate((l) => { const m = window.__monFlags({ printed: { interpretation: l } }); if (!m) return null; const o = { normal: m.normal }; ["stemi", "acuteMI", "lvh", "lbbb", "rbbb", "paced"].forEach((k) => { o[k] = m[k] ? (m[k].hard ? "hard" : "soft") : ""; }); return o; }, lines);
    let m = await f(["Normal ECG **Unconfirmed**", "Sinus rhythm"]);
    check("LP15 'Normal ECG **Unconfirmed**' -> normal", m.normal === true && !m.stemi && !m.lvh, JSON.stringify(m));
    m = await f(["Abnormal ECG **Unconfirmed**", "Sinus rhythm", "LVH with secondary repolarization abnormality", "Inferior/lateral ST-T abnormality may be due to hypertrophy and/or ischemia"]);
    check("LP15 80 M printout -> LVH stated plainly, not normal, no STEMI statement", m.normal === false && m.lvh === "hard" && !m.stemi, JSON.stringify(m));
    m = await f(["Abnormal ECG **Unconfirmed**", "Undetermined rhythm", "Leftward axis", "Left bundle branch block"]);
    check("LP15 LBBB printout -> LBBB stated plainly", m.lbbb === "hard" && !m.rbbb, JSON.stringify(m));
    m = await f(["SINUS TACHYCARDIA", "POSSIBLE LEFT ATRIAL ENLARGEMENT [-0.1mV P WAVE IN V1/V2]", "LEFT BUNDLE BRANCH BLOCK [120+ ms QRS DURATION, 80+ ms Q/S IN V1/V2, 85+ ms R IN I/aVL/V5/V6]", "ABNORMAL ECG", "UNCONFIRMED REPORT"]);
    check("hospital printout -> LBBB stated plainly ('possible' belongs to another line)", m.lbbb === "hard" && m.normal === false, JSON.stringify(m));
    m = await f(["Abnormal ECG **Unconfirmed**", "Sinus rhythm", "Right bundle branch block"]);
    check("LP15 RBBB printout -> RBBB stated plainly", m.rbbb === "hard", JSON.stringify(m));
    m = await f(["*** MEETS ST ELEVATION MI CRITERIA ***", "Abnormal ECG"]);
    check("'*** MEETS ST ELEVATION MI CRITERIA ***' -> STEMI stated plainly", m.stemi === "hard", JSON.stringify(m));
    m = await f(["ST elevation, consider inferior injury"]);
    check("'ST elevation, consider inferior injury' -> soft (note only)", m.stemi === "soft", JSON.stringify(m));
    m = await f(["Incomplete right bundle branch block", "Possible left ventricular hypertrophy", "No STEMI"]);
    check("incomplete RBBB ignored, 'possible LVH' soft, 'No STEMI' is not a STEMI statement", m.rbbb === "" && m.lvh === "soft" && m.stemi === "", JSON.stringify(m));
    m = await f(["Normal sinus rhythm", "Otherwise normal ECG"]);
    check("'Otherwise normal ECG' is not counted as 'Normal ECG'", m.normal === false, JSON.stringify(m));
    m = await f(["Anterior infarct, age undetermined", "Abnormal ECG"]);
    check("an old infarct statement is not an acute STEMI or MI statement", m.stemi === "" && m.acuteMI === "", JSON.stringify(m));
    m = await f(["*** ACUTE MI SUSPECTED ***", "Abnormal ECG"]);
    check("'*** ACUTE MI SUSPECTED ***' (the monitor's banner) -> stated plainly", m.acuteMI === "hard", JSON.stringify(m));
    m = await f(["Possible acute MI", "Abnormal ECG"]);
    check("'Possible acute MI' -> soft (note only)", m.acuteMI === "soft" && m.stemi === "", JSON.stringify(m));
    m = await f(["Abnormal ECG, no acute MI"]);
    check("'no acute MI' is not a STEMI or acute MI statement", m.stemi === "" && m.acuteMI === "", JSON.stringify(m));
    check("no statement printed -> nothing to compare", (await f([])) === null);
    await ctx.close();
  });

  // ---------- the real case: Normal ECG of a 20-year-old, STJ table misread by the reader ----------
  const NORMAL_STMT = ["Normal ECG **Unconfirmed**", "Sinus rhythm"];
  const TRUE_STJ = { I: 0.29, II: 0.04, III: -0.25, aVR: -0.17, aVL: 0.27, aVF: -0.10, V1: 0.06, V2: 0.40, V3: 0.37, V4: 0.36, V5: 0.16, V6: 0.15 };
  const MISREAD = { I: 0.29, II: 0.84, III: -0.25, aVR: -0.17, aVL: 0.27, aVF: -0.18, V1: 0.86, V2: 0.37, V3: 0.36, V4: 0.48, V5: 0.16, V6: 0.15 }; // exactly what the app showed
  await run("normal-ecg misread table, close-up check down", async () => {
    const sc = { fast: report({ pm: { interp: NORMAL_STMT, stj: MISREAD } }), stjLoc: { img: -1, err: 401, why: "authentication_error: invalid x-api-key" }, leads: { leads: null, a: null, b: null, errs: [{ model: "claude-haiku-5-5", err: 401, why: "authentication_error" }] } };
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page);
    check("decision is NO", r.decision === "not_met", r.decision + " / " + r.criterion);
    check("II corrected by the arithmetic: 0.84 -> 0.04", Math.abs(r.J.II - 0.04) <= 0.011, "II=" + r.J.II + " fixed=" + r.mathFixed.join("; "));
    check("aVF corrected by the arithmetic: -0.18 -> about -0.10", Math.abs(r.J.aVF + 0.10) <= 0.011, "aVF=" + r.J.aVF);
    // 7.10 (rule change): the arithmetic still corrects a row that breaks the sums, but a table copied by ONE reader is never
    // "confirmed" (before: the six limb leads counted as confirmed). Confirmed = two readers, or worked out from two confirmed limb leads.
    check("with the close-up check down no number counts as confirmed: limb and chest leads are all 'not confirmed'", r.verified.length === 0 && ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].every((k) => r.unverified.includes(k)), "confirmed " + r.verified.join(",") + " | not " + r.unverified.join(","));
    check("V1 misread (0.86) is NOT used as the monitor's number: the trace value stays and the lead is flagged", r.J.V1 === 0 && r.check.some((x) => x.startsWith("V1")), "V1=" + r.J.V1 + " check=" + r.check.join("; "));
    check("the report says the lead check did not run, and why", /lead.*did not run.*API key was rejected/i.test(r.warnings.join(" ")), r.invFail);
    check("the report says the STJ close-up could not run", /could NOT be confirmed|not confirmed/i.test(r.text), (r.warnings.find((w) => /STJ/.test(w)) || "").slice(0, 160));
    check("confidence is not 'High' when half the table is unconfirmed and a check did not run", r.conf.score <= 75, r.conf.score + "% " + r.conf.level);
    check("unconfirmed numbers are marked in the Monitor printout card", /V1 0\.86 \?/.test(r.text) && /as copied by the AI, NOT confirmed/.test(r.text) /* 7.10: none of the 12 is confirmed by one reader (before: "6 NOT confirmed") */, (r.text.match(/Printed STJ level[^\n]*/) || [""])[0]);
    await page.screenshot({ path: OUT + "/shot_misread_checks_down.png", fullPage: true });
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("normal-ecg misread table, close-up works", async () => {
    const sc = { fast: report({ pm: { interp: NORMAL_STMT, stj: MISREAD } }), stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj: TRUE_STJ, found: true, read: 12, agree: 12, a: TRUE_STJ, b: TRUE_STJ, same: false, errs: [] } };
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page);
    check("decision is NO", r.decision === "not_met", r.decision);
    check("all 12 J-points are the monitor's true numbers", LEADS.every((k) => Math.abs(r.J[k] - TRUE_STJ[k]) < 0.011), JSON.stringify(r.J));
    check("all 12 confirmed; limb leads add up", r.verified.length === 12 && r.math === "ok", r.verified.length + " " + r.math);
    const tiles = await page.evaluate(() => [...document.querySelectorAll(".leadmap .lead")].map((e) => e.querySelector("b").textContent + ":" + (e.classList.contains("sub") ? "purple" : e.classList.contains("ste") ? "red" : e.classList.contains("std") ? "brown" : "grey")));
    check("a normal ECG shows no lead as 'elevated' (every J-point is under 0.5 mm)", tiles.length === 12 && tiles.every((x) => x.endsWith(":grey")) && !/ST elevation below threshold/.test(r.text), tiles.join(" "));
    await page.evaluate(() => { const h = [...document.querySelectorAll("#report .card>h3")].find((x) => /^Lead-by-lead/.test(x.textContent)); if (h) h.parentNode.scrollIntoView(); });
    await page.waitForTimeout(300); await page.screenshot({ path: OUT + "/shot_normal_tiles.png" });
    check("confidence explains it (two readers + Einthoven)", /two readers/.test(r.conf.why.join(" ")) && /Einthoven/.test(r.conf.why.join(" ")), r.conf.score + "% " + r.conf.why.filter((x) => /STJ/.test(x)).join(" | "));
    check("the STJ close-up was sent to the server", log.posts.some((p) => p.stj && p.crop), "");
    check("the report shows how far the photo read was from the monitor's numbers", /Photo read against the monitor's confirmed STJ numbers on this printout: average difference 0\.2\d? mm over 12 leads, largest 0\.4 mm \(V2\)/.test(r.all), (r.all.match(/Photo read against[^\n]*/) || [""])[0]);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  // ---------- the real case: photo read says V4 +1 (true 0.36) on that same Normal ECG ----------
  await run("normal-ecg photo over-read", async () => {
    const sc = { fast: report({ dx: "sinus rhythm, ST elevation V4-V5", L: { V4: lead(1, "u", "+", 12, "c"), V5: lead(1, "u", "+", 10, "c"), V2: 0.5, V3: 0.5 }, pm: { interp: NORMAL_STMT } }) };
    sc.thorough = sc.fast;
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page, 12000);
    check("a photo-read YES on a printout the monitor calls Normal ECG becomes 'consult'", r.decision === "consult", r.decision + " / " + r.criterion);
    check("the reason names the monitor's statement and the leads to check", /Normal ECG/.test(r.text) && /V4/.test(r.reasoning || r.text), (r.reasoning || "").slice(0, 200));
    await page.evaluate(() => document.getElementById("report").scrollIntoView()); await page.screenshot({ path: OUT + "/shot_normal_vs_yes.png", fullPage: true });
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("normal-ecg statement returned as one block of text", async () => {
    const o = report({ dx: "sinus rhythm, ST elevation V4-V5", L: { V4: lead(1, "u", "+", 12, "c"), V5: lead(1, "u", "+", 10, "c"), V2: 0.5, V3: 0.5 } });
    o.pm.interp = "Normal ECG **Unconfirmed**\nSinus rhythm";
    const sc = { fast: o, thorough: o };
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page, 12000);
    check("the statement is still understood when the reader returns it as text instead of a list -> 'consult'", r.decision === "consult" && /Normal ECG/.test(r.criterion), r.decision + " / " + r.criterion);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  // ---------- the header line agrees with the final numbers ----------
  await run("header line: wording", async () => {
    const { page, ctx, log } = await open({ fast: report() });
    const h = (dx, decision, Jv, extra) => page.evaluate(([dx, decision, Jv, extra]) => {
      const d = Object.assign({ primary: { rhythm: dx }, rhythm_class: "sinus", conduction: {}, stemi: { decision, J: (k) => (k in Jv ? Jv[k] : 0), thr: (k) => (k === "V2" || k === "V3" ? 2 : 1) } }, extra || {});
      const r = window.__headline(d); return { text: r.text, changed: r.changed || "", note: r.note || "" };
    }, [dx, decision, Jv || {}, extra || null]);
    for (const dx of ["Anterior STEMI", "sinus rhythm with ST elevation in II, III and aVF", "no P waves with ST elevation in V2", "sinus tachycardia, acute inferior MI", "possible STEMI", "Sinus rhythm; ST-elevation V4-V5", "sinus rhythm, STE V2-V4"]) {
      const r = await h(dx, "not_met");
      check("final answer NO + reader wrote '" + dx + "' -> header written from the numbers", r.changed === "ste" && /^Sinus rhythm, no ST elevation meeting the criteria$/.test(r.text) && r.note.includes(dx.slice(0, 20)), r.text + " | " + r.note.slice(0, 80));
    }
    for (const dx of ["sinus rhythm, no ST elevation", "no acute MI", "sinus rhythm without ST elevation", "no evidence of acute ST elevation", "ST elevation not meeting criteria", "old anterior infarct", "early repolarization pattern", "No STEMI", "sinus tachycardia, nonspecific ST-T changes", "sinus rhythm, no significant ST deviation", "atrial fibrillation"]) {
      const r = await h(dx, "not_met");
      check("final answer NO + reader wrote '" + dx + "' -> wording kept", r.changed === "" && r.text === dx && r.note === "", r.text + " | " + r.note.slice(0, 80));
    }
    let r = await h("sinus rhythm, ST elevation V2-V3", "not_met", { V2: 1.5, V3: 1.5 });
    check("ST elevation that is real but under the threshold is named as such", r.changed === "ste" && r.text === "Sinus rhythm, ST elevation below this patient's threshold (V2 +1.5, V3 +1.5 mm)", r.text);
    for (const dx of ["Normal ECG", "sinus rhythm, no significant ST deviation", "sinus rhythm, no acute ST changes", "sinus rhythm, no ST elevation"]) {
      r = await h(dx, "met", { II: 2.1, III: 3.1, aVF: 2.6 });
      check("final answer YES + reader wrote '" + dx + "' -> header written from the numbers", r.changed === "none" && r.text === "Sinus rhythm, ST elevation II +2.1, III +3.1, aVF +2.6 mm", r.text);
    }
    r = await h("sinus rhythm, inferior STEMI", "met", { II: 2.1, III: 3.1, aVF: 2.6 });
    check("final answer YES + reader wrote inferior STEMI -> wording kept", r.changed === "" && r.text === "sinus rhythm, inferior STEMI", r.text);
    r = await h("LBBB with discordant ST elevation", "not_met", {}, { conduction: { bbb: "LBBB" } });
    check("with LBBB the reader's wording is kept (the standard thresholds do not apply there)", r.changed === "", r.text);
    r = await h("sinus rhythm, anterior STEMI", "consult", {});
    check("a 'consult' result keeps the reader's wording", r.changed === "", r.text);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("header line: real flow", async () => {
    // The 20-year-old's Normal ECG: the reader writes "ST elevation V4-V5", the monitor's confirmed numbers say 0.36 / 0.16.
    const stj = { I: 0.29, II: 0.04, III: -0.25, aVR: -0.17, aVL: 0.27, aVF: -0.1, V1: 0.06, V2: 0.4, V3: 0.37, V4: 0.36, V5: 0.16, V6: 0.15 };
    const sc = { fast: report({ dx: "sinus rhythm, ST elevation V4-V5", L: { V4: lead(1, "u", "+", 12, "c"), V5: lead(1, "u", "+", 10, "c") }, pm: { interp: NORMAL_STMT, stj } }), stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj, found: true, read: 12, agree: 12, a: stj, b: stj, same: false, errs: [] } };
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page);
    const head = await page.evaluate(() => { const h = document.querySelector("#report .card.head"); return { r: h.querySelector(".r").textContent, note: (h.querySelector(".hl-note") || {}).textContent || "" }; });
    check("result is NO (the monitor's confirmed numbers are used)", r.decision === "not_met", r.decision + " / " + r.criterion);
    check("the header no longer says ST elevation: it is written from the numbers", head.r === "Sinus rhythm, no ST elevation meeting the criteria" && /reader's own wording was “sinus rhythm, ST elevation V4-V5”/.test(head.note) && /monitor's confirmed STJ values/.test(head.note), head.r + " | " + head.note);
    const conf = await page.evaluate(() => { const c = window.__last()._conf; return { score: c.score, why: c.why.join(" | ") }; });
    check("confidence is lowered and says why when the reader's wording did not match", conf.score === 75 && /did not match the final numbers/.test(conf.why), conf.score + " | " + conf.why.slice(-160));
    await page.evaluate(() => document.getElementById("report").scrollIntoView()); await page.screenshot({ path: OUT + "/shot_header_fixed.png", fullPage: false });
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
    // photo YES against the monitor's Normal ECG: wording kept, with a line saying whose wording it is
    const sc2 = { fast: report({ dx: "sinus rhythm, ST elevation V4-V5", L: { V4: lead(1, "u", "+", 12, "c"), V5: lead(1, "u", "+", 10, "c"), V2: 0.5, V3: 0.5 }, pm: { interp: NORMAL_STMT } }) }; sc2.thorough = sc2.fast;
    const b = await open(sc2);
    await analyze(b.page, "20", "Female");
    const r2 = await settle(b.page, 12000);
    const head2 = await b.page.evaluate(() => { const h = document.querySelector("#report .card.head"); return { r: h.querySelector(".r").textContent, note: (h.querySelector(".hl-note") || {}).textContent || "" }; });
    check("photo YES against 'Normal ECG': the header says it is the photo read's wording and names the monitor's statement", r2.decision === "consult" && head2.r === "sinus rhythm, ST elevation V4-V5" && /photo read's wording/.test(head2.note) && /Normal ECG/.test(head2.note), head2.r + " | " + head2.note);
    check("no script errors", b.log.errors.length === 0, b.log.errors.join(" | "));
    await b.ctx.close();
  });
  await run("normal statement but verified STJ meets criteria", async () => {
    const stj = Object.assign({}, TRUE_STJ, { II: 1.62, III: 1.33, aVF: 1.48, I: 0.29, aVR: -0.96, aVL: -0.52 });
    const sc = { fast: report({ pm: { interp: NORMAL_STMT, stj } }), stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj, found: true, read: 12, agree: 12, a: stj, b: stj, same: false, errs: [] } };
    const { page, ctx } = await open(sc);
    await analyze(page, "60", "Male");
    const r = await settle(page);
    check("the monitor's own confirmed STJ numbers meet the criteria: YES stands (protocol first)", r.decision === "met", r.decision + " / " + r.criterion);
    check("...and the conflict with its 'Normal ECG' statement is shown", /Normal ECG/.test(r.warnings.join(" ")), (r.warnings[0] || "").slice(0, 160));
    await ctx.close();
  });
  // ---------- the real case: 80-year-old with LVH, read as anterior STEMI ----------
  await run("lvh statement", async () => {
    const stmt = ["Abnormal ECG **Unconfirmed**", "Sinus rhythm", "LVH with secondary repolarization abnormality", "Inferior/lateral ST-T abnormality may be due to hypertrophy and/or ischemia"];
    const sc = { fast: report({ dx: "sinus rhythm, anterior ST elevation V1-V3", lvh: 0, L: { V1: lead(2, "u", "-", 18, "c"), V2: lead(3, "u", "-", 25, "c"), V3: lead(2.5, "u", "-", 20, "c") }, pm: { interp: stmt } }) };
    sc.thorough = sc.fast;
    const { page, ctx } = await open(sc);
    await analyze(page, "80", "Male");
    const r = await settle(page, 12000);
    check("LVH from the monitor's statement is applied although the photo read missed it", r.lvh === true && r.monSet.join(",").includes("LV hypertrophy"), "lvh=" + r.lvh + " set=" + r.monSet.join(","));
    check("no STEMI activation on LVH: 'consult UMOC' as the protocol says", r.decision === "consult" && /LVH/.test(r.criterion), r.decision + " / " + r.criterion);
    check("the report says where LVH came from", /monitor's own analysis printed LV hypertrophy/.test(r.text), "");
    await page.screenshot({ path: OUT + "/shot_lvh.png", fullPage: true });
    await ctx.close();
  });
  await run("lbbb statement", async () => {
    const sc = { fast: report({ dx: "sinus tachycardia, ST elevation V1-V3", rate: 116, qrs_ms: 100, bbb: "none", L: { V1: lead(4, "u", "-", 20), V2: lead(3, "u", "-", 18), V3: lead(1.5, "u", "-", 10), I: lead(-2.5, "i", "+", 10), V5: lead(-4, "i", "+", 12), V6: lead(-4, "i", "+", 10) }, pm: { interp: ["Abnormal ECG **Unconfirmed**", "Undetermined rhythm", "Leftward axis", "Left bundle branch block"] } }) };
    sc.thorough = sc.fast;
    const { page, ctx } = await open(sc);
    await analyze(page, "90", "Female");
    const r = await settle(page, 12000);
    check("LBBB from the monitor's statement: the standard ST criteria are not applied", /LBBB/.test(r.bbb) && r.decision !== "met", "bbb=" + r.bbb + " decision=" + r.decision + " / " + r.criterion);
    await ctx.close();
  });
  // ---------- the monitor reports STEMI, the photo read sees nothing ----------
  await run("monitor stemi vs NO", async () => {
    const sc = { fast: report({ pm: { interp: ["*** MEETS ST ELEVATION MI CRITERIA ***", "Abnormal ECG **Unconfirmed**"] } }) };
    const { page, ctx } = await open(sc);
    await analyze(page);
    const r = await settle(page);
    check("a NO on a printout where the monitor reports STEMI becomes 'consult'", r.decision === "consult" && /monitor/i.test(r.criterion), r.decision + " / " + r.criterion);
    check("the warning says not to rely on NO", /Do not rely on a NO/.test(r.text), "");
    await ctx.close();
  });
  // ---------- unchanged behaviour ----------
  await run("plain normal ECG", async () => {
    const { page, ctx, log } = await open({ fast: report({ pm: { interp: NORMAL_STMT } }) });
    await analyze(page);
    const r = await settle(page);
    check("normal read + Normal ECG statement -> NO", r.decision === "not_met" && r.mon === "", r.decision);
    check("no warning about failed checks when the checks ran", !/did not run/.test(r.text) && r.invFail === "", r.invFail);
    await page.waitForTimeout(1500);
    check("pixel measure (test mode) is not shown unless switched on", (await page.evaluate(() => document.querySelectorAll(".pxl").length + (/Pixel measure/.test(document.getElementById("report").innerText) ? 100 : 0))) === 0, "");
    check("'Read by' line shows the model, thinking level and tokens", /Read by sonnet-5 · thinking low · 14k tokens in, 1.1k out · about \$0\.039 for this read \(side checks not counted\)/.test(r.text), (r.text.match(/Read by[^\n]*/) || [""])[0]);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("clear inferior STEMI from verified STJ", async () => {
    const stj = { I: -1.0, II: 2.1, III: 3.1, aVR: -0.55, aVL: -2.05, aVF: 2.6, V1: 0.1, V2: -0.6, V3: -0.4, V4: 0.1, V5: 0.2, V6: 0.3 };
    const sc = { fast: report({ dx: "sinus rhythm, inferior ST elevation", L: { II: lead(2, "u", "+", 8, "x"), III: lead(3, "u", "+", 9, "x"), aVF: lead(2.5, "u", "+", 8, "x"), I: lead(-1, "u", "+", 6), aVL: lead(-2, "i", "+", 6) }, pm: { interp: ["*** MEETS ST ELEVATION MI CRITERIA ***"], stj } }), stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj, found: true, read: 12, agree: 12, a: stj, b: stj, same: false, errs: [] } };
    const { page, ctx } = await open(sc);
    await analyze(page, "60", "Male");
    const r = await settle(page);
    check("clear inferior STEMI with confirmed printed numbers -> YES", r.decision === "met" && /inferior/.test(r.criterion), r.decision + " / " + r.criterion);
    check("monitor and app agree: no conflict note", r.mon === "", r.mon);
    await ctx.close();
  });
  // The service's protocol (ECG workbook p.2, ESC 2023 criterion i): ST elevation at the J-point in >= 2 contiguous leads,
  // >= 2.5 mm men < 40, >= 2 mm men >= 40, >= 1.5 mm women in V2-V3, >= 1 mm in the other leads, in the absence of LVH or LBBB.
  await run("protocol thresholds", async () => {
    const LIMB = { I: 0.1, II: 0.2, III: 0.1, aVR: -0.15, aVL: 0, aVF: 0.15 }; // adds up (Einthoven)
    const table = (o) => Object.assign({}, LIMB, { V1: 0.1, V2: 0.3, V3: 0.3, V4: 0.2, V5: 0.2, V6: 0.2 }, o);
    const one = async (name, age, sex, o, want, extra = {}) => {
      const stj = table(o); const L = {}; Object.keys(stj).forEach((k) => { L[k] = lead(Math.round(stj[k] * 2) / 2, k === "aVR" ? "i" : "u", k === "aVR" ? "-" : "+", 8, "x"); });
      const sc = { fast: report(Object.assign({ dx: "sinus rhythm", L, pm: { interp: [], stj } }, extra)), stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj, found: true, read: 12, agree: 12, a: stj, b: stj, same: false, errs: [] } };
      const { page, ctx, log } = await open(sc);
      await analyze(page, age, sex);
      const r = await settle(page, 12000);
      const ok = want === "met" ? r.decision === "met" : r.decision !== "met";
      check(name + " -> " + (want === "met" ? "criteria met" : "not an activation by the app"), ok && log.errors.length === 0, r.decision + " / " + r.criterion + (log.errors.length ? " | " + log.errors.join(" | ") : ""));
      await ctx.close();
      return r;
    };
    await one("man 39, V2 2.49 / V3 2.60 (needs 2.5)", "39", "Male", { V2: 2.49, V3: 2.6 }, "no");
    await one("man 39, V2 2.50 / V3 2.50", "39", "Male", { V2: 2.5, V3: 2.5 }, "met");
    await one("man 40, V2 1.99 / V3 2.10 (needs 2)", "40", "Male", { V2: 1.99, V3: 2.1 }, "no");
    await one("man 40, V2 2.00 / V3 2.00", "40", "Male", { V2: 2.0, V3: 2.0 }, "met");
    await one("woman 30, V2 1.49 / V3 1.60 (needs 1.5)", "30", "Female", { V2: 1.49, V3: 1.6 }, "no");
    await one("woman 30, V2 1.50 / V3 1.50", "30", "Female", { V2: 1.5, V3: 1.5 }, "met");
    await one("man 60, V5 0.99 / V6 1.20 (needs 1)", "60", "Male", { V5: 0.99, V6: 1.2 }, "no");
    await one("man 60, V5 1.00 / V6 1.00", "60", "Male", { V5: 1.0, V6: 1.0 }, "met");
    await one("man 60, one lead only (V5 1.50)", "60", "Male", { V5: 1.5 }, "no");
    await one("man 60, two leads that are not neighbours (II 1.20 and V5 1.20)", "60", "Male", { I: 0.6, II: 1.2, III: 0.6, aVR: -0.9, aVL: 0, aVF: 0.9, V5: 1.2 }, "no");
    const lvh = await one("man 60, V2 3.00 / V3 3.00 with LV hypertrophy (standard criteria do not apply)", "60", "Male", { V2: 3.0, V3: 3.0 }, "no", { lvh: 1 });
    check("with LVH the app says consult UMOC, not NO", lvh.decision === "consult", lvh.decision + " / " + lvh.criterion);
    const lb = await one("man 60, V2 3.00 / V3 3.00 with LBBB (standard criteria do not apply)", "60", "Male", { V2: 3.0, V3: 3.0 }, "no", { bbb: "LBBB", qrs_ms: 150 });
    check("with LBBB the app does not answer a plain NO on ST elevation it cannot judge by the standard rule", lb.decision !== "met", lb.decision + " / " + lb.criterion);
  });
  await run("printed STJ written in odd ways", async () => {
    // the main read's copy of the table: lower-case lead names, strings, a typographic minus, a comma, units
    const stj = { i: "0.29", ii: "+0.04", iii: "−0.25", AVR: "− 0.17", avl: "0,27", avf: "-0.10 mm", v1: 0.06, v2: "0.40", v3: 0.37, v4: 0.36, v5: 0.16, v6: 0.15 };
    const sc = { fast: report({ pm: { interp: NORMAL_STMT, stj } }), stjLoc: { img: -1 } };
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page);
    // 7.10: the numbers add up, but they were copied by ONE reader only (the close-up found no table), so they are not "confirmed"
    check("signs and values are kept (III -0.25, aVR -0.17, aVL +0.27, aVF -0.1); the limb numbers add up, but one reader's copy is not counted as confirmed", r.J.III === -0.25 && r.J.aVR === -0.17 && r.J.aVL === 0.27 && r.J.aVF === -0.1 && r.J.II === 0.04 && r.math === "adds_up" && r.verified.length === 0, JSON.stringify(r.J) + " math=" + r.math + " confirmed=" + r.verified.join(","));
    check("result is NO with no script errors", r.decision === "not_met" && log.errors.length === 0, r.decision + " " + log.errors.join(" | "));
    await ctx.close();
    // a reader that returns nothing usable in the table must not break the read
    for (const bad of [{ stj: "none" }, { stj: [] }, { stj: { I: "n/a", II: null, III: "", aVR: "--", V1: {} } }, { interp: "Normal ECG" }, null]) {
      const o = report({}); o.pm = bad;
      const x = await open({ fast: o });
      await analyze(x.page);
      const rr = await settle(x.page, 6000);
      check("a malformed monitor block (" + JSON.stringify(bad).slice(0, 40) + ") still gives a result without script errors", !!rr.decision && x.log.errors.length === 0, rr.decision + " " + x.log.errors.join(" | "));
      await x.ctx.close();
    }
  });
  await run("unconfirmed printed number would change the decision", async () => {
    // main read copies V2 2.85 / V3 2.90 (true 0.85 / 0.90: misread digit), trace looks about 1; close-up check down
    const sc = { fast: report({ L: { V2: lead(1, "u", "-", 15, "c"), V3: lead(1, "u", "-", 12, "c") }, pm: { interp: ["Abnormal ECG **Unconfirmed**", "Sinus rhythm"], stj: { V1: 0.3, V2: 2.85, V3: 2.9, V4: 0.6, V5: 0.2, V6: 0.1 } } }), stjLoc: { img: -1, err: "timeout", why: "" } };
    const { page, ctx } = await open(sc);
    await analyze(page, "30", "Male");
    const r = await settle(page);
    check("unconfirmed printed numbers that disagree with the trace do not activate: 'consult, read the table'", r.decision === "consult" && /not confirmed/i.test(r.criterion), r.decision + " / " + r.criterion);
    check("the trace values are what the report shows (V2 +1, V3 +1)", r.J.V2 === 1 && r.J.V3 === 1, "V2=" + r.J.V2 + " V3=" + r.J.V3);
    await ctx.close();
  });
  await run("unconfirmed printed number close to the trace crosses a threshold", async () => {
    // true V2 2.04 / V3 2.10 (man of 30 needs 2.5): the main read copies V2 as 2.64 and V3 as 2.60 (slashed zero read as 6);
    // the trace looks about 2 / 2; the close-up check is down, so nothing confirms the copied numbers.
    const sc = { fast: report({ L: { V2: lead(2, "u", "-", 15, "c"), V3: lead(2, "u", "-", 12, "c") }, pm: { interp: ["Abnormal ECG **Unconfirmed**", "Sinus rhythm"], stj: { V1: 0.3, V2: 2.64, V3: 2.6, V4: 0.6, V5: 0.2, V6: 0.1 } } }), stjLoc: { img: -1, err: "timeout", why: "" } };
    sc.thorough = sc.fast;
    const { page, ctx, log } = await open(sc);
    await analyze(page, "30", "Male");
    const r = await settle(page, 12000);
    check("the app does not activate on unconfirmed numbers that only just cross the threshold: 'consult, read the table'", r.decision === "consult" && /not confirmed/i.test(r.criterion + " " + r.warnings.join(" ")), r.decision + " / " + r.criterion);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
    // the same numbers confirmed by two readers from the close-up are the monitor's numbers: YES stands
    const stj = { I: 0.1, II: 0.2, III: 0.1, aVR: -0.15, aVL: 0, aVF: 0.15, V1: 0.3, V2: 2.64, V3: 2.6, V4: 0.6, V5: 0.2, V6: 0.1 };
    const sc2 = { fast: report({ L: { V2: lead(2, "u", "-", 15, "c"), V3: lead(2, "u", "-", 12, "c") }, pm: { interp: ["Abnormal ECG **Unconfirmed**", "Sinus rhythm"], stj } }), stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj, found: true, read: 12, agree: 12, a: stj, b: stj, same: false, errs: [] } };
    const b = await open(sc2);
    await analyze(b.page, "30", "Male");
    const r2 = await settle(b.page, 12000);
    check("the same numbers confirmed by the close-up check: criteria met", r2.decision === "met", r2.decision + " / " + r2.criterion);
    await b.ctx.close();
    // unconfirmed numbers that do not change the answer are used quietly
    const sc3 = { fast: report({ L: { V2: lead(0.5, "u", "-", 15, "c"), V3: lead(0.5, "u", "-", 12, "c") }, pm: { interp: NORMAL_STMT, stj: { V1: 0.1, V2: 0.64, V3: 0.6, V4: 0.3, V5: 0.2, V6: 0.1 } } }), stjLoc: { img: -1, err: "timeout", why: "" } };
    const c3 = await open(sc3);
    await analyze(c3.page, "30", "Male");
    const r3 = await settle(c3.page);
    check("unconfirmed numbers that cannot change the answer do not cause a 'consult'", r3.decision === "not_met", r3.decision + " / " + r3.criterion);
    await c3.ctx.close();
  });
  await run("limb numbers inconsistent", async () => {
    const sc = { fast: report({ pm: { interp: ["Abnormal ECG"], stj: { I: 0.29, II: 0.84, III: -0.65, aVR: -0.17, aVL: 0.87, aVF: -0.18, V1: 0.1, V2: 0.4, V3: 0.3, V4: 0.3, V5: 0.2, V6: 0.1 } } }), stjLoc: { img: -1 } };
    const { page, ctx } = await open(sc);
    await analyze(page);
    const r = await settle(page);
    check("limb numbers that cannot add up: none is treated as exact, and the report says so", r.math === "inconsistent" && r.verified.length === 0 && /do not add up/.test(r.text), r.math + " verified=" + r.verified.length);
    await ctx.close();
  });
  // ---------- errors and the System check ----------
  await run("expired key error", async () => {
    const sc = { fast: report(), jobError: { kind: "fast", body: { error: "upstream", http: 401, detail: '{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}' } } };
    // 7.15: the technical text (with the fix) is shown on a phone where an admin signed in; a crew phone gets plain words
    const fail401 = async (storage) => { const { page, ctx } = await open(Object.assign({}, sc, storage ? { storage } : {}));
      await page.evaluate(() => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = "55"; S.value = "Male"; try { syncPick(); gate(); } catch (e) {} });
      await page.setInputFiles("#fileInput", PHOTO);
      await page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
      await page.click("#analyzeBtn");
      await page.waitForFunction(() => /401/.test(document.getElementById("status").textContent), null, { timeout: 20000 });
      const t = await page.evaluate(() => document.getElementById("status").textContent); await ctx.close(); return t; };
    const t = await fail401({ "eqg-isadmin": "1" });
    check("an expired key gives a message that says so, with the fix", /EXPIRED/.test(t) && /Expires set to 'Never'/.test(t), t);
    const crew = await fail401();
    check("on a crew phone the same error is in plain words: what to do, and 'Tell the app owner' with the code, no technical text", /Tell the app owner: error 401/.test(crew) && /Use the paper ECG and the protocol/.test(crew) && !/EXPIRED|Netlify|ANTHROPIC_API_KEY|platform\.claude\.com/.test(crew), crew);
  });
  const sysRows = async (page) => { await page.click("#settingsBtn"); await page.waitForSelector("#setSheet:not([hidden])"); await page.evaluate(() => { const b = [...document.querySelectorAll("#setSheet button")].find((x) => /Run system check/.test(x.textContent)); b.scrollIntoView(); b.click(); }); await page.waitForFunction(() => { const b = [...document.querySelectorAll("#setSheet button")].find((x) => /Run again/.test(x.textContent)); return !!b; }, null, { timeout: 20000 }); return page.evaluate(() => [...document.querySelectorAll(".sysrow")].map((r) => (r.classList.contains("ok") ? "OK  " : r.classList.contains("bad") ? "BAD " : "--  ") + r.innerText.replace(/\n+/g, " | ")).concat([document.querySelector(".sysrows .lbl").textContent])); };
  await run("settings opens at the top", async () => {
    for (const admin of [false, true]) {
      const { page, ctx, log } = await open({ fast: report(), storage: admin ? { "eqg-isadmin": "1" } : {} });
      await page.click("#settingsBtn"); await page.waitForSelector("#setSheet:not([hidden])"); await page.waitForTimeout(500);
      const s = await page.evaluate(() => { const L = document.getElementById("setList"); const first = L.querySelector(".setrow"); const r = first.getBoundingClientRect(), lr = L.getBoundingClientRect();
        return { top: L.scrollTop, firstVisible: r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1, n: L.querySelectorAll(".setrow").length, hasCheck: !!L.querySelector(".syschk button"), focus: (document.activeElement && document.activeElement.id) || "" }; });
      check("Settings opens at the top" + (admin ? " (admin phone)" : "") + ": first switch visible, 15 switches, System check in the list", s.top === 0 && s.firstVisible && s.n === 15 && s.hasCheck, JSON.stringify(s));
      check("no script errors", log.errors.length === 0, log.errors.join(" | "));
      await ctx.close();
    }
  });
  await run("settings link runs the check", async () => {
    const { page, ctx, log } = await open({ fast: report() });
    await page.click("#settingsBtn"); await page.waitForSelector("#setSheet:not([hidden])"); await page.waitForTimeout(400);
    const shown = await page.evaluate(() => { const k = document.getElementById("setChk"); return !!k && !k.hidden && k.getBoundingClientRect().height > 0; });
    check("the 'Run system check' link shows under the Settings title", shown, "");
    await page.click("#setChk");
    await page.waitForFunction(() => /Everything a reading needs is working/.test(document.getElementById("setList").textContent), null, { timeout: 15000 });
    await page.waitForTimeout(900);
    const v = await page.evaluate(() => { const L = document.getElementById("setList"), c = L.querySelector(".syschk"); const r = c.getBoundingClientRect(), lr = L.getBoundingClientRect(); return { top: Math.round(r.top - lr.top), rows: c.querySelectorAll(".sysrow").length }; });
    check("one tap on the link scrolls to the System check and runs it", v.rows >= 6 && v.top >= -2 && v.top < 200, JSON.stringify(v));
    await page.screenshot({ path: OUT + "/shot_settings_link.png", fullPage: false });
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("system check: all good", async () => {
    const { page, ctx, log } = await open({ fast: report() });
    const rows = await sysRows(page);
    rows.forEach((x) => console.log("        " + x));
    check("all rows are green and it says everything works", rows.slice(0, -1).every((x) => x.startsWith("OK")) && /Everything a reading needs is working/.test(rows[rows.length - 1]), rows.length + " rows");
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await page.screenshot({ path: OUT + "/shot_syscheck_ok.png", fullPage: false });
    await ctx.close();
  });
  await run("system check: expired key", async () => {
    const st = { body: { v: "6.8", key: true, admin: true, models: { main: "claude-sonnet-5", first: "claude-sonnet-5", help: "claude-haiku-5-5" }, effort: { fast: "low", thorough: "medium" }, custom: {}, store: { ok: true, ms: 80 }, background: { ok: true, status: 202, ms: 150 }, pings: [{ ok: false, model: "claude-sonnet-5", http: 401, why: "authentication_error: invalid x-api-key", ms: 200 }, { ok: false, model: "claude-haiku-5-5", http: 401, why: "authentication_error: invalid x-api-key", ms: 200 }] } };
    const { page, ctx } = await open({ fast: report(), selftest: st });
    const rows = await sysRows(page);
    rows.forEach((x) => console.log("        " + x));
    check("the expired key shows as a red row with the fix", rows.some((x) => x.startsWith("BAD") && /API key was rejected/.test(x) && /Expires set to 'Never'/.test(x)), "");
    await page.screenshot({ path: OUT + "/shot_syscheck_key.png", fullPage: false });
    await ctx.close();
  });
  await run("system check: old server files", async () => {
    const { page, ctx } = await open({ fast: report(), oldServer: true });
    await page.waitForTimeout(600);
    const status = await page.evaluate(() => document.getElementById("status").textContent);
    check("on opening, old server files are announced", /server files are older than this app/.test(status), status.slice(0, 150));
    const rows = await sysRows(page);
    check("the System check names the files to upload", rows.some((x) => x.startsWith("BAD") && /read\.js/.test(x)), rows.join(" || ").slice(0, 300));
    await ctx.close();
  });
  await run("system check: no server on this site", async () => {
    const { page, ctx } = await open({ fast: report(), noServer: true });
    const rows = await sysRows(page);
    check("a site without the analysis server says so", rows.some((x) => x.startsWith("BAD") && /not deployed on this site/.test(x)), rows.join(" || ").slice(0, 300));
    await ctx.close();
  });
  await run("uploads", async () => {
    const { page, ctx, log } = await open({ fast: report() });
    await analyze(page);
    const up = log.posts.find((p) => p.upload);
    const dims = await page.evaluate(async (imgs) => { const out = []; for (const im of imgs) { const i = new Image(); await new Promise((r) => { i.onload = r; i.onerror = r; i.src = "data:" + im.media_type + ";base64," + im.data; }); out.push(i.width + "x" + i.height); } return out; }, up.dims);
    check("5 images are uploaded (photo + 4 zoomed parts), zoomed parts up to 1568 px", up.n === 5 && dims.slice(1).every((d) => Math.max(...d.split("x").map(Number)) <= 1568 && Math.max(...d.split("x").map(Number)) >= 1400), dims.join(", ") + " · " + Math.round(up.bytes / 1024) + " KB");
    check("the whole upload stays under the 4.2 MB budget", up.bytes < 4200000, Math.round(up.bytes / 1024) + " KB");
    await ctx.close();
  });

  // ---------- flows that must keep working exactly as before ----------
  const INF = { II: lead(3, "u", "+", 8, "x"), III: lead(3.5, "u", "+", 9, "x"), aVF: lead(3, "u", "+", 8, "x"), I: lead(-1, "u", "+", 6), aVL: lead(-2, "i", "+", 6) };
  const prompts = (log) => log.posts.filter((p) => p.prompt).map((p) => p.kind).join(",");
  await run("flow: photo STEMI confirmed by the thorough read", async () => {
    const sc = { fast: report({ dx: "sinus rhythm, inferior ST elevation", L: INF }) }; sc.thorough = sc.fast;
    const { page, ctx, log } = await open(sc);
    await analyze(page, "60", "Male");
    const first = await page.evaluate(() => { const d = window.__last(); return d._mode + "/" + d.stemi.decision; });
    const r = await settle(page, 14000);
    check("fast read says YES, then a thorough read runs by itself", first === "fast/met" && /fast,thorough/.test(prompts(log)), first + " | reads: " + prompts(log));
    check("final result: YES, confirmed by 2 reads", r.mode === "thorough" && r.decision === "met" && /2 reads agree on ST findings/i.test(r.text), r.mode + "/" + r.decision);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("flow: thorough read does not see the fast read's ST elevation", async () => {
    const sc = { fast: report({ dx: "ST elevation V2-V3", L: { V2: lead(2.5, "u", "-", 15, "c"), V3: lead(2.5, "u", "-", 12, "c") } }), thorough: report({ L: { V2: lead(1, "u", "-", 15, "c"), V3: lead(1, "u", "-", 12, "c") } }) };
    const { page, ctx, log } = await open(sc);
    await analyze(page, "55", "Male");
    const r = await settle(page, 14000);
    check("two reads disagree -> 'consult', never a silent NO", r.decision === "consult" && /disagree/i.test(r.criterion + " " + r.text), r.decision + " / " + r.criterion);
    await ctx.close();
  });
  await run("flow: same photo again shows the same reading", async () => {
    const { page, ctx, log } = await open({ fast: report() });
    await analyze(page, "55", "Male");
    await settle(page, 5000);
    const n1 = log.posts.filter((p) => p.prompt).length;
    await page.click("#clearBtn"); await page.waitForTimeout(400);
    await page.evaluate(() => { const A = document.getElementById("age"), S = document.getElementById("sex"); A.value = "55"; S.value = "Male"; try { syncPick(); gate(); } catch (e) {} });
    await page.setInputFiles("#fileInput", PHOTO);
    await page.waitForFunction(() => { const b = document.getElementById("analyzeBtn"); return b && !b.disabled; }, null, { timeout: 30000 });
    await page.click("#analyzeBtn");
    await page.waitForFunction(() => /Same photo/.test(document.getElementById("report").innerText), null, { timeout: 15000 });
    const n2 = log.posts.filter((p) => p.prompt).length;
    check("the same photo after New patient shows the saved reading, with no new read", n2 === n1, "reads before " + n1 + ", after " + n2);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("flow: double-check", async () => {
    const { page, ctx, log } = await open({ fast: report({ pm: { interp: NORMAL_STMT } }), storage: { "eqg-dbl": "1" } });
    await analyze(page, "55", "Male");
    const r = await settle(page, 6000);
    const dbl = await page.evaluate(() => { const d = window.__last(); return { dbl: !!d._double, srv2: !!d._srv2, dis: (d._disagree || []).length }; });
    check("Double-check runs two reads and merges them", dbl.dbl && log.posts.filter((p) => p.prompt && p.kind === "fast").length === 2 && r.decision === "not_met", JSON.stringify(dbl) + " reads: " + prompts(log));
    check("both reads are named under the read number", /Read by sonnet-5[^\n]*\+ sonnet-5/.test(r.text), (r.text.match(/Read by[^\n]*/) || [""])[0]);
    await ctx.close();
  });
  await run("flow: pixel measure switched on in Settings", async () => {
    const { page, ctx, log } = await open({ fast: report(), storage: { "eqg-sections": JSON.stringify({ pix: true }) } });
    await analyze(page, "55", "Male");
    await settle(page, 5000); await page.waitForTimeout(1500);
    const n = await page.evaluate(() => document.querySelectorAll(".pxl").length);
    check("with the Settings switch on, the px numbers show on the lead boxes as before", n >= 8 && /Pixel measure \(test mode/.test(await page.evaluate(() => document.getElementById("report").innerText)), n + " px badges");
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("flow: the service answers with a dated model name", async () => {
    const sc = { fast: report({ pm: { interp: NORMAL_STMT } }), srv: { model: "claude-sonnet-5-5-20261001", asked: "claude-sonnet-5-5", effort: "low", usage: { in: 14000, out: 1100 }, note: [] } };
    const { page, ctx, log } = await open(sc);
    await analyze(page);
    const r = await settle(page);
    check("the model shows without the date, with the cost, and no 'model not available' warning", /Read by sonnet-5-5 · thinking low · 14k tokens in, 1.1k out · about \$0\.039 for this read/.test(r.text) && !/not available on this API key/.test(r.text), (r.text.match(/Read by[^\n]*/) || [""])[0]);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  // Preview pictures of the result screen (scripted answers). Only with PREVIEW=1.
  if (process.env.PREVIEW) await run("preview", async () => {
    const OUT = process.env.PREVIEW_DIR || OUT;
    const shot = async (page, name) => { await page.evaluate(() => { const r = document.getElementById("report"); window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - 10); }); await page.waitForTimeout(400); await page.screenshot({ path: OUT + "/" + name + ".png" });
      for (const i of [2, 3, 4]) { await page.evaluate(() => window.scrollBy(0, 760)); await page.waitForTimeout(300); await page.screenshot({ path: OUT + "/" + name + "-" + i + ".png" }); } };
    const stjN = { I: 0.29, II: 0.04, III: -0.25, aVR: -0.17, aVL: 0.27, aVF: -0.1, V1: 0.06, V2: 0.4, V3: 0.37, V4: 0.36, V5: 0.16, V6: 0.15 };
    const ok = (stj) => ({ stjLoc: { img: 0, box: [0.9, 0.3, 0.99, 0.95], rot: 0 }, stjRead: { stj, found: true, read: 12, agree: 12, a: stj, b: stj, same: false, errs: [] } });
    // NO: normal ECG, monitor's numbers confirmed
    let x = await open(Object.assign({ fast: report({ pm: { interp: NORMAL_STMT, stj: stjN } }) }, ok(stjN)));
    await analyze(x.page, "20", "Female"); await settle(x.page); await shot(x.page, "prev_no"); await x.ctx.close();
    // YES: inferior STEMI, monitor's numbers confirmed
    const stjS = { I: -1.0, II: 2.1, III: 3.1, aVR: -0.55, aVL: -2.05, aVF: 2.6, V1: 0.1, V2: -0.6, V3: -0.4, V4: 0.1, V5: 0.2, V6: 0.3 };
    x = await open(Object.assign({ fast: report({ dx: "sinus rhythm, inferior ST elevation", L: { II: lead(2, "u", "+", 8, "x"), III: lead(3, "u", "+", 9, "x"), aVF: lead(2.5, "u", "+", 8, "x"), I: lead(-1, "u", "+", 6), aVL: lead(-2, "i", "+", 6) }, pm: { interp: ["*** MEETS ST ELEVATION MI CRITERIA ***"], stj: stjS } }) }, ok(stjS)));
    await analyze(x.page, "60", "Male"); await settle(x.page); await shot(x.page, "prev_yes"); await x.ctx.close();
    // CONSULT: photo read says ST elevation, monitor printed Normal ECG; one side check down
    const sc = { fast: report({ dx: "sinus rhythm, ST elevation V4-V5", L: { V4: lead(1, "u", "+", 12, "c"), V5: lead(1, "u", "+", 10, "c"), V2: 0.5, V3: 0.5 }, pm: { interp: NORMAL_STMT } }), leads: { leads: null, a: null, b: null, errs: [{ model: "claude-haiku-5-5", err: 529, why: "overloaded" }] } }; sc.thorough = sc.fast;
    x = await open(sc);
    await analyze(x.page, "20", "Female"); await settle(x.page, 12000); await shot(x.page, "prev_consult"); await x.ctx.close();
  });
  await run("result screen layout", async () => {
    const sc = { fast: report({ dx: "sinus rhythm, ST elevation V4-V5", L: { V4: lead(1, "u", "+", 12, "c"), V5: lead(1, "u", "+", 10, "c"), V2: 0.5, V3: 0.5 }, pm: { interp: NORMAL_STMT } }) }; sc.thorough = sc.fast;
    const { page, ctx, log } = await open(sc);
    await analyze(page, "20", "Female");
    const r = await settle(page, 12000);
    const v = await page.evaluate(() => { const R = document.getElementById("report"); const kids = [...R.children].filter((n) => !n.classList.contains("sec-off") && n.id !== "bgCard" && !n.classList.contains("upd")).map((n) => n.classList.contains("testonly") ? "testing notice" : n.classList.contains("stemi") ? "decision" : n.classList.contains("omni") ? "triage" : n.classList.contains("cba") ? "check" : n.classList.contains("head") ? "interp" : n.querySelector(":scope>h3,:scope>summary>h3") ? n.querySelector(":scope>h3,:scope>summary>h3").textContent : n.className);
      const cba = R.querySelector(".cba"); return { kids, big: R.querySelector(".stemi .a").textContent, call: !!R.querySelector(".stemi a.call[href^='tel:']"), warn: cba ? cba.querySelectorAll(":scope>ul>li").length : 0, loose: R.querySelectorAll(":scope>.notice:not(.omi-mini):not(.reuse)").length, folds: [...R.querySelectorAll("details.card.fold")].map((x) => x.dataset.fold + (x.open ? "+" : "-")), chips: [...R.querySelectorAll(".lsum span")].map((x) => x.textContent) }; });
    check("order: testing notice (7.7), decision, triage, check box, interpretation, then the leads", v.kids.slice(0, 6).join(" > ") === "testing notice > decision > triage > check > interp > Lead-by-lead read", v.kids.slice(0, 6).join(" > "));
    check("the answer is the big word and the UMOC call button is inside the decision box", v.big === "Consult UMOC" && v.call, v.big);
    check("every warning is inside the one 'Check before acting' box", v.warn === r.warnings.length && v.warn > 0 && v.loose === 0, v.warn + " of " + r.warnings.length + ", loose " + v.loose);
    check("sections fold: Field actions and Measured parameters open, Why this reading closed, Monitor printout open when it disagrees", ["actions+", "params+", "why-", "printout+"].every((x) => v.folds.includes(x)), v.folds.join(" "));
    check("lead summary counts the boxes", v.chips.includes("2 leads meet threshold") && v.chips.includes("2 elevated, below threshold"), v.chips.join(" | "));
    // fold choice is remembered
    await page.click('details[data-fold="why"]>summary'); await page.waitForTimeout(200);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("eqg-fold") || "{}"));
    check("opening a section is remembered on this phone", saved.why === true, JSON.stringify(saved));
    // section switches in Settings still hide folded sections
    await page.click("#settingsBtn"); await page.waitForSelector("#setSheet:not([hidden])");
    await page.evaluate(() => { const r = [...document.querySelectorAll("#setList .setrow")].find((x) => x.querySelector("b").textContent === "Why this reading"); r.querySelector("input").click(); });
    await page.click("#setSheet [data-close]"); await page.waitForTimeout(300);
    const off = await page.evaluate(() => { const x = document.querySelector('details[data-fold="why"]'); return x ? getComputedStyle(x).display : "missing"; });
    check("the Settings switch still hides a folding section", off === "none", off);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });
  await run("flow: old server files (no model info, no reasons)", async () => {
    // the app must still work against the previous server: no _srv, leads null without errs
    const { page, ctx, log } = await open({ fast: report(), srv: null, oldServer: true, leads: { leads: null, a: null, b: null } });
    await analyze(page, "55", "Male");
    const r = await settle(page, 6000);
    check("reads still work against the previous server files, with a warning to update them", r.decision === "not_met" && /server files are older than this app/.test(r.text) && !/Read by/.test(r.text), r.decision);
    check("no script errors", log.errors.length === 0, log.errors.join(" | "));
    await ctx.close();
  });

  await close();
  const bad = results.filter((r) => !r.ok);
  console.log("\n" + (results.length - bad.length) + " of " + results.length + " checks passed" + (bad.length ? "\nFAILED:\n - " + bad.map((r) => r.name).join("\n - ") : ""));
  if (FILTER && !results.length) { console.log("No test matches: " + FILTER); process.exit(2); }
  process.exit(bad.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
