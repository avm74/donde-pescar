#!/usr/bin/env python3
"""Sitúa en el mapa los tramos del anexo I (que la orden solo describe con texto).

Para cada tramo busca sus dos extremos ("Pie de presa de Benagéber", "Puente Barchel (Chelva)",
"Confluencia con el barranco de la Maimona", "Entrada en la Comunitat"…) en OpenStreetMap y
sigue el río entre ellos. Los embalses enteros se dibujan con su polígono.

Es una aproximación: cada tramo lleva su precisión y la app lo indica.
Entrada: web/data/tramos.json, cache/osm_q1.json (ríos), osm_q2.json (puntos con nombre),
         osm_q3.json (límite de la Comunitat), osm_water.json (embalses).
Salida:  web/data/tramos_geo.geojson
Uso:     python3 scripts/tramos_geo.py [--check]   (--check compara con los cotos oficiales)
"""
import heapq, json, math, os, re, sys, unicodedata
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = lambda f: os.path.join(ROOT, "cache", f)
W = lambda f: os.path.join(ROOT, "web", "data", f)


def km(a, b):
    x = math.radians(b[1] - a[1]) * math.cos(math.radians((a[0] + b[0]) / 2))
    return 6371 * math.hypot(x, math.radians(b[0] - a[0]))


def canon(s):
    s = re.sub(r"[«»\"'’`´.,;:()\-–/]", " ", s or "")
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", s).strip()


PREFIX = re.compile(r"^(rio|riu|riu de|riu d|barranco|barranco de|barranco del|barranc|barranc de|barranc del|rambla|rambla de|rambla del|"
                    r"arroyo|arroyo de|arroyo del|embalse|embalse de|embalse del|embassament|embassament de|pantano de|canal|canal de|"
                    r"canal del|acequia|sequia|pantano del|panta|panta de|panta d|de|del|de la|d|el|la|els|les|l)\s+")


def core(name):
    n = canon(name)
    for _ in range(3):
        n = PREFIX.sub("", n)
    return n


RES_ALIAS = {"sitjar": "sichar", "arenos": "arenoso", "cortes ii": "cortes de pallas", "elx": "elx"}
ALIAS = {"mijares": ["millars"], "jucar": ["xuquer"], "cabriel": ["cabriol"], "turia": ["turia", "guadalaviar"],
         "serpis": ["serpis", "alcoi"], "vinalopo": ["vinalopo"], "albaida": ["albaida"], "bergantes": ["bergants"],
         "cervol": ["cervol"], "palancia": ["palancia"], "segura": ["segura"], "senia": ["senia", "la senia"],
         "reatillo": ["reatillo", "sot"], "tuejar": ["tuejar", "chelva"], "vaca": ["vaca", "xeraco"], "xalo": ["xalo", "gorgos"],
         "viuda": ["viuda", "rambla de la viuda"], "girona": ["girona", "gorgos"]}


def variants(name):
    """Un nombre de la orden puede traer alternativas: 'Vaca o Xeraco', 'Reatillo/Sot', 'Viuda (de la)'."""
    base = canon(name)
    parts = re.split(r"\s+o\s+|\s{2,}", base)
    out = []
    for p in parts + [base]:
        k = core(p)
        if k:
            out += [k] + ALIAS.get(k, [])
    if "viuda" in base:
        out.append("viuda")
    return list(dict.fromkeys(out))


def same_river(k, osmname):
    c = core(osmname)
    return c == k or c in ALIAS.get(k, []) or k in ALIAS.get(c, [])

# ---------- datos ----------
tramos = json.load(open(W("tramos.json")))
ways = [e for e in json.load(open(C("osm_q1.json")))["elements"] if e.get("geometry")]
points = []
for e in json.load(open(C("osm_q2.json")))["elements"]:
    c = (e["lat"], e["lon"]) if "lat" in e else ((e["center"]["lat"], e["center"]["lon"]) if "center" in e else None)
    if c and e.get("tags", {}).get("name"):
        t = e["tags"]
        kind = "place" if "place" in t else ("weir" if t.get("waterway") in ("weir", "dam") else ("water" if t.get("natural") == "water" else "feature"))
        points.append((canon(t["name"]), core(t["name"]), c, kind))
water = json.load(open(C("osm_water.json")))["elements"]
bound = json.load(open(C("osm_q3.json")))["elements"][0]
roads = defaultdict(list)
for e in json.load(open(C("osm_roads.json")))["elements"]:
    for r in e["tags"].get("ref", "").split(";"):
        roads[r.strip()].append([(g["lat"], g["lon"]) for g in e.get("geometry", [])])


def rings_from_ways(seglist):
    """Une trozos de línea en anillos cerrados (para relaciones multipolígono)."""
    segs = [list(s) for s in seglist if len(s) > 1]
    rings = []
    while segs:
        ring = segs.pop(0)
        changed = True
        while ring[0] != ring[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]:
                    ring += s[1:]
                elif s[-1] == ring[-1]:
                    ring += s[::-1][1:]
                elif s[-1] == ring[0]:
                    ring = s[:-1] + ring
                elif s[0] == ring[0]:
                    ring = s[::-1][:-1] + ring
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        if len(ring) > 3:
            rings.append(ring)
    return rings


CV = rings_from_ways([[(g["lat"], g["lon"]) for g in m["geometry"]] for m in bound["members"] if m.get("role") == "outer" and m.get("geometry")])


def in_ring(p, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        (yi, xi), (yj, xj) = ring[i], ring[j]
        if (yi > p[0]) != (yj > p[0]) and p[1] < (xj - xi) * (p[0] - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def in_cv(p):
    return sum(in_ring(p, r) for r in CV) % 2 == 1


reservoirs = []  # (core name, [rings])
for e in water:
    name = e["tags"].get("name:es") or e["tags"].get("name", "")
    if e["type"] == "way":
        g = [(p["lat"], p["lon"]) for p in e["geometry"]]
        rings = [g] if g[0] == g[-1] else []
    else:
        rings = rings_from_ways([[(p["lat"], p["lon"]) for p in m.get("geometry", [])] for m in e.get("members", []) if m.get("role") == "outer"])
    if rings:
        reservoirs.append((core(name), rings, name))


# ---------- grafo de un río ----------
class River:
    def __init__(self, masa):
        names = set(variants(masa))
        sel = [w for w in ways if core(w["tags"]["name"]) in names and w["tags"]["waterway"] == "river"]
        if not sel:
            sel = [w for w in ways if core(w["tags"]["name"]) in names]
        self.ok = bool(sel)
        self.names = names
        self.adj = defaultdict(dict)
        self.out = defaultdict(set)
        self.inn = defaultdict(set)
        for w in sel:
            pts = [(round(g["lat"], 6), round(g["lon"], 6)) for g in w["geometry"]]
            for a, b in zip(pts, pts[1:]):
                d = km(a, b)
                self.adj[a][b] = self.adj[b][a] = d
                self.out[a].add(b)
                self.inn[b].add(a)
        self.nodes = list(self.adj)
        if not self.ok:
            return
        # rango aguas abajo (orden topológico; los ríos de OSM van en el sentido de la corriente)
        indeg = {n: len(self.inn[n]) for n in self.nodes}
        q = [n for n in self.nodes if indeg[n] == 0]
        self.rank, r = {}, 0
        while q:
            n = q.pop()
            self.rank[n] = r
            r += 1
            for m in self.out[n]:
                indeg[m] -= 1
                if indeg[m] == 0:
                    q.append(m)
        for n in self.nodes:
            self.rank.setdefault(n, r)
        # eje principal: el recorrido más largo aguas abajo (nacimiento -> desembocadura)
        up, best = {}, {}
        for n in sorted(self.nodes, key=lambda n: self.rank[n]):
            up.setdefault(n, 0.0)
            for m in self.out[n]:
                if self.rank[m] > self.rank[n] and up[n] + self.adj[n][m] > up.get(m, -1):
                    up[m] = up[n] + self.adj[n][m]
                    best[m] = n
        sinks = [n for n in self.nodes if not self.out[n]] or self.nodes
        self.sink = max(sinks, key=lambda n: up.get(n, 0))
        chain, n = [self.sink], self.sink
        while n in best:
            n = best[n]
            chain.append(n)
        self.source = chain[-1]
        self.main = chain[::-1]
        self.main_idx = {n: i for i, n in enumerate(self.main)}

    def dijkstra(self, a, target=None):
        dist, q = {a: 0}, [(0, a)]
        prev = {}
        while q:
            d, n = heapq.heappop(q)
            if n == target:
                break
            if d > dist.get(n, 1e18):
                continue
            for m, w in self.adj[n].items():
                nd = d + w
                if nd < dist.get(m, 1e18):
                    dist[m] = nd
                    prev[m] = n
                    heapq.heappush(q, (nd, m))
        self._prev = prev
        return dist

    def path(self, a, b):
        dist = self.dijkstra(a, b)
        if b not in dist:
            return None
        p, n = [b], b
        while n != a:
            n = self._prev[n]
            p.append(n)
        return p[::-1]

    def nearest(self, pt, maxkm):
        best, bd = None, maxkm
        for n in self.nodes:
            if abs(n[0] - pt[0]) < 0.05 and abs(n[1] - pt[1]) < 0.06:
                d = km(n, pt)
                if d < bd:
                    best, bd = n, d
        return best, bd

    def near_set(self, rings, maxkm=0.25):
        out = []
        for ring in rings:
            for p in ring[::2]:
                for n in self.nodes:
                    if abs(n[0] - p[0]) < 0.004 and abs(n[1] - p[1]) < 0.005 and km(n, p) < maxkm:
                        out.append(n)
            # nodos del río dentro del embalse
            lat = [p[0] for p in ring]
            lon = [p[1] for p in ring]
            for n in self.nodes:
                if min(lat) <= n[0] <= max(lat) and min(lon) <= n[1] <= max(lon) and in_ring(n, ring):
                    out.append(n)
        return out

    def cross(self, line):
        """Nodos del río donde una línea (carretera) lo cruza."""
        out = []
        la = [p[0] for p in line]
        lo = [p[1] for p in line]
        box = (min(la) - 0.01, max(la) + 0.01, min(lo) - 0.01, max(lo) + 0.01)
        for a in self.nodes:
            if not (box[0] <= a[0] <= box[1] and box[2] <= a[1] <= box[3]):
                continue
            for b in self.out[a]:
                for p, q in zip(line, line[1:]):
                    if seg_x(a, b, p, q):
                        out.append(a if km(a, p) < km(b, p) else b)
        return out

    def crossings(self):
        """Puntos del eje principal donde el río entra (+1) o sale (-1) de la Comunitat.
        Se ignoran los tramos de menos de 2 km dentro o fuera (ríos que siguen la frontera)."""
        if hasattr(self, "_cr"):
            return self._cr
        flags = [in_cv(n) for n in self.main]
        runs, start = [], 0
        for i in range(1, len(flags) + 1):
            if i == len(flags) or flags[i] != flags[start]:
                L = sum(km(a, b) for a, b in zip(self.main[start:i], self.main[start + 1:i + 1]))
                runs.append([flags[start], start, i, L])
                start = i
        merged = []
        for r in runs:
            if merged and (r[3] < 2 or merged[-1][0] == r[0]):
                merged[-1][2], merged[-1][3] = r[2], merged[-1][3] + r[3]
            else:
                merged.append(r)
        self._cr = [(r[1], 1 if r[0] else -1) for r in merged[1:]]
        return self._cr


GENERIC = set("el la los las l els les de del d y en puente pont azud assut presa central electrica hidroelectrica fabrica pozo pou "
              "charco toll molino moli fuente font casa mas masia camino cami barranco barranc rambla rio riu nuevo nueva viejo vieja "
              "alto alta bajo baja san santa".split())


def specific(name):
    return [w for w in name.split() if w not in GENERIC and len(w) > 2]


def seg_x(a, b, c, d):
    def o(p, q, r):
        return (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1])
    return (o(a, b, c) > 0) != (o(a, b, d) > 0) and (o(c, d, a) > 0) != (o(c, d, b) > 0)


rivers = {}


def river_for(key):
    if key not in rivers:
        rivers[key] = River(key)
    return rivers[key]


# ---------- extremos ----------
def find_reservoir(name):
    """name: texto tras 'embalse de'. Prueba con 1, 2 y 3 palabras y exige nombre exacto."""
    words = core(name).split()
    for n in (3, 2, 1):
        k = " ".join(words[:n])
        k = RES_ALIAS.get(k, k)
        if len(k) < 3:
            continue
        cands = [r for r in reservoirs if r[0] == k]
        if cands:
            return cands[0]
    return None


RES_RE = re.compile(r"(?:embalse|pantano|embassament|presa)\s+(?:de\s+|del\s+|de l\s+)?([a-z][a-z ]*)")
CONF_RE = re.compile(r"confluencia\s+(?:con\s+)?(?:el\s+|la\s+|los\s+)?(?:rio|riu|barranco|barranc|rambla|arroyo)?\s*(?:de\s+|del\s+|de la\s+|d\s+)?([a-z][a-z ]+?)(?:\s+y\b|$)")


def resolve(text, rv, role):
    """Devuelve (nodo, calidad) o (None, motivo)."""
    t = canon(text)
    if not t:
        return None, "vacío"
    if t.startswith("nacimiento"):
        return rv.source, "alta"
    if t.startswith("desembocadura") or t in ("mar", "el mar") or t.startswith("mar "):
        return rv.sink, "alta"
    m = re.search(r"entrada en el termino municipal de (.+)$", t)
    if m:
        pn, _ = node_for_place(m.group(1), rv)
        ents = [rv.main[i] for i, sg in rv.crossings() if sg == 1]
        if pn and ents:
            e = min(ents, key=lambda c: km(c, pn))
            if km(e, pn) < 10:
                return e, "alta"
    if ("entrada" in t or "salida" in t or "limite con" in t) and ("comunitat" in t or "comunidad" in t or "provincia" in t or "rincon de ademuz" in t or "aragon" in t or "castilla" in t or "cataluna" in t):
        cr = rv.crossings()
        want = 1 if "entrada" in t else -1
        cands = [i for i, s in cr if s == want]
        if cands:
            i = cands[0] if want == 1 else cands[-1]
            if "salida del rincon" in t or "entrada en el rincon" in t:
                ins = [i for i, s in cr if s == 1]
                outs = [i for i, s in cr if s == -1]
                if "entrada" in t and ins:
                    i = ins[0]
                elif outs and ins:
                    i = next((o for o in outs if o > ins[0]), outs[0])
            return rv.main[i], "alta"
    m = RES_RE.search(t)
    if m and not t.startswith("pozo"):
        res = find_reservoir(m.group(1))
        if res:
            ns = rv.near_set(res[1])
            if ns:
                up = min(ns, key=lambda n: rv.rank[n])
                down = max(ns, key=lambda n: rv.rank[n])
                if "cola" in t:
                    return up, "alta"
                if "presa" in t or "pie" in t:
                    return down, "alta"
                return (up if role == "start" else down), "alta"
    m = CONF_RE.search(t)
    if m:
        k = core(m.group(1).split(" o ")[0])
        other = [w for w in ways if same_river(k, w["tags"]["name"]) and not any(same_river(v, w["tags"]["name"]) for v in rv.names)]
        best, bd = None, 0.4
        for w in other:
            for g in w["geometry"][::1]:
                n, d = rv.nearest((g["lat"], g["lon"]), bd)
                if n and d < bd:
                    best, bd = n, d
        if best:
            return best, "alta"
    m = re.search(r"limite entre los terminos municipales de (.+?) y (.+?)$", t)
    if m:
        a, _ = node_for_place(m.group(1), rv)
        b, _ = node_for_place(m.group(2), rv)
        if a and b:
            p = rv.path(a, b)
            if p:
                return p[len(p) // 2], "media"
    # puentes de carretera: cruce del río con la carretera de esa referencia
    m = re.search(r"\b(ap|a|n|cv|v)\s+(\d+)\b", t)
    if m and ("puente" in t or "pont" in t or t.startswith(m.group(0)) or "carretera" in t):
        ref = f"{m.group(1).upper()}-{m.group(2)}"
        cands = []
        for w in roads.get(ref, []):
            for n in rv.cross(w):
                if all(km(n, c) > 0.5 for c in cands):
                    cands.append(n)
        if cands:
            town = re.search(r"\(([^)]+)\)", text)
            if town and len(cands) > 1:
                tn, _ = node_for_place(town.group(1), rv)
                if tn:
                    return min(cands, key=lambda c: km(c, tn)), "alta"
            return cands, "alta"
    # rasgos con nombre (azud, puente, presa, charco…) mencionados en el texto, y si no, pueblos
    best = None
    for full, cr, c, kind in points:
        if (kind == "water" and not full.startswith(("charco", "toll", "pozo", "gorg"))) or len(full) < 5 or not specific(full):
            continue
        sp = specific(full)
        if re.search(r"\b" + re.escape(full) + r"\b", t) or (sum(map(len, sp)) >= 6 and all(re.search(r"\b" + re.escape(w) + r"\b", t) for w in sp)):
            score = (kind != "place", len(full))
            if best is None or score > best[0]:
                n, d = rv.nearest(c, 1.2 if kind != "place" else 5.0)
                if n:
                    best = (score, n, kind)
    if best:
        return best[1], ("alta" if best[2] != "place" else "media")
    return None, "sin localizar"


def node_for_place(name, rv):
    k = canon(name)
    cands = [(c, kind) for full, cr, c, kind in points if full == k and kind == "place"]
    for c, _ in cands:
        n, d = rv.nearest(c, 5.0)
        if n:
            return n, d
    return None, None


# ---------- construir ----------
def simplify(path, step=3):
    return [path[0]] + path[1:-1][::step] + [path[-1]]


features, stats, misses = [], defaultdict(int), []
for t in tramos:
    props = {k: t[k] for k in ("cod", "masa", "inicio", "fin", "aprov", "regimen", "vocacion", "tipo")}
    ini, fin = canon(t["inicio"]), canon(t["fin"])
    # embalse completo: polígono
    if ini == fin and re.search(r"\b(embalse|embassament|pantano)\b", ini):
        m = RES_RE.search(ini)
        res = find_reservoir(m.group(1)) if m else None
        if res:
            rings = [[[round(p[1], 5), round(p[0], 5)] for p in r] for r in res[1]]
            features.append({"type": "Feature", "geometry": {"type": "MultiPolygon", "coordinates": [[r] for r in rings]},
                             "properties": {**props, "precision": "alta", "forma": "embalse"}})
            stats["embalse"] += 1
            continue
    if t["tipo"] != "Río" and t["tipo"] != "Rambla" and t["tipo"] != "Barranco" and t["tipo"] != "Arroyo":
        stats["tipo no lineal"] += 1
        continue
    key = t["masa"]
    rv = river_for(key)
    if not rv.ok:
        stats["río no encontrado en OSM"] += 1
        misses.append((t["cod"], t["masa"], "río", key))
        continue
    a, qa = resolve(t["inicio"], rv, "start")
    b, qb = resolve(t["fin"], rv, "end")
    # varios cruces posibles con una carretera: el más cercano al otro extremo (y no el mismo punto)
    if isinstance(a, list) and isinstance(b, list):
        a, b = a[0], b[-1]
    if isinstance(a, list):
        a = min([c for c in a if km(c, b) > 0.3] or a, key=lambda c: km(c, b)) if b else None
    if isinstance(b, list):
        b = min([c for c in b if km(c, a) > 0.3] or b, key=lambda c: km(c, a)) if a else None
    if not a or not b:
        stats["extremo sin localizar"] += 1
        misses.append((t["cod"], t["masa"], "extremo", t["inicio"] if not a else t["fin"]))
        continue
    p = rv.path(a, b)
    if not p or len(p) < 2 or km(a, b) < 0.2:
        stats["tramo degenerado"] += 1
        continue
    length = sum(km(x, y) for x, y in zip(p, p[1:]))
    if length > 60 or length > 4 * km(a, b) + 10:
        stats["tramo descartado por longitud"] += 1
        misses.append((t["cod"], t["masa"], "longitud", f"{length:.0f} km"))
        continue
    q = "alta" if qa == qb == "alta" else "media"
    features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": [[round(n[1], 5), round(n[0], 5)] for n in simplify(p)]},
                     "properties": {**props, "precision": q, "forma": "rio", "km": round(length, 1)}})
    stats["río " + q] += 1

# ---------- filtros de seguridad ----------
# Mejor no pintar un tramo que pintarlo mal: un "libre" mal trazado podría caer sobre un vedado.
official = []
for f in json.load(open(W("zonas_controladas.geojson")))["features"] + json.load(open(W("reservas.geojson")))["features"]:
    for poly in f["geometry"]["coordinates"]:
        ring = [(c[1], c[0]) for c in poly[0]]
        la = [p[0] for p in ring]
        lo = [p[1] for p in ring]
        official.append((ring, (min(la), max(la), min(lo), max(lo))))


def in_official(pt):
    for ring, b in official:
        if b[0] - 0.002 <= pt[0] <= b[1] + 0.002 and b[2] - 0.002 <= pt[1] <= b[3] + 0.002:
            if in_ring(pt, ring) or any(km(pt, v) < 0.1 for v in ring[::2]):
                return True
    return False


lines = [f for f in features if f["properties"]["forma"] == "rio"]
drop = set()
for f in lines:
    p = f["properties"]
    if p["km"] > 35:
        drop.add(id(f)); stats["descartado: demasiado largo"] += 1
        continue
    if p["aprov"] in ("ZPL", "VP"):
        pts = [(c[1], c[0]) for c in f["geometry"]["coordinates"]]
        share = sum(in_official(x) for x in pts) / len(pts)
        if share > 0.3:
            drop.add(id(f)); stats["descartado: pisa un coto o reserva oficial"] += 1
for i, f in enumerate(lines):
    for g in lines[i + 1:]:
        if id(f) in drop or id(g) in drop or f["properties"]["aprov"] == g["properties"]["aprov"]:
            continue
        A = {tuple(c) for c in f["geometry"]["coordinates"]}
        B = {tuple(c) for c in g["geometry"]["coordinates"]}
        if len(A & B) > 0.15 * min(len(A), len(B)):
            pa, pb = f["properties"]["precision"], g["properties"]["precision"]
            for h, ph, po in ((f, pa, pb), (g, pb, pa)):
                if ph == "media" or ph == po:
                    drop.add(id(h)); stats["descartado: se solapa con otro tramo"] += 1
features = [f for f in features if id(f) not in drop]

json.dump({"type": "FeatureCollection", "features": features}, open(W("tramos_geo.geojson"), "w"), ensure_ascii=False, separators=(",", ":"))
print("Tramos:", len(tramos), "· dibujados:", len(features))
for k, v in sorted(stats.items()):
    print(f"  {k}: {v}")

if "--misses" in sys.argv:
    for m in misses:
        print("  ·", *m)

# ---------- comprobación con los cotos oficiales ----------
if "--check" in sys.argv:
    zpc = json.load(open(W("zonas_controladas.geojson")))["features"]

    def near_zpc(pt):
        for f in zpc:
            for poly in f["geometry"]["coordinates"]:
                if in_ring((pt[1], pt[0]), [(c[1], c[0]) for c in poly[0]]):
                    return True
        return False

    res = json.load(open(W("reservas.geojson")))["features"]
    zpc = zpc + res
    tot, inside = 0, 0
    for f in features:
        if f["properties"]["aprov"] in ("ZPC", "ZRA", "ZRTC") and f["properties"]["forma"] == "rio":
            cs = f["geometry"]["coordinates"]
            k = sum(near_zpc(c) for c in cs)
            tot += len(cs)
            inside += k
            print(f"  ZPC {f['properties']['cod']:>6} {f['properties']['masa'][:14]:14} {k / len(cs):5.0%} dentro del coto oficial · {f['properties']['precision']}")
    if tot:
        print(f"Coincidencia media con cotos oficiales: {inside / tot:.0%}")
