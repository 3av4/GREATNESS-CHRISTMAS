const CACHE = "greatness-v17";
const ASSETS = ["/brand/background.jpg", "/brand/star.webp", "/brand/wordmark.webp", "/brand/names.webp", "/icons/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  const save = (res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; };

  // Build output: filenames carry a content hash, so a cached hit can never be stale.
  if (u.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(save)));
    return;
  }

  // Artwork (logo, portraits, streak stages): show the cached copy instantly and refresh it in the
  // background, so replacing an image on the server reaches installed clients without bumping CACHE.
  if (/\.(webp|png|jpg|jpeg|gif|svg|avif|ico)$/.test(u.pathname) || u.pathname.startsWith("/brand/") || u.pathname.startsWith("/members/")) {
    e.respondWith(caches.match(e.request).then((hit) => {
      const fresh = fetch(e.request).then(save).catch(() => null);
      if (hit) { e.waitUntil(fresh); return hit; }
      return fresh.then((r) => r || Response.error());
    }));
    return;
  }

  // Everything else (pages, HTML): network first, cache only as an offline fallback.
  e.respondWith(
    fetch(e.request).then(save).catch(() =>
      caches.match(e.request).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("/") : Response.error()))),
  );
});
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || "العظمة", { body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: d.url || "/" }, dir: "auto" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) { c.navigate(url); return c.focus(); }
    return clients.openWindow(url);
  }));
});
