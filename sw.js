// EMS Quick ECG Guide – offline support.
// The app shell (page, icon, manifest, fonts) is saved on the phone so the reference pages,
// handover builder and UMOC call button work without signal. ECG analysis always needs internet.
const CACHE = "eqg-shell-v3";
// The page is listed once ("/index.html"); "/" is answered from the same saved copy, so it is not downloaded twice.
const SHELL = ["/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/favicon-48.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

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
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => hit);
        return hit || net;
      })
    );
  }
});

const PAGE_WAIT_MS = 3000;
async function openPage(e, req) {
  const saved = await caches.match("/index.html");
  const fromNet = fetch(req).then(async (res) => {
    if (res && res.ok) { const copy = res.clone(); const c = await caches.open(CACHE); await c.put("/index.html", copy); }
    return res;
  });
  if (!saved) return fromNet; // first visit: nothing saved yet, the network is the only source
  let timer;
  const tooSlow = new Promise((done) => { timer = setTimeout(() => done(null), PAGE_WAIT_MS); });
  const good = await Promise.race([fromNet.then((res) => (res && res.ok ? res : null), () => null), tooSlow]);
  clearTimeout(timer);
  if (good) return good;
  e.waitUntil(fromNet.catch(() => {})); // let a slow download finish so the next opening is up to date
  return saved;
}
