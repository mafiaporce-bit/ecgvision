# Round 2 re-check on v7.9: H26–H49

Tested copy: `/home/claude/atc/v79` (frozen v7.9). Made-up data only. Script: `/home/claude/atc/R2/h3a.mjs`, raw output: `/home/claude/atc/R2/run-h3a.txt`.

**Result: 23 of 24 STILL THERE, 1 FIXED (H26), 0 cannot tell.** All 24 were repeated in the page (none decided from the code alone).

| ID | Status | How checked | What the app showed | Function(s) to fix |
|---|---|---|---|---|
| H26 | FIXED | repeated in the page | Picked-up NO now carries the reuse key; tapping Analyze again offers "Read again anyway", sends 0 new reads, stays NO | none (`restoreSession` now sets `_key`) |
| H27 | STILL THERE | repeated in the page | J1 collected and deleted in the first sitting; after reopening (J1 lost, J2 done) no result, "couldn't be picked up", J2 deleted too. Both together give Consult | `pollJob`, `netlifySample` (delete after the pair is saved), `restoreSession` |
| H28 | STILL THERE | repeated in the page (canvas calls recorded) | Reader turned photo 90°: photo view shows 0 boxes + note, but Lead strips still draws 12 labelled crops from the unturned photo | `lvStripsDraw`, `lvLoadImg` (use the same rotation check as `lvLoad`) |
| H29 | STILL THERE | repeated in the page (canvas calls recorded) | Toolbar "Photo 2 of 2", all 12 strips cut from A.jpg (photo 1); nothing on the strips says which photo | `lvStripsDraw` (uses pages 0..n, ignores `LV.fi`) |
| H30 | STILL THERE | repeated in the page (canvas calls recorded) | Cabrera: photo view label "−aVR = aVR · −1 mm"; strips label only "aVR −1 mm", crop not mirrored | `lvStripsDraw` (ignores `neg` from `lvCells`) |
| H31 | STILL THERE | repeated in the page (made-up camera stream) | Cancel, then camera answers: guide closed, video track still "live", attached and playing. Control (answer, then Cancel): track "ended" | `gcSource` (attempt id / check `gc.on` after the await), `camClose` |
| H32 | STILL THERE | repeated in the page | Side checks 503 → NO. Services back, "Read again anyway": 1 new main read, 0 new side requests, still NO. Fresh session, same photo: YES (table verified 12) | `leadInventory` (`invCache`), `stjCheck` (`stjCache`), `runRead` (forced read should clear failed ones) |
| H33 | STILL THERE | repeated in the page | Monitor "Normal ECG", V4+V5 +1 verified by both table readers: YES. Add II, III +2 on the photo only: Consult "monitor says Normal ECG" | `monitorGuard` (`met.every(stj_exact)` → one complete verified pair) |
| H34 | STILL THERE | repeated in the page | Early repol + V3R, V4R +2: YES (iii). Add V4, V5 +1: Consult "at the cut-off on a doubtful tracing", list still says "(iii) RV MI MET" | `applyCutoffRule`, `evaluate` |
| H35 | STILL THERE | repeated in the page | Double-check A and B each miss a different part; only the thorough read has all: "CONFIRMED Aslanger (found by 2 reads)". Control (both miss the same part): unconfirmed | `settleReads` (`_votesOther`), `mergeReads`, `bgThorough`, `readCands` |
| H36 | STILL THERE | repeated in the page | T axis "−110" (real minus): Consult, Northern OMI CONFIRMED. "-110" (hyphen): NO, unconfirmed | `applyMonitorAxis` (number pattern only knows the hyphen) |
| H37 | STILL THERE | repeated in the page | V2 +1 with S/J wave not reported (null): "CONFIRMED Terminal QRS distortion". LBBB V5 +1, QRS direction null: "Sgarbossa SEEN by 2 reads: concordant (upright QRS)" | `expandCompact` (null → false / positive), `evaluate` |
| H38 | STILL THERE | repeated in the page | Monitor prints "unchanged from prior ECG": "✔ CONFIRMED New-onset bifascicular block … Confirm it is NEW" | `evaluate` (bifascicular rule), `monFlags` |
| H39 | STILL THERE | repeated in the page | A (V2 inverted, V3 biphasic) and B (both biphasic, ST −0.5) both "CONFIRMED Wellens pattern A" | `evaluate` (Wellens rule: `pat`, `stOk`, `nm`) |
| H40 | STILL THERE | repeated in the page | V5, V6 −3.5 mm, ordinary upright T: "CONFIRMED De Winter … upsloping 1–3 mm … tall T" | `evaluate` (`dw`: −3.5 limit, upright counted as tall) |
| H41 | STILL THERE | repeated in the page | Same rhythm card: "Pulse + stable: amiodarone 150 mg IV" and "Avoid QT-prolonging drugs (e.g. ondansetron, amiodarone)" | `rhythmAssess` (owner / protocol decision needed) |
| H42 | STILL THERE | repeated in the page | Red "Rhythm alert: Monomorphic VT ~180/min" and, lower, the card "No critical EMS alert" | `render` (alert card), `rhythmAssess` |
| H43 | STILL THERE | repeated in the page | Capture failure flagged, rhythm "undetermined": only caution "Rhythm not determined". Rhythm "paced": critical "FAILURE TO CAPTURE" | `rhythmAssess` (capture failure handled only in `case "paced"`) |
| H44 | STILL THERE | repeated in the page | AF, rate field empty, 160 printed: "Rate controlled: monitor…"; QTc and Shock index calculators are filled with 160 | `rhythmAssess` (`rate` null = controlled), `calcPrefill` |
| H45 | STILL THERE | repeated in the page | YES (inferior) stays. List: "V4R only; V3R and V4R are both needed". Next steps: "STE ≥1 mm in V4R means right-ventricular infarct: avoid nitrates…" | `nextSteps` |
| H46 | STILL THERE | repeated in the page | V2, V3 +2.5 → YES, headline stays "No STEMI". Control wording "Normal ECG": headline rewritten to "ST elevation V2 +2.5, V3 +2.5" | `headline` (`saysNone` does not know "No STEMI") |
| H47 | STILL THERE | repeated in the page | QRS 90, monitor "Atrial paced rhythm": wide=true, Consult (v); note says the photo read "did not report" pacing (it did). Without the line: YES | `monFlags` (`paced`), `applyMonitorStatement`, `evaluate` |
| H48 | STILL THERE | repeated in the page | Box "No reading"; handover "Decision: not fully met, consult UMOC (No lead could be read…)"; logged decision "consult", no unreadable marker | `handoverText`, `logRead`, `lessons.mjs` line 65, tally at `log.filter(decision==="consult")` |
| H49 | STILL THERE | repeated in the page | YES "(iii) LCx occlusion"; handover lists 12 leads all 0, no V7 / V8 values | `handoverText` (add extra leads) |

## Surprising things

- **H26 is the only one fixed.** The picked-up report still has no same-photo key (`_fpKey`), so it is not put in the 12-hour same-photo cache. The reported behaviour (silent re-read that flips NO to YES) is gone.
- **Findings that fail to the safe side (Consult, never a wrong NO):** H33, H34, H47. They are still inconsistencies (H34: decision says Consult while the list says "RV MI MET"; H47: the note is factually wrong), but they may be a deliberate "when in doubt, consult" choice. H33 looks like intended behaviour of the 6.x rule as written ("unless the monitor's own printed STJ numbers meet the criteria" was coded as "every met lead verified"). Owner decision.
- **Need the clinical owner, not only a code fix:** H38 (new vs unchanged block), H39 (Wellens A definition), H40 (De Winter range 3 vs 3.5 mm), H41 (amiodarone with long QTc), H45 (V4R alone wording), H47 (atrial vs ventricular pacing).
- **H36 and H37 can change the final decision** from the same ECG (Consult vs NO), so they are the most important of the pattern group. H37: one read with an unreported S wave is enough for "CONFIRMED Terminal QRS distortion" (no second read asked for).
- **H32:** after the forced re-read the app does show one warning ("The separate check of which leads are in the photo did not run (the server answered 503)"), but nothing about the failed printed-table check, and confidence stays 75%. The failed answers stay cached for as long as the same photos are loaded.
- **H43:** the words "failure to capture" do appear lower in the report (findings list), but the rhythm card is only amber.
- **H31:** done with a made-up camera (a canvas stream), not a real phone camera. The late stream is attached to the hidden video and keeps playing, so on a phone the camera light would stay on.
- **H28:** the test photo is 2576 × 997 (not the report's 1200 × 900), so the crop numbers differ (first crop x 0, y 130, 644 × 202 px); the behaviour is the same.

## Notes for whoever uses the test helpers

- `front()` in `lib.mjs` does **not** see job polls or deletes: its pattern `**/api/read` does not match `/api/read?id=…`. A case that tries to answer a GET/DELETE through `front` silently does nothing (my first H27 run wrongly said "ok" for this reason). H27 in `h3a.mjs` uses its own route: `page.route((u) => u.pathname === "/api/read" && !!u.searchParams.get("id"), …)`.
- `patient()` from `lib.mjs` does not enable the "Take photo" button (the page's `gate()` is not reachable). For the camera use `setAge`, then pick the sex from the sheet that opens by itself.
- The read ID in the handover is random letters and digits and can contain "V7" or "V8": strip `read #XXXX` before searching the handover for lead names (H49 was flaky until I did).
- The strip viewer can be checked from the page by recording `drawImage` / `fillText` calls on `#lvStripsCv` with an init script (see `HOOK` in `h3a.mjs`).
