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

## 7.12 page removal

Run `node tests/pages712.test.mjs` against the current app. To compare decisions, rhythm alerts, triage, and handovers with the original draft, pass the path to a checkout of `c5ca935` as the first argument. Both pages run locally on synthetic inputs. No legacy controls are loaded by this suite.

The calculator and Learn ECG routes were removed. The earlier implementation of Learn ECG is available in Git history at `c5ca935:index.html`. The separate Learning review log and the rhythm reference remain in the app.

Some existing tests check both an ECG report and a manual score. They still check the report from the app under test. An explicit `openArchivedScores` call then mounts the retired component from `tests/fixtures/manual-scores.txt` on the local test page only. These runs print `[archive]`. The Node probes also use the archived score prefill and manual controls for those assertions. These are historical compatibility checks. They do not verify a calculator feature in the current app. Neither the app nor its service worker loads the fixture.
