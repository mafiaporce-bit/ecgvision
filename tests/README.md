# Tests

Everything here uses made-up data: scripted AI answers, a synthetic picture (`fixtures/test-ecg.jpg`), no key, no internet.

```
cd tests && npm i && npx playwright install chromium     # once
node tests/server.test.mjs                               # server files
node tests/browser.test.mjs . "header line"              # the app page; the last word is an optional name filter
```

## Writing a new browser test or a helper script
```js
import { start, report, lead, LEADS } from "./harness.mjs";       // adjust the path
const h = await start();                                            // serves the repo, starts Chromium
const { page, ctx, log } = await h.open({ fast: report({ dx: "sinus rhythm", L: { II: 2, III: 3, aVF: 2.5 } }) });
await h.analyze(page, "60", "Male");                                // sets age/sex, adds the picture, taps Analyze
const r = await h.settle(page);                                     // { decision: "met" | "consult" | "not_met", criterion, warnings, J, text, ... }
await ctx.close(); await h.close();
```
Scenario keys for `open()`: `fast`, `thorough`, `look` (scripted AI answers), `leads`, `stjLoc`, `stjRead` (side checks),
`selftest`, `jobError: { kind, body }`, `noServer`, `oldServer`, `srv`, `storage` (localStorage), `viewport`, `context`.
`report({ L, dx, rc, rate, qrs_ms, bbb, lvh, fl, pm: { interp, stj }, omi })`: `L` = J-point per lead in mm (number) or `lead(j, t, pol, qrs, shape)`.
`log.errors` = script errors on the page; `log.posts` = what the app sent to the server.

## The "Review photos" step (7.12 and later)

With a monitor chosen in Settings, or with more than one photo, the app first asks two online photo checkers and shows the
photos. The crew ticks a box and taps "Confirm & analyze". Only then does the reading start.

- `h.analyze(page, age, sex)` and `pressAnalyze(page)` go through this step the way a medic does: wait for the check, tick, Confirm.
  Test files with their own `tap()` helper call `pressAnalyze`. With one photo and a fixed layout there is no review, as before.
- Scenario key `review` = what the online check answers. Default: both checkers answered, all photos are pages of ONE recording
  of one patient, and the paper is the one in the crew's settings. So a scenario written before 7.12 reads the same photos.
  - `review: reviewAnswer(2, { gain: 20 }, [{}, { quality: "glare" }])` a scripted answer (`reviewPhoto` = one photo),
  - `review: { status: 503 }` the check fails, `review: "abort"` no connection,
  - `review: async (body, nth, page) => { await wait; return ...; }` a slow check, or a different answer each time.
- Scenario key `medic` = what the crew answers when the app asks: `{ grouping: "one" | "several" | "unsure", latest: 0, paper:
  { layout, speed, gain } }`. The harness never picks an answer by itself. A question without an answer stops the test with
  the text that is on the screen. `medic: false` = only the tap, the test works the sheet itself. `medic: { confirm: false }`
  = wait for the check and stop before the tick. `log.reviews` = the photo check requests.
- Expected wording since 7.13: the line under a YES that two reads found is "2 reads agree on ST findings" (before: "confirmed
  by 2 reads"). Checks that must NOT see that line look for both wordings.

- Since 7.15 the photos are UPLOADED while the review is open (so the reading starts sooner). Before Confirm the only requests are
  the online photo check and that upload: a read, lead check or printed-table check before Confirm is a bug (`photo-flow`, `photo-wait`,
  `part2_715` D2). The check's answer is kept 10 minutes for the same photos, settings and patient (`part2_715` D5).

## 7.15, part 2 of the fixes (`part2_715.test.mjs`)
`node tests/part2_715.test.mjs [.] [ID,... | group]`: 27 cases with the IDs of `qa/atc/2027-01-02-0530/report.md` (REC = two recordings in
words, X4 = the conflict rules, FOOT = the version line). Each case has checks that fail on v7.14, and controls.

## 7.12 page removal

Run `node tests/pages712.test.mjs` against the current app. To compare decisions, rhythm alerts, triage, and handovers with the original draft, pass the path to a checkout of `c5ca935` as the first argument. Both pages run locally on synthetic inputs. No legacy controls are loaded by this suite.

The calculator and Learn ECG routes were removed. The earlier implementation of Learn ECG is available in Git history at `c5ca935:index.html`. The separate Learning review log and the rhythm reference remain in the app.

Some existing tests check both an ECG report and a manual score. They still check the report from the app under test. An explicit `openArchivedScores` call then mounts the retired component from `tests/fixtures/manual-scores.txt` on the local test page only. These runs print `[archive]`. The Node probes also use the archived score prefill and manual controls for those assertions. These are historical compatibility checks. They do not verify a calculator feature in the current app. Neither the app nor its service worker loads the fixture.
