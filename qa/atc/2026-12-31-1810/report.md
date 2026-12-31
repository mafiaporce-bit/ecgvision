# HB run (ATC + MAB + flash mode) — EMS Quick ECG Guide

- Date: 31 Dec 2026, run id 2026-12-31-1810. App v7.4 → v7.6. Model: Fable High. Depth: Full (7 helpers + 1 fresh re-check helper).
- All data in this run is made up: scripted AI answers and a synthetic picture. No patient data, no real key.
- Health score = 100 − 25 × Critical − 10 × High − 4 × Medium − 1 × Low (never below 0).

## Score
| | Critical | High | Medium | Low | Score |
|---|---|---|---|---|---|
| Before (v7.4) | 3 | 16 | 37 | 32 | 0 |
| After (v7.6) | 0 | 0 | 17 | 26 | 6 |

## Helpers
A medic flow · B reference pages and calculators · C breaker · D looks (320–430 px, landscape, zoom) · E security and
privacy · F protocol logic (188 cases) · G speed and offline · R fresh re-check (repeated 30 bugs + 56 normal cases).

## Fixed (each has an automatic test in tests/safety.test.mjs, tests/lessons.test.mjs or tests/sw.test.mjs)
Critical
- F1 photo values were rounded UP to a cut-off (0.75 mm shown as 1 mm → false YES). Now cut down (`halfDown`).
- C1 a "reads disagree" consult turned into NO when Age or Sex was tapped again (`pinDecision` / `keepForced`).
- N1 (found by the re-check, already in v7.4) after an age / sex correction, reopening the app brought the old answer back.

High
- F2 confirmed OMI pattern showed a big NO → now Consult UMOC. F3 LBBB / paced / LVH could give YES through (iv).
- F4 lead over its cut-off beside a lead missing from the photo → consult. F5 ST depression V1–V3 with inverted T → consult.
- F6 V4R alone, or V7 + V9 without V8, gave YES → consult (two neighbouring leads needed). F9 paced rhythm not caught.
- A1 unchecked YES after an age change. A2 app stuck after closing the access-code pop-up.
- B1 Sgarbossa POSITIVE on a normal ECG. B2 HEART ECG points too high. B6 Sgarbossa criterion 3 arithmetic.
- C2 no readable lead showed NO → "No reading". E1 any team-code phone could add a lesson used by the AI → admin approval.
- G1 installed app blank for up to a minute on weak signal → saved copy after 3 s. G2 font download blocked the page.
- G4 upload cut off at a fixed 2 minutes → stops only after 45 s with nothing moving.

Medium / Low
- F7, F8, F10, F15, A3, A4, A5, A7, A8, B8, B9, C3, C4, C8, C9, D3, E6 / G3, E7, E13, G6, N2, N3, N4, N5, N6, N7.

## Left (not fixed in this run)
Medium (17): F11 De Winter reason text · F12 calibration outside 3–25 · F13 LBBB concordance text · B3 / B4 / B5 scroll
positions · B7 "3rd degree block" picture · D1 lead-box numbers on 320 px · D2 hotline number cut at 320 px · D4 200% zoom ·
E2 no rate limit on codes · E3 `/api/read` accepts any prompt · E4 blob clean-up · E5 same-photo cache kept after New
patient · E8 security headers (needs a real-phone check) · G5 animation loop · C5 slow error when result checks fail.
Low (26): F14, B10, B11, B12 / D7, B14, D5, D6, D8, D9, D10, D11, D12, E9, E10, E11, E12, E14, E15, G7, G8, G9, C10, C11,
N8, N9, N11.

## Changed by design (re-check)
- F2: a pattern the reader only named (numbers do not confirm it) stays NO, with a note inside the NO box.
- F7: Brugada / hyperkalaemia with a clear margin over the cut-off stays YES (same rule as the other look-alikes).
- G6: the page is fetched twice on the very first visit (browser + worker), was three times.

## Owner decisions (Jim)
- N9: 0.75–0.99 mm in three limb leads is now a plain NO (it was a false YES). Should it be "borderline, consult"?
- The repo is public; `publish = "."` also publishes CLAUDE.md, tests, ci and qa on the live site (E14).
- The camera guide no longer asks to cover the patient sticker; no notice that photos go to Netlify and an AI service.
- Smith formula card quotes "sensitivity 86%, specificity 91%": check the source (no made-up accuracy claims).
- Same-photo cache (12 h) is kept after New patient so the same photo gives the same reading (E5).

## Tests
- Local: server 37, lessons 18, offline worker 13, browser 161, safety (see CPST line) — all passed.
- Flash mode (GitHub, 16 computers): see history.json for the final result of this run.
- Not testable here: the real AI service, a real phone, live Netlify settings. After upload: Settings → Run system check.

## Pictures
`sheet-top6.jpg` (before / after of six fixes), `before-*.jpg`, `after-*.jpg`. Sample data only.
