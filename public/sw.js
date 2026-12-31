const CACHE_NAME = "kidarcade-v14";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

function putInCache(req, res) {
  if (res && res.status === 200) {
    const copy = res.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/")) return;
  if (url.origin !== self.location.origin) return;

  const isHtml = req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");
  if (isHtml) {
    // 页面导航采用网络优先，发版后立即生效，离线时回退本地缓存
    event.respondWith(
      fetch(req)
        .then((res) => putInCache(req, res))
        .catch(() => caches.match(req))
    );
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    // 带内容哈希的打包资源采用缓存优先
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => putInCache(req, res)))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => putInCache(req, res))
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
