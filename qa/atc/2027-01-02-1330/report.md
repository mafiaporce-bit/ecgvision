# v7.15, Part 2 of the fixes (2 Jan 2027)

Made-up data only. Bugs: `../2027-01-02-0530/report.md` (Medium, Low) and item 4 of `../2027-01-02-1020/report.md`.
One builder (4 groups, one commit each), one fresh checker, all tests on GitHub after each group.

## Fixed
- Monitor and wording: A6, C6, A8, C8, two recordings described in words.
- Numbers, rhythm, texts: A9, A10, C5, C7, C9, B7, B8, D9, D11 (two cut texts).
- Photo review and camera: B3, B4, B5, D2, D5, D6, D7, and "different patients" with Retake or a late answer.
- Small ones: B6 (server 7.0), C10, version line, D10, D8 (Undo).
- Not done: A7 (owner decides).

## What the fresh checker found in the first v7.15 (all fixed, tests Y1–Y4, C6, A9)
1. Critical: QRS text "not less than 120 ms" was read as under 120: paced patient, wrong YES (`qrsSign`).
2. High: a bare "no" at the end of a monitor line cancelled the STEMI statement (`negAt`).
3. High, since 7.12: app closed during "Checking…", the printed-table answer was lost, plain NO (`lateSide`).
4. Medium: false stops from dates ("12/12 leads"), and more wordings missed (`serialNamed`).
5. Medium: "different patients" that arrived after Confirm was ignored (`afterConfirm`).
6. Low: no note when the table check got no answer. Low: Undo bar over the Age field on a small screen.
Also changed by the coordinator: "<120 ms" as the only width does not switch the pacing rule off.

## Re-check of the fixed copy by the same checker
All six points hold, with new inputs. 60 ordinary readings: 60 the same. No Critical or High known to be open. After it, the Undo gap after a late
"different patients" answer and the false stops from "Repeat ECG is recommended" and pain times were closed too.

## Left (small)
- Medium: some texts about two recordings are still read as one ECG ("Both ECGs show ST elevation", "post-ROSC ECG on page 2", dates with month
  names). The crew already says in the photo review whether the photos are one ECG; this is the second safety net.
- Low: "up to 110 ms" with pacing spikes is used as a measured 110 (same in v7.14).
- Owner: "STEMI: no" printed by a monitor = Consult (the safer side).

## Answers that changed against v7.14
YES → Consult: monitor "Probably / Possibly normal ECG" beside a photo YES; ICD or pacemaker with reads that name different rhythms (VT first).
Consult → NO: "Not consistent with STEMI", "STEMI: negative / none", "Acute MI not suspected" with nothing on the photo.
Consult → YES: rhythm "paced" with a MEASURED narrow QRS beside the text "<120 ms". 60 ordinary readings: 60 the same as v7.14.

## Not tested
The real AI service, a real camera, a real phone.

## Tests
CPST passed: 343 of 343 on GitHub (run 53280281464, commit 9cfa24a).
