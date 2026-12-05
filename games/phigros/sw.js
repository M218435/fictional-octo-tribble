/* Phigros 本地缓存层：首次照常走网络，之后同一个浏览器里几乎零请求。
   只管 /games/phigros/ 下的同源 GET；songs.json 是曲目清单，保持网络直连不缓存。
   改了这个文件或有新版本资源时，把 V 的版本号加一即可清掉旧缓存。 */
const V = "phigros-v1";
const CORE = [
  "./",
  "./index.html",
  "./app.js",
  "./game.js",
  "./songs.js",
  "./gunzip.js",
  "./assets/menu-bg.webp",
  "./assets/Phigros.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(V);
    await Promise.all(CORE.map((u) => cache.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k)));
    self.clients.claim();
  })());
});

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (err) => { clearTimeout(t); reject(err); });
  });
}

async function pageFirst(req) {
  const cache = await caches.open(V);
  try {
    const fresh = await withTimeout(fetch(req), 3500);
    if (fresh && fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch (e) {
    const hit = await cache.match(req);
    if (hit) return hit;
    const shell = await cache.match("./index.html");
    return shell || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(V);
  const hit = await cache.match(req);
  const net = fetch(req)
    .then((r) => {
      if (r && r.ok) cache.put(req, r.clone());
      return r;
    })
    .catch(() => null);
  if (hit) return hit;
  const r = await net;
  return r || new Response("", { status: 504, statusText: "offline" });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/games/phigros/")) return;
  if (url.pathname.endsWith("/songs.json") || url.pathname.endsWith("/sw.js")) return;
  if (req.mode === "navigate") { e.respondWith(pageFirst(req)); return; }
  e.respondWith(staleWhileRevalidate(req));
});