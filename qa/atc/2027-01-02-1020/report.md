# v7.14, Part 1 of the fixes (2 Jan 2027)

Made-up data only. Bugs and steps: `../2027-01-02-0530/report.md`. Helpers: one builder, one test helper, one fresh checker.

## Fixed (2 Critical, 9 High, and two smaller ones)
C1, C2 monitor wording · A1 value with words · A3, A4 two pages of one ECG · A5 same territory agrees · C3 extra leads only ·
C4 treatment lines · B1, B2 photo check · D1 double tap · H07 sinus rates · H38.a old infarct beside a bifascicular block.

## What the fresh checker found in the first v7.14, and what was done
1. High: wordings such as "ST elevation V2-V4, anterior injury" still gave a plain NO. Fixed (`steInjury`), test C1, C2.
2. High: YES stayed when the second read measured another photo and found nothing. Fixed (`bgThorough`), test X1.
3. Medium: "different patients" was forgotten after Cancel when the next check failed. Fixed (`refused`), test X3.
4. Medium: two recordings described in words. Times and "first / second ECG" fixed, test X2. **Left** (same in v7.11): "Image 2 is a
   later recording", "20 minutes after page 1", "pre-treatment and post-treatment ECGs", two dates, "serial ECGs"; and a false stop when
   a rhythm strip runs 14:20 to 14:21. Goes to Part 2.
5. Low: a second tap after 0.4 s, or 45 px away, still works as a tap. Kept on purpose (a stronger guard blocked normal quick taps).

Re-check of the fixed copy: 82 ok, 6 not (all item 4). 60 ordinary readings against v7.11: 59 the same; the one difference is
V7–V9 YES beside the monitor's "Normal ECG" = Consult (safer). No Critical or High known to be open.

## Left for Part 2
The 12 Medium and 13 Low of the find step, and item 4 above.

## Owner questions
Retake of one photo after "different patients" and then a failed check offers to go on without the check · a conflict answer that comes
after "Continue without the online check" is ignored · V7–V9 only with LBBB / paced / LVH gives YES (iii), as in v7.11 · aVR alone not readable = Consult.

## Not tested
The real AI service, a real camera, a real phone.

## Tests
CPST passed: 312 of 312 on GitHub (run 53258903741, commit 57e24a4). First run of v7.14 was 301 of 309.
