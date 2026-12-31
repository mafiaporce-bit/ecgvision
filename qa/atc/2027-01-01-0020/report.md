# HB run, 1 Jan 2027: ChatGPT's second report (95 findings), Part 1

Mode HB (find with helpers, fix, full CPST on GitHub, fresh re-check). Model Fable 5.2, high effort. Made-up data only.
App v7.9 -> v7.10 (not uploaded when this was written). Server file read.js 6.7 -> 6.8.

## Find (which of the 95 are in v7.9)
ChatGPT tested the old v7.6 again. Claude repeated the 23 Critical, three helpers the 49 High and the 23 Medium / Low,
all in the real page on a frozen copy of v7.9 (a few by reading the code).

| | Reported | Still in v7.9 | Already fixed | Not an app bug |
|---|---|---|---|---|
| Critical | 23 | 22 | 1 (C45) | |
| High | 49 | 44 | 4 (H26, H50, H60, H74) | 1 (H67: icons missing only in the zip) |
| Medium | 22 | 21 | 1 (M28) | |
| Low | 1 | 1 | | |
| **All** | **95** | **88** | **6** | **1** |

Lists with what the app showed and which function to fix: `qa/chatgpt-2027-01-01/result-h3a.md`, `result-h3b.md`,
`result-m3.md`. Steps: `c3.mjs`, `h3a.mjs`, `h3b.mjs`, `m3.mjs`.

## Fix, Part 1: the 22 Critical (v7.10)
C28–C44 and C46–C50, see the 7.10 entry in the app's update log. Tests: `tests/round2.test.mjs` (31 cases, 68 checks).
Two older tests changed their expected answer on purpose:
- H03 (second scenario): first read sees nothing, second read says YES -> now "consult: reads disagree" (was YES).
- Printed STJ table copied by ONE reader: still corrected by the limb-lead arithmetic, but no longer "confirmed".

## Prove
Full CPST on GitHub (16 computers): **passed, 132 of 132 tests**, run 53043416834, commit 541af23.
Earlier runs of this job: 100 of 101 (H03, expectation updated), 124 of 124, 130 of 132 (the two printed-table tests).

## Re-check by a fresh helper (did not see the fixes)
84 of its own cases on v7.10: 16 Critical fully gone, 6 partly, plus 13 new points around them
(`qa/chatgpt-2027-01-01/result-recheck.md`). Fixed after that, each with a test (R01–R08):
one reader's printed limb table that "adds up" gave an immediate YES; "Read again anyway" with no signal; age removed
while a reading is picked up or re-read; lead check answering in the gap; the "Double-check did not finish" mark lost after
the second read; Double-check with the pulse seen by one reader only; odd reader formats.
Its cases were run again on the final code: the wrong behaviours are gone.
Not done (small): bare status after a gain change during a pick-up (now says to tap Analyze); a late table that arrives
while the age is missing.

## Left
- **Part 2: 44 High + 22 Medium / Low of this report.**
- From the HB run of 31 Dec: 17 Medium and 26 Low.
- Owner / protocol decisions: H38, H39, H40, H41, H45, H47, H55, H57; under-16 rule; 0.75–0.99 mm limb leads.
- Not checked: a real phone and the real AI service. After an upload: Settings -> Run system check (should show v6.8).
