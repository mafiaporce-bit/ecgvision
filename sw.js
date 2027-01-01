// EMS Quick ECG Guide – offline support.
// The app shell (page, icon, manifest, fonts) is saved on the phone so the reference pages,
// handover builder and UMOC call button work without signal. ECG analysis always needs internet.
const CACHE = "eqg-shell-v4";
// The page is listed once ("/index.html"); "/" is answered from the same saved copy, so it is not downloaded twice.
const SHELL = ["/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-48.png"];
// 7.10: the page and the manifest are REQUIRED for the install. Everything else in SHELL (the icons) is a bonus.
const MUST = ["/index.html", "/manifest.webmanifest"];
// 7.10: the install waits at most this long for the icons, then it finishes without them.
const ICON_WAIT_MS = 8000;

self.addEventListener("install", (e) => {
  e.waitUntil(firstSave().then(() => self.skipWaiting()));
});

// 7.10: before, one missing icon (404) stopped the whole install and the app never worked offline.
// Now: the page and the manifest must both arrive, or the install fails and the browser tries again later.
// Each icon is saved if it arrives. A missing, broken or very slow icon does not stop the install.
async function firstSave() {
  const c = await caches.open(CACHE);
  const must = await Promise.all(MUST.map((p) => fetch(p)));
  must.forEach((res, i) => {
    const good = MUST[i] === "/index.html" ? isPage(res) : !!res && res.status === 200;
    if (!good) throw new Error("offline install: " + MUST[i] + " did not arrive");
  });
  if (!(await hasPageBody(must[MUST.indexOf("/index.html")]))) throw new Error("offline install: empty app page");
  await Promise.all(must.map((res, i) => c.put(MUST[i], res)));
  const icons = Promise.all(
    SHELL.filter((p) => !MUST.includes(p)).map((p) => fetch(p).then((res) => (res && res.status === 200 ? c.put(p, res) : null)).catch(() => {}))
  );
  let timer;
  await Promise.race([icons, new Promise((done) => { timer = setTimeout(done, ICON_WAIT_MS); })]);
  clearTimeout(timer);
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/")) return; // analysis and learning always go to the network

  // Page itself: try the network first so updates arrive, but never make the crew wait for a weak signal.
  // 7.6: if the network has not answered within PAGE_WAIT_MS, the saved copy opens at once and the new page
  // keeps downloading in the background for next time. Only a GOOD answer (HTTP 200) is saved or shown:
  // an error page (for example 503 while the site is being updated) never replaces the saved copy.
  if (req.mode === "navigate" || (url.origin === location.origin && url.pathname.endsWith(".html"))) {
    e.respondWith(openPage(e, req));
    return;
  }

  // Icons, manifest and fonts: use the saved copy, refresh it in the background.
  // 7.10: a saved copy that cannot be read counts as "nothing saved" (the network is asked),
  // and a copy that cannot be written is simply not saved (the answer is still used).
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.match(req).catch(() => undefined).then((hit) => {
        const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); } return res; }).catch(() => hit);
        return hit || net;
      })
    );
  }
});

const PAGE_WAIT_MS = 3000;

// 7.10: the app page lives at "/" and "/index.html" only. Any other address (for example
// "/manifest.webmanifest" opened in a tab) is not the app page and is never saved as the app page.
function isAppAddress(url) {
  return url.origin === location.origin && (url.pathname === "/" || url.pathname === "/index.html");
}
// 7.10: a real page = HTTP 200 and the content type says HTML. An empty 204 or a JSON file is not a page.
async function hasPageBody(res) {
  try {
    if (Number(res.headers.get("content-length")) > 0) return true;
    return (await res.clone().arrayBuffer()).byteLength > 0;
  } catch (_) { return false; }
}
function isPage(res) {
  if (!res || res.status !== 200) return false;
  let type = "", len = null;
  try { type = (res.headers && res.headers.get("content-type")) || ""; len = res.headers && res.headers.get("content-length"); } catch (_) {}
  if (len !== null && len !== undefined && String(len).trim() === "0") return false; // 7.11: "200, HTML, zero bytes" is not a page
  return /^\s*text\/html\s*(;|$)/i.test(type);
}
// 7.10: a saved copy that cannot be read counts as "nothing saved", so the network is still asked.
async function savedPage() {
  try { return (await caches.match("/index.html")) || null; } catch (_) { return null; }
}

// 7.10: every page request gets a number. pageSaved is the number of the request whose page is saved now.
let pageCount = 0, pageSaved = 0, pageWrites = Promise.resolve();
// 7.10: saving is best effort. It runs beside the answer, never before it, and a failure (storage full) is ignored.
// An older request never writes over the page a newer request already saved: the whole page must have
// arrived first, then the writes take turns, and a request with a lower number than the saved one is skipped.
function savePage(copy, my) {
  // 7.11: an EMPTY answer (200 and "text/html", but no content) is not saved as the offline app.
  return copy.clone().arrayBuffer().then((buf) => {
    if (!buf || !buf.byteLength) return;
    pageWrites = pageWrites.then(async () => {
      if (my < pageSaved) return;
      const c = await caches.open(CACHE);
      await c.put("/index.html", copy);
      pageSaved = my;
    }).catch(() => {});
    return pageWrites;
  }).catch(() => {});
}

async function openPage(e, req) {
  const my = ++pageCount;
  const app = isAppAddress(new URL(req.url));
  // 7.10: the network is asked first of all, before the saved copy is read, so a storage problem cannot stop it.
  const fromNet = fetch(req);
  // 7.10: only a real page (200 + HTML) for the app's own address may replace the saved page.
  const kept = fromNet.then((res) => (app && isPage(res) ? savePage(res.clone(), my) : null)).catch(() => {});
  e.waitUntil(kept); // let a slow download finish and be saved, so the next opening is up to date
  // What may be shown in place of the saved copy: the app address needs a real page, other addresses a good answer.
  const usable = fromNet.then(async (res) => ((app ? isPage(res) && await hasPageBody(res) : res && res.ok) ? res : null), () => null);
  const saved = await savedPage();
  if (!saved) return fromNet; // first visit: nothing saved yet, the network is the only source
  let timer;
  const tooSlow = new Promise((done) => { timer = setTimeout(() => done(null), PAGE_WAIT_MS); });
  const good = await Promise.race([usable, tooSlow]);
  clearTimeout(timer);
  return good || saved;
}
