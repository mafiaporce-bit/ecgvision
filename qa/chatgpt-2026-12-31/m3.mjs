import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const t = fs.mkdtempSync(path.join(os.tmpdir(), "u-")); fs.cpSync("/home/claude/ecgvision/tests/stubs/blobs", t + "/node_modules/@netlify/blobs", { recursive: true }); fs.copyFileSync("/home/claude/ecgvision/netlify/functions/usage.mjs", t + "/usage.mjs");
process.env.APP_ACCESS_CODE = "team"; process.env.ADMIN_CODE = "adm"; const f = (await import(t + "/usage.mjs")).default;
const real = Date.now; let now = Date.UTC(2026, 11, 31, 8, 0, 0); Date.now = () => (now += 1500);
const p = (dev, ev) => f(new Request("http://x/api/usage", { method: "POST", headers: { "content-type": "application/json", "x-access-code": "team" }, body: JSON.stringify({ dev, ev, name: "T", d: {} }) })).then((r) => r.status);
console.log(await p("testdev1", "result")); for (let i = 0; i < 150; i++) await p("testdev2", i % 2 ? "open" : "photo");
const g = await (await f(new Request("http://x/api/usage?view=1", { headers: { "x-admin-code": "adm" } }))).json(); console.log("M03", JSON.stringify(g.today));
