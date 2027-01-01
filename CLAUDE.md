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
| `index.html` | The whole app (about 6,510 lines): styles 19–1093, pages 1095–1674, script 1 1676–5700, script 2 (Learn ECG) 5701–6507 |
| `sw.js` | Offline shell. Cache name `eqg-shell-vN`. Page: network first, saved copy after 3 s (`openPage`); only a real page (200 + HTML, not empty) for `/` or `/index.html` is saved; icons are best effort |
| `netlify/edge-functions/read.js` | `/api/read`: access code, photo upload, side checks, starts the read (`rq` = request id, a repeated start gives the same job), system check. `VERSION` |
| `netlify/functions/read-background.mjs` | The long AI read (background function, up to 15 min) |
| `netlify/functions/lessons.mjs` | `/api/lessons`: review log + lessons. A lesson is `pending` until an admin approves it. Log: one stored entry per reading (`log/<time>-<id>`), old ones packed into `logarc/…`; `verdict:"update"` changes the same entry; GET also gives `logInfo`, `tally` (all stored readings), `sent` per lesson |
| `netlify/functions/usage.mjs` | `/api/usage`: usage log (event key ends `~dev~event`, so day totals are counted from the keys) |
| `netlify/functions/analyze.mjs` | Old, unused |
| `tests/` | Automatic tests (see Tests) · `ci/` + `.github/workflows/cpst.yml` flash mode · `qa/atc/` helper-team records |

## Pages (`<section id="page-…">`, switched by `show(p)` / `go(p)` near line 1734)
analyze (home, 1119) · criteria (1187) · enhanced (1224) · omi (1238) · bbb (1244) · rhythms (1271) · calc (1289) · pathway (1297) · learning (1318) · learnecg (1331). Bottom nav: Analyze, Criteria, Pathway, Learn ECG, Learning.
Pop-ups ("sheets", `sheetOpen(id)` 1703, one at a time; `sheetOnClose` tells a waiter it was closed): sexSheet, ageSheet, laySheet (printout layout), setSheet (Settings),
nameSheet, codeSheet (access code), cxSheet. Camera guide: `cam*` / `gc*` functions near 2500. Lead viewer: `lv*` near 2580.

## How a reading works (script 1)
1. Photos: `shrinkAll` (1915) makes ≤1568 px JPEGs, uploads once per patient.
2. `buildPrompt` (3325) → POST `/api/read` → job id → poll. Fast read first (effort low), then when the result is risky a thorough read (`bgThorough` 4471) or a second look at borderline leads (`lookStart` 4448).
3. `finishRead` (4312) runs the pipeline in this order — **do not reorder without tests**:
   `expandCompact` (3735) → `prep` (4328: printed lines as a list; table must be on the measured photo) → `applyPaper` → `applyVisible` → `applyMonitorSTJ` (3461, printed STJ table; `einthoven`
   3442 checks limb leads) → `applyMonitorAxis` → `settleDisagreements` → `applyMonitorStatement` → `applyDevice` →
   `evaluate` (3894, the protocol: thresholds, contiguous leads, criteria i–vi, OMI) → `stjAltDecide` →
   `applyCutoffRule` → `monitorGuard` (monitor's own statement vs photo read) → `computeConfidence` (3617).
4. `render` (5493): decision box → OmniHeart triage (`omniTriage` 2925) → "Check before acting" box (all warnings) →
   interpretation card (`headline` 2964) → `leadMap` (4932) → folding sections (`fcard`).
- Safety helpers: `safestOfTwo`, `mergeReads` (Double-check), same-photo cache (fingerprint, 12 h), `halfDown` (3891, photo values are cut down, never rounded up), `isPending` (3000, a photo YES still being confirmed).
- **Binding (7.8):** `photosChanged` (3230) drops the result, the saved result and running reads whenever the photo list
  changes. Each report carries `_pt` (age, sex, pacer it was decided for), `_h` (photo fingerprints), `_alts` (the fast
  read behind a thorough read, or both reads of a Double-check). `reEvalHook` (3268) = `decideAgain` (4139) on the report
  and its `_alts`, then `tailFast` / `joinDouble` / `relook`, so an edit gives the same answer as a fresh read.
  `runRead` snapshots photos + patient + settings (`still()`), and drops anything that returns for other ones.
- Saved session: one slot, owned by one tab (`TAB`, `sessEdit` 4688, `sessClaim`); a saved result is restored only with photos of the same fingerprints. `v23Of` (1691) is the ONE V2–V3 cut-off function (card and decision).
- **7.9:** `st.basis={leads,extra}` = what the answer rests on. Each read keeps its own gain (`mergeReads`). `logRead` logs once, `logUpdate` updates that entry. `calcPrefill` fills the calculators; `render` refreshes them on the calc page.
- **7.10:** a started job is saved with its run id and photo fingerprints (`sessPend {run,h}`, `sessJob(id,run)`); a pick-up
  needs the same photos. `resumeChecks(d)` restarts a second check that was cut short. `d._held` = result off screen while
  age or sex is missing. `window.__settingsChanged` drops the result when layout / speed / gain change. `lateSide` = a lead
  or printed-table check that answers after its wait: result taken down, photo read again. `einthoven(vals, lock)`.
- **7.11:** `dblRule` (4177, in `joinDouble`): a Double-check YES from the photo needs both readers; the two readers stay in the
  report (`_alts`, or `_dbl` inside the first read of a thorough read) and are judged again after an edit. `jobTrash` (2005): a
  finished read is deleted from the server when its run is over (list kept in `eqg-trash`). `sideRetry` (4563): a new read asks a
  failed lead / table check again. `qtParse` (3035), `printedRate`, `paRate`: ONE reader for the monitor's QT/QTc and rate texts.
- Pixel digitizer `DG` (2721): test mode only, off by default, never used for decisions.
- Test hooks on `window`: `__last()`, `__einthoven`, `__monFlags`, `__headline`, `__handover`, `__sysCheck`, `__page`, `goPage`.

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
- 7.11: Double-check YES from the photo needs BOTH readers (none alone, or one measured the leads and did not find it → consult).
  Another criterion replaces a weak standard pair only with the same margin on its own leads, never (iv). Rates that differ by
  more than 10/min: alerts use the higher, calculators stay empty. No read is sent without age and sex. A review is saved only
  with its log entry. Wellens: ST −0.5 still counts as baseline (stays consult); axis: a dash after a digit or a space is a separator.
- 7.10: no age or sex → no decision on screen. Second read YES after a first read with nothing over the cut-off → consult.
  Double-check keeps a pacing / block finding of either reader. Numbers confirmed by two readers are never rewritten by the
  limb-lead arithmetic, and ONE reader's copy is never "confirmed" (it needs two readers, or two confirmed limb leads).
  An unconfirmed printed number never supplies the margin. A third decimal is cut, never rounded up.

## Server and settings (Netlify environment variables — values are secret, never in code or chat)
`ANTHROPIC_API_KEY` (create with Expires: Never) · `APP_ACCESS_CODE` · `ADMIN_CODE` · `CLAUDE_MODEL` (main reader) · `CLAUDE_FAST_MODEL` (optional) · `CLAUDE_ORIENT_MODEL` (second checker) · `CLAUDE_EFFORT` (thorough read) · `CLAUDE_FAST_EFFORT` (first read). Never send `temperature`, `top_p` or `top_k` to the API (400 error).
Netlify Blobs stores: `ecg-jobs` (photos about 45 min, results 3 h), `ecg-learning`, `ecg-usage`.
`SRV_NEED` in index.html must match `VERSION` in read.js when the app needs new server features.

## Saved on the phone (localStorage, through `store.get/set`, line 1684)
`eqg-code` access code · `eqg-name` medic name · `eqg-layout` · `eqg-paper` · `eqg-sections` (Settings switches) ·
`eqg-fold` · `eqg-dbl` · `eqg-dev` · `eqg-isadmin` · `eqg-trash` (reads still to delete) · `eqg-sess` (age, sex, last result,
up to 3 h). IndexedDB keeps the current photos (up to 3 h) and the same-photo cache `readcache` (12 h). So the
phone DOES hold the last photos and result for a few hours; New patient clears the session (not yet the cache).

## Look
- Phone first (about 360–430 px). Small-phone rules at 320/370/380 px. Light theme only (`data-theme="light"`); the Learn ECG heart explorer (`.ecgx`) has its own dark look.
- Tokens in `:root`: `--card --ink --soft --line --field --accent --crit --warn --ok`. Helpers: `el(tag,class,text)`, `card()`, `fcard()`, `list()`.
- No generic coloured accent strips on cards. Colour only where it means something (red = meets threshold).

## Tests (made-up data only: scripted AI answers, synthetic picture, no key, no internet)
- `node tests/server.test.mjs` — server files against a stand-in AI service (55 checks).
- `node tests/browser.test.mjs [.] [name filter]` — the real page in Chromium (161+ checks). `PREVIEW=1` saves pictures.
- `node tests/safety.test.mjs [.] [group]` — one check per bug fixed in the HB run of 31 Dec 2026 (87 checks, 9 groups).
- `node tests/critical.test.mjs [.] [C01,C13 | photo | edit | read]` — the 27 Critical bugs of the independent check (73 checks).
- `node tests/high.test.mjs [.] [H01,M03 | checks | calc | text | log]` — the 25 High, 8 Medium, 1 Low of that check (57 checks).
- `node tests/round2.test.mjs [.] [C28,R01 | reopen | flow | read | table | recheck]` — the Critical bugs of the SECOND check (68 checks).
- `node tests/part2.test.mjs [.] [H33,M15 | dbl | agree | pattern | rhythm | calc | flow | viewer | text | learn]` — the High / Medium
  findings of the second check (68 cases, about 230 checks). `node tests/recheck3.test.mjs [.] [H54 | DEL.*]` — the 158 cases an
  independent checker wrote to break those fixes (`tests/recheck3/`; "??" lines are owner questions and do not fail).
  `qa/chatgpt-2026-12-31/` and `qa/chatgpt-2027-01-01/` hold the scripts and result lists of the two ChatGPT checks.
- `node tests/lessons.test.mjs` (lesson approval and review log, 59) · `node tests/sw.test.mjs` (offline worker, 55).
- `tests/harness.mjs` — `start()` → `open(scenario)`, `analyze(page, age, sex)`, `settle(page)`; `report({...})` builds a scripted AI answer. Use it for new tests and for helper agents.
- Needs `playwright` (`cd tests && npm i`, or `NODE_PATH` to a global install). Output: `tests/out/` (ignored).
- Flash mode (full CPST on GitHub, 16 computers): 274 tests listed in `ci/cpst.json`; push the work branch to `cpst`
  with `git push -f origin <branch>:refs/heads/cpst` and `[skip netlify]` in the commit message. Only the `result`
  job counts. Never delete or weaken a test to get green.
- The tests cannot reach the real AI service. After a deploy: Settings → Run system check on a real phone.

## Release steps
1. Bump `APP_VERSION` and add a `CHANGELOG` entry (5067) — every change gets its own version and entry.
2. Server change: bump `VERSION` in read.js (and `SRV_NEED` if the app needs it).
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
- No made-up accuracy claims. The protocol stamp says "not yet signed off" until a medical director signs it.
- Never share the API key in chat, WhatsApp or email. It only goes in Netlify.

## Open items
- **ChatGPT check 1 (61 bugs) fixed in v7.8 / v7.9. Check 2 (1 Jan 2027, 95 more): Critical fixed in v7.10, High / Medium / Low in
  v7.11**, then re-checked by a fresh helper (`qa/atc/2027-01-01-0935/report.md`). The red TESTING ONLY notice stays until an
  independent check is clean and Jim says remove it. Give ChatGPT the CURRENT version next time (with the six icon files).
- Owner / protocol decisions open: under-16 → consult; 0.75–0.99 mm limb leads plain NO; repo public + `publish="."`; camera guide
  and the patient sticker; H38–H41, H45, H47, H55, H57 (clinical wording); extra leads exactly at their cut-off on a doubtful
  tracing (YES today); De Winter range (−1 to −3.5, any upright T) vs its reference text; Wellens with ST −0.5; a second read that
  rates the tracing "not measurable" after a first YES (YES "not double-checked" today).
- Not done: `@netlify/blobs` is ^8.1.0 (two copies of a start request at the very same moment can still make two jobs; needs
  version 10, untested); a confirmed answer cannot be changed after its reading left the newest 2,000.
- HB run 31 Dec 2026 (`qa/atc/2026-12-31-1810/report.md`): 17 Medium and 26 Low left, and 5 owner decisions.
- Older: ECG page inside the ADCDA app has no analysis server; pixel measure as the main instrument; validation page from
  the logged photo-vs-monitor numbers; reading from the ePCR / digital ECG instead of a photo (needs the service's IT).
