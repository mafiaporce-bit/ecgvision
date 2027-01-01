# HB run, 1 Jan 2027: ChatGPT's second report (95 findings), Part 2

Mode HB (helpers, fix, full CPST on GitHub, fresh re-check). Model Fable 5.2, high effort. Made-up data only.
App v7.10 -> v7.11 (not uploaded when this was written; v7.9 is live). Server file read.js 6.8 -> 6.9. Offline file cache v4.

## Fix, Part 2: 44 High + 22 Medium / Low (v7.11)
All 66 fixed, see the 7.11 entry in the app's update log. Claude fixed the main app file group by group; two helpers fixed
the offline file (H67-H69, M27) and the server log files (M16, M22, M23, M29, H48) in their own copies.
Each finding was repeated with the report's own steps (`qa/chatgpt-2027-01-01/h3a.mjs`, `h3b.mjs`, `m3.mjs`): all gone.

## Fresh re-check (a helper that did not see the fixes)
On the frozen first v7.11: 56 of 66 gone, 10 partly, none fully left. Its 164 cases: 132 ok, 24 wrong, 8 for the owner
(`qa/chatgpt-2027-01-01/recheck2-result-v711-before-fixes.txt`). The important ones:
- Double-check: a YES that no reader saw alone (mixed values), or that stayed after an age edit -> now "consult: reads disagree".
- Two things my first fixes made WORSE than v7.10, both repaired: "V-paced" / "Ventricular paced complexes" was missed
  (gave YES), and "10 - 60 - 110" axes were read as negative.
- Monitor rate and QTc in other wordings; a false long-QTc alert for "QT 520, QTc 430"; finished reads not deleted when the
  app closed at once; a review shown as saved without its log entry.
All fixed and repeated: 158 of 158 cases pass, 7 are questions for the owner
(`recheck2-result-v711-after-fixes.txt`). The helper's cases are now a permanent test: `tests/recheck3.test.mjs`.
Ordinary readings: 116 of 116 give the same answer in v7.10 and v7.11.

## Rule changes made on purpose (tell the protocol owner)
1. Double-check: a YES read from the photo needs both readers. Neither alone, or one measured the leads and did not find
   it -> consult. The third read is the tie-break only when one reader did find it.
2. A separate criterion (right-sided / posterior leads) replaces a weak standard pair only when its own leads have the same
   margin. Left main (iv) never replaces it.
3. Rates that differ by more than 10/min (reader, its parameter line, the monitor, two readers): alerts use the higher,
   calculators stay empty.
4. Wellens: ST -0.5 mm still counts as "at the baseline" (kept as consult; the report wanted it out). ST -1 does not.
5. Older tests changed on purpose: H07 (test data made consistent: one rate in the reply), part2 H39 and H54, recheck3 H39.

## Prove
Full CPST on GitHub (16 computers): **passed, 274 of 274 tests**, run 53103067978, commit ba94ba9 (under 4 minutes).
Earlier runs of this job: 132 of 132 (first v7.11), 131 of 132 (H07), 132 of 132.
New tests: `tests/part2.test.mjs` (68 cases, 229 checks; 63 cases fail on v7.10, 5 were fixed before),
`tests/recheck3.test.mjs` (158 cases), server 37 -> 55, lessons 26 -> 59, offline file 13 -> 55.

## Left for the owner
- Extra leads exactly at their cut-off on a doubtful tracing give YES (no margin rule for V7-V9, V3R, V4R alone).
- De Winter detector (-1 to -3.5 mm, any upright T) against its reference text (1-3 mm, tall T).
- Spikes + QRS 150 + bifascicular, and a narrow QRS with "Atrial paced rhythm": now YES, as for RBBB / as the report asked.
- "Normal ECG" with a confirmed V4-V5 pair plus photo-only leads: YES with a note.
- A second read that rates the tracing "not measurable" after a first YES: YES "not double-checked" (since v7.9).
- H38-H41, H45, H47, H55, H57 wording; under 16; 0.75-0.99 mm limb leads; repo public.
- Not done: `@netlify/blobs` 8 -> 10 (two copies of a start at the very same moment); a confirmed answer cannot be
  changed after its reading left the newest 2,000; 17 Medium and 26 Low of the 31 Dec run.

## Not tested here
The real AI service, a real phone camera, a real browser service worker, real Netlify storage. After an upload: Settings ->
Run system check on a real phone (server files should show v6.9).

Picture: `before-after.png` (two of the fixed cases, sample data).
