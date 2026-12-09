// Offline support: keeps a copy of the pages and data this browser has seen,
// so recipes, the planner (/plan) and its data still open without a
// connection. Registered by BaseLayout (production builds only).
//
// - Pages and data (same-origin HTML/JSON…): network first, so a deploy
//   shows up at once; the copy is used when the network fails or is slow.
// - Built assets (/_astro/*): their names change with their content, so the
//   copy is used whenever there is one.
// - The API and the image CDN are not handled: logins and edits need the
//   network, and photos are left to the browser's own cache.
//
// Changing how this file caches? Bump VERSION: old caches are then deleted.

const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;

// Cached on install, with the assets they use, so the planner and the home
// page work offline even if they weren't opened since
const PRECACHE = ["/", "/plan/", "/planner-data.json"];

// A slow network falls back to the copy after this long
const NETWORK_TIMEOUT_MS = 4000;
// Old assets pile up across deploys: keep the most recent ones only
const MAX_ASSETS = 200;

/** A copy safe to answer a navigation with (not marked as redirected). */
async function storable(response) {
  if (!response.redirected) return response;
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

async function precache() {
  const pages = await caches.open(PAGES);
  const assets = new Set();
  for (const url of PRECACHE) {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) continue;
    if (response.headers.get("content-type")?.includes("text/html")) {
      const html = await response.clone().text();
      for (const [asset] of html.matchAll(/\/_astro\/[\w.-]+/g)) assets.add(asset);
    }
    await pages.put(url, await storable(response));
  }
  // The scripts import more chunks (./web.…js): follow them too
  const cache = await caches.open(ASSETS);
  for (const asset of assets) {
    const response = await fetch(asset);
    if (!response.ok) continue;
    if (asset.endsWith(".js")) {
      const code = await response.clone().text();
      for (const [, chunk] of code.matchAll(/["'`]\.\/([\w.-]+\.js)["'`]/g))
        assets.add(`/_astro/${chunk}`);
    }
    await cache.put(asset, response);
  }
}

self.addEventListener("install", (event) => {
  // A failed precache (offline, deploy in progress) must not block the worker
  event.waitUntil(precache().catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, ASSETS];
      for (const name of await caches.keys())
        if (!keep.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

/** The cached copy: "/plan" and "/plan/" are the same page. */
async function cached(request) {
  const cache = await caches.open(PAGES);
  const url = new URL(request.url);
  url.hash = "";
  const match = await cache.match(url.href, { ignoreSearch: true, ignoreVary: true });
  if (match || url.pathname.endsWith("/") || url.pathname.includes("."))
    return match;
  url.pathname += "/";
  return cache.match(url.href, { ignoreSearch: true, ignoreVary: true });
}

const offlinePage = () =>
  new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>Sin conexión · Burnbook</title>" +
      "<h1>Sin conexión</h1>" +
      "<p>Esta página no se ha abierto antes en este dispositivo y no hay " +
      'conexión para cargarla. <a href="/">Volver a las recetas</a></p>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

async function networkFirst(event) {
  const { request } = event;
  const network = fetch(request).then(async (response) => {
    if (response.ok && response.type === "basic") {
      // One copy per page, whatever its ?query (e.g. /login?next=…)
      const url = new URL(request.url);
      const key = url.origin + url.pathname;
      const copy = await storable(response.clone());
      event.waitUntil(caches.open(PAGES).then((c) => c.put(key, copy)));
    }
    return response;
  });
  // Answered from the copy: a failure later is no one's concern
  network.catch(() => undefined);
  const timeout = new Promise((resolve) =>
    setTimeout(resolve, NETWORK_TIMEOUT_MS),
  );
  try {
    // Slow network: answer with the copy if there is one, else keep waiting
    const fast = await Promise.race([network, timeout]);
    if (fast) return fast;
    return (await cached(request)) ?? (await network);
  } catch {
    const copy = await cached(request);
    if (copy) return copy;
    if (request.mode === "navigate") return offlinePage();
    throw new Error("Offline and not cached");
  }
}

async function cacheFirst(event) {
  const { request } = event;
  const cache = await caches.open(ASSETS);
  // ignoreVary: a "Vary: Origin" would make a script's copy never match
  const copy = await cache.match(request, { ignoreVary: true });
  if (copy) return copy;
  const response = await fetch(request);
  if (response.ok) {
    event.waitUntil(
      cache.put(request, response.clone()).then(() => trim(ASSETS, MAX_ASSETS)),
    );
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js") return;
  event.respondWith(
    url.pathname.startsWith("/_astro/")
      ? cacheFirst(event)
      : networkFirst(event),
  );
});
