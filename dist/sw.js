
const cacheName = "zhuyin-garden-v25";
const appRoot = new URL("./", self.location.href);
const index = new URL("index.html", appRoot).href;
const assets = [
  "index.html", "style.css", "app.js", "learning.js", "practice.js", "practice-content.js", "challenge.js", "speech.js", "math.js", "storage.js", "fun.js", "holiday.js", "clock.js",
  "fox-recordings.js",
  ...Array.from({ length: 22 }, (_, i) => "assets/fox-voice/pack-" + String(i).padStart(2, "0") + ".js"),
  "app.webmanifest", "assets/fox.webp",
  "assets/icon-180.png", "assets/icon-192.png", "assets/icon-512.png",
  "assets/practice/kite.svg", "assets/practice/rabbit.svg", "assets/practice/milk.svg",
  "assets/practice/dinosaur.svg", "assets/practice/dog.svg", "assets/practice/tadpole.svg",
  "assets/practice/zebra.svg", "assets/practice/grapes.svg", "assets/practice/cat.svg", "assets/practice/elephant.svg",
  "assets/practice/hippo.svg", "assets/practice/chick.svg", "assets/practice/balloon.svg", "assets/practice/watermelon.svg",
  "assets/practice/spider.svg", "assets/practice/rice.svg", "assets/practice/lion.svg", "assets/practice/sunrise.svg",
  "assets/practice/mom.svg", "assets/practice/license.txt",
  ...Array.from({ length: 37 }, (_, i) => "assets/audio/" + (0x3105 + i).toString(16) + ".wav"),
];
self.addEventListener("install", event => {
  // 升級時略過瀏覽器 HTTP 快取，避免新快取裝到舊版的 app.js。
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(asset => new Request(asset, { cache: "reload" })))));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith("zhuyin-garden-") && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!url.href.startsWith(appRoot.href)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async error => {
      const fallback = await caches.open(cacheName).then(cache => cache.match(index));
      if (!fallback) throw error;
      return fallback;
    }));
    return;
  }
  if (!assets.includes(url.href.slice(appRoot.href.length))) return;
  event.respondWith((async () => {
    const cached = await caches.open(cacheName).then(cache => cache.match(request, { ignoreVary: true }));
    const range = request.headers.get("range");
    if (!cached) return fetch(request);
    if (!range) return cached;
    // Safari can request a byte range when a local audio clip is played.
    const match = /^bytes=(\d+)-(\d*)$/i.exec(range);
    if (!match) return fetch(request);
    const buffer = await cached.arrayBuffer();
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), buffer.byteLength - 1) : buffer.byteLength - 1;
    if (start >= buffer.byteLength || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + buffer.byteLength } });
    }
    return new Response(buffer.slice(start, end + 1), {
      status: 206,
      headers: {
        "Accept-Ranges": "bytes", "Content-Type": cached.headers.get("Content-Type") || "audio/wav",
        "Content-Range": "bytes " + start + "-" + end + "/" + buffer.byteLength,
        "Content-Length": String(end - start + 1),
      },
    });
  })());
});

