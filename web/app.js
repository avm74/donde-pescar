{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/^(rio|riu|embalse de|embalse del|embassament de|pantano de|barranco de|barranc de) /, "").trim();
const ALIAS = { millars: "mijares", xuquer: "jucar", cabriol: "cabriel" };
const km = (a, b, c, d) => { const x = (d - b) * Math.PI / 180 * Math.cos((a + c) / 2 * Math.PI / 180), y = (c - a) * Math.PI / 180; return 6371 * Math.hypot(x, y); };
const fmtKm = (d) => (d < 10 ? d.toFixed(1) : Math.round(d)) + " km";
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("pescacv." + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("pescacv." + k, JSON.stringify(v)); } catch {} } };
const SINCE = 2005; // solo registros desde este año
const LEVEL = ["Poco activo", "Se puede", "Buena época"];

const state = {
  sp: store.get("sp", "barbo-mediterraneo"),
  where: store.get("where", { lat: 39.4699, lon: -0.3763, name: "València" }),
  month: new Date().getMonth(),
  sort: "dist", showAll: false,
  zone: null, dest: null, routeFrom: null, data: null,
};

// ---------- mapa ----------
const map = L.map("map", { preferCanvas: true }).setView([39.45, -0.6], 8);
window.__map = map; // para pruebas
const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
const ign = L.tileLayer("https://www.ign.es/wmts/mapa-raster?layer=MTN&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}", { maxZoom: 17, attribution: "© IGN" });
const pnoa = L.tileLayer("https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}", { maxZoom: 19, attribution: "PNOA © IGN" });
const lyrZpc = L.geoJSON(null, { style: { color: "#ff7a1a", weight: 3, fillColor: "#ff7a1a", fillOpacity: 0.35 } });
const lyrRes = L.geoJSON(null, { style: { color: "#d62839", weight: 3, fillColor: "#d62839", fillOpacity: 0.35 } });
const lyrInv = L.geoJSON(null);
const TR_STYLE = {
  ZPL: { color: "#17a34a", weight: 6, opacity: 0.9, fillColor: "#17a34a", fillOpacity: 0.3 },
  VP: { color: "#d62839", weight: 4, opacity: 0.85, dashArray: "6 6", fillColor: "#d62839", fillOpacity: 0.25 },
};
const lyrTramos = L.geoJSON(null, { style: (f) => TR_STYLE[f.properties.aprov], filter: (f) => !!TR_STYLE[f.properties.aprov] });
lyrTramos.addTo(map); lyrZpc.addTo(map); lyrRes.addTo(map);
// normativa de otras comunidades (data/normas/<id>.geojson): mismos colores que en la Comunitat
const N_STYLE = {
  coto: { color: "#ff7a1a", weight: 5, opacity: 0.9, fillColor: "#ff7a1a", fillOpacity: 0.3 },
  control: { color: "#ff7a1a", weight: 5, opacity: 0.9, dashArray: "2 8" },
  exp: { color: "#ff7a1a", weight: 5, opacity: 0.9, dashArray: "2 8" },
  cys: { color: "#17a34a", weight: 6, opacity: 0.9, fillColor: "#17a34a", fillOpacity: 0.12 },
  vedado: { color: "#d62839", weight: 4, opacity: 0.85, dashArray: "6 6" },
  vedadoArea: { color: "#d62839", weight: 1, opacity: 0.6, fillColor: "#d62839", fillOpacity: 0.08 }, // cuencas enteras vedadas
  truchera: { color: "#2f6fd6", weight: 2.5, opacity: 0.8, dashArray: "4 6", fill: false, interactive: false },
  // Castilla y León: todas sus aguas reguladas van trazadas, también las libres
  libre: { color: "#17a34a", weight: 4, opacity: 0.75 },
  are: { color: "#17a34a", weight: 6, opacity: 0.9 },
  arec: { color: "#ff7a1a", weight: 5, opacity: 0.9, dashArray: "2 8" },
  eds: { color: "#ff7a1a", weight: 5, opacity: 0.9, dashArray: "2 8" },
  priv: { color: "#8a8f98", weight: 5, opacity: 0.9, dashArray: "2 6" },
};
const N_LABEL = { coto: "Coto", control: "Pesca controlada", exp: "Pesca experimental", cys: "Libre sin muerte", vedado: "Vedado", truchera: "Zona truchera",
  libre: "Pesca libre", are: "Régimen especial", arec: "Régimen especial controlado", eds: "Escenario deportivo-social", priv: "Aguas privadas" };
const lyrZones = L.layerGroup().addTo(map);
const lyrMe = L.layerGroup().addTo(map);
const lyrRoute = L.layerGroup().addTo(map);
L.control.layers({ "Mapa": osm, "Topográfico IGN": ign, "Satélite": pnoa },
  { "Pesca libre y vedados": lyrTramos, "Cotos": lyrZpc, "Reservas (prohibido)": lyrRes, "Área permitida invasoras": lyrInv, "Zonas": lyrZones }).addTo(map);

// ---------- geometría ----------
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const inGeom = (pt, g) => polysOf(g).some((p) => inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h)));
function distGeom(lat, lon, g) {
  let best = Infinity;
  for (const p of polysOf(g)) for (const c of p[0]) best = Math.min(best, km(lat, lon, c[1], c[0]));
  return best;
}
function bboxOf(g) {
  const a = [180, 90, -180, -90];
  for (const p of polysOf(g)) for (const [x, y] of p[0]) { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); }
  return a;
}
const geomBox = (g) => { const a = [180, 90, -180, -90]; JSON.stringify(g.coordinates).match(/-?[\d.]+,-?[\d.]+/g).forEach((p) => { const [x, y] = p.split(",").map(Number); a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); }); return a; };
const linesOf = (g) => (g.type === "LineString" ? [g.coordinates] : g.coordinates);
const lineBox = (cs) => cs.reduce((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [180, 90, -180, -90]);
// distancia (km) de un punto a una polilínea [[lon,lat],…]
function distLine(lat, lon, cs) {
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
  let best = Infinity;
  for (let i = 1; i < cs.length; i++) {
    const ax = (cs[i - 1][0] - lon) * kx, ay = (cs[i - 1][1] - lat) * ky, bx = (cs[i][0] - lon) * kx, by = (cs[i][1] - lat) * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
// tramo de la orden (libre o vedado) en el que cae un punto, si lo hay
function tramoAt(lat, lon) {
  let best = null, bd = 0.35;
  for (const f of state.data.tgeo.features) {
    const b = f.bbox;
    if (lon < b[0] - 0.01 || lon > b[2] + 0.01 || lat < b[1] - 0.01 || lat > b[3] + 0.01) continue;
    const d = f.geometry.type === "LineString" ? distLine(lat, lon, f.geometry.coordinates) : (inGeom([lon, lat], f.geometry) ? 0 : distGeom(lat, lon, f.geometry));
    if (d < bd) { bd = d; best = f.properties; }
  }
  return best;
}
// ubicación aproximada: z.ap = 10 (cuadrícula de 10 km, colocada sobre el agua más cercana) o 1 (coordenadas
// redondeadas a 2 decimales, ±1 km). Los datos antiguos sin z.ap se reconocen por el redondeo.
const coarse = (z) => !!z.ap || [z.lat, z.lon].every((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6);
const aproxTxt = (z) => z.ap === 10 ? " · ubicación aproximada (cuadrícula de 10 km)" : coarse(z) ? " · ubicación aproximada" : "";
// tramo de la normativa de otra comunidad: el trazado más cercano (a menos de 350 m, o 2,5 km si la ubicación
// es aproximada) o el área en la que cae
function normAt(r, lat, lon, tol = 0.35, z = null) {
  const fc = state.data.norm[r];
  if (!fc) return null;
  let line = null, bd = tol, named = null, bn = tol * 1.5;
  // si hay varios tramos cerca, gana el que se llama como el agua de la zona (el embalse y no el arroyo que le llega)
  const key = z ? [...words(z.water || "")].filter((w) => w.length > 3 && !["embalse", "laguna", "arroyo", "garganta", "rivera"].includes(w)).at(-1) : null;
  const polys = [];
  for (const f of fc.features) {
    const b = f.bbox, g = f.geometry;
    const m = tol / 50;
    if (lon < b[0] - m || lon > b[2] + m || lat < b[1] - m || lat > b[3] + m) continue;
    if (g.type.endsWith("LineString")) {
      for (const cs of linesOf(g)) {
        // perímetro cerrado (embalse, laguna): si el punto cae dentro, está en ese tramo
        const closed = cs.length > 3 && km(cs[0][1], cs[0][0], cs.at(-1)[1], cs.at(-1)[0]) < 0.03;
        const d = closed && inRing([lon, lat], cs) ? 0 : distLine(lat, lon, cs);
        if (d < bd) { bd = d; line = f.properties; }
        if (key && d < bn && words(`${f.properties.n} ${f.properties.rio || ""}`).has(key)) { bn = d; named = f.properties; }
      }
    } else if (inGeom([lon, lat], g)) polys.push(f.properties);
  }
  const tru = polys.some((p) => p.t === "truchera");
  const pick = (t) => polys.find((p) => p.t === t);
  line = named || line;
  return { ...(line || pick("vedado") || pick("cys") || pick("truchera") || { t: "libre", none: true }), tru };
}
// Normativa sin trazado (Extremadura, Castilla-La Mancha): la orden da el río y los municipios de cada tramo.
// Una zona cae en un tramo si su agua se llama igual y está a menos de 10 km de alguno de esos municipios.
const TXT_KM = 10;
function textNorm(r, z) {
  const fc = state.data.norm[r];
  if (!fc?.tramos) return null;
  const w = words(z.water || z.locality);
  const tol = coarse(z) ? 2.5 : 1;
  // charcas de pesca tradicional (puntos con coordenadas oficiales)
  for (const f of fc.features) if (f.geometry.type === "Point" && km(z.lat, z.lon, f.geometry.coordinates[1], f.geometry.coordinates[0]) < tol) return { ...f.properties };
  const cand = fc.tramos.filter((t) => t.keys.some((k) => w.has(k)) && t.pts.some(([la, lo]) => km(z.lat, z.lon, la, lo) < TXT_KM));
  const pick = (f) => cand.find(f);
  const t = pick((t) => t.t === "vedado" && !t.parcial && !t.meses) || pick((t) => t.t === "cys") || pick((t) => t.t === "vedado");
  const cotos = (fc.cotos || []).filter((c) => c.keys.some((k) => w.has(k)) && (c.lat ? km(z.lat, z.lon, c.lat, c.lon) < TXT_KM : z.waterKind === "embalse" && (!c.prov || c.prov === z.comarca)));
  if (t) return { t: t.t, n: t.rio, d: `${t.d}${t.munis?.length ? ` (${t.munis.join(", ")})` : ""}`, nota: t.nota, aprox: true, parcial: !!t.parcial, meses: t.meses, cotos };
  if (cotos.length) return { t: "coto", n: cotos[0].n, d: cotos[0].d, aprox: true, cotos };
  return { t: "libre", aprox: true, cotos };
}
// ¿se puede pescar en ese tramo en el mes m? Solo lo sabemos en la zona truchera de Madrid:
// en general del 2.º domingo de marzo al 3.er domingo de julio; los embalses sin muerte, hasta el 12 de octubre.
// null: depende del tramo (cotos, con sus propias fechas)
function openIn(n, m) {
  if (n?.mm) return n.mm.some(([a, b]) => m >= a && m <= b);
  if (n?.per) return true; // con periodo oficial, pero todo el año
  if (n?.meses) return m >= n.meses[0] && m <= n.meses[1];
  if (!n?.tru || n.t === "vedado" || n.t === "truchera") return true;
  if (n.t === "coto") return null;
  return n.t === "cys" && /12 de octubre/.test(n.d) ? m >= 2 && m <= 9 : m >= 2 && m <= 6;
}
const hit = (fc, lat, lon) => fc.features.filter((f) => lon >= f.bbox[0] - 0.002 && lon <= f.bbox[2] + 0.002 && lat >= f.bbox[1] - 0.002 && lat <= f.bbox[3] + 0.002 && inGeom([lon, lat], f.geometry));

// ---------- carga ----------
async function load() {
  const files = ["regiones.json", "ccaa.geojson", "zonas_controladas.geojson", "reservas.geojson", "invasoras_anexo3.geojson", "tramos.json", "meta.json", "tramos_geo.geojson"];
  const [idx, ccaa, zpc, res, inv, tramos, meta, tgeo] = await Promise.all(files.map((f) => fetch("data/" + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); })));
  for (const fc of [zpc, res, inv, ccaa]) for (const f of fc.features) f.bbox = bboxOf(f.geometry);
  const obs = {};
  for (const sp of SPECIES) obs[sp.id] = { gbifKey: idx.species[sp.id], zones: [] };
  tgeo.features = tgeo.features.filter((f) => TR_STYLE[f.properties.aprov]);
  for (const f of tgeo.features) f.bbox = f.geometry.type === "LineString" ? lineBox(f.geometry.coordinates) : bboxOf(f.geometry);
  state.data = { idx, ccaa, obs, loaded: new Set(), loading: new Map(), zpc, res, inv, tramos, tgeo, norm: {} };
  lyrZpc.addData(zpc); lyrRes.addData(res); lyrInv.addData(inv); lyrTramos.addData(tgeo);
  lyrTramos.eachLayer((l) => {
    const p = l.feature.properties;
    l.bindTooltip(`<b>${p.aprov === "ZPL" ? "Pesca libre" : "Vedado"}</b> · ${esc(p.masa)} (${esc(p.cod)})<br>${esc(p.inicio)} → ${esc(p.fin)}<br><span class="tt">${p.precision === "alta" ? "Trazado según la orden" : "Trazado aproximado"}: manda la descripción oficial</span>`, { sticky: true });
  });
  lyrZpc.eachLayer((l) => l.bindTooltip("Coto " + esc(l.feature.properties.denominacion)));
  lyrRes.eachLayer((l) => l.bindTooltip("Reserva " + esc(l.feature.properties.denom_zona_reserva) + ": prohibido pescar"));
  $("gen").textContent = "Datos del " + meta.generado + ".";
}

// ---------- comunidades autónomas ----------
// comunidad en la que está un punto (límites NUTS 2 de Eurostat)
function regionAt(lat, lon) {
  const f = hit(state.data.ccaa, lat, lon)[0];
  if (f) return f.properties.r;
  let best = null, bd = 25; // en la costa los límites simplificados se quedan cortos: la más cercana, si está a menos de 25 km
  for (const g of state.data.ccaa.features) {
    const b = g.bbox;
    if (lon < b[0] - 0.4 || lon > b[2] + 0.4 || lat < b[1] - 0.3 || lat > b[3] + 0.3) continue;
    const d = distGeom(lat, lon, g.geometry);
    if (d < bd) { bd = d; best = g.properties.r; }
  }
  return best;
}
// comunidades con datos que caen a menos de `rkm` km de un punto, o dentro de unos límites del mapa
function regionsNear(lat, lon, rkm = 120) {
  const dy = rkm / 111, dx = rkm / (111 * Math.cos(lat * Math.PI / 180));
  return Object.entries(state.data.idx.regions).filter(([, v]) => !(v.bbox[0] > lon + dx || v.bbox[2] < lon - dx || v.bbox[1] > lat + dy || v.bbox[3] < lat - dy)).map(([r]) => r);
}
function regionsInView() {
  if (map.getZoom() < 7) return [];
  const b = map.getBounds();
  return Object.entries(state.data.idx.regions).filter(([, v]) => !(v.bbox[0] > b.getEast() || v.bbox[2] < b.getWest() || v.bbox[1] > b.getNorth() || v.bbox[3] < b.getSouth())).map(([r]) => r);
}
// capa de normativa de una comunidad: cotos y permisos a la capa de cotos; el resto, a la de libres y vedados.
// Si no llega (sin conexión), las zonas salen sin etiqueta de tramo.
async function loadNorm(r) {
  const fc = await fetch(`data/normas/${r}.geojson`).then((x) => { if (!x.ok) throw new Error("normas " + r); return x.json(); });
  for (const f of fc.features) f.bbox = geomBox(f.geometry);
  state.data.norm[r] = fc;
  // las áreas grandes debajo, los tramos encima
  const order = ["truchera", "libre", "vedado", "cys", "are", "control", "exp", "arec", "eds", "priv", "coto"];
  const feats = [...fc.features].sort((a, b) => (a.geometry.type.endsWith("Polygon") ? 0 : 1) - (b.geometry.type.endsWith("Polygon") ? 0 : 1) || order.indexOf(a.properties.t) - order.indexOf(b.properties.t));
  L.geoJSON({ type: "FeatureCollection", features: feats }, {
    style: (f) => N_STYLE[f.properties.t === "vedado" && f.geometry.type.endsWith("Polygon") ? "vedadoArea" : f.properties.t],
    // puntos (charcas de pesca tradicional de Extremadura): círculo con el color del tramo
    pointToLayer: (f, ll) => L.circleMarker(ll, { ...N_STYLE[f.properties.t], radius: 7, fillOpacity: 0.5 }),
  }).eachLayer((l) => {
    const p = l.feature.properties;
    if (p.t !== "truchera") l.bindTooltip(`<b>${N_LABEL[p.t]}</b> · ${esc(p.n)}<br><span class="tt">${esc(regName(r))}: trazado oficial</span>`, { sticky: true });
    (["coto", "control", "exp", "arec", "eds", "priv"].includes(p.t) ? lyrZpc : lyrTramos).addLayer(l);
  });
  legendNorm();
}
// carga las observaciones de esas comunidades (una vez); devuelve true si ha llegado algo nuevo
async function ensureRegions(list) {
  const d = state.data;
  const todo = list.filter((r) => !d.loaded.has(r));
  if (!todo.length) return false;
  await Promise.all(todo.map((r) => {
    if (!d.loading.has(r)) d.loading.set(r, fetch(`data/obs/${r}.json`).then((x) => { if (!x.ok) throw new Error(r); return x.json(); }).then((data) => {
      for (const [sp, zs] of Object.entries(data)) if (d.obs[sp]) d.obs[sp].zones.push(...zs);
    }).then(() => NORMAS[r]?.capa && loadNorm(r).catch(() => {})).then(() => d.loaded.add(r)).finally(() => d.loading.delete(r)));
    return d.loading.get(r);
  }));
  return true;
}
const regOf = (r) => REGIONES[r] || null;
const regName = (r) => regOf(r)?.nombre || "esta zona";
// normativa con detalle en la app: la Comunitat Valenciana (species.js) y las de normas.js
function ruleOf(sp, r, z) {
  if (!regOf(r)?.detalle) return null;
  if (r === "cv") return sp.cv || null;
  const n = NORMAS[r];
  if (!n) return null;
  let ru = n.especies[sp.id] || n.otras;
  if (z && ru.prov?.[z.comarca]) ru = { ...ru, ...ru.prov[z.comarca] };
  if (z && ru.excepto && inArea(z, ru.excepto.area)) ru = { ...ru, ...ru.excepto };
  return ru;
}
// palabras del nombre del agua de una zona
const words = (s) => new Set(norm(s).split(/[^a-zñ]+/).filter(Boolean));
// ¿está la zona en esas aguas? a: {aguas: [nombres], emb: solo embalses, todo: todas}. Se busca la última palabra de cada nombre.
function inArea(z, a) {
  if (!a) return false;
  if (a.todo) return true;
  if (a.emb && z.waterKind !== "embalse") return false;
  if (!a.aguas) return !!a.emb;
  const w = words(z.water || z.locality);
  return a.aguas.some((n) => w.has(norm(n).split(/[^a-zñ]+/).filter(Boolean).at(-1)));
}
// exóticas con aguas permitidas: true (dentro), false (fuera), null (la regla no las limita)
function exoticaOk(z, ru) {
  if (ru?.regla !== "exotica" || !ru.area) return null;
  const a = ru.area[z.comarca] || ru.area["*"];
  return a ? inArea(z, a) : false;
}
// Castilla y León: ¿está la zona en las aguas delimitadas para esta exótica (fc.exo)? Devuelve el nombre del agua o null
function exoGeo(z, id) {
  const fc = state.data.norm[z.r];
  if (!fc?.exo) return null;
  const tol = coarse(z) ? 2.5 : 0.5;
  for (const f of fc.exo) {
    if (f.properties.sp !== id) continue;
    f.bbox ||= geomBox(f.geometry);
    const b = f.bbox, m = tol / 50;
    if (z.lon < b[0] - m || z.lon > b[2] + m || z.lat < b[1] - m || z.lat > b[3] + m) continue;
    // con el mismo nombre que el agua de la zona, se admite algo más de distancia (ubicaciones aproximadas)
    const t = words(z.water || "").has([...words(f.properties.n)].at(-1)) ? tol * 1.5 : tol;
    if (linesOf(f.geometry).some((cs) => distLine(z.lat, z.lon, cs) < t)) return f.properties.n;
  }
  return null;
}
function areaTxt(z, ru) {
  const a = ru.area[z.comarca] || ru.area["*"];
  return !a ? "ninguna en esta provincia" : a.todo ? "todas las aguas" : a.aguas ? a.aguas.join(", ") : "los embalses";
}
const reglasOf = (r) => (r === "cv" ? REGLAS_CV : NORMAS[r]?.reglas || []);
const notaCeboOf = (r) => (r === "cv" ? NOTA_CEBO_CV : NORMAS[r]?.notaCebo || NOTA_CEBO);
const normLinks = (r) => (regOf(r)?.normativa || []).map((n) => `<a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}</a>`).join(" · ");

// ---------- estado legal ----------
const spOf = (id = state.sp) => SPECIES.find((s) => s.id === id) || SPECIES[0];

function zoneRules(z, sp) {
  const d = state.data, out = { zpc: [], zpcNear: [], res: [], inv: null, invNear: null, tramos: [], tramo: null, norm: null, rule: ruleOf(sp, z.r) };
  if (z.r !== "cv") { // otras comunidades: su capa de normativa, si la hay
    out.rule = ruleOf(sp, z.r, z);
    out.norm = state.data.norm[z.r]?.tramos ? textNorm(z.r, z) : normAt(z.r, z.lat, z.lon, coarse(z) ? 2.5 : 0.35, z);
    out.exo = exoticaOk(z, out.rule);
    if (out.norm?.none && z.r === "cyl") out.norm = { ...out.norm, quiet: true }; // fuera de los tramos trazados: sin etiqueta
    if (out.rule?.geo) out.geo = exoGeo(z, sp.id);
    return out;
  }
  out.zpc = hit(d.zpc, z.lat, z.lon).map((f) => f.properties);
  out.zpcNear = d.zpc.features.filter((f) => !out.zpc.includes(f.properties) && distGeom(z.lat, z.lon, f.geometry) < 1.5).map((f) => f.properties);
  out.res = hit(d.res, z.lat, z.lon).map((f) => f.properties);
  out.tramo = out.zpc.length || out.res.length ? null : tramoAt(z.lat, z.lon);
  if (out.rule?.regla === "invasora") {
    const nm = INVASORA_NOMBRE[sp.id];
    const cell = hit(d.inv, z.lat, z.lon)[0];
    out.inv = !!(cell && cell.properties.especies.includes(nm));
    if (!out.inv) {
      let best = Infinity;
      for (const f of d.inv.features) if (f.properties.especies.includes(nm) && Math.abs(f.bbox[1] - z.lat) < 0.05 && Math.abs(f.bbox[0] - z.lon) < 0.06) best = Math.min(best, distGeom(z.lat, z.lon, f.geometry));
      out.invNear = best < 1.5 ? best : null;
    }
  }
  if (z.waterKey) {
    const k = ALIAS[z.waterKey] || z.waterKey;
    out.tramos = d.tramos.filter((t) => (ALIAS[t.masaKey] || t.masaKey) === k || (k.length >= 4 && (norm(t.nombre + " " + t.inicio + " " + t.fin).includes(k) || norm(t.masa).includes(k))));
  }
  return out;
}

const N_BADGE = { libre: ["free", "Pesca libre"], cys: ["free", "Libre sin muerte"], vedado: ["bad", "Vedado"], coto: ["zpc", "Coto: pide permiso"],
  control: ["zpc", "Pesca controlada"], exp: ["zpc", "Pesca experimental"], truchera: ["warn", "Zona truchera"],
  are: ["free", "Régimen especial"], arec: ["zpc", "Régimen especial"], eds: ["zpc", "Escenario deportivo"], priv: ["zpc", "Aguas privadas"] };
// Etiquetas de una zona en la lista: el tipo de agua (libre o vedado) y la situación de la especie
// tramos sin trazado oficial: la etiqueta dice que es aproximado
const badgeOf = (n) => !n.aprox ? N_BADGE[n.t] : n.t === "vedado" ? (n.parcial ? ["warn", "Vedado en parte"] : n.meses ? ["warn", "Vedado temporal"] : ["bad", "Posible vedado"])
  : n.t === "cys" ? ["free", "Tramo sin muerte"] : n.t === "coto" ? ["zpc", "Coto cerca"] : ["free", "Sin vedado conocido"];
function listBadges(r) {
  if (r.res.length) return `<span class="zb"><span class="b bad">Prohibido: reserva</span></span>`;
  const b = [];
  if (r.norm && !r.norm.quiet) {
    const [cls, t] = badgeOf(r.norm);
    b.push(`<span class="b ${cls}">${t}</span>`);
    if (openIn(r.norm, state.month) === false) b.push(`<span class="b warn">Cerrado en ${MESES_L[state.month]}</span>`);
  }
  if (r.rule?.regla === "prohibida" && r.norm?.t !== "vedado") b.push(`<span class="b bad">No pescable aquí</span>`);
  if (r.exo === false) b.push(`<span class="b bad">Fuera de sus aguas</span>`);
  if (r.tramo?.aprov === "ZPL") b.push(`<span class="b free">Pesca libre</span>`);
  if (r.tramo?.aprov === "VP") b.push(`<span class="b bad">Vedado</span>`);
  if (r.inv === false && r.invNear == null) b.push(`<span class="b bad">Fuera del área permitida</span>`);
  else if (r.inv === false) b.push(`<span class="b warn">Revisa el límite</span>`);
  else if (r.inv === true) b.push(`<span class="b ok">Área permitida</span>`);
  if (r.zpc.length) b.push(`<span class="b zpc">Coto: pide permiso</span>`);
  else if (r.zpcNear.length && !r.tramo) b.push(`<span class="b zpc soft">Coto cerca</span>`);
  return b.length ? `<span class="zb">${b.join("")}</span>` : "";
}

// Castilla y León: lo que dice la capa oficial de cada tramo
function tramoCyl(n, nr) {
  if (!n.per) return "";
  const tx = (i) => (i == null ? "" : nr?.txt?.[i] || state.data.norm.cyl?.otras?.[i] || "");
  const row = (k, v) => (v ? `<li><b>${k}:</b> ${esc(v)}</li>` : "");
  return `<ul class="plain small">${row("Se pesca", n.per)}${row("Modalidad", n.mod)}${row("Días sin muerte", n.dsm)}${row("Días con muerte", n.dcm)}
    ${row("Trucha común", n.trc || "sin muerte")}${row("Cañas", n.canas ? `${n.canas} por pescador` : "")}${row("Agua", n.tru ? "truchera" : "no truchera")}
    ${row("Cebos sin muerte", tx(n.csm))}${row("Cebos días con muerte", tx(n.cpe))}${row("Prohibidos", tx(n.cpr))}${row("Además", tx(n.o))}${n.flota ? row("Pato o barca", "permitido") : ""}</ul>`;
}

// ---------- vistas ----------
const zoneName = (z) => z.water || z.locality || (z.mun ? "Zona de " + z.mun : z.cerca ? "Cerca de " + z.cerca : "Zona en " + (z.comarca || "la comarca"));

function zonesNow() {
  const out = [];
  for (const z of state.data.obs[state.sp]?.zones || []) {
    const pts = z.pts.filter((p) => p[2] >= SINCE);
    if (pts.length) out.push({ ...z, nNow: pts.length, dist: km(state.where.lat, state.where.lon, z.lat, z.lon) });
  }
  return out;
}

function drawZones() {
  lyrZones.clearLayers();
  const yr = new Date().getFullYear();
  for (const z of zonesNow()) {
    L.circleMarker([z.lat, z.lon], {
      radius: Math.min(14, 4 + Math.sqrt(z.nNow) * 1.8), color: "#fff", weight: 1.5,
      fillColor: z.last >= yr - 8 ? "#0aa2c0" : "#8a9aa5", fillOpacity: 0.9, bubblingMouseEvents: false,
    }).bindTooltip(esc(zoneName(z))).on("click", () => openZone(z)).addTo(lyrZones);
  }
  const sp = spOf();
  const invCv = sp.cv?.regla === "invasora";
  $("leg-inv").hidden = !invCv;
  if (invCv) {
    const nm = INVASORA_NOMBRE[sp.id];
    lyrInv.setStyle((f) => f.properties.especies.includes(nm) ? { color: "#7a5cff", weight: 0.6, fillColor: "#7a5cff", fillOpacity: 0.3 } : { opacity: 0, fillOpacity: 0 });
    lyrInv.addTo(map);
  } else map.removeLayer(lyrInv);
}

function drawMe() {
  lyrMe.clearLayers();
  L.circleMarker([state.where.lat, state.where.lon], { radius: 8, color: "#fff", weight: 3, fillColor: "#e63b2e", fillOpacity: 1, bubblingMouseEvents: false })
    .bindTooltip(esc(state.where.name)).addTo(lyrMe);
}

function homeView() {
  state.zone = null; state.dest = null;
  lyrRoute.clearLayers();
  const sp = spOf(), m = state.month, lvl = sp.meses[m];
  const R = state.region, reg = regOf(R), rule = ruleOf(sp, R), counts = state.data.idx.regions[R]?.n;
  // especies de la época con registros en la comunidad (si la conocemos); con 1-2 zonas puede ser un registro suelto o erróneo
  const season = SPECIES.filter((s) => s.meses[m] > 0 && (!counts || (counts[s.id] || 0) >= 3) && !["restringida", "prohibida"].includes(ruleOf(s, R)?.regla)).sort((a, b) => b.meses[m] - a.meses[m]);
  const star = sp.cebos.some((c) => c.includes("*"));
  const before = [
    `Necesitas la licencia de pesca de ${reg ? reg.nombre : "la comunidad"}${reg?.interauto ? " o la interautonómica (25 € al año, válida en 10 comunidades)" : ""}.`,
    "Consulta en su normativa la temporada, las tallas y cupos, los cebos permitidos y los tramos vedados o sin muerte.",
    "Horario habitual: de 1 h antes de que salga el sol a 1 h después de que se ponga (compruébalo en su normativa).",
  ];
  const zs = zonesNow().sort(state.sort === "dist" ? (a, b) => a.dist - b.dist : (a, b) => b.nNow - a.nNow);
  const shown = zs.slice(0, state.showAll ? 40 : 12);
  $("view").innerHTML = `
    <section class="season">
      <h2>Qué se pesca en ${MESES_L[m]}${reg ? ` <span class="hint">en ${esc(reg.nombre)}</span>` : ""}</h2>
      <div class="pills">${season.map((s) => `<button type="button" class="pill l${s.meses[m]}${s.id === sp.id ? " on" : ""}" data-sp="${s.id}">${esc(s.nombre)}</button>`).join("")}</div>
      <p class="pkey"><i class="l2"></i>buena época <i class="l1"></i>se puede</p>
    </section>
    <section class="card">
      <div class="crow"><h2>${esc(sp.nombre)}</h2>${rule ? `<span class="reg r-${rule.regla}">${esc(rule.regimen)}</span>` : ""}</div>
      <p class="lvl"><b class="t${lvl}">${LEVEL[lvl]}</b> en ${MESES_L[m]}</p>
      <div class="cal" aria-label="Actividad por meses">${MESES.map((x, i) => `<span class="a${sp.meses[i]}${i === m ? " cur" : ""}" title="${MESES_L[i]}: ${LEVEL[sp.meses[i]].toLowerCase()}${sp.freza.includes(i + 1) ? " (freza)" : ""}">${x}</span>`).join("")}</div>
      <p>${esc(sp.corto)}</p>
      <ul class="chips">${sp.cebos.map((c, i) => `<li><button type="button" class="cebo" data-i="${i}" aria-expanded="false">${esc(c)}</button></li>`).join("")}</ul>
      <p id="gl" class="gl" hidden></p>
      ${reg && !reg.detalle ? `<p class="normline">Normas de ${esc(reg.nombre)}: ${normLinks(R) || "consulta a su consejería de medio ambiente"}</p>` : ""}
      <details class="more"><summary>Más info</summary>
        <ul>${[...sp.mas, ...(rule?.notas || []), ...(star ? [reg?.detalle ? notaCeboOf(R) : NOTA_CEBO] : [])].map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        ${reg?.detalle ? `<h4>Normas que se aplican siempre en ${esc(reg.nombre)}</h4>
        <ul>${reglasOf(R).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        <p class="small">Fuente: ${normLinks(R)}</p>` : `<h4>Antes de pescar</h4>
        <ul>${before.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>${reg?.nota ? `<p class="small">${esc(reg.nota)}</p>` : ""}`}
      </details>
    </section>
    <section class="zones">
      <div class="zhead">
        <h2>Zonas cerca de ${esc(state.where.name)}</h2>
        <div class="seg" role="group" aria-label="Ordenar">
          <button type="button" id="sort-dist" class="${state.sort === "dist" ? "on" : ""}">Cerca</button>
          <button type="button" id="sort-n" class="${state.sort === "n" ? "on" : ""}">Más registros</button>
        </div>
      </div>
      <ol class="zlist">${shown.length ? shown.map((z, i) => `<li><button type="button" data-i="${i}">
          <span class="zn">${esc(zoneName(z))}</span><span class="zd">${fmtKm(z.dist)}</span>
          <span class="zm">${esc(z.mun || z.comarca)}</span>${listBadges(zoneRules(z, sp))}</button></li>`).join("")
        : `<li class="empty">No hay registros de esta especie cerca. Prueba con otra especie o mueve el mapa.</li>`}</ol>
      ${zs.length > shown.length && !state.showAll ? `<button type="button" id="more" class="link">Ver más zonas</button>` : ""}
    </section>`;
  $("view").querySelectorAll(".cebo").forEach((b) => b.addEventListener("click", () => {
    const gl = $("gl"), was = b.getAttribute("aria-expanded") === "true";
    $("view").querySelectorAll(".cebo").forEach((x) => x.setAttribute("aria-expanded", "false"));
    const key = norm(b.textContent.replace(/[*()]/g, "").replace(/\s+/g, " "));
    gl.textContent = GLOSARIO[key] || "";
    gl.hidden = was || !gl.textContent;
    if (!gl.hidden) b.setAttribute("aria-expanded", "true");
  }));
  $("view").querySelectorAll(".pill").forEach((b) => b.addEventListener("click", () => setSpecies(b.dataset.sp)));
  $("view").querySelectorAll(".zlist button").forEach((b) => b.addEventListener("click", () => openZone(shown[+b.dataset.i])));
  $("sort-dist").addEventListener("click", () => { state.sort = "dist"; homeView(); });
  $("sort-n").addEventListener("click", () => { state.sort = "n"; homeView(); });
  $("more")?.addEventListener("click", () => { state.showAll = true; homeView(); });
  window.__zones = shown; // para pruebas
}

// ---------- zona ----------
const APROV = { VP: "Vedado", ZPL: "Libre", ZPC: "Coto", ZRA: "Reserva anguila", ZRTC: "Reserva trucha", ZPPVR: "Privada", "ZPPF Angula": "Profesional", "ZPPF Anguila y otras sp.": "Profesional" };
const TR_CLASS = { VP: "bad", ZRA: "bad", ZRTC: "bad", ZPL: "ok", ZPC: "zpc" };

function near(t, z) {
  const txt = norm(t.nombre + " " + t.inicio + " " + t.fin);
  const keys = [z.mun, z.waterKind === "embalse" ? z.water : ""].flatMap((s) => norm(s).split("/")).map((s) => s.trim()).filter((s) => s.length > 3);
  return keys.some((k) => txt.includes(k));
}

// Especies con registros en esta misma agua (mismo río o embalse, o a menos de 2,5 km)
function presentHere(z, spId) {
  return (state.data.obs[spId]?.zones || []).some((o) => o.pts.some((p) => p[2] >= SINCE) &&
    ((z.waterKey && o.waterKey === z.waterKey && km(z.lat, z.lon, o.lat, o.lon) < 15) || km(z.lat, z.lon, o.lat, o.lon) < 2.5));
}

// Qué especies se pueden pescar en una zona y cuáles no (de las que hay registros)
function speciesHere(z, r) {
  const ok = [], no = [];
  for (const s of SPECIES) {
    if (!presentHere(z, s.id)) continue;
    const ru = ruleOf(s, z.r, z);
    if (!ru) { ok.push([s, "", ""]); continue; } // sin normativa detallada: solo decimos que hay registros
    if (ru.regla === "restringida") { no.push([s, "casi siempre prohibida"]); continue; }
    if (ru.regla === "prohibida") { no.push([s, ru.motivo || (ru.regimen === "Prohibido pescarlo" ? "protegida" : "no es especie de pesca aquí")]); continue; }
    if (ru.regla === "exotica") {
      if (exoticaOk(z, ru) === false) { no.push([s, "fuera de sus aguas"]); continue; }
      if (ru.geo && exoGeo(z, s.id)) { ok.push([s, "se puede devolver", "ok"]); continue; }
      ok.push([s, "sin cupo · no devolver", ""]); continue;
    }
    if (["cys", "control", "exp"].includes(r.norm?.t) || r.norm?.mod === "Sin Muerte") { ok.push([s, "sin muerte", ""]); continue; }
    if (ru.regla === "prohibida") { no.push([s, "prohibida aquí"]); continue; }
    if (ru.regla === "invasora") {
      const ri = zoneRules(z, s);
      if (ri.inv) ok.push([s, "área permitida", "ok"]);
      else if (ri.invNear != null) ok.push([s, "revisa el límite", "warn"]);
      else no.push([s, "fuera de su área"]);
      continue;
    }
    if (ru.cero && state.month >= ru.cero[0] && state.month <= ru.cero[1]) { ok.push([s, "sin muerte hasta el 15 de julio", ""]); continue; }
    ok.push([s, ru.regla === "sin-muerte" ? "sin muerte" : ru.regimen.toLowerCase(), ""]);
  }
  return { ok, no, plain: !regOf(z.r)?.detalle };
}

function openZone(z) {
  state.zone = z;
  lyrRoute.clearLayers();
  const sp = spOf(), r = zoneRules(z, sp);
  map.setView([z.lat, z.lon], Math.max(map.getZoom(), 12));
  const tr = r.tramos.map((t) => ({ ...t, hl: near(t, z) })).sort((a, b) => b.hl - a.hl);
  const vp = r.tramos.filter((t) => t.regimen === "No pescable").length;
  const cotos = [...r.zpc, ...r.zpcNear];
  const status = [];
  if (r.res.length) status.push(`<p class="st bad">Prohibido: reserva de ${esc(r.res[0].especie.toLowerCase())} (${esc(r.res[0].denom_zona_reserva)}).</p>`);
  if (r.inv === true) status.push(`<p class="st ok">Dentro del área donde se permite pescar ${esc(sp.nombre.toLowerCase())}.</p>`);
  if (r.inv === false) status.push(r.invNear != null
    ? `<p class="st warn">A ${Math.round(r.invNear * 1000)} m del área permitida: comprueba en el mapa que tu sitio está dentro (morado).</p>`
    : `<p class="st bad">Fuera del área permitida para ${esc(sp.nombre.toLowerCase())}.</p>`);
  if (r.tramo) status.push(r.tramo.aprov === "ZPL"
    ? `<p class="st free">Pesca libre: tramo ${esc(r.tramo.cod)}, ${esc(r.tramo.inicio)} → ${esc(r.tramo.fin)}.</p>`
    : `<p class="st bad">Vedado: tramo ${esc(r.tramo.cod)}, ${esc(r.tramo.inicio)} → ${esc(r.tramo.fin)}.</p>`);
  if (r.zpc.length) status.push(`<p class="st zpc">Es un coto: necesitas permiso de ${esc(r.zpc[0].adjudicatario || "su gestor")}.</p>`);
  const n = r.norm, nr = NORMAS[z.r];
  const permiso = nr?.permisos ? ` <a href="${esc(nr.permisos)}" target="_blank" rel="noopener">Cómo sacarlo</a>` : "";
  const aprox = n?.aprox ? ` <span class="muted">Los límites del tramo son aproximados: compruébalos en el sitio.</span>` : "";
  if (n?.aprox) status.push({
    libre: `<p class="st free">Sin vedado conocido: no encontramos vedados ni tramos especiales de la orden de ${esc(regName(z.r))} en esta agua cerca de aquí. Puede haberlos sin localizar: respeta la señalización.</p>`,
    cys: `<p class="st free">Tramo sin muerte: ${esc(n.n)}, ${esc(n.d)}. ${esc(n.nota || "")}${aprox}</p>`,
    vedado: `<p class="st ${n.parcial || n.meses ? "warn" : "bad"}">${n.parcial ? "Vedado en parte" : n.meses ? "Vedado temporal" : "Posible vedado"}: ${esc(n.n)}, ${esc(n.d)}. ${esc(n.nota || "")}${aprox}</p>`,
    coto: `<p class="st zpc">Coto «${esc(n.n)}» en esta agua, cerca de aquí: necesitas permiso.${permiso}</p>`,
  }[n.t]);
  else if (n && z.r === "cyl") status.push({
    libre: () => n.none ? `<p class="st info">Ningún tramo de la capa oficial pasa por aquí: se aplican las normas generales de las aguas libres. Respeta la señalización.</p>`
      : `<p class="st free">Pesca libre: ${esc(n.n.replace(/^AAL(_E)?-/, ""))}${n.mod === "Mixto" ? "" : ` · ${esc(n.mod.toLowerCase())}`}.</p>`,
    cys: () => `<p class="st free">Libre sin muerte: ${esc(n.n.replace(/^AAL(_E)?-/, ""))}. Devuelve al agua las especies autóctonas.</p>`,
    vedado: () => `<p class="st bad">Refugio de pesca (vedado): ${esc(n.n.replace(/^REFUGIO-/, ""))}.</p>`,
    coto: () => `<p class="st zpc">Coto «${esc(n.n.replace(/^COTO-/, ""))}»: necesitas permiso.${permiso}</p>`,
    are: () => `<p class="st free">Régimen especial «${esc(n.n.replace(/^ARE-/, ""))}»: acceso libre${n.mod === "Sin Muerte" ? ", sin muerte" : ""}, con sus propias normas.</p>`,
    arec: () => `<p class="st zpc">Régimen especial controlado «${esc(n.n.replace(/^AREC-/, ""))}»: los días con muerte necesitas pase de control.${permiso}</p>`,
    eds: () => `<p class="st zpc">Escenario deportivo-social «${esc(n.n.replace(/^EDS-/, ""))}»: necesitas pase de control.${permiso}</p>`,
    priv: () => `<p class="st zpc">Aguas de pesca privadas: necesitas permiso del titular.</p>`,
  }[n.t]?.());
  else if (n) status.push({
    libre: `<p class="st free">Pesca libre: aquí no hay vedado ni coto en la normativa de ${esc(regName(z.r))}.</p>`,
    cys: `<p class="st free">Libre sin muerte: ${esc(n.n)}. Devuelve al agua las especies autóctonas.</p>`,
    vedado: `<p class="st bad">Vedado: ${esc(n.n)}.</p>`,
    coto: `<p class="st zpc">Coto «${esc(n.n)}»: necesitas permiso.${permiso}</p>`,
    control: `<p class="st zpc">Pesca controlada «${esc(n.n)}»: permiso gratuito, y sin muerte para las autóctonas.${permiso}</p>`,
    exp: `<p class="st zpc">Pesca experimental «${esc(n.n)}»: permiso gratuito y solo sin muerte.${permiso}</p>`,
    truchera: `<p class="st warn">Zona truchera: casi todas sus aguas están vedadas, salvo cotos y tramos señalados. Comprueba en el mapa que tu sitio no está en rojo.</p>`,
  }[n.t]);
  const open = openIn(n, state.month);
  if (open === false) status.push(n.mm ? `<p class="st warn">En ${MESES_L[state.month]} este tramo está cerrado. Se pesca: ${esc(n.per)}.</p>` : n.meses ? `<p class="st warn">En ${MESES_L[state.month]} este tramo está cerrado: se abre de ${MESES_L[n.meses[0]]} a ${MESES_L[n.meses[1]]}.</p>`
    : `<p class="st warn">Zona truchera: en ${MESES_L[state.month]} está cerrado. Abre el 2.º domingo de marzo, hasta ${/12 de octubre/.test(n.d) ? "el 12 de octubre" : "el 3.er domingo de julio"}.</p>`);
  if (open === null) status.push(`<p class="st warn">Zona truchera: los cotos tienen sus propias fechas; mira las de este antes de ir.</p>`);
  if (r.exo === false) status.push(`<p class="st bad">${esc(sp.nombre)}: aquí no se puede pescar. En ${esc(z.comarca || regName(z.r))} solo en: ${esc(areaTxt(z, r.rule))}.</p>`);
  if (r.rule?.geo) status.push(r.geo
    ? `<p class="st ok">${esc(sp.nombre)}: estás en sus aguas delimitadas (${esc(r.geo)}): se puede pescar en todas sus modalidades, también devolviéndola.</p>`
    : `<p class="st warn">${esc(sp.nombre)}: fuera de sus aguas delimitadas. Puedes pescarla, pero no la devuelvas al agua.</p>`);
  if (r.exo === true) status.push(`<p class="st ok">${esc(sp.nombre)}: es de las aguas donde la orden permite pescarlo (sin cupo y sin devolverlo).</p>`);
  if (z.r === "clm" && n?.t !== "vedado" && z.waterKind !== "embalse") status.push(`<p class="st info">Si es agua truchera (cabeceras de la serranía), solo se pesca de abril a septiembre (mayo a octubre en alta montaña).</p>`);
  if (r.rule?.regla === "prohibida" && n?.t !== "vedado") status.push(`<p class="st bad">${esc(sp.nombre)}: ${esc(r.rule.regimen.toLowerCase())} en ${esc(regName(z.r))}.</p>`);
  if (!regOf(z.r)?.detalle) status.push(`<p class="st info">Antes de ir, mira las normas de ${esc(regName(z.r))}: ${normLinks(z.r) || "consulta a su consejería de medio ambiente"}.</p>`);
  const blocked = r.res.length || r.tramo?.aprov === "VP" || (n?.t === "vedado" && !n.aprox);
  const sh = blocked ? null : speciesHere(z, r);
  $("view").innerHTML = `
    <button type="button" class="back" id="back">← Zonas</button>
    <section class="card zone">
      <h2>${esc(zoneName(z))}</h2>
      <p class="zm">${esc([z.mun, z.comarca, regOf(z.r)?.nombre].filter((x, i, a) => x && !a.slice(i + 1).some((y) => y?.includes(x))).join(" · "))} · ${fmtKm(z.dist)}${aproxTxt(z)}</p>
      ${z.water ? "" : `<p class="small muted">No hay ningún río ni embalse con nombre cerca: puede ser un arroyo, una charca o una balsa.</p>`}
      ${status.join("")}
      ${sh ? `<div class="here"><h3>${sh.plain ? "Especies con registros aquí" : "Se puede pescar aquí"} <span class="hint" title="Especies con registros en esta misma agua o a menos de 2,5 km. Puede haber otras.">según registros</span></h3>
        ${sh.ok.length ? `<div class="spl">${sh.ok.map(([s, tag, cls]) => `<button type="button" class="spc${s.id === sp.id ? " on" : ""}" data-sp="${s.id}"><b>${esc(s.nombre)}</b>${tag ? `<span class="${cls}">${esc(tag)}</span>` : ""}</button>`).join("")}</div>`
          : `<p class="muted small">Ninguna de las especies con registros en esta agua.</p>`}
        ${sh.no.length ? `<p class="small muted">No permitido aquí: ${sh.no.map(([s, why]) => `${esc(s.nombre.toLowerCase())} (${esc(why)})`).join(", ")}.</p>` : ""}
</div>` : ""}
      <button type="button" class="primary" id="go">Cómo llegar</button>
      <div id="wx" class="wx"><p class="muted">Cargando el tiempo…</p></div>
      <details class="more"><summary>Previsión y caudal</summary><div id="wx-more"></div></details>
      ${cotos.length ? `<details class="more"${r.zpc.length ? " open" : ""}><summary>Cotos ${r.zpc.length ? "aquí" : "cerca"} (${cotos.length})</summary>
        <ul class="plain">${cotos.map((p) => `<li><b>${esc(p.denominacion)}</b> · ${esc(p.vocacion.toLowerCase())}${p.adjudicatario ? `<br>${esc(p.adjudicatario)}${p.contacto ? ` · <span class="mono">${esc(p.contacto)}</span>` : ""}` : ""}</li>`).join("")}</ul></details>` : ""}
      ${n?.cotos?.length ? `<details class="more"><summary>Cotos en esta agua (${n.cotos.length})</summary>
        <ul class="plain">${n.cotos.map((c) => `<li><b>${esc(c.n)}</b>${c.rio ? ` · ${esc(c.rio)}` : ""}<br><span class="small">${esc(c.d)}</span></li>`).join("")}</ul>
        <p class="muted small">Situados por su municipio: comprueba los límites en la orden.${permiso}</p></details>` : ""}
      ${n?.d && !n.aprox ? `<details class="more"><summary>${n.per ? "Normas del tramo" : "Descripción oficial del tramo"}</summary><p class="small">${esc(n.d)}</p>${n.a ? `<p class="small"><b>Acceso:</b> ${esc(n.a)}</p>` : ""}${tramoCyl(n, nr)}
        <p class="muted small">Fuente: ${esc(nr?.fuente || regName(z.r))}.</p></details>` : ""}
      ${tr.length ? `<details class="more"><summary>Tramos del río (${tr.length}${vp ? `, ${vp} vedados` : ""})</summary>
        <ul class="tramos">${tr.map((t) => `<li class="${t.hl ? "hl" : ""}"><span class="b ${TR_CLASS[t.aprov] || ""}">${esc(APROV[t.aprov] || t.aprov)}</span>
          <span>${esc(t.inicio)} → ${esc(t.fin)}</span></li>`).join("")}</ul>
        <p class="muted small">Primero, los tramos que mencionan ${esc(z.mun || "el municipio")}. Fuente: anexo I de la orden.</p></details>` : ""}
      <p class="small muted">${z.nNow} ${z.nNow === 1 ? "registro" : "registros"} desde ${SINCE}, el último en ${z.last ?? "?"} ·
        <a href="https://www.gbif.org/occurrence/search?taxon_key=${state.data.obs[sp.id].gbifKey}&geometry=${encodeURIComponent(`POLYGON((${z.lon - 0.02} ${z.lat - 0.02},${z.lon + 0.02} ${z.lat - 0.02},${z.lon + 0.02} ${z.lat + 0.02},${z.lon - 0.02} ${z.lat + 0.02},${z.lon - 0.02} ${z.lat - 0.02}))`)}" target="_blank" rel="noopener">ver en GBIF</a></p>
    </section>`;
  $("back").addEventListener("click", homeView);
  $("view").querySelectorAll(".spc").forEach((b) => b.addEventListener("click", () => {
    state.sp = b.dataset.sp; store.set("sp", state.sp); $("species").value = state.sp; drawZones(); openZone(z);
  }));
  $("go").addEventListener("click", () => routeView({ lat: z.lat, lon: z.lon, name: zoneName(z), isZone: true }));
  toPanel();
  loadWeather(z, sp);
}

async function loadWeather(z, sp) {
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${z.lat}&longitude=${z.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,sunrise,sunset&forecast_days=4&timezone=Europe%2FMadrid`;
    const f = `https://flood-api.open-meteo.com/v1/flood?latitude=${z.lat}&longitude=${z.lon}&daily=river_discharge&past_days=10&forecast_days=4`;
    const [w, q] = await Promise.all([fetch(u).then((r) => r.json()), fetch(f).then((r) => r.json()).catch(() => null)]);
    if (state.zone !== z) return;
    const d = w.daily;
    const shift = (s, h) => { const [H, M] = s.slice(11, 16).split(":").map(Number); const t = H * 60 + M + h * 60; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
    const rain = d.precipitation_sum[0];
    let note = "";
    if (sp.id.startsWith("barbo") && d.temperature_2m_max[0] < 12) note = "Hace frío: el barbo estará poco activo.";
    if (rain > 10) note = "Mucha lluvia: el río puede bajar turbio.";
    $("wx").innerHTML = `<p class="today"><b>Hoy ${Math.round(d.temperature_2m_max[0])}°</b> · ${rain > 0.2 ? rain.toFixed(1) + " mm" : "sin lluvia"} · se puede pescar de <b>${shift(d.sunrise[0], -1)} a ${shift(d.sunset[0], 1)}</b></p>${note ? `<p class="small">${esc(note)}</p>` : ""}`;
    const dn = (t) => new Date(t + "T12:00").toLocaleDateString("es", { weekday: "short", day: "numeric" });
    let flow = "";
    if (q?.daily?.river_discharge) {
      const qs = q.daily.river_discharge, qt = q.daily.time, qi = Math.max(0, qt.indexOf(d.time[0]));
      const qmax = Math.max(0.01, ...qs.filter((v) => v != null));
      const prev = qs[Math.max(0, qi - 3)], cur = qs[qi], tr = prev ? (cur - prev) / prev : 0;
      flow = `<p class="small"><b>Caudal estimado:</b> ${cur != null ? cur.toFixed(1) + " m³/s" : "sin dato"}, ${tr > 0.3 ? "subiendo mucho" : tr > 0.08 ? "subiendo" : tr < -0.08 ? "bajando" : "estable"}</p>
        <div class="bars">${qs.map((v, i) => `<i class="${i === qi ? "cur" : i > qi ? "fut" : ""}" style="height:${v == null ? 0 : Math.max(3, Math.round(v / qmax * 100))}%" title="${esc(qt[i])}: ${v == null ? "?" : v.toFixed(1)} m³/s"></i>`).join("")}</div>
        <p class="muted small">10 días atrás y 4 de previsión. Modelo GloFAS, orientativo.</p>`;
    }
    $("wx-more").innerHTML = `<div class="days">${d.time.map((t, i) => `<div><span>${i ? dn(t) : "Hoy"}</span><b>${Math.round(d.temperature_2m_max[i])}°<small> ${Math.round(d.temperature_2m_min[i])}°</small></b><span>${d.precipitation_sum[i] > 0.2 ? d.precipitation_sum[i].toFixed(1) + " mm" : "seco"} · ${Math.round(d.wind_speed_10m_max[i])} km/h</span></div>`).join("")}</div>${flow}`;
  } catch (e) {
    if (!$("wx")) return;
    if (!navigator.onLine || e instanceof TypeError) { netState(false); $("wx").innerHTML = `<p class="muted">Sin conexión: el tiempo se verá cuando tengas cobertura.</p>`; }
    else $("wx").innerHTML = `<p class="muted">No se pudo cargar el tiempo.</p>`;
  }
}

// ---------- cómo llegar ----------
const PIN_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;

function routeView(dest) {
  state.dest = dest;
  const from = state.routeFrom || state.where;
  $("view").innerHTML = `
    <button type="button" class="back" id="back">← ${state.zone ? esc(zoneName(state.zone)) : "Zonas"}</button>
    <section class="card">
      <h2>Cómo llegar</h2>
      <form id="rt" class="rt" autocomplete="off">
        <label class="lab" for="from">Desde</label>
        <span class="where light"><input id="from" type="search" value="${esc(from.name)}" placeholder="Pueblo o dirección">
          <button id="from-geo" type="button" class="icon" title="Desde mi ubicación" aria-label="Desde mi ubicación">${PIN_SVG}</button></span>
        <span class="lab">Hasta</span>
        <p class="dest">${esc(dest.name)}</p>
        <button type="submit" class="primary">Calcular ruta</button>
      </form>
      <div id="rres"></div>
    </section>`;
  let fromObj = from;
  $("back").addEventListener("click", () => (state.zone ? openZone(state.zone) : homeView()));
  $("from").addEventListener("input", () => { fromObj = null; });
  const fromSug = attachSuggest($("from"), (w) => { fromObj = w; calc(); });
  $("from-geo").addEventListener("click", () => locate((p) => { fromObj = { ...p, name: "Mi ubicación" }; $("from").value = "Mi ubicación"; calc(); }));
  async function calc() {
    const res = $("rres");
    res.innerHTML = `<p class="muted">Calculando…</p>`;
    try {
      if (!fromObj) {
        await loadLugares();
        const qs = $("from").value.trim();
        fromObj = fromSug.first(true) || await geocode(qs).catch((e) => { const near = !(e instanceof TypeError) && fromSug.first(); if (near) return near; throw e; });
      }
      state.routeFrom = fromObj;
      await route(fromObj, dest, res);
    } catch (e) {
      const off = !navigator.onLine || e instanceof TypeError;
      if (off) netState(false);
      res.innerHTML = `<p class="st bad">${off ? "Sin conexión: la ruta se puede calcular cuando tengas cobertura." : esc(e.message)}</p>`;
    }
  }
  $("rt").addEventListener("submit", (e) => { e.preventDefault(); calc(); });
  toPanel();
  if (innerWidth > 860) { $("from").focus(); $("from").select(); }
}

async function route(a, b, box) {
  const u = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`;
  const r = await fetch(u).then((x) => x.json());
  if (r.code !== "Ok" || !r.routes?.length) throw new Error("No he encontrado ruta en coche entre esos dos puntos.");
  const rt = r.routes[0], walk = r.waypoints[1]?.distance ?? 0;
  const h = Math.floor(rt.duration / 3600), m = Math.round((rt.duration % 3600) / 60);
  lyrRoute.clearLayers();
  const line = L.geoJSON(rt.geometry, { style: { color: "#e63b2e", weight: 5, opacity: 0.85 } }).addTo(lyrRoute);
  L.circleMarker([a.lat, a.lon], { radius: 7, color: "#fff", weight: 2, fillColor: "#0d3446", fillOpacity: 1 }).bindTooltip("Salida").addTo(lyrRoute);
  L.circleMarker([b.lat, b.lon], { radius: 8, color: "#fff", weight: 2, fillColor: "#e63b2e", fillOpacity: 1 }).bindTooltip(esc(b.name)).addTo(lyrRoute);
  map.fitBounds(line.getBounds(), { padding: [30, 30] });
  const gm = `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lon}&destination=${b.lat},${b.lon}&travelmode=driving`;
  const om = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${a.lat}%2C${a.lon}%3B${b.lat}%2C${b.lon}`;
  box.innerHTML = `
    <div class="figs"><div><b>${Math.round(rt.distance / 1000)} km</b><span>en coche</span></div><div><b>${h ? h + " h " : ""}${m} min</b><span>aprox.</span></div></div>
    ${walk > 150 ? `<p class="st warn">La carretera más cercana queda a unos ${walk >= 1000 ? (walk / 1000).toFixed(1) + " km" : Math.round(walk / 10) * 10 + " m"} ${b.isZone ? "del agua" : "del punto"}: el último tramo, a pie o por pista.</p>` : ""}
    <p class="links"><a href="${gm}" target="_blank" rel="noopener">Abrir en Google Maps</a><a href="${om}" target="_blank" rel="noopener">Abrir en OpenStreetMap</a></p>`;
  window.__route = { km: rt.distance / 1000, min: rt.duration / 60 }; // para pruebas
}

// ---------- controles ----------
function toPanel() { $("panel").scrollTop = 0; }

function setSpecies(id) {
  state.sp = id; store.set("sp", id); $("species").value = id;
  drawZones(); homeView();
}

async function setWhere(w, fly = true) {
  state.where = w; state.routeFrom = null; store.set("where", w);
  state.region = regionAt(w.lat, w.lon);
  $("place").value = w.name;
  if (fly) map.setView([w.lat, w.lon], 10, { animate: false }); // sin animación: si otra está a medias, Leaflet ignoraría el salto
  drawMe();
  try { await ensureRegions(regionsNear(w.lat, w.lon)); } catch { showMsg("No se pudieron cargar las zonas de esta comunidad (¿sin conexión?)."); }
  if (state.where !== w) return;
  drawZones(); homeView();
}

// la leyenda de tramos, cotos y vedados solo tiene sentido si se ve una comunidad con esas capas
function legendNorm() {
  if (!state.data) return;
  const m = map.getBounds();
  const seen = (r) => { const b = state.data.idx.regions[r]?.bbox; return !!b && !(b[0] > m.getEast() || b[2] < m.getWest() || b[1] > m.getNorth() || b[3] < m.getSouth()); };
  const tru = Object.keys(state.data.norm).filter(seen).some((r) => state.data.norm[r].features.some((f) => f.properties.t === "truchera"));
  const on = seen("cv") || Object.keys(state.data.norm).some(seen);
  document.querySelectorAll(".leg-cv").forEach((e) => { e.hidden = !on; });
  $("leg-tru").hidden = !tru;
}

// al mover el mapa, carga las comunidades que se ven (solo dibuja: el panel no cambia)
map.on("moveend", async () => {
  if (!state.data) return;
  legendNorm();
  try { if (await ensureRegions(regionsInView())) drawZones(); } catch { /* sin conexión: se queda lo que hay */ }
});

// ---------- sugerencias de pueblos mientras se escribe ----------
// Lista propia (data/lugares.json, de OpenStreetMap): Nominatim no permite usarse para autocompletar,
// y así funciona al instante, sin conexión y con faltas de ortografía. Las direcciones siguen yendo a Nominatim.
const fold = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
let LUG = null, lugP = null;
const loadLugares = () => (lugP ||= fetch("data/lugares.json").then((r) => { if (!r.ok) throw new Error(); return r.json(); })
  .then((d) => (LUG = d.l.map(([n, p, lat, lon, k, alt]) => ({ n, p: d.p[p], lat, lon, k, keys: [n, ...(alt || [])].map(fold) }))))
  .catch(() => { lugP = null; return null; }));
// distancia de edición con trasposiciones (dos letras cambiadas de sitio cuentan como una)
function osa(a, b, max) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > max) return max + 1;
  let p2 = null, p1 = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const c = [i];
    let low = i;
    for (let j = 1; j <= n; j++) {
      let v = Math.min(p1[j] + 1, c[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c.push(v); low = Math.min(low, v);
    }
    if (low > max) return max + 1;
    p2 = p1; p1 = c;
  }
  return p1[n];
}
function suggest(text, max = 6) {
  const q = fold(text);
  if (!LUG || q.length < 2) return [];
  const tol = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0;
  const out = [];
  for (const l of LUG) {
    let best = 99;
    for (const k of l.keys) {
      let sc = 99;
      if (k === q) sc = 0;
      else if (k.startsWith(q)) sc = 1;
      else if (k.includes(" " + q)) sc = 2;
      else if (tol) {
        // la parte escrita, comparada con el principio del nombre (o del nombre entero si ya es casi igual de largo)
        const d = Math.min(osa(q, k.slice(0, q.length), tol), osa(q, k.slice(0, q.length + 1), tol), osa(q, k.slice(0, Math.max(0, q.length - 1)), tol));
        if (d <= tol) sc = 3 + d;
      }
      best = Math.min(best, sc);
    }
    if (best < 99) out.push([best, l]);
  }
  // sc: 0 igual, 1 empieza igual, 2 una palabra empieza igual, 3+ parecido (con faltas)
  return out.sort((a, b) => a[0] - b[0] || a[1].k - b[1].k || a[1].n.length - b[1].n.length).slice(0, max).map(([sc, l]) => ({ ...l, sc }));
}
// lista desplegable bajo un campo de texto; onPick({lat, lon, name})
function attachSuggest(input, onPick) {
  const box = input.parentElement;
  const ul = document.createElement("ul");
  ul.className = "sug"; ul.id = input.id + "-sug"; ul.setAttribute("role", "listbox"); ul.hidden = true;
  box.appendChild(ul);
  input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", ul.id); input.setAttribute("aria-expanded", "false");
  let items = [], act = -1, timer = 0;
  const close = () => { ul.hidden = true; act = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = () => {
    [...ul.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === act)));
    if (act >= 0) { input.setAttribute("aria-activedescendant", `${ul.id}-${act}`); ul.children[act].scrollIntoView({ block: "nearest" }); }
  };
  const pick = (l) => { close(); input.value = l.n; onPick({ lat: l.lat, lon: l.lon, name: l.n }); };
  const render = () => {
    items = suggest(input.value);
    act = -1;
    ul.innerHTML = items.map((l, i) => `<li id="${ul.id}-${i}" role="option" aria-selected="false"><b>${esc(l.n)}</b><span class="pv">${esc(l.p)}</span></li>`).join("");
    ul.hidden = !items.length || document.activeElement !== input;
    input.setAttribute("aria-expanded", String(!ul.hidden));
  };
  input.addEventListener("focus", () => loadLugares());
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => loadLugares().then(render), 60); });
  input.addEventListener("keydown", (e) => {
    if (ul.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); act = e.key === "ArrowDown" ? (act + 1) % items.length : act <= 0 ? items.length - 1 : act - 1; mark(); }
    else if (e.key === "Enter" && act >= 0) { e.preventDefault(); pick(items[act]); }
    else if (e.key === "Escape") close();
  });
  input.addEventListener("blur", () => setTimeout(close, 150));
  ul.addEventListener("pointerdown", (e) => e.preventDefault()); // que el campo no pierda el foco antes del clic
  ul.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) pick(items[[...ul.children].indexOf(li)]); });
  // al pulsar Buscar sin elegir: la primera sugerencia, si la hay
  // sure: solo si coincide de verdad (no por parecido), para no cambiar una aldea que no está en la lista por otro pueblo
  return { first: (sure) => { const l = suggest(input.value, 1)[0]; close(); return l && (!sure || l.sc <= 2) ? { lat: l.lat, lon: l.lon, name: l.n } : null; } };
}

async function geocode(qs) {
  if (!qs) throw new Error("Escribe un pueblo o una dirección.");
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&q=${encodeURIComponent(qs)}`;
  const r = await fetch(u, { headers: { "Accept-Language": "es" } }).then((x) => x.json());
  if (!r.length) throw new Error(`No encuentro «${qs}».`);
  return { lat: +r[0].lat, lon: +r[0].lon, name: r[0].name || qs };
}

function locate(ok) {
  if (!navigator.geolocation) return showMsg("Tu navegador no permite obtener la ubicación.");
  navigator.geolocation.getCurrentPosition((p) => { showMsg(""); ok({ lat: p.coords.latitude, lon: p.coords.longitude }); },
    () => showMsg("No he podido obtener tu ubicación."), { timeout: 10000 });
}

function showMsg(t) { const m = $("msg"); m.textContent = t; m.hidden = !t; }

$("species").innerHTML = SPECIES.map((s) => `<option value="${s.id}">${esc(s.nombre)}</option>`).join("");
$("month").innerHTML = MESES_L.map((m, i) => `<option value="${i}">${m[0].toUpperCase() + m.slice(1)}${i === new Date().getMonth() ? " · hoy" : ""}</option>`).join("");
$("species").value = state.sp;
$("month").value = String(state.month);
$("place").value = state.where.name;
$("species").addEventListener("change", (e) => setSpecies(e.target.value));
$("month").addEventListener("change", (e) => { state.month = +e.target.value; homeView(); });
const placeSug = attachSuggest($("place"), (w) => { showMsg(""); $("place").blur(); setWhere(w); });
$("q").addEventListener("submit", async (e) => {
  e.preventDefault();
  showMsg("");
  await loadLugares();
  const hit = placeSug.first(true);
  if (hit) { $("place").blur(); return setWhere(hit); }
  try { setWhere(await geocode($("place").value.trim())); } catch (err) {
    const near = !(err instanceof TypeError) && placeSug.first(); // mal escrito: el pueblo más parecido
    if (near) return setWhere(near);
    const off = !navigator.onLine || err instanceof TypeError;
    if (off) netState(false);
    showMsg(off ? "Sin conexión: para buscar un pueblo hace falta cobertura. Puedes tocar el mapa o usar tu ubicación." : err.message);
  }
});
$("geo").addEventListener("click", () => locate((p) => setWhere({ ...p, name: "tu ubicación" })));

// clic en el mapa: ruta hasta ese punto o buscar desde ahí
map.on("click", (e) => {
  const { lat, lng } = e.latlng;
  const div = document.createElement("div");
  div.className = "pop";
  div.innerHTML = `<button type="button" data-a="go">Cómo llegar aquí</button><button type="button" data-a="here">Buscar zonas cerca de aquí</button>`;
  const pop = L.popup({ closeButton: false }).setLatLng(e.latlng).setContent(div).openOn(map);
  div.querySelector('[data-a="go"]').addEventListener("click", () => { map.closePopup(pop); state.zone = null; routeView({ lat, lon: lng, name: "Punto elegido en el mapa" }); });
  div.querySelector('[data-a="here"]').addEventListener("click", () => { map.closePopup(pop); setWhere({ lat, lon: lng, name: "el punto elegido" }, false); });
});

// ---------- PWA: instalación, sin conexión ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
let installEv = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEv = e; $("install").hidden = false; });
addEventListener("appinstalled", () => { $("install").hidden = true; installEv = null; });
$("install").addEventListener("click", async () => {
  if (!installEv) return;
  installEv.prompt();
  await installEv.userChoice.catch(() => {});
  installEv = null; $("install").hidden = true;
});
function netState(on = navigator.onLine) { $("offline").hidden = on !== false; }
addEventListener("online", () => netState(true)); addEventListener("offline", () => netState(false)); netState();

$("panel").append(document.querySelector(".foot"));

load().then(async () => { map.setView([state.where.lat, state.where.lon], 9, { animate: false }); await setWhere(state.where, false); legendNorm(); window.__ready = true; })
  .catch((e) => showMsg("No se pudieron cargar los datos: " + e.message));
}
