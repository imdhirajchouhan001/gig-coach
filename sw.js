// Gig Coach offline support. Page: network first and never from the browser's own 10 minute copy, so updates arrive at once. Sounds: cache first.
const CACHE = "gigcoach-v58";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(["./", "manifest.webmanifest", "icon-192.png"]).catch(() => {}))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.pathname.includes("/api/")) return;
  const same = u.origin === location.origin, lib = ["cdn.tailwindcss.com", "cdn.jsdelivr.net", "gleitz.github.io"].includes(u.hostname);
  if (!same && !lib) return;
  const put = res => { if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; };
  if (same && !/\/(snd|tabla|pitch)\/|\.png$/.test(u.pathname)) e.respondWith(fetch(r.mode === "navigate" || /\/$|\.(html|js)$/.test(u.pathname) ? new Request(u.href, { cache: "no-cache" }) : r).then(put).catch(() => caches.match(r).then(m => m || caches.match("./"))));
  else e.respondWith(caches.match(r).then(m => m || fetch(r).then(put)));
});
