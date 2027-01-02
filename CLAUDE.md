# EMS Quick ECG Guide — map for Claude

Read this first before changing anything. Keep it under 150 lines and update it after big changes.

## What it is
- A phone web app (PWA) for EMS crews: photograph a 12-lead ECG printout, get **YES / Consult UMOC / NO** for the service's STEMI PPCI pathway, with reasons, plus reference and learning pages.
- Built on the service protocol: STEMI PPCI Pathway V1.0 03/2025 (UMOC & ADCDA), ESC 2023 criteria (i)–(vi), 12 OMI patterns. UMOC hotline 02 504 8555. It is **decision support**; crew, UMOC and physician decide.
- Owner: Jim (JPSums). Users: medics of his EMS service. Live: https://ecgvision.netlify.app (Netlify, auto-deploy from `main`). Repo: `mafiaporce-bit/ecgvision` (**public right now**: never commit keys, codes or patient photos).
- A separate, older copy of the ECG page lives inside the ADCDA/UESP app (other repo, other chat). Not this repo.

## Files
| File | What |
|---|---|
| `index.html` | The whole app (about 6,800 lines): styles up to 980, pages and pop-ups 1005–1385, script 1 from 1386, small script 2 at the end. Line numbers below are of 7.14 and have moved: search the function name |
| `sw.js` | Offline shell. Cache name `eqg-shell-vN`. Page: network first, saved copy after 3 s (`openPage`); only a real page (200 + HTML, not empty) for `/` or `/index.html` is saved; icons are best effort |
| `netlify/edge-functions/read.js` | `/api/read`: access code, photo upload, side checks, starts the read (`rq` = request id, a repeated start gives the same job), system check. `VERSION` |
| `netlify/functions/read-background.mjs` | The long AI read (background function, up to 15 min) |
| `netlify/functions/lessons.mjs` | `/api/lessons`: review log + lessons. A lesson is `pending` until an admin approves it. Log: one stored entry per reading (`log/<time>-<id>`), old ones packed into `logarc/…`; `verdict:"update"` changes the same entry; GET also gives `logInfo`, `tally` (all stored readings), `sent` per lesson |
| `netlify/functions/usage.mjs` | `/api/usage`: usage log (event key ends `~dev~event`, so day totals are counted from the keys) |
| `netlify/functions/analyze.mjs` | Old, unused |
| `tests/` | Automatic tests (see Tests) · `ci/` + `.github/workflows/cpst.yml` flash mode · `qa/atc/` helper-team records |

## Pages (`<section id="page-…">`, switched by `show(p)` / `go(p)`)
analyze (home, 999) · criteria (1068) · enhanced (1105) · omi (1119) · bbb (1125) · rhythms (1152) · pathway (1170) · learning (1191).
Removed in 7.12–7.13 (ChatGPT): calculators page, Learn ECG, the footer (7.15: one version line `#verLine` at the end of Analyze).
Pop-ups ("sheets", `sheetOpen(id)`, one at a time; `sheetOnClose` tells a waiter it was closed): sexSheet, ageSheet, laySheet (layout, monitor
picker: LIFEPAK 15 / corpuls / Other), prSheet (photo check), setSheet, nameSheet, codeSheet. Camera: `cam*` / `gc*`.
**Photo check (7.13, `__egReview`):** before a reading the photos go through an online check and the crew says if they are one ECG, different
ECGs (only the latest is read) or not sure. If the check fails the crew can check the photos by hand and go on (7.14).

## How a reading works (script 1)
1. Photos: `shrinkAll` (1611) makes ≤1568 px JPEGs, uploads once per patient.
2. `buildPrompt` (3544) → POST `/api/read` → job id → poll. Fast read first (effort low), then when the result is risky a thorough read (`bgThorough` 5121) or a second look at borderline leads (`lookStart` 5095).
3. `finishRead` (4928) runs the pipeline in this order — **do not reorder without tests**:
   `expandCompact` (4065) → `prep` (4948: printed lines as a list; table must be on the measured photo) → `applyPaper` → `applyVisible` → `applyMonitorSTJ` (3683, printed STJ table; `einthoven`
   3662 checks limb leads) → `applyMonitorAxis` → `settleDisagreements` → `applyMonitorStatement` → `applyDevice` →
   `evaluate` (4310, the protocol: thresholds, contiguous leads, criteria i–vi, OMI) → `stjAltDecide` →
   `applyCutoffRule` → `monitorGuard` (monitor's own statement vs photo read) → `computeConfidence` (3910).
4. `render` (6254): decision box → OmniHeart triage (`omniTriage` 2714) → "Check before acting" box (all warnings) →
   interpretation card (`headline` 2765) → `leadMap` (5647) → folding sections (`fcard`).
- Safety helpers: `safestOfTwo`, `mergeReads` (Double-check), same-photo cache (fingerprint, 12 h), `halfDown` (4306, photo values are cut down, never rounded up), `isPending` (2804, a photo YES still being confirmed).
- **Binding (7.8):** `photosChanged` (2977) drops the result, the saved result and running reads whenever the photo list
  changes. Each report carries `_pt` (age, sex, pacer it was decided for), `_h` (photo fingerprints), `_alts` (the fast
  read behind a thorough read, or both reads of a Double-check). `reEvalHook` = `decideAgain` (4646) on the report
  and its `_alts`, then `tailFast` / `joinDouble` / `relook`, so an edit gives the same answer as a fresh read.
  `runRead` snapshots photos + patient + settings (`still()`), and drops anything that returns for other ones.
- Saved session: one slot, owned by one tab (`TAB`, `sessEdit`, `sessClaim`); a saved result is restored only with photos of the same fingerprints. `v23Of` (1382) is the ONE V2–V3 cut-off function (card and decision).
- **7.9:** `st.basis={leads,extra}` = what the answer rests on. Each read keeps its own gain (`mergeReads`). `logRead` logs once, `logUpdate` updates that entry.
- **7.10:** a started job is saved with its run id and photo fingerprints (`sessPend {run,h}`, `sessJob(id,run)`); a pick-up
  needs the same photos. `resumeChecks(d)` restarts a second check that was cut short. `d._held` = result off screen while
  age or sex is missing. `window.__settingsChanged` drops the result when layout / speed / gain change. `lateSide` = a lead
  or printed-table check that answers after its wait: result taken down, photo read again. `einthoven(vals, lock)`.
- **7.11:** `dblRule` (4783, in `joinDouble`): a Double-check YES from the photo needs both readers; the two readers stay in the
  report (`_alts`, or `_dbl` inside the first read of a thorough read) and are judged again after an edit. `jobTrash` (1701): a
  finished read is deleted from the server when its run is over (list kept in `eqg-trash`). `sideRetry` (5218): a new read asks a
  failed lead / table check again. `qtParse` (2870), `printedRate`, `paRate`: ONE reader for the monitor's QT/QTc and rate texts.
- **7.14:** `stText` / `stValue` (4036): a lead value that is words or nothing is "unreadable", never 0. `differentRecordings` (4622) /
  `blockRecordings`: stop only when the readers really name different photos; the leads over the cut-off are then named. `compareGroups`
  (4663): when two YES reads agree. `monFlags` (4203) reads the monitor's wording over a comma or a line break. `rateConflict` (2847) /
  `reconcileRhythm` (3792): different rhythms → the treatment lines of each. `sheetClose`: a second tap on the same spot is ignored.
- **7.15 (Part 2):** `monFlags`: `negAt` / `openAt` (negation right at the word; "cannot be ruled out" = soft note). `serialNamed`: more wordings
  of two recordings. `qrsSign` / `qrsLim`: "<120 ms" is a limit. `applyDevice`: rhythm clash → device rule by QRS width. `headline` wraps
  `headline0`. `stjWait` in `checkingNo`. `abWords` (button name in status lines), `crewErr` (plain errors). Review: `turn` + `turnedCopy` +
  `readList` (Turn turns the photo that is read), `preUpload` / `dropPre`, `lastCheck` (answer kept 10 min), `lateAnswer`, `stillRefused`,
  `s.older`, `s.oneCheck`. `render` → `showStop`. `window.__camBack`. New patient: `undoSnap` / `#undoBar` (Undo through `restoreSession`).
- Pixel digitizer `DG` (2721): test mode only, off by default, never used for decisions.
- Test hooks on `window`: `__last()`, `__einthoven`, `__monFlags`, `__serialNamed`, `__headline`, `__handover`, `__sysCheck`, `__page`, `goPage`.

## Rules of the reading logic (never weaken these)
- Thresholds: V2–V3 ≥2.5 mm men <40, ≥2 mm men ≥40, ≥1.5 mm women; other leads ≥1 mm; two contiguous leads. LVH or LBBB/paced → standard criteria do not apply → consult / Sgarbossa.
- When the printout has STJ numbers and two readers confirm them, the app follows those numbers.
- Unconfirmed printed numbers are never treated as exact; if the answer depends on them → consult.
- Photo YES vs monitor "Normal ECG", or photo NO vs monitor STEMI banner → consult, check the paper.
- The same photos must give the same reading. The header line must agree with the final numbers.
- A photo value is never rounded UP to a cut-off (0.75 mm is 0.5, not 1). Over 20 mm is not a measurement.
- Never a plain NO for: a confirmed OMI pattern (→ consult, UMOC decides), a lead over its cut-off beside a lead that is not in the photo, ST depression ≥1 mm in V1–V3, no lead readable ("No reading"), two reads that disagree.
- Extra leads need two neighbours: V3R+V4R, V7+V8 or V8+V9. LBBB / paced / LVH never activate through (iv).
- Paced = block field says so, OR rhythm read "paced" (unless the QRS is under 120 ms), OR pacing spikes with QRS ≥120 ms and no RBBB (`st.wide`). Fewer than 3 readable leads and nothing met → "No reading", never NO.
- A YES read from the photo always goes through the second read, also when it appears after an age / sex change.
- An answer belongs to ONE patient and ONE photo set: never show, save, restore or cache it for another (see Binding).
- Printed STJ "verified" = two readers read the same hundredths. Different readings that would change the answer → consult.
- A tracing rated "not safely measurable": never YES from the photo (any criterion); nothing found → "Retake ECG".
- One posterior lead alone → consult. Under 16 years → consult (adult cut-offs not valid). Mixed patients → no decision.
- Monitor statements: negation counts only inside its own clause (`monFlags`); statements of both Double-check readers are kept.
- 7.14: a lead that could not be read → consult, never NO. Monitor "ST elevation … injury / infarct" (commas or a line break) is a STEMI
  statement; with "consider / possible / old" it is a note only (`steInjury`). A reading that had to stop names the leads over the cut-off and says call UMOC. Words: "2 reads agree on ST findings".
- 7.15: pacing is switched off only by a MEASURED width under 120 ms, never by the text "<120 ms". A bare "no" at the end of a monitor
  line does not cancel a STEMI statement. A table check without an answer is never saved as done. "Different patients" counts after Confirm too.
- 7.15: "Probably / Possibly normal ECG" = monitor normal. "Cannot be ruled out / not excluded" = soft note, never silence. Nothing is READ
  before Confirm (only photo check + upload). "Different patients" is never worked around, also when it arrives late before Confirm. Turn in
  the review = the turned photo is read. Undo after New patient only onto an empty page.
- 7.11: Double-check YES from the photo needs BOTH readers (none alone, or one measured the leads and did not find it → consult).
  Another criterion replaces a weak standard pair only with the same margin on its own leads, never (iv). Rates that differ by
  more than 10/min: alerts use the higher, no rate is chosen. No read is sent without age and sex. A review is saved only
  with its log entry. Wellens: ST −0.5 still counts as baseline (stays consult); axis: a dash after a digit or a space is a separator.
- 7.10: no age or sex → no decision on screen. Second read YES after a first read with nothing over the cut-off → consult.
  Double-check keeps a pacing / block finding of either reader. Numbers confirmed by two readers are never rewritten by the
  limb-lead arithmetic, and ONE reader's copy is never "confirmed" (it needs two readers, or two confirmed limb leads).
  An unconfirmed printed number never supplies the margin. A third decimal is cut, never rounded up.

## Server and settings (Netlify environment variables — values are secret, never in code or chat)
`ANTHROPIC_API_KEY` (create with Expires: Never) · `APP_ACCESS_CODE` · `ADMIN_CODE` · `CLAUDE_MODEL` (main reader) · `CLAUDE_FAST_MODEL` (optional) · `CLAUDE_ORIENT_MODEL` (second checker) · `CLAUDE_EFFORT` (thorough read) · `CLAUDE_FAST_EFFORT` (first read). Never send `temperature`, `top_p` or `top_k` to the API (400 error).
Netlify Blobs stores: `ecg-jobs` (photos about 45 min, results 3 h), `ecg-learning`, `ecg-usage`. `SRV_NEED` (index.html) = the lowest read.js `VERSION` the app needs.

## Saved on the phone (localStorage, through `store.get/set`, line 1375)
`eqg-code` access code · `eqg-name` medic name · `eqg-layout` · `eqg-paper` · `eqg-sections` (Settings switches) · `eqg-fold` · `eqg-dbl` ·
`eqg-dev` · `eqg-isadmin` · `eqg-trash` (reads still to delete) · `eqg-sess` (age, sex, last result, up to 3 h). IndexedDB keeps the current
photos (up to 3 h) and the same-photo cache `readcache` (12 h). New patient clears the session (7.15: kept in memory 6 s for Undo), not the cache.

## Look
- Phone first (360–430 px; small-phone rules at 320/370/380 px). Light theme only. No generic coloured accent strips on cards: colour only where it means something (red = meets threshold).
- Tokens in `:root`: `--card --ink --soft --line --field --accent --crit --warn --ok`. Helpers: `el(tag,class,text)`, `card()`, `fcard()`, `list()`.

## Tests (made-up data only: scripted AI answers, synthetic picture, no key, no internet)
- All: `node tests/<name>.test.mjs [.] [filter]`. Groups and filters: `tests/README.md`. First page test set: `browser` (`PREVIEW=1` saves pictures).
- Server and offline: `server`, `sw`, `lessons`. Bugs by round: `safety` (HB 31 Dec) · `critical`, `high` (ChatGPT check 1) · `round2`, `part2`,
  `recheck3` (check 2; "??" = owner questions) · `part1_714` (2 Critical + 9 High, H07, H38, X1–X3) · `part2_715` (Medium and Low, 31 cases).
- ChatGPT's own tests (7.12–7.13): `rules-*`, `decision71*`, `photo-*`, `monitor-picker`, `onset*`, `recovery712`, `pages712` … (`qa/chatgpt-*/`).
- `tests/harness.mjs` — `start()` → `open(scenario)`, `analyze(page, age, sex)`, `settle(page)`; `report({...})` builds a scripted AI answer.
- Needs `playwright` (`cd tests && npm i`, or `NODE_PATH`). Output: `tests/out/` (ignored). No real AI service in tests: after a deploy run Settings → Run system check on a real phone.
- Flash mode (full CPST on GitHub, 16 computers): 343 tests listed in `ci/cpst.json`; push the work branch to `cpst` with `git push -f origin
  <branch>:refs/heads/cpst` and `[skip netlify]` in the commit message. Only the `result` job counts. Never delete or weaken a test to get green.

## Release steps
1. Bump `APP_VERSION` and add a `CHANGELOG` entry (5788) — every change gets its own version and entry.
2. Server change: bump `VERSION` in read.js (7.0 now; `SRV_NEED` stays 6.8 until the app needs more).
3. Shell change (icons, manifest, sw): bump `CACHE` in `sw.js`. The page itself is fetched network-first.
4. Run all tests (or flash mode). Write "✅ CPST passed" only when everything passed.
5. Commit, and push to `main` **only when Jim says upload**. Netlify deploys in 1–2 minutes.

## Jim's rules
- Split big changes into Part 1 and Part 2, delivered one after the other.
- Before each change, suggest model and effort (FH, OH, OM) and wait for his OK. Ask: preview first (SPF) or apply.
- "SPF" = show preview first: screenshots, wait for OK. Answer first when he reports a problem.
- Step-by-step short updates on jobs with several changes. Questions as clickable choices. After each update write "✅ CPST passed" or say what failed.
- Plain, simple English. Client-facing text says "I", not "we".
- Credit line in this app: `© 2026 JPS_dev. All rights reserved.`
- Patient privacy: cover patient stickers before photographing; never put real ECG photos, names or IDs in the repo, tests, screenshots or videos. Demo videos use the synthetic ECG only. Sample data is labelled as sample.
- No made-up accuracy claims. The protocol stamp says "not yet signed off" until a medical director signs it. Never share the API key in chat, WhatsApp or email. It only goes in Netlify.

## Open items
- **7.12–7.13.4 were made by ChatGPT (PRs 2–7).** Check of 2 Jan 2027 (`qa/atc/2027-01-02-0530/report.md`): 2 Critical + 9 High fixed in
  v7.14, the Medium and Low ones in v7.15 (A7 left to the owner). The red TESTING ONLY notice stays until an independent check is
  clean and Jim says remove it. Give ChatGPT the CURRENT version next time.
- Owner / protocol decisions open: under-16 → consult; 0.75–0.99 mm limb leads plain NO; repo public + `publish="."`; camera guide
  and the patient sticker; H38–H41, H45, H47, H55, H57 (clinical wording); extra leads exactly at their cut-off on a doubtful
  tracing (YES today); De Winter range (−1 to −3.5, any upright T) vs its reference text; Wellens with ST −0.5; a second read that
  rates the tracing "not measurable" after a first YES (YES "not double-checked" today).
- Not done: `@netlify/blobs` is ^8.1.0 (two start requests at the very same moment can still make two jobs; needs version 10, untested); a
  confirmed answer cannot be changed after its reading left the newest 2,000. Older ideas and what was left on 31 Dec: see that report.
