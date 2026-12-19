#!/usr/bin/env python3
"""Genera los datos estáticos de la app (carpeta web/data).

Fuentes:
  - GBIF: observaciones de cada especie en la Comunitat Valenciana (GADM ESP.10_1).
  - OpenStreetMap (Overpass): ríos y embalses con nombre, para poner nombre a cada zona.
  - ICV / Generalitat (WFS 0504_CazaPesca): zonas de pesca controlada, reservas,
    cuadrículas de especies invasoras (anexo III).
  - Tramos del anexo I (Orden 30/2016 mod. 2020): los genera scripts/tramos.mjs a partir del PDF del DOGV.

Uso: python3 scripts/build_data.py
"""
import json, math, os, sys, time, unicodedata, urllib.parse, urllib.request
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "data")
CACHE = os.path.join(ROOT, "cache")
os.makedirs(OUT, exist_ok=True)
os.makedirs(CACHE, exist_ok=True)
UA = {"User-Agent": "pesca-cv-prototype/0.1"}
OVERPASS = os.environ.get("OVERPASS", "https://maps.mail.ru/osm/tools/overpass/api/interpreter")

SPECIES = {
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
def gbif(key):
    recs, off = [], 0
    while True:
        q = urllib.parse.urlencode({"taxonKey": key, "gadmGid": "ESP.10_1", "occurrenceStatus": "PRESENT",
                                    "hasCoordinate": "true", "hasGeospatialIssue": "false", "limit": 300, "offset": off})
        d = json.loads(get("https://api.gbif.org/v1/occurrence/search?" + q, f"gbif_{key}_{off}.json"))
        for r in d["results"]:
            unc = r.get("coordinateUncertaintyInMeters")
            if unc and unc > 5000:
                continue  # demasiado imprecisa para decir "dónde"
            recs.append({
                "lat": round(r["decimalLatitude"], 5), "lon": round(r["decimalLongitude"], 5),
                "year": r.get("year"), "month": r.get("month"),
                "loc": (r.get("locality") or "").strip()[:80],
                "mun": (r.get("municipality") or "").strip().title()[:50],
                "comarca": ((r.get("gadm") or {}).get("level3") or {}).get("name", ""),
                "src": (r.get("datasetName") or r.get("institutionCode") or r.get("publishingOrgKey") or "")[:60],
                "id": r.get("key"),
            })
        off += 300
        if d.get("endOfRecords") or off >= d["count"]:
            return recs


# ---------- OSM ríos / embalses ----------
def osm_water():
    q = """[out:json][timeout:180];
(
  way["waterway"="river"]["name"](37.84,-1.53,40.80,0.55);
  way["natural"="water"]["water"="reservoir"]["name"](37.84,-1.53,40.80,0.55);
  relation["natural"="water"]["water"="reservoir"]["name"](37.84,-1.53,40.80,0.55);
);
out geom;"""
    body = get(OVERPASS, "osm_water.json", data=urllib.parse.urlencode({"data": q}).encode())
    feats = []
    for el in json.loads(body)["elements"]:
        name = el["tags"].get("name:es") or el["tags"]["name"]
        if any(w in name.lower() for w in ("delfinario", "piscina", "acuario", "oceanogr", "estanque")):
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


def km(a, b, c, d):
    x = math.radians(d - b) * math.cos(math.radians((a + c) / 2))
    y = math.radians(c - a)
    return 6371 * math.hypot(x, y)


def nearest_water(lat, lon, water, grid):
    best = (99, None, None)
    gx, gy = int(lon / 0.05), int(lat / 0.05)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for i in grid.get((gx + dx, gy + dy), ()):
                name, kind, pts = water[i]
                for p in pts:
                    if abs(p[0] - lat) < 0.05 and abs(p[1] - lon) < 0.06:
                        dd = km(lat, lon, p[0], p[1])
                        # los embalses ganan un poco: si estás junto al embalse, la zona es el embalse
                        if kind == "embalse":
                            dd *= 0.7
                        if dd < best[0]:
                            best = (dd, name, kind)
    return best if best[1] and best[0] < 3 else (None, None, None)


def build_zones(recs, water, grid):
    dlat = CELL_KM / 111.0
    cells = defaultdict(list)
    for r in recs:
        dlon = CELL_KM / (111.0 * math.cos(math.radians(r["lat"])))
        cells[(int(r["lat"] / dlat), int(r["lon"] / dlon))].append(r)
    zones = []
    for rs in cells.values():
        lat = sum(r["lat"] for r in rs) / len(rs)
        lon = sum(r["lon"] for r in rs) / len(rs)
        d, wname, wkind = nearest_water(lat, lon, water, grid)
        years = [r["year"] for r in rs if r["year"]]
        months = Counter(r["month"] for r in rs if r["month"])
        locs = Counter(r["loc"] for r in rs if r["loc"])
        muns = Counter(r["mun"] for r in rs if r["mun"])
        zones.append({
            "lat": round(lat, 5), "lon": round(lon, 5), "n": len(rs),
            "first": min(years) if years else None, "last": max(years) if years else None,
            "recent": sum(1 for y in years if y >= 2015),
            "months": {str(k): v for k, v in months.items()},
            "water": wname, "waterKind": wkind, "waterKey": norm(wname) if wname else None,
            "locality": locs.most_common(1)[0][0] if locs else "",
            "mun": muns.most_common(1)[0][0] if muns else "",
            "comarca": Counter(r["comarca"] for r in rs).most_common(1)[0][0],
            "pts": [[r["lat"], r["lon"], r["year"] or 0, r["id"]] for r in rs],
        })
    zones.sort(key=lambda z: -z["n"])
    return zones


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
    print("OSM: ríos y embalses…")
    water = osm_water()
    grid = defaultdict(set)
    for i, (_, _, pts) in enumerate(water):
        for p in pts:
            grid[(int(p[1] / 0.05), int(p[0] / 0.05))].add(i)
    print(" ", len(water), "elementos de agua con nombre")

    species = {}
    for sid, key in SPECIES.items():
        recs = gbif(key)
        zones = build_zones(recs, water, grid)
        species[sid] = {"gbifKey": key, "count": len(recs), "zones": zones}
        print(f"GBIF {sid}: {len(recs)} registros, {len(zones)} zonas, {sum(1 for z in zones if z['water'])} con nombre de agua")
    json.dump(species, open(os.path.join(OUT, "observaciones.json"), "w"), ensure_ascii=False, separators=(",", ":"))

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

    json.dump({"generado": time.strftime("%Y-%m-%d")}, open(os.path.join(OUT, "meta.json"), "w"))


if __name__ == "__main__":
    main()
