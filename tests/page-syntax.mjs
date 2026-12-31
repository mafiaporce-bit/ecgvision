// Every <script> block of index.html must parse, and the app version must have an update-log entry.
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let bad = 0;
blocks.forEach((b, i) => { try { new vm.Script(b, { filename: "index.html script " + (i + 1) }); } catch (e) { bad++; console.log("FAIL script " + (i + 1) + ": " + e.message); } });
const ver = (html.match(/const APP_VERSION="([^"]+)"/) || [])[1];
if (!ver || !html.includes('{v:"' + ver + '"')) { bad++; console.log("FAIL version " + ver + " has no update-log entry"); }
console.log(bad ? bad + " problem(s)" : "ok: " + blocks.length + " script blocks parse, version " + ver + " has its update-log entry");
process.exit(bad ? 1 : 0);
