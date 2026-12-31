# EMS Quick ECG Guide — map for Claude

Read this first before changing anything. Keep it under 150 lines and update it after big changes.

## What it is
- A phone web app (PWA) for EMS crews: photograph a 12-lead ECG printout, get **YES / Consult UMOC / NO** for the
  service's STEMI PPCI pathway, with reasons, plus reference and learning pages.
- Built on the service protocol: STEMI PPCI Pathway V1.0 03/2025 (UMOC & ADCDA), ESC 2023 criteria (i)–(vi),
  12 OMI patterns. UMOC hotline 02 504 8555. It is **decision support**; crew, UMOC and physician decide.
- Owner: Jim (JPSums). Users: medics of his EMS service. Live: https://ecgvision.netlify.app (Netlify, auto-deploy
  from `main`). Repo: `mafiaporce-bit/ecgvision` (**public right now**: never commit keys, codes or patient photos).
- A separate, older copy of the ECG page lives inside the ADCDA/UESP app (other repo, other chat). Not this repo.

## Files
| File | What |
|---|---|
| `index.html` | The whole app (about 5,800 lines): styles 16–1086, pages 1088–1665, script 1 1667–4952, script 2 (Learn ECG) 4953–5759 |
| `sw.js` | Offline shell. Cache name `eqg-shell-vN` |
| `netlify/edge-functions/read.js` | `/api/read`: access code, photo upload, side checks, starts the read, system check. `VERSION` |
| `netlify/functions/read-background.mjs` | The long AI read (background function, up to 15 min) |
| `netlify/functions/lessons.mjs` | `/api/lessons`: review log + learning notes |
| `netlify/functions/usage.mjs` | `/api/usage`: usage log |
| `netlify/functions/analyze.mjs` | Old, unused |
| `tests/` | Automatic tests (see Tests) · `ci/` + `.github/workflows/cpst.yml` flash mode · `qa/atc/` helper-team records |

## Pages (`<section id="page-…">`, switched by `show(p)` / `go(p)` near line 1720)
analyze (home, 1112) · criteria (1179) · enhanced (1216) · omi (1230) · bbb (1236) · rhythms (1263) · calc (1281) ·
pathway (1288) · learning (1309) · learnecg (1322). Bottom nav: Analyze, Criteria, Pathway, Learn ECG, Learning.
Pop-ups ("sheets", `sheetOpen(id)` 1691): sexSheet, ageSheet, laySheet (printout layout), setSheet (Settings),
nameSheet, codeSheet (access code), cxSheet. Camera guide: `cam*` functions near 2480.

## How a reading works (script 1)
1. Photos: `shrinkAll` (1900) makes ≤1568 px JPEGs, uploads once per patient.
2. `buildPrompt` (3101) → POST `/api/read` → job id → poll. Fast read first (effort low), then when the result is
   risky a thorough read (`bgThorough` 3923) or a second look at borderline leads (`lookStart` 3900).
3. `finishRead` (3806) runs the pipeline in this order — **do not reorder without tests**:
   `expandCompact` (3429) → `applyPaper` → `applyVisible` → `applyMonitorSTJ` (3229, printed STJ table; `einthoven`
   3215 checks limb leads) → `applyMonitorAxis` → `settleDisagreements` → `applyMonitorStatement` → `applyDevice` →
   `evaluate` (3559, the protocol: thresholds, contiguous leads, criteria i–vi, OMI) → `stjAltDecide` →
   `applyCutoffRule` → `monitorGuard` (monitor's own statement vs photo read) → `computeConfidence` (3318).
4. `render` (4762): decision box → OmniHeart triage (`omniTriage` 2820) → "Check before acting" box (all warnings) →
   interpretation card (`headline` 2854) → `leadMap` (4301) → folding sections (`fcard`).
- Safety helpers: `safestOfTwo`, `mergeReads` (Double-check), same-photo cache (fingerprint, 12 h).
- Pixel digitizer `DG` (2647): test mode only, off by default, never used for decisions.
- Test hooks on `window`: `__last()`, `__einthoven`, `__monFlags`, `__headline`, `__sysCheck`, `goPage`.

## Rules of the reading logic (never weaken these)
- Thresholds: V2–V3 ≥2.5 mm men <40, ≥2 mm men ≥40, ≥1.5 mm women; other leads ≥1 mm; two contiguous leads.
  LVH or LBBB/paced → standard criteria do not apply → consult / Sgarbossa.
- When the printout has STJ numbers and two readers confirm them, the app follows those numbers.
- Unconfirmed printed numbers are never treated as exact; if the answer depends on them → consult.
- Photo YES vs monitor "Normal ECG", or photo NO vs monitor STEMI banner → consult, check the paper.
- The same photos must give the same reading. The header line must agree with the final numbers.

## Server and settings (Netlify environment variables — values are secret, never in code or chat)
`ANTHROPIC_API_KEY` (create with Expires: Never) · `APP_ACCESS_CODE` · `ADMIN_CODE` · `CLAUDE_MODEL` (main reader) ·
`CLAUDE_FAST_MODEL` (optional) · `CLAUDE_ORIENT_MODEL` (second checker) · `CLAUDE_EFFORT` (thorough read) ·
`CLAUDE_FAST_EFFORT` (first read). Never send `temperature`, `top_p` or `top_k` to the API (400 error).
Netlify Blobs stores: `ecg-jobs` (photos about 45 min, results 3 h), `ecg-learning`, `ecg-usage`.
`SRV_NEED` in index.html must match `VERSION` in read.js when the app needs new server features.

## Saved on the phone (localStorage, through `store.get/set`, line 1675)
`eqg-code` access code · `eqg-name` medic name · `eqg-layout` · `eqg-paper` · `eqg-sections` (Settings switches) ·
`eqg-fold` (open/closed sections) · `eqg-dbl` · `eqg-dev` · `eqg-isadmin`. No patient data is stored on the phone.

## Look
- Phone first (about 360–430 px). Small-phone rules at 320/370/380 px. Light theme only (`data-theme="light"`);
  the Learn ECG heart explorer (`.ecgx`) has its own dark look.
- Tokens in `:root`: `--card --ink --soft --line --field --accent --crit --warn --ok`. Helpers: `el(tag,class,text)`
  (4278), `card()`, `fcard()` folding card, `list()`.
- No generic coloured accent strips on cards. Colour only where it means something (red = meets threshold).

## Tests (made-up data only: scripted AI answers, synthetic picture, no key, no internet)
- `node tests/server.test.mjs` — server files against a stand-in AI service (37 checks).
- `node tests/browser.test.mjs [.] [name filter]` — the real page in Chromium (161+ checks). `PREVIEW=1` saves pictures.
- `tests/harness.mjs` — `start()` → `open(scenario)`, `analyze(page, age, sex)`, `settle(page)`; `report({...})` builds
  a scripted AI answer. Use it for new tests and for helper agents.
- Needs `playwright` (`cd tests && npm i`, or `NODE_PATH` to a global install). Output goes to `tests/out/` (ignored).
- Flash mode (full CPST on GitHub, 16 computers): tests listed in `ci/cpst.json`; push the work branch to `cpst`
  with `git push -f origin <branch>:refs/heads/cpst` and `[skip netlify]` in the commit message. Only the `result`
  job counts. Never delete or weaken a test to get green.
- The tests cannot reach the real AI service. After a deploy: Settings → Run system check on a real phone.

## Release steps
1. Bump `APP_VERSION` and add a `CHANGELOG` entry (4434) — every change gets its own version and entry.
2. Server change: bump `VERSION` in read.js (and `SRV_NEED` if the app needs it).
3. Shell change (icons, manifest, sw): bump `CACHE` in `sw.js`. The page itself is fetched network-first.
4. Run all tests (or flash mode). Write "✅ CPST passed" only when everything passed.
5. Commit, and push to `main` **only when Jim says upload**. Netlify deploys in 1–2 minutes.

## Jim's rules
- Split big changes into Part 1 and Part 2, delivered one after the other.
- Before each change, suggest model and effort (FH, OH, OM) and wait for his OK. Ask: preview first (SPF) or apply.
- "SPF" = show preview first: screenshots, wait for OK. Answer first when he reports a problem.
- Step-by-step short updates on jobs with several changes. Questions as clickable choices.
- After each update write "✅ CPST passed" or say what failed.
- Plain, simple English. Client-facing text says "I", not "we".
- Credit line in this app: `© 2026 JPS_dev. All rights reserved.` (his newer apps use
  `Copyright © 2026 Jim Porce Sumicad. All rights reserved. Developed by <b>JPSums</b>`).
- Patient privacy: cover patient stickers before photographing; never put real ECG photos, names or IDs in the
  repo, tests, screenshots or videos. Demo videos use the synthetic ECG only. Sample data is labelled as sample.
- No made-up accuracy claims. The protocol stamp says "not yet signed off" until a medical director signs it.
- Never share the API key in chat, WhatsApp or email. It only goes in Netlify.

## Open items
- ECG page inside the ADCDA app has no analysis server (always errors there).
- Pixel measure as the main instrument; validation page from the logged photo-vs-monitor numbers.
- Reading from the ePCR / digital ECG instead of a photo (needs the service's IT).
