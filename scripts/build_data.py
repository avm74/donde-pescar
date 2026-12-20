#!/usr/bin/env python3
"""Genera los datos estáticos de la app (carpeta web/data).

Fuentes:
  - GBIF: observaciones de cada especie en España, agrupadas por comunidad autónoma (GADM nivel 1).
  - OpenStreetMap (Overpass): ríos y embalses con nombre, para poner nombre a cada zona. Los nombres
    se guardan en scripts/data/nombres_zonas.json y solo se consultan los de zonas nuevas.
  - Eurostat GISCO (NUTS 2 = comunidades autónomas): límites para saber en qué comunidad está un punto.
  - ICV / Generalitat (WFS 0504_CazaPesca): zonas de pesca controlada, reservas,
    cuadrículas de especies invasoras (anexo III).
  - Tramos del anexo I (Orden 30/2016 mod. 2020): los genera scripts/tramos.mjs a partir del PDF del DOGV.

Uso: python3 scripts/build_data.py
"""
import json, math, os, sys, time, unicodedata, urllib.parse, urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "data")
CACHE = os.path.join(ROOT, "cache")
os.makedirs(OUT, exist_ok=True)
os.makedirs(CACHE, exist_ok=True)
UA = {"User-Agent": "pesca-cv-prototype/0.1"}
OVERPASS = os.environ.get("OVERPASS", "https://maps.mail.ru/osm/tools/overpass/api/interpreter")
OVERPASS_ALT = [OVERPASS, "https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]

SPECIES = {
    "barbo-comun": 2364815,         # Luciobarbus bocagei
    "barbo-gitano": 2363094,        # Luciobarbus sclateri
    "barbo-comizo": 2363069,        # Luciobarbus comizo
    "barbo-cabecicorto": 2363080,   # Luciobarbus microcephalus
    "trucha-arcoiris": 5204019,     # Oncorhynchus mykiss
    "salmon": 7595433,              # Salmo salar
    "siluro": 2337607,              # Silurus glanis
    "boga": 2360362,                # género Pseudochondrostoma
    "tenca": 2362524,               # Tinca tinca
    "perca": 8140485,               # Perca fluviatilis
    "barbo-mediterraneo": 2365350,  # Luciobarbus guiraonis
    "barbo-ebro": 2363097,          # Luciobarbus graellsii
    "barbo-colirrojo": 5207307,     # Barbus haasi
    "carpa": 4286975,               # Cyprinus carpio
    "black-bass": 2394563,          # Micropterus salmoides
    "trucha-comun": 8215487,        # Salmo trutta
    "llobarro": 2394622,            # Dicentrarchus labrax
    "lisas": 8473,                  # familia Mugilidae
    "lucioperca": 2382155,          # Sander lucioperca
    "lucio": 2346633,               # Esox lucius
}
CELL_KM = 2.0  # tamaño de cuadrícula para agrupar observaciones en "zonas"
# Conjuntos de GBIF que publican cuadrículas UTM de 10 km (el centro de la cuadrícula, no el sitio):
# Inventario Nacional de Biodiversidad 2007, peces continentales
GRID_DS = {"6364371e-f762-11e1-a439-00145eb45e9a"}
NAMES_VER = 3  # 2: zonas aproximadas buscan agua más lejos y se colocan sobre ella; 3: sin lagos de golf
NAMES_FILE = os.path.join(ROOT, "scripts", "data", "nombres_zonas.json")

# Comunidades autónomas: id corto de la app <- GADM (GBIF) y NUTS 2 (límites)
REGIONS = {
    "ESP.1_1": "and", "ESP.2_1": "ara", "ESP.3_1": "can", "ESP.4_1": "clm", "ESP.5_1": "cyl", "ESP.6_1": "cat",
    "ESP.7_1": "ceu", "ESP.8_1": "mad", "ESP.9_1": "nav", "ESP.10_1": "cv", "ESP.11_1": "ext", "ESP.12_1": "gal",
    "ESP.13_1": "bal", "ESP.14_1": "icn", "ESP.15_1": "rio", "ESP.16_1": "pv", "ESP.17_1": "ast", "ESP.18_1": "mur",
}
NUTS = {"ES61": "and", "ES24": "ara", "ES13": "can", "ES42": "clm", "ES41": "cyl", "ES51": "cat", "ES63": "ceu",
        "ES64": "ceu", "ES30": "mad", "ES22": "nav", "ES52": "cv", "ES43": "ext", "ES11": "gal", "ES53": "bal",
        "ES70": "icn", "ES23": "rio", "ES21": "pv", "ES12": "ast", "ES62": "mur"}


def get(url, cache_name=None, data=None, tries=3):
    path = os.path.join(CACHE, cache_name) if cache_name else None
    if path and os.path.exists(path):
        return open(path, "rb").read()
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=UA)
            body = urllib.request.urlopen(req, timeout=180).read()
            if path:
                open(path, "wb").write(body)
            return body
        except Exception as e:  # noqa: BLE001
            print("  retry", i + 1, e, file=sys.stderr)
            time.sleep(5 * (i + 1))
    raise SystemExit("No se pudo descargar " + url)


def norm(s):
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()
    for w in ("rio ", "riu ", "embalse de ", "embalse del ", "embassament de ", "pantano de ", "barranco de ", "barranc de "):
        if s.startswith(w):
            s = s[len(w):]
    return s.strip()


# ---------- GBIF ----------
SINCE = 2005  # la app solo usa registros desde este año


def gbif_page(key, off):
    q = urllib.parse.urlencode({"taxonKey": key, "country": "ES", "occurrenceStatus": "PRESENT", "year": f"{SINCE},2100",
                                "hasCoordinate": "true", "hasGeospatialIssue": "false", "limit": 300, "offset": off})
    return json.loads(get("https://api.gbif.org/v1/occurrence/search?" + q, f"gbif_es{SINCE}_{key}_{off}.json", tries=5))


def gbif(key):
    first = gbif_page(key, 0)
    offs = list(range(300, first["count"], 300))
    with ThreadPoolExecutor(max_workers=4) as ex:  # varias páginas a la vez: GBIF tarda en las páginas profundas
        pages = [first] + list(ex.map(lambda o: gbif_page(key, o), offs))
    recs = []
    for d in pages:
        for r in d["results"]:
            unc = r.get("coordinateUncertaintyInMeters")
            if unc and unc > 5000:
                continue  # demasiado imprecisa para decir "dónde"
            g = r.get("gadm") or {}
            reg = REGIONS.get((g.get("level1") or {}).get("gid"))
            if not reg:
                continue  # en el mar o fuera de España
            comarca = (g.get("level3") or {}).get("name", "")
            if not comarca or comarca.startswith("n.a."):
                comarca = (g.get("level2") or {}).get("name", "")
            recs.append({
                "lat": round(r["decimalLatitude"], 5), "lon": round(r["decimalLongitude"], 5),
                "year": r.get("year"), "month": r.get("month"),
                "loc": (r.get("locality") or "").strip()[:80],
                "mun": (r.get("municipality") or "").strip().title()[:50],
                "comarca": comarca, "r": reg,
                "src": (r.get("datasetName") or r.get("institutionCode") or r.get("publishingOrgKey") or "")[:60],
                "id": r.get("key"),
                "grid": r.get("datasetKey") in GRID_DS,
            })
    return recs


# ---------- OSM ríos / embalses (por teselas de 1°) ----------
def overpass(q, cache):
    """Consulta Overpass probando varios servidores; None si ninguno responde."""
    for url in OVERPASS_ALT:
        for attempt in range(3):
            try:
                raw = get(url, cache, data=urllib.parse.urlencode({"data": q}).encode(), tries=2)
            except SystemExit:
                break  # este servidor no responde: el siguiente
            try:
                body = json.loads(raw)
            except ValueError:  # página de error en vez de datos: fuera de la caché y otro servidor
                print("  respuesta no válida de", url, raw[:80], file=sys.stderr)
                os.remove(os.path.join(CACHE, cache))
                break
            if "error" not in (body.get("remark") or "").lower():
                return body
            print("  Overpass incompleto, reintento:", body["remark"][:100], file=sys.stderr)
            os.remove(os.path.join(CACHE, cache))
            time.sleep(20 * (attempt + 1))
    return None


def osm_water(tlat, tlon, size=1.0):
    bb = f"{tlat - 0.05},{tlon - 0.06},{tlat + size + 0.05},{tlon + size + 0.06}"
    q = f"""[out:json][timeout:300];
(
  way["waterway"="river"]["name"]({bb});
  way["natural"="water"]["water"~"^(reservoir|lake)$"]["name"]({bb});
  relation["natural"="water"]["water"~"^(reservoir|lake)$"]["name"]({bb});
);
out geom;"""
    body = overpass(q, f"osm_t_{tlat}_{tlon}.json" if size == 1.0 else f"osm_t_{tlat}_{tlon}_{size}.json")
    if body is None:
        if size <= 0.25:
            raise SystemExit(f"Overpass no responde para la tesela {tlat},{tlon} ({size}°)")
        h = size / 2  # tesela demasiado pesada: en cuatro trozos
        print(f"  tesela {tlat},{tlon} ({size}°) en cuatro trozos", file=sys.stderr)
        return [f for dy in (0, h) for dx in (0, h) for f in osm_water(round(tlat + dy, 3), round(tlon + dx, 3), h)]
    feats = []
    for el in body["elements"]:
        name = el["tags"].get("name:es") or el["tags"]["name"]
        if any(w in name.lower() for w in ("delfinario", "piscina", "acuario", "oceanogr", "estanque", "depuradora", "balsa de riego", "golf")):
            continue  # láminas de agua que no son sitios de pesca
        kind = "río" if el["tags"].get("waterway") == "river" else "embalse"
        pts = []
        if "geometry" in el:
            pts = [(g["lat"], g["lon"]) for g in el["geometry"]]
        for m in el.get("members", []):
            pts += [(g["lat"], g["lon"]) for g in m.get("geometry", [])]
        if kind == "embalse" and el["type"] == "way" and len(pts) > 2:
            # área aproximada (ha): fuera piscinas, estanques de parques y balsas diminutas
            k = 111.32 * math.cos(math.radians(pts[0][0]))
            area = abs(sum((a[1] * k) * (b[0] * 110.57) - (b[1] * k) * (a[0] * 110.57) for a, b in zip(pts, pts[1:] + pts[:1]))) / 2 * 100
            if area < 1:
                continue
        if pts:
            feats.append((name, kind, pts[::2] if len(pts) > 400 else pts))
    return feats


def water_index(feats):
    grid = defaultdict(set)
    for i, (_, _, pts) in enumerate(feats):
        for p in pts:
            grid[(int(p[1] / 0.05), int(p[0] / 0.05))].add(i)
    return grid


def save_names(names):
    os.makedirs(os.path.dirname(NAMES_FILE), exist_ok=True)
    json.dump(dict(sorted(names.items())), open(NAMES_FILE, "w"), ensure_ascii=False, separators=(",", ":"))


def name_cells(cells, names):
    """Pone nombre de río o embalse a las zonas que aún no lo tienen guardado (consulta OSM por teselas)."""
    todo = defaultdict(list)
    redo = names.get("_v") != NAMES_VER  # cambió la forma de buscar: se rehacen todas
    for key, (lat, lon, prec) in cells.items():
        if key not in names or redo:
            todo[(math.floor(lat), math.floor(lon))].append((key, lat, lon, prec))
    for n, ((tlat, tlon), items) in enumerate(sorted(todo.items()), 1):
        print(f"  OSM tesela {tlat},{tlon}: {len(items)} zonas nuevas ({n}/{len(todo)})")
        water = osm_water(tlat, tlon)
        grid = water_index(water)
        for key, lat, lon, prec in items:
            names[key] = water_for(lat, lon, prec, water, grid)
        save_names(names)  # por si se corta: lo hecho no se pierde
        time.sleep(0 if os.path.exists(os.path.join(CACHE, f"osm_t_{tlat}_{tlon}.json")) else 2)
    names["_v"] = NAMES_VER


def km(a, b, c, d):
    x = math.radians(d - b) * math.cos(math.radians((a + c) / 2))
    y = math.radians(c - a)
    return 6371 * math.hypot(x, y)


def nearest_water(lat, lon, water, grid, max_km=3):
    """Río o embalse con nombre más cercano: (distancia, nombre, tipo, punto más cercano)."""
    best = (99, None, None, None)
    gx, gy = int(lon / 0.05), int(lat / 0.05)
    rg = 1 if max_km <= 4 else 2
    blat, blon = max(0.05, max_km / 100), max(0.06, max_km / 80)
    for dx in range(-rg, rg + 1):
        for dy in range(-rg, rg + 1):
            for i in grid.get((gx + dx, gy + dy), ()):
                name, kind, pts = water[i]
                for p in pts:
                    if abs(p[0] - lat) < blat and abs(p[1] - lon) < blon:
                        dd = km(lat, lon, p[0], p[1])
                        # los embalses ganan un poco: si estás junto al embalse, la zona es el embalse
                        if kind == "embalse":
                            dd *= 0.7
                        if dd < best[0]:
                            best = (dd, name, kind, p)
    return best if best[1] and best[0] < max_km else (None, None, None, None)


def rounded(lat, lon):
    return all(abs(v * 100 - round(v * 100)) < 1e-6 for v in (lat, lon))


def cell_prec(rs):
    """Precisión de una zona en km: 10 si todo son cuadrículas de 10 km, 1 si todo son coordenadas
    redondeadas a 0,01° (±1 km) y 0 si hay algún registro con ubicación precisa."""
    if all(r["grid"] for r in rs):
        return 10
    if all(r["grid"] or rounded(r["lat"], r["lon"]) for r in rs):
        return 1
    return 0


def water_for(lat, lon, prec, water, grid):
    """Nombre de agua de una zona. Las aproximadas buscan más lejos (el registro puede estar en
    cualquier punto de su cuadrícula) y se colocan sobre el agua encontrada."""
    d, wname, wkind, p = nearest_water(lat, lon, water, grid, 6 if prec == 10 else 3)
    if not wname:
        return None
    if prec and d > 0.3:
        return [wname, wkind, round(p[0], 5), round(p[1], 5)]
    return [wname, wkind]


def cell_key(lat, lon):
    dlat = CELL_KM / 111.0
    dlon = CELL_KM / (111.0 * math.cos(math.radians(lat)))
    return f"{int(lat / dlat)}_{int(lon / dlon)}"


def group_cells(recs):
    cells = defaultdict(list)
    for r in recs:
        cells[cell_key(r["lat"], r["lon"])].append(r)
    return cells


def nearest_place(lat, lon):
    """Pueblo más cercano de la lista de lugares (web/data/lugares.json), para nombrar zonas sin agua."""
    global LUG
    if LUG is None:
        f = os.path.join(OUT, "lugares.json")
        LUG = json.load(open(f))["l"] if os.path.exists(f) else []
    best = min(LUG, key=lambda l: (l[2] - lat) ** 2 + ((l[3] - lon) * math.cos(math.radians(lat))) ** 2, default=None)
    return best[0] if best and km(lat, lon, best[2], best[3]) < 8 else ""


LUG = None


def build_zones(cells, names):
    zones, dropped = [], 0
    for key, rs in cells.items():
        lat = sum(r["lat"] for r in rs) / len(rs)
        lon = sum(r["lon"] for r in rs) / len(rs)
        prec = cell_prec(rs)
        nm = names.get(key)
        if prec and not nm:
            dropped += 1  # ubicación aproximada y sin río ni embalse cerca: no dice dónde pescar
            continue
        wname, wkind = (nm or (None, None))[:2]
        if nm and len(nm) == 4 and prec:
            lat, lon = nm[2], nm[3]  # sobre el agua más cercana al centro de la cuadrícula
        years = [r["year"] for r in rs if r["year"]]
        months = Counter(r["month"] for r in rs if r["month"])
        locs = Counter(r["loc"] for r in rs if r["loc"])
        muns = Counter(r["mun"] for r in rs if r["mun"])
        zones.append({
            "lat": round(lat, 5), "lon": round(lon, 5), "n": len(rs),
            "r": Counter(r["r"] for r in rs).most_common(1)[0][0],
            "first": min(years) if years else None, "last": max(years) if years else None,
            "recent": sum(1 for y in years if y >= 2015),
            "months": {str(k): v for k, v in months.items()},
            "water": wname, "waterKind": wkind, "waterKey": norm(wname) if wname else None,
            "locality": locs.most_common(1)[0][0] if locs else "",
            "mun": muns.most_common(1)[0][0] if muns else "",
            "comarca": Counter(r["comarca"] for r in rs).most_common(1)[0][0],
            "pts": [[r["lat"], r["lon"], r["year"] or 0, r["id"]] for r in rs],
        })
        if prec:
            zones[-1]["ap"] = prec
        if not wname and not zones[-1]["locality"]:
            zones[-1]["cerca"] = nearest_place(lat, lon)
    zones.sort(key=lambda z: -z["n"])
    return zones, dropped


def regions_geo():
    """Límites de las comunidades autónomas (NUTS 2 de Eurostat GISCO, escala 1:3 millones)."""
    url = "https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_03M_2021_4326_LEVL_2.geojson"
    d = json.loads(get(url, "nuts_03M.geojson"))
    feats = []
    for f in d["features"]:
        r = NUTS.get(f["properties"]["NUTS_ID"])
        if r:
            feats.append({"type": "Feature", "properties": {"r": r}, "geometry": round_geom(f["geometry"], 3)})
    return {"type": "FeatureCollection", "features": feats}


# ---------- ICV ----------
def icv(layer):
    url = ("https://terramapas.icv.gva.es/0504_CazaPesca?service=WFS&version=2.0.0&request=GetFeature"
           f"&typename=Pesca.{layer}&outputformat=application/json;%20subtype=geojson&srsName=EPSG:4326")
    return json.loads(get(url, f"icv_{layer}.json"))


def round_geom(g, nd=5):
    def r(c):
        return [r(x) for x in c] if isinstance(c[0], list) else [round(c[0], nd), round(c[1], nd)]
    g["coordinates"] = r(g["coordinates"])
    return g


def main():
    names = json.load(open(NAMES_FILE)) if os.path.exists(NAMES_FILE) else {}
    print("GBIF: observaciones en España…")
    per_sp, all_cells = {}, {}
    for sid, key in SPECIES.items():
        recs = gbif(key)
        cells = group_cells(recs)
        per_sp[sid] = (key, recs, cells)
        for k, rs in cells.items():
            all_cells.setdefault(k, (sum(r["lat"] for r in rs) / len(rs), sum(r["lon"] for r in rs) / len(rs), cell_prec(rs)))
        print(f"  {sid}: {len(recs)} registros, {len(cells)} zonas")

    print("OSM: nombres de ríos y embalses…")
    before = len(names)
    name_cells(all_cells, names)
    save_names(names)
    print(f"  {len(names) - before} zonas nuevas con nombre buscado ({len(names)} guardadas)")

    obs_dir = os.path.join(OUT, "obs")
    os.makedirs(obs_dir, exist_ok=True)
    by_region = defaultdict(dict)
    index = {"species": {}, "regions": defaultdict(lambda: {"n": {}, "bbox": [180, 90, -180, -90]})}
    for sid, (key, recs, cells) in per_sp.items():
        zones, dropped = build_zones(cells, names)
        index["species"][sid] = key
        print(f"GBIF {sid}: {len(recs)} registros, {len(zones)} zonas, {sum(1 for z in zones if z['water'])} con nombre de agua, "
              f"{dropped} aproximadas sin agua cerca descartadas")
        for z in zones:
            by_region[z["r"]].setdefault(sid, []).append(z)
    for r, data in by_region.items():
        json.dump(data, open(os.path.join(obs_dir, f"{r}.json"), "w"), ensure_ascii=False, separators=(",", ":"))
        info = index["regions"][r]
        for sid, zs in data.items():
            info["n"][sid] = len(zs)
            for z in zs:
                b = info["bbox"]
                b[0], b[1], b[2], b[3] = min(b[0], z["lon"]), min(b[1], z["lat"]), max(b[2], z["lon"]), max(b[3], z["lat"])
    for f in os.listdir(obs_dir):
        if f.endswith(".json") and f[:-5] not in by_region:
            os.remove(os.path.join(obs_dir, f))
    index["regions"] = dict(sorted(index["regions"].items()))
    json.dump(index, open(os.path.join(OUT, "regiones.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    json.dump(regions_geo(), open(os.path.join(OUT, "ccaa.geojson"), "w"), ensure_ascii=False, separators=(",", ":"))
    old = os.path.join(OUT, "observaciones.json")
    if os.path.exists(old):
        os.remove(old)

    print("ICV: capas de pesca…")
    zpc = icv("ZonasControladas")
    for f in zpc["features"]:
        round_geom(f["geometry"])
    json.dump(zpc, open(os.path.join(OUT, "zonas_controladas.geojson"), "w"), ensure_ascii=False, separators=(",", ":"))

    res = icv("ZonasReserva.Anguila")  # la capa devuelve todas las reservas (anguila y trucha común)
    for f in res["features"]:
        round_geom(f["geometry"])
        for k in ("inicio_tramo", "fin_tramo"):
            f["properties"][k] = (f["properties"].get(k) or "").strip()
    json.dump(res, open(os.path.join(OUT, "reservas.geojson"), "w"), ensure_ascii=False, separators=(",", ":"))

    inv = icv("Invasoras.Cyprinus")  # todas las cuadrículas del anexo III, con lista de especies
    for f in inv["features"]:
        round_geom(f["geometry"])
        p = f["properties"]
        f["properties"] = {"utm": p["utm1"], "especies": [s.strip() for s in p["especie"].split(";")]}
    json.dump(inv, open(os.path.join(OUT, "invasoras_anexo3.geojson"), "w"), ensure_ascii=False, separators=(",", ":"))
    print("  zpc", len(zpc["features"]), "reservas", len(res["features"]), "cuadrículas invasoras", len(inv["features"]))

    tr_path = os.path.join(CACHE, "tramos_raw.json")
    if os.path.exists(tr_path):
        tramos = []
        for t in json.load(open(tr_path)):
            cod, name = t.get("codTramo", ""), t.get("tramo", "")
            parts = cod.split(" ")
            if len(parts) > 1 and not parts[0][0].isdigit():  # texto del nombre que cayó en la columna del código
                name, cod = " ".join(parts[:-1]) + " " + name, parts[-1]
            if name == cod:
                name = ""
            ap = t.get("aprov", "")
            nota = None
            if ap[:2].strip().isdigit():
                nota, ap = ap.split(" ", 1)
            tramos.append({
                "id": int(t["id"]), "demarcacion": t.get("demarcacion"), "tipo": t.get("tipoMasa"),
                "masa": t.get("masa"), "masaKey": norm(t.get("masa")), "cod": cod, "nombre": name.strip(),
                "inicio": t.get("inicio", ""), "fin": t.get("fin", ""), "vocacion": t.get("vocacion"),
                "regimen": t.get("regimen"), "aprov": ap, "nota": nota,
            })
        tramos.sort(key=lambda t: t["id"])
        json.dump(tramos, open(os.path.join(OUT, "tramos.json"), "w"), ensure_ascii=False, separators=(",", ":"))
        print("  tramos anexo I:", len(tramos))
    else:
        print("  AVISO: falta cache/tramos_raw.json (ejecuta scripts/tramos.mjs)")

    # normativa oficial de otras comunidades (cotos, sin muerte, vedados, zona truchera)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import normas
    normas.main()

    json.dump({"generado": time.strftime("%Y-%m-%d")}, open(os.path.join(OUT, "meta.json"), "w"))


if __name__ == "__main__":
    main()
