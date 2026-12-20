// Service worker de "Dónde pescar".
// - La app y los datos se guardan al instalar: funciona sin conexión (zonas, fichas, cotos, tramos).
//   Las observaciones de otras comunidades se guardan cuando se consultan.
// - Archivos propios: primero la red (para tener siempre lo último) y, si no hay conexión, la copia guardada.
// - Teselas del mapa y fuentes: primero la copia guardada; se guardan las que vas viendo (con límite).
// - Tiempo, caudal, rutas y búsqueda: solo con conexión.
const VERSION = "pescacv-dev"; // la publicación la cambia por el commit
const SHELL = `${VERSION}-app`;
const TILES = "pescacv-tiles"; // las teselas guardadas se conservan entre versiones
const MAX_TILES = 2000;

const PRECACHE = [
  "./", "index.html", "style.css", "app.js", "species.js", "regions.js", "normas.js", "manifest.webmanifest",
  "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css",
  "vendor/leaflet/images/layers.png", "vendor/leaflet/images/layers-2x.png",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/icon.svg",
  "data/regiones.json", "data/ccaa.geojson", "data/obs/cv.json", "data/zonas_controladas.geojson", "data/reservas.geojson", "data/invasoras_anexo3.geojson",
  "data/tramos.json", "data/tramos_geo.geojson", "data/meta.json", "data/lugares.json",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION) && k !== TILES).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isTile = (u) => /tile\.openstreetmap\.org$|(^|\.)ign\.es$/.test(u.hostname);
const isFont = (u) => /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // red primero, copia guardada si falla
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))));
    return;
  }

  if (isTile(url) || isFont(url)) {
    // copia guardada primero; si no está, red y se guarda
    const name = isTile(url) ? TILES : SHELL;
    e.respondWith(caches.open(name).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === "opaque") { c.put(req, res.clone()); if (name === TILES) trim(TILES, MAX_TILES); }
      return res;
    }))));
  }
  // el resto (Open-Meteo, OSRM, Nominatim, GBIF) va directo a la red
});
