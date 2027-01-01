// Learning store: ACP/physician-reviewed lessons, plus an anonymous usage and validation log.
// Lessons only guide how ECGs are measured; activation criteria stay in the app's protocol code.
// The log holds no photos and no patient details: only the app's decision and the reviewer's confirmed answer.
import { getStore } from "@netlify/blobs";

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const LEADS = new Set(["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]);
const MAX_LESSONS = 60, MAX_PENDING = 20, MAX_LOG = 2000, KEEP_SINGLE = 150; // KEEP_SINGLE: the newest readings stay one file each
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// 7.11: only the newest SENT_MAX approved lessons are sent to the AI with a read. The same number is in read.js
// (lessonsBlock). A test checks that the two files agree. The Learning page gets "sent" on every lesson.
const SENT_MAX = 25;
const DECS = ["met", "consult", "not_met"], REFS = ["stemi", "omi", "not_stemi"];
// 7.11: a reading where no lead could be read ("no_reading") or that must be taken again ("retake") is logged with
// decision "consult" as before, plus this "kind", so the page can count it apart from the real Consult answers.
const KINDS = ["no_reading", "retake"];
const kindOf = (e) => (e && KINDS.includes(e.kind) ? e.kind : "");
// what the app said for one reading, as the running totals count it: the kind if it has one, else the decision
const saidOf = (e) => kindOf(e) || (DECS.includes(e.decision) ? e.decision : "consult");

// 7.5: a lesson is sent to the AI with every later reading on every phone, so adding one is an admin job.
// A lesson saved with the team code alone waits as "pending" (shown on the Learning page, NOT sent to the AI)
// until someone with the admin code approves it.
const isAdmin = (req) => { const a = (process.env.ADMIN_CODE || "").trim(); return !!a && (req.headers.get("x-admin-code") || "").trim() === a; };

export default async (req) => {
  const code = (process.env.APP_ACCESS_CODE || "").trim();
  if (!code || (req.headers.get("x-access-code") || "").trim() !== code) return json({ error: "bad_code" }, 401);

  const store = getStore("ecg-learning");
  const doc = (await store.get("doc", { type: "json" })) || { lessons: [], stats: { correct: 0, corrected: 0 } };
  // 7.9: every logged reading is its own stored entry ("log/<time>-<id>"). Before, all readings lived in ONE list that was
  // read, changed and written back, so two phones saving at the same moment could lose one of them. Nothing shared is
  // rewritten when a phone logs. Older entries are packed into archive files ("logarc/…", written once), so reading the
  // log stays fast. The old single list is still read.
  const old = (await store.get("log", { type: "json" })) || { entries: [] };
  const keysOf = async (prefix) => (await store.list({ prefix })).blobs.map((x) => x.key).sort();
  const getJ = (k) => store.get(k, { type: "json" }).catch(() => null);
  // 7.11: gives back the list for the page (newest MAX_LOG), every entry that was read, and how many readings are
  // stored in all (counted before the cut, so the page can say "latest 2,000 of N readings").
  const idOfKey = (k) => k.slice(k.lastIndexOf("-") + 1).replace(/^log\//, "");
  const logAll = async () => {
    const [arcKeys, keys] = await Promise.all([keysOf("logarc/"), keysOf("log/")]);
    const [arcs, es] = await Promise.all([Promise.all(arcKeys.map(getJ)), Promise.all(keys.slice(-KEEP_SINGLE * 3).map(getJ))]);
    const byId = new Map(); // the newest copy of an entry wins (single entry over archive, later archive over earlier)
    old.entries.forEach((e) => byId.set(e.id, e)); arcs.forEach((a) => ((a && a.entries) || []).forEach((e) => byId.set(e.id, e))); es.filter(Boolean).forEach((e) => byId.set(e.id, e));
    const every = [...byId.values()].sort((x, y) => String(x.date).localeCompare(String(y.date)));
    const ids = new Set(byId.keys()); keys.forEach((k) => ids.add(idOfKey(k))); // single entries that were not read still count
    return { every, list: every.slice(-MAX_LOG), total: ids.size };
  };
  // 7.11: running totals of the confirmed answers, which do not roll off with the log. Each confirmed reading has ONE
  // small stored key, "tal/<id>~<confirmed answer>~<what the app said>", and the totals are counted from the key
  // names. Nothing shared is rewritten (the lessons file is not touched), so two phones saving at the same moment
  // cannot lose a count. When the confirmed answer or the decision changes, the key is replaced, so the count MOVES.
  const talSet = async (e, have) => {
    if (!e || !REFS.includes(e.ref) || !/^[\w-]+$/.test(String(e.id))) return;
    const pre = "tal/" + e.id + "~", want = pre + e.ref + "~" + saidOf(e);
    const mine = (have || (await keysOf(pre))).filter((k) => k.startsWith(pre));
    if (!mine.includes(want)) await store.set(want, "1"); // the new key first, so the reading is never missing
    await Promise.all(mine.filter((k) => k !== want).map((k) => store.delete(k)));
  };
  const tallyOf = (every, talKeys) => {
    const t = {}; REFS.forEach((r) => { t[r] = {}; DECS.concat(KINDS).forEach((d) => { t[r][d] = 0; }); });
    const by = new Map();
    talKeys.forEach((k) => { const [id, ref, d] = k.slice(4).split("~"); if (t[ref] && d in t[ref]) by.set(id, [ref, d]); });
    every.forEach((e) => { if (REFS.includes(e.ref)) by.set(String(e.id), [e.ref, saidOf(e)]); }); // an entry still in the log counts as it is now
    by.forEach(([ref, d]) => { t[ref][d]++; });
    return t;
  };
  // pack the oldest single entries into one archive file. Each archive is written once under its own name, so two
  // packers at the same moment can only write the same entries twice (read back once), never lose one.
  const logPack = async () => {
    const keys = await keysOf("log/"); if (keys.length < KEEP_SINGLE * 2) return;
    const move = keys.slice(0, keys.length - KEEP_SINGLE).slice(0, 400); const es = await Promise.all(move.map(getJ));
    const entries = es.filter(Boolean); if (!entries.length) return;
    await store.setJSON("logarc/" + Date.now().toString(36).padStart(9, "0") + "-" + newId(), { entries });
    await Promise.all(move.filter((k, i) => es[i]).map((k) => store.delete(k)));
    const arcKeys = await keysOf("logarc/"); // keep about MAX_LOG entries: drop the oldest archives
    const drop = arcKeys.slice(0, Math.max(0, arcKeys.length - Math.ceil(MAX_LOG / 200)));
    // 7.11: a confirmed answer in an archive that is dropped stays in the running totals
    for (const k of drop) { const a = await getJ(k); for (const e of (a && a.entries) || []) { if (REFS.includes(e.ref)) { try { await talSet(e); } catch {} } } }
    await Promise.all(drop.map((k) => store.delete(k)));
  };
  // find one entry (its own file first, then the archives, then the old list) and give back a function that saves it
  const logFind = async (id) => { id = clip(id, 40); if (!id || !/^[\w-]+$/.test(id)) return null;
    const own = (await keysOf("log/")).filter((k) => k.endsWith("-" + id) || k === "log/" + id);
    if (own.length) { const e = await getJ(own[0]); if (e) return { e, save: () => store.setJSON(own[0], e) }; }
    for (const k of (await keysOf("logarc/")).reverse()) { const a = await getJ(k); const e = a && (a.entries || []).find((x) => x.id === id); if (e) return { e, save: () => store.setJSON(k, a) }; }
    const o = old.entries.find((x) => x.id === id); return o ? { e: o, save: () => store.set("log", JSON.stringify(old)) } : null; };

  if (req.method === "GET") {
    const [{ every, list, total }, talKeys] = await Promise.all([logAll(), keysOf("tal/").catch(() => [])]);
    // 7.11: "sent" = this lesson goes to the AI with the next read. Chosen exactly as lessonsBlock in read.js does:
    // the newest SENT_MAX approved lessons. A pending lesson is never sent.
    const all = doc.lessons || [], sentNow = new Set(all.filter((l) => l && !l.pending).slice(-SENT_MAX));
    const lessons = all.map((l) => (l ? { ...l, sent: sentNow.has(l) } : l));
    // 7.11: a confirmed answer saved by an older version has no key for the running totals yet: it gets one now
    // (a few per request at most), so it is still counted after the reading has rolled off the log.
    const lack = every.filter((e) => REFS.includes(e.ref) && !talKeys.includes("tal/" + e.id + "~" + e.ref + "~" + saidOf(e))).slice(0, 40);
    await Promise.all(lack.map((e) => talSet(e, talKeys).catch(() => {})));
    return json({ ...doc, lessons, sentMax: SENT_MAX, log: list, logInfo: { shown: list.length, total, max: MAX_LOG }, tally: tallyOf(every, talKeys) });
  }

  if (req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }

    if (b.verdict === "log") {
      const e = b.entry || {};
      const entry = {
        id: newId(), date: new Date().toISOString(), rid: clip(e.rid, 8),
        decision: DECS.includes(e.decision) ? e.decision : "consult",
        ...(kindOf(e) ? { kind: kindOf(e) } : {}), // 7.11: "no_reading" or "retake"; anything else is ignored
        criterion: clip(e.criterion, 80), conf: Math.max(0, Math.min(100, Number(e.conf) || 0)),
        omi: Array.isArray(e.omi) ? e.omi.slice(0, 12).map((x) => clip(x, 40)) : [],
        double: !!e.double, secs: Math.max(0, Math.min(600, Number(e.secs) || 0)), missing: Math.max(0, Math.min(12, Number(e.missing) || 0)),
        // 6.7: which model read it, and how far its photo read was from the monitor's own confirmed STJ numbers
        // ([leads compared, average difference mm, largest difference mm]); "mon" = the monitor's statement disagreed.
        model: clip(e.model, 40), effort: clip(e.effort, 10), mon: clip(e.mon, 12),
        pv: Array.isArray(e.pv) && e.pv.length === 3 && e.pv.every((x) => Number.isFinite(Number(x))) ? [Math.max(0, Math.min(12, Math.round(Number(e.pv[0])))), Math.max(0, Math.min(20, Number(e.pv[1]))), Math.max(0, Math.min(20, Number(e.pv[2])))] : null,
        ref: "", review: "",
      };
      await store.setJSON("log/" + Date.now().toString(36).padStart(9, "0") + "-" + entry.id, entry);
      if (b.pack === true || Math.random() < 0.03) { try { await logPack(); } catch {} } // tidy up now and then, not on every save
      return json({ ok: true, id: entry.id });
    }

    // 7.9: the decision changed after the first log (second look, second read, corrected age or sex): the SAME entry is
    // updated, so the tally counts the final answer once. The first answer is kept in "first".
    if (b.verdict === "update") {
      const f = await logFind(b.id);
      if (!f) return json({ error: "not_found" }, 404);
      const e = b.entry || {};
      if (!DECS.includes(e.decision)) return json({ error: "bad_request" }, 400);
      // 7.11: the kind follows the final answer too. A "No reading" that a second read could measure loses its kind
      // (the first one is kept in "firstKind"), so a real answer is never counted as unreadable.
      if (!f.e.first) { f.e.first = f.e.decision; if (kindOf(f.e)) f.e.firstKind = f.e.kind; }
      if (kindOf(e)) f.e.kind = kindOf(e); else delete f.e.kind;
      f.e.decision = e.decision; f.e.criterion = clip(e.criterion, 80); f.e.conf = Math.max(0, Math.min(100, Number(e.conf) || 0));
      f.e.omi = Array.isArray(e.omi) ? e.omi.slice(0, 12).map((x) => clip(x, 40)) : f.e.omi; f.e.mon = clip(e.mon, 12); f.e.updated = new Date().toISOString();
      await f.save();
      // 7.11: this reading already has a confirmed answer: its place in the running totals moves with the decision
      if (REFS.includes(f.e.ref)) { try { await talSet(f.e); } catch {} }
      return json({ ok: true });
    }

    // 7.0: the quiet pixel measure compared with the monitor's confirmed STJ numbers for one logged read:
    // [leads compared, leads the pixel measure could read, average difference mm, largest difference mm].
    if (b.verdict === "pix") {
      const f = await logFind(b.id), e = f && f.e;
      if (!e) return json({ error: "not_found" }, 404);
      const p = Array.isArray(b.px) && b.px.length === 4 ? b.px.map(Number) : null;
      if (!p || !p.every((x) => Number.isFinite(x) && x >= 0 && x <= 20)) return json({ error: "bad_request" }, 400);
      e.px = [Math.round(p[0]), Math.round(p[1]), p[2], p[3]];
      await f.save();
      return json({ ok: true });
    }

    if (b.verdict === "reference") {
      const f = await logFind(b.id), e = f && f.e;
      if (!e) return json({ error: "not_found" }, 404);
      if (!REFS.includes(b.ref)) return json({ error: "bad_request" }, 400);
      e.ref = b.ref;
      await f.save();
      // 7.11: counted in the running totals (a changed confirmed answer moves the count, it is not counted twice)
      try { await talSet(e); } catch {}
      return json({ ok: true });
    }

    if (b.verdict === "approve") {
      if (!isAdmin(req)) return json({ error: "Only an admin can approve lessons." }, 403);
      const l = doc.lessons.find((x) => x.id === b.id);
      if (!l) return json({ error: "not_found" }, 404);
      delete l.pending;
      await store.set("doc", JSON.stringify(doc));
      return json({ ok: true });
    }

    if (b.verdict !== "correct" && b.verdict !== "corrected") return json({ error: "bad_request" }, 400);
    const l = b.lesson || {};
    if (b.verdict === "corrected" && (l.reviewed !== true || clip(l.text, 300).length < 5)) return json({ error: "Lesson must be reviewed and describe the error." }, 400);
    // 7.11: the accuracy counters count each READING once, by its last review. When this reading (logId) was already
    // reviewed, the count moves from the old verdict to the new one; the same verdict again changes nothing.
    // A review without a logId, or for a reading that is not in the log, is counted as before.
    doc.stats = doc.stats || { correct: 0, corrected: 0 };
    const f = b.logId ? await logFind(b.logId) : null;
    const was = f && (f.e.review === "correct" || f.e.review === "corrected") ? f.e.review : "";
    if (was !== b.verdict) {
      doc.stats[b.verdict] = (doc.stats[b.verdict] || 0) + 1;
      if (was) doc.stats[was] = Math.max(0, (doc.stats[was] || 0) - 1);
    }
    if (b.verdict === "corrected") {
      doc.lessons.push({
        id: newId(), date: new Date().toISOString(),
        text: clip(l.text, 300), final: clip(l.final, 200),
        leads: Array.isArray(l.leads) ? l.leads.filter((x) => LEADS.has(x)) : [],
        role: ["ACP", "Physician", "Paramedic"].includes(l.role) ? l.role : "ACP",
        app_reading: clip(b.reading, 240),
        ...(isAdmin(req) ? {} : { pending: true }),
      });
      // 7.6: waiting lessons have their own small limit, so a flood of them can never push an approved lesson out.
      const approved = doc.lessons.filter((x) => !x.pending).slice(-MAX_LESSONS), waiting = doc.lessons.filter((x) => x.pending).slice(-MAX_PENDING);
      doc.lessons = approved.concat(waiting).sort((x, y) => String(x.date).localeCompare(String(y.date)));
    }

    if (f) { f.e.review = b.verdict; await f.save(); }
    await store.set("doc", JSON.stringify(doc));
    return json({ ok: true, stats: doc.stats, pending: b.verdict === "corrected" && !isAdmin(req), counted: !was ? "new" : was === b.verdict ? "same" : "moved" });
  }

  if (req.method === "DELETE") {
    // 7.5: removing a lesson always needs the admin code (before, a site without ADMIN_CODE let any phone delete).
    if (!isAdmin(req)) return json({ error: "Only an admin can remove lessons." }, 403);
    const id = new URL(req.url).searchParams.get("id");
    doc.lessons = doc.lessons.filter((x) => x.id !== id);
    await store.set("doc", JSON.stringify(doc));
    return json({ ok: true });
  }

  return json({ error: "method_not_allowed" }, 405);
};

export const config = { path: "/api/lessons" };
