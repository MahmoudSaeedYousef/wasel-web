// Service worker خفيف للتثبيت والفتح الأسرع بس — بلا push وبلا تخزين
// صفحات أو بيانات: الشبكة أولًا دايمًا، والأيقونات بس تتخزن.
const CACHE = "wasel-icons-v1";
const ICONS = ["/icon-192.png", "/icon-512.png", "/wasel-logo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ICONS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !ICONS.includes(url.pathname)) return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request)),
  );
});
