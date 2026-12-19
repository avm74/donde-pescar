"""Capas oficiales de normativa de pesca por comunidad -> web/data/normas/<id>.geojson

Cada elemento lleva en properties:
  t   tipo: coto | control | exp | cys | vedado | truchera
  n   nombre oficial del tramo
  cod código oficial
  d   descripción oficial (recortada)
  a   acceso (si lo hay)

Se puede ejecutar solo:  python3 scripts/normas.py
"""
import json, math, os, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "data", "normas")
UA = {"User-Agent": "donde-pescar/1.0"}
TOL = 0.00015  # simplificación de trazados: unos 15 m


def fetch_json(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.load(r)
        except Exception as e:
            print("  reintento", i + 1, e)
            time.sleep(5 * (i + 1))
    raise RuntimeError("no responde: " + url)


def dp(pts, tol):
    """Douglas-Peucker sobre [[lon,lat],…]"""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy)
    best, bi = -1, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        d = abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / L if L else math.hypot(p[0] - a[0], p[1] - a[1])
        if d > best:
            best, bi = d, i
    if best <= tol:
        return [a, b]
    return dp(pts[: bi + 1], tol)[:-1] + dp(pts[bi:], tol)


def simplify(c):
    if isinstance(c[0][0], list):
        return [simplify(x) for x in c]
    return [[round(x, 5), round(y, 5)] for x, y in dp(c, TOL)]


def clean(s, n=600):
    s = " ".join(str(s or "").split())
    if s in ("None", "sin dato"):
        return ""
    s = s.split("Otra información de interés")[0].strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


# ---------- Comunidad de Madrid (IDEM, Orden 815/2026) ----------
MAD_WFS = "https://idem.comunidad.madrid/geoidem/Zonas/ows"
MAD_LAYERS = {  # capa -> tipo
    "IDEM_MA_PESCA_COTOS": "coto",
    "IDEM_MA_PESCA_CONTROL": "control",
    "IDEM_MA_PESCA_EXPERIM": "exp",
    "IDEM_MA_PESCA_CYS": "cys",
    "IDEM_MA_PESCA_CYS_PRS": "cys",
    "IDEM_MA_PESCA_VEDADOS": "vedado",
    "IDEM_MA_PESCA_VEDA_CUEN": "vedado",
    "IDEM_MA_PESCA_ZTRUCHERA": "truchera",
}


def madrid():
    feats, counts = [], {}
    for layer, t in MAD_LAYERS.items():
        q = urllib.parse.urlencode({"service": "WFS", "version": "1.1.0", "request": "GetFeature", "typeName": "Zonas:" + layer,
                                    "outputFormat": "application/json", "srsName": "EPSG:4326"})
        fc = fetch_json(MAD_WFS + "?" + q)
        counts[layer] = len(fc["features"])
        for f in fc["features"]:
            g, p = f.get("geometry"), f["properties"]
            if not g:
                continue
            feats.append({"type": "Feature", "geometry": {"type": g["type"], "coordinates": simplify(g["coordinates"])},
                          "properties": {"t": t, "n": " ".join(str(p.get("DS_NOMBRE") or "").split()), "cod": p.get("DS_CODIGO") or "",
                                         "d": clean(p.get("DS_DESCRIPCION")), "a": clean(p.get("DS_ACCESO"), 200)}})
    print("  Madrid:", ", ".join(f"{k.replace('IDEM_MA_PESCA_', '').lower()} {v}" for k, v in counts.items()))
    return {"type": "FeatureCollection", "fuente": "IDEM Comunidad de Madrid · Orden 815/2026", "features": feats}


REGIONS = {"mad": madrid}


def main(only=None):
    os.makedirs(OUT, exist_ok=True)
    for r, fn in REGIONS.items():
        if only and r not in only:
            continue
        print(f"Normativa {r}…")
        fc = fn()
        path = os.path.join(OUT, f"{r}.geojson")
        json.dump(fc, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"  {len(fc['features'])} elementos, {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    import sys
    main(sys.argv[1:] or None)
