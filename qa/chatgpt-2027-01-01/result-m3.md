# Round 2 re-check on v7.9: M09–M30 and L02 (23 findings)

Tested copy: `/home/claude/atc/v79` (frozen v7.9). Made-up data only. Nothing was fixed or edited.
Result: **22 STILL THERE, 1 FIXED (M28), 0 cannot tell.**

Files: `/home/claude/atc/R2/m3.mjs` (23 cases), `/home/claude/atc/R2/m3srv.mjs` (server files run in Node for M22 and M29),
last full run: `/home/claude/atc/R2/tmp/run-all.txt`.
Run again: `cd /home/claude/atc/R2 && export NODE_PATH=/opt/npm-tools/node_modules && PAR=5 node m3.mjs /home/claude/atc/v79` (about 3 minutes).

| ID | Result | How checked | What the app showed | Function(s) to fix |
|---|---|---|---|---|
| M09 | STILL THERE | repeated in the page | Patient 1: viewer switched to "Photo 2 of 2". New patient with one photo, tap V1 tile: viewer opens with no picture (0x0), no photo switch, no message | `lvOpen`, `lvPageOf`, `lvLoad` (reset / clamp `LV.fi`) |
| M10 | STILL THERE | repeated in the page | Tap 1 on Photo 1, switch photo, "Now tap the BOTTOM of the pulse" still waiting; tap 2 on Photo 2 saves "20.0 px/mm from a 20 mm pulse". Control (both taps on Photo 2): 10.0 px/mm | `$("lvPhoto").onclick`, `lvLoad`, `lvCalTap` (reset `calMode`, `calY`, button) |
| M11 | STILL THERE | repeated in the page | Gain 20, V1 = 2 paper boxes: read-out "ST at J: +2.0 mm · app V1 +1 mm · 10.0 px/mm (pulse)". Two scales, one unit, no label | `lvMeasDraw`, `lvCalMm` |
| M12 | STILL THERE | repeated in the page | After tapping chip V6: header "V6: 0 mm at the J-point", read-out still "app V1 +1 mm", lines still at 200 / 180 | `lvGo`, chip click in `lvChips` (reset marks, call `lvMeasPlace` + `lvMeasDraw`) |
| M13 | STILL THERE | repeated in the page | Reading: rhythm paced, block "none". Calculator: "Suggests acute coronary occlusion despite the LBBB". Lead map note: "LBBB: the standard mm thresholds don't apply" | `calcSgarbossa`, `calcPrefill` (pass "paced"), `leadMap` note (line 4694) |
| M14 | STILL THERE | repeated in the page | 3 tiles with a number (I, II, aVR = 0 mm); warning "Only 2 of 12 leads could be read"; triage "No lead could be read." | `evaluate` (`nRead`, lines 3917–3920), `omniTriage` (line 2868) |
| M15 | STILL THERE | repeated in the page | Fast report, thorough held: "Exactly at the cut-off in a lone lead: V4 +1 mm, V5 +1 mm · no neighbouring lead elevated" (they are neighbours) | `buildEvidence` (line 3596), `applyCutoffRule` (puts the weak pair into `st.edge`) |
| M16 | STILL THERE | repeated in the page, with the real `lessons.mjs` behind it | Correct, then age 60 again (review card comes back), then Needs correction: Accuracy "Reviewed 2 · Correct 1 · Corrected 1 · 50%" for ONE logged reading (its review = corrected) | `lessons.mjs` POST `correct` / `corrected` (stats per log id), `reviewCard`, `loadLearning` |
| M17 | STILL THERE | repeated in the page, with the real `lessons.mjs` | Log request held, tap Correct: "Review saved", sent with `logId` = undefined. After the log arrives: Accuracy "Reviewed 1", Usage log "Reviewed 0", stored review blank | `reviewCard` (wait for `d._logP` before sending), `logRead` |
| M18 | STILL THERE | repeated in the page (made-up log) | 99 confirmed "not STEMI": "Aim for at least 100 … including 20+ real STEMIs". 100 with 0 STEMIs: "Share these numbers with your medical director." | `renderLog` (line 2142) |
| M19 | STILL THERE | repeated in the page | Finding lists V5 +2 and V1 −1 (both tiles marked "concordant"); map summary says "1 lead Sgarbossa-positive" | `leadMap` (summary count, line 4676) |
| M20 | STILL THERE | repeated in the page | V7, V8 +1.5 and V3R, V4R +2: YES "(iii) LCx occlusion", right-sided pair not mentioned anywhere. Control (right side only): "(iii) RV MI MET" | `evaluate` (lines 3787–3788, `else if`) |
| M21 | STILL THERE | repeated in the page | Reader gave T = flat, flat. Screen: "ST depression in V1, V2 with upright T." | `evaluate` (lines 3773–3779) |
| M22 | STILL THERE | `lessons.mjs` run in Node + page | 2,000 readings: "MISSED (app said NO) 1". Reading 2,001: "No confirmed answers yet." Storage still holds 2,001 entries (1 confirmed). Page does not say which readings it covers | `lessons.mjs` `logAll` (`slice(-MAX_LOG)`), `renderLog` |
| M23 | STILL THERE | `lessons.mjs` + `read.js` `lessonsBlock` in Node, list read in the page | "Lessons in use" lists 26 approved lessons, none marked; the text for the reader holds 25 (02–26), lesson 01 left out. Page still says "Every correction … is sent with all future reads" | `read.js` `lessonsBlock` (`slice(-25)`), `loadLearning`, text line 1321 |
| M24 | STILL THERE | repeated in the page | Double-check, V4 +0.5 vs +1: High 85%, "Two independent reads agreed on every lead" AND "Second look disagreed on V4 (+0.5 mm vs +1 mm)" | `computeConfidence` (lines 3486, 3500), `mergeReads`, `lookRecord` |
| M25 | STILL THERE | repeated in the page | V4 verified from the table (+2), V5 photo (+1): "V4 +2 mm (needs ≥1), V5 +1 mm (needs ≥1) are photo measurements with no printed STJ number" in the decision and in the lead map note | `applyCutoffRule` (line 2849, uses `met` not `photo`), `leadMap` note (line 4698) |
| M26 | STILL THERE | repeated in the page (Pacemaker chip tapped) | Decision "LVH: standard criteria not valid"; warning "Pacemaker reported, but the QRS is narrow (90 ms) … so the standard STEMI criteria apply." | `applyDevice` (line 4006) |
| M27 | STILL THERE | `sw.js` run in Node (stand-in cache) | Opening A held over 3 s shows SAVED; opening B shows NEW and saves NEW; A's late answer then saves OLD (opens offline next time) | `sw.js` `openPage` |
| M28 | **FIXED** | repeated in the page | Saved photos deleted, reopened: no result on screen, saved result dropped. Control (photos kept): result back, New patient button visible | (done in `restoreSession`: result only with its photos) |
| M29 | STILL THERE | page (app side) + `read.js` run in Node (server side) | First answer lost: app sends 2 start requests, word-for-word the same, fields prompt/img/effort, no request id. Server: same request twice = 2 ids, 2 jobs queued, 2 reads started | `netlifySample` (retry loop), `read.js` job start (`newId()` per request) |
| M30 | STILL THERE | repeated in the page (saved time moved back instead of the clock) | Hour 11 view: cache age goes back to 0 h. Hour 22: same NO, same read number, no new read. Control without the hour-11 view: fresh read, YES | `showCached` → `sessReport` → `cachePut` (`at: Date.now()`) |
| L02 | STILL THERE (new wording) | repeated in the page | Only photo rejected ("Couldn't open that photo."), 0 photos, Analyze disabled, lasting status: "Tap Analyze ECG to upload and read." | `checkPhotos` (`img.onerror`), `addFiles`, `upUI` (line 1968) |

## Notes and surprises

1. **L02 changed its words, not its behaviour.** The report said the lasting line was "Ready. Tap Analyze ECG." In v7.9 the
   order is "Ready. Tap Analyze ECG." → "Uploading photo…" → "Tap Analyze ECG to upload and read." and it stays there with
   no photo and a disabled button. A test that looks only for the old sentence would call this fixed. It is not.
2. **M28 is fixed, with a small leftover (new, Low).** After reopening without the photos, age 45 and Male are filled in
   again, but the status line says "Enter age and sex, then add an ECG image." and there is no New patient button.
   The saved YES is dropped without any message. Function: `restoreSession` (no status set on this path).
3. **M16 is half better.** The log entry is now linked and ends as "corrected" (one reading, Usage log "Reviewed 1").
   Only the Accuracy counters still count both taps (Reviewed 2, 50%). The fix is in the counters in `lessons.mjs`.
4. **M17 and M16 give two different "Reviewed" numbers on the same page** (Accuracy card vs Usage log). Same root: the
   Accuracy card counts taps, the Usage log counts readings.
5. **M22: the 2,000 limit may be intended** (the report says so too). The data is not lost at 2,001: storage still had
   2,001 entries, only the list given to the page is cut. What is missing is a label ("latest 2,000 readings") or
   running totals. Note for whoever fixes it: `logAll` reads the archives plus only the newest 450 single entries, and
   packing happens by chance (3% of saves), so the exact cut can move a little.
6. **M23: the 25-lesson limit may also be intended.** The bug is only that the page promises every lesson is sent and
   lists all 26 as "in use".
7. **M29 was shown in two halves**, not end to end: the page half (two identical requests, nothing to tell them apart)
   and the server half (`read.js` in Node starts a second job for the same request). No real AI service was called.
8. **M30 clock:** the phone clock was not moved. The saved time of the cached reading was moved back 11 h in
   IndexedDB instead. Same effect on the 12-hour check.
9. **M11 / M12 lines** were placed with scripted touch events at exact picture positions (a 1300 px wide window, so one
   screen pixel is about two picture pixels). The read-out matched the report to the digit.
10. **M14:** same result whether the lead check reports 3 leads or all 12.
11. For M09–M15, M21, M25 and M26 the old code lines are word for word in v7.9; M19 and M20 have small edits that did
    not change the behaviour. Every one also repeated on screen. Only the two limits in notes 5 and 6 look like they
    could be intended behaviour.
