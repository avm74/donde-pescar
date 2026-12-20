"""Lista de pueblos de España para las sugerencias del buscador (web/data/lugares.json).

Fuente: OpenStreetMap (nodos place=city|town|village, por bloques vía Overpass) y provincias de
Eurostat GISCO (NUTS 3). Nominatim no permite autocompletar, por eso la app usa esta lista propia.
Uso: python3 scripts/lugares.py   (las descargas se guardan en cache/lugares/)
"""
import json, math, os, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "cache", "lugares")
OUT = os.path.join(ROOT, "web", "data", "lugares.json")
NUTS3 = "https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_01M_2021_4326_LEVL_3.geojson"
UA = {"User-Agent": "donde-pescar/1.0"}
EPS = ["https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
       "https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
# bloques (lat, lon, tamaño en grados): península y Baleares, Canarias, Ceuta y Melilla
TILES = [(la, lo, 2) for la in range(36, 44, 2) for lo in range(-10, 5, 2)] + [(27, lo, 3) for lo in (-19, -16)] + [(35, -6, 1), (35, -4, 1), (35, -3, 1)]
RANK = {"city": 0, "town": 1, "village": 2}
ALT_TAGS = ["name:es", "name:ca", "name:eu", "name:gl", "name:ast", "alt_name", "official_name"]


def tile(la, lo, sz):
    f = os.path.join(CACHE, f"t_{la}_{lo}.json")
    if os.path.exists(f):
        return json.load(open(f))["elements"]
    if os.environ.get("LUGARES_PARCIAL"):  # pruebas: solo los bloques ya descargados
        return []
    q = f'[out:json][timeout:180];node[place~"^(city|town|village)$"][name]({la},{lo},{la + sz},{lo + sz});out qt;'
    for i in range(12):
        u = EPS[i % len(EPS)]
        try:
            req = urllib.request.Request(u, data=urllib.parse.urlencode({"data": q}).encode(), headers=UA)
            body = urllib.request.urlopen(req, timeout=240).read()
            d = json.loads(body)
            if d.get("remark") and not d["elements"]:
                raise RuntimeError(d["remark"][:80])
            open(f, "wb").write(body)
            print(f"  bloque {la},{lo}: {len(d['elements'])}", flush=True)
            return d["elements"]
        except Exception as e:
            print(f"  reintento {la},{lo} ({u.split('/')[2]}): {str(e)[:60]}", flush=True)
            time.sleep(10)
    raise RuntimeError(f"Overpass no responde para el bloque {la},{lo}")


def in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][:2]
        xj, yj = ring[j][:2]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def provinces():
    f = os.path.join(ROOT, "cache", "nuts3_01M.geojson")
    if not os.path.exists(f):
        urllib.request.urlretrieve(NUTS3, f)
    out = []
    for ft in json.load(open(f))["features"]:
        if ft["properties"]["CNTR_CODE"] != "ES":
            continue
        g = ft["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for p in polys:
            xs = [c[0] for c in p[0]]
            ys = [c[1] for c in p[0]]
            # nombres bilingües de GISCO: el que usa la gente al escribir va primero en la app
            name = ft["properties"]["NAME_LATN"].replace("Alicante/Alacant", "Alicante").replace("Castellón/Castelló", "Castellón") \
                .replace("Valencia/València", "Valencia").replace("Araba/Álava", "Álava")
            out.append((min(xs), min(ys), max(xs), max(ys), p, name))
    return out


def main():
    os.makedirs(CACHE, exist_ok=True)
    provs = provinces()
    pnames = sorted({p[5] for p in provs})
    seen, rows = {}, []
    for la, lo, sz in TILES:
        for e in tile(la, lo, sz):
            x, y, t = e["lon"], e["lat"], e["tags"]
            prov = next((p[5] for p in provs if p[0] <= x <= p[2] and p[1] <= y <= p[3] and in_ring(x, y, p[4][0])
                         and not any(in_ring(x, y, h) for h in p[4][1:])), None)
            if not prov:
                continue  # fuera de España (Portugal, Francia, Andorra…)
            name = " ".join(t["name"].split())
            # nombres dobles («Alicante/Alacant», «Vitoria-Gasteiz» no): cada parte también se puede buscar
            alts = {" ".join(t[k].split()) for k in ALT_TAGS if t.get(k)}
            for sep in ("/", " - "):
                if sep in name:
                    alts.update(s.strip() for s in name.split(sep))
            alts = sorted(a for a in alts if a and a != name and len(a) < 60)
            key = (name.lower(), prov)
            r = RANK[t["place"]]
            if key in seen:  # el mismo pueblo dos veces en OSM: se queda el de más rango
                prev = seen[key]
                if math.hypot(prev[2] - y, prev[3] - x) < 0.05:
                    if r < prev[4]:
                        prev[2:5] = [round(y, 4), round(x, 4), r]
                    continue
            row = [name, pnames.index(prov), round(y, 4), round(x, 4), r] + ([alts] if alts else [])
            seen[key] = row
            rows.append(row)
    rows.sort(key=lambda r: (r[4], r[0]))
    json.dump({"fuente": "© OpenStreetMap (ODbL) · provincias: Eurostat GISCO", "p": pnames, "l": rows},
              open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(rows)} lugares, {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
