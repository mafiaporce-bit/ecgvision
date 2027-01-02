# HB find step, 2 Jan 2027: ChatGPT's versions 7.12 to 7.13.4 (checked as v7.13.5)

v7.13.5 = v7.13.4 + the red TESTING ONLY box on Analyze (live, commit 606f6aa). Four fresh helpers (Fable 5.2, high) compared it with
v7.11. Made-up data only. Nothing was fixed in this step. Severe ones were repeated by the lead.
CPST on GitHub: **not passed, 273 of 296** (run 53228750329). About half of the 23 fail only on the new wording "2 reads agree on
ST findings", about a third stop at the new photo review step, the rest are in the list below (C2, C3) or changed on purpose.

Health score: 0 (2 Critical, 9 High, 12 Medium, 13 Low). All new since v7.11 unless marked "old".

## Critical
- A1 `expandCompact`: a reader value with words ("2 mm approx", "1.5-2") is dropped: II and III +2 give a plain NO. v7.11: YES.
- C1 (= A2) `monFlags`: monitor "ST elevation, anterior injury" (or inferior, or "consistent with injury") + normal photo read = plain
  NO with no warning. v7.11: Consult.
## High
- A3 `differentRecordings`, `blockRecordings`: two pages, one read says `mi` 0 and the other leaves it out: a STEMI becomes "no reading".
- A4 `settleReads`: two pages, `mi` 1 or any text in `ser`: "could not confirm one combined ECG", no reading. v7.11: YES.
- A5 `vsFast`, `_solid`: noisy tracing, II 2 III 2 aVF 1.5 then II 1.5 III 2 aVF 2: Consult "reads do not agree on the leads". v7.11: YES.
- B1 `__egReview.open`: online photo check fails, hangs or both checkers down: only "Try again", no way to an answer.
- B2 `reviewConsensus`, `requiresRetake`: "glare" from ONE checker blocks the photo, no way to continue.
- C2 `monFlags`: "ST elevation, consider inferior injury": the warning to look at the paper is gone.
- C3 `evaluate`: photo of V7-V9 only with ST elevation: "No reading. No lead could be read". v7.11: YES (iii). Box and text disagree.
- C4 `reconcileRhythm`: two critical or nearly equal rhythm reads (block 35 / brady 38, sinus / VF): treatment lines disappear.
- D1 `prUse.onclick`: double tap on "Confirm & analyze" lands on the bottom bar: Pathway page "STEMI PPCI criteria met" opens.
## Medium
A6 "Probably normal ECG" not seen as normal. A7 a first read at the cut-off can no longer be settled by a clear second read (owner).
B3 (= D4) Turn in the review does not turn the photo that is read. B4 earlier ECG can be picked as "latest" without a warning.
B5 one checker down: layout, speed, gain by hand (9 taps). D2 upload starts only after Confirm: 20 s instead of 9 s on a slow network.
D5 Back closes the review and the check runs (and costs) again. D6 "different patients" box below the screen. D7 Back in the camera
guide loses both pages (old). C5 headline names one rhythm while the alert says the reads disagree. C6 "Not consistent with STEMI" =
Consult. C7 plain NO while the printed-table check is still running (old).
## Low
A8 "Acute MI not suspected" = Consult. A9 "<120 ms" read as 120. A10 reply order with ICD + VT. B6 server version not raised
(VERSION 6.9 for two different files). B7 status texts name the wrong button. B8 wrong reason after an update. C8 false block warning.
C9 clumsy "Rates disagree" text in the handover. C10 no TESTING ONLY heading on results. D8 New patient without a question (old).
D9 technical error texts. D10 320 px + big text scrolls sideways (old). D11 unclear wording, cut text.
Also: the footer with "not yet signed off" and the app version is gone from the pages.

## Fine
No answer of another patient or photo set, no data leak, nothing new stored. 117 ordinary lead pairs give the same answer in single and
second-read mode. Learning page, log, CSV the same. No script errors.
Better than v7.11: "Acute inferior MI" wordings, "still checking" instead of NO, aVR missing = INCOMPLETE, more QTc formats,
earlier critical rhythm alerts kept.

Scripts: helper folders of the session (`R4/A` to `R4/D`), to be turned into tests with the fixes. Not tested: real AI, camera, phone.
