// The cases an INDEPENDENT checker wrote (1 Jan 2027) to break the v7.11 fixes of the second ChatGPT report: every Part 2 finding
// (H26-H74, M09-M30, L02) repeated from the report, plus close variants (other leads, Double-check, age edited, app reopened,
// replies in the other order, other wordings) and checks that finished reads are always deleted from the server.
// Made-up data only: scripted AI answers and the synthetic picture. Nothing here reaches the real AI service.
//   node tests/recheck3.test.mjs [app dir|.] [H54,M15 | H5* | DEL]     an id also selects its variants (H54 -> H54, H54.a, ...)
//   PAR=3 ...   cases side by side (default 4)      PARTS=p1,p2 ...   only some files of tests/recheck3/
// One line per case: "ok" / "BUG" (fails the test) / "ERR" (fails) / "??" (information for the owner, does not fail).
import * as X from "./recheck3/lib.mjs";
for (const p of (process.env.PARTS || "p1,p2,p3,p4,p5,p6").split(",")) await import("./recheck3/" + p + ".mjs");
await X.go();
