"""Capas oficiales de normativa de pesca por comunidad -> web/data/normas/<id>.geojson

Cada elemento lleva en properties:
  t   tipo: coto | control | exp | cys | vedado | truchera
  n   nombre oficial del tramo
  cod código oficial
  d   descripción oficial (recortada)
  a   acceso (si lo hay)

Se puede ejecutar solo:  python3 scripts/normas.py
"""
import html, io, json, math, os, re, time, urllib.parse, urllib.request, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "data", "normas")
DATA = os.path.join(ROOT, "scripts", "data")
MUNIS_FILE = os.path.join(DATA, "municipios.json")  # caché de municipios situados con Nominatim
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


# ---------- utilidades ----------
def fetch_bytes(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def utm_to_ll(huso, x, y):
    """ETRS89 / UTM (hemisferio norte) -> (lat, lon)"""
    a, f, k0 = 6378137.0, 1 / 298.257222101, 0.9996
    e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    x -= 500000.0
    m = y / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu) \
        + (151 * e1 ** 3 / 96) * math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * math.sin(8 * mu)
    n1 = a / math.sqrt(1 - e2 * math.sin(p1) ** 2)
    t1 = math.tan(p1) ** 2; c1 = ep2 * math.cos(p1) ** 2
    r1 = a * (1 - e2) / (1 - e2 * math.sin(p1) ** 2) ** 1.5
    d = x / (n1 * k0)
    lat = p1 - (n1 * math.tan(p1) / r1) * (d ** 2 / 2 - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4 / 24
                                           + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6 / 720)
    lon = (d - (1 + 2 * t1 + c1) * d ** 3 / 6 + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5 / 120) / math.cos(p1)
    return round(math.degrees(lat), 5), round((huso * 6 - 183) + math.degrees(lon), 5)


def ods_rows(data):
    """filas de la primera hoja de un .ods (lista de listas de texto)"""
    x = zipfile.ZipFile(io.BytesIO(data)).read("content.xml").decode()
    sheet = re.search(r"<table:table [^>]*>(.*?)</table:table>", x, re.S).group(1)
    rows = []
    for r in re.findall(r"<table:table-row[^>]*>(.*?)</table:table-row>", sheet, re.S):
        cells = []
        for m in re.finditer(r'<table:table-cell([^>]*?)(?:/>|>(.*?)</table:table-cell>)', r, re.S):
            rep_n = re.search(r'number-columns-repeated="(\d+)"', m.group(1))
            txt = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", m.group(2) or "")).split())
            cells += [txt] * (min(int(rep_n.group(1)), 20) if rep_n else 1)
        rows.append(cells)
    return rows


_munis = None
def muni(name, region, hint):
    """(lat, lon) de un municipio con Nominatim, con caché en scripts/data/municipios.json"""
    global _munis
    if _munis is None:
        _munis = json.load(open(MUNIS_FILE)) if os.path.exists(MUNIS_FILE) else {}
    key = f"{region}|{name}"
    if key not in _munis:
        q = urllib.parse.urlencode({"q": f"{name}, {hint}, España", "format": "jsonv2", "limit": 1, "countrycodes": "es", "featureType": "settlement"})
        time.sleep(1.1)  # normas de uso de Nominatim: como mucho 1 petición por segundo
        try:
            r = fetch_json("https://nominatim.openstreetmap.org/search?" + q)
        except Exception:
            return None
        _munis[key] = [round(float(r[0]["lat"]), 4), round(float(r[0]["lon"]), 4)] if r else None
        json.dump(dict(sorted(_munis.items())), open(MUNIS_FILE, "w"), ensure_ascii=False, indent=0)
    return _munis[key]


# ---------- Extremadura (Orden de 7-11-2022 y resoluciones posteriores) ----------
EXT_COTOS = "https://www.juntaex.es/documents/77055/5801338/Cotos_Pesca.ods"


STOP = {"rio", "arroyo", "embalse", "laguna", "lagunas", "de", "del", "la", "las", "los", "el", "y", "afluentes", "masa",
        "agua", "pn", "rambla", "barranco", "garganta", "rivera", "ribera", "charca", "toda", "todas", "sus", "en", "o", "pantano"}


def keys_of(*names):
    """Palabra clave de una masa de agua («Río Casas de Lázaro» → «casas»): la app la busca en el nombre del agua
    de cada zona y exige además que la zona esté cerca de los municipios del tramo."""
    import unicodedata
    for name in names:
        t = "".join(ch for ch in unicodedata.normalize("NFD", name or "") if unicodedata.category(ch) != "Mn")
        t = re.sub(r"\(.*?\)", " ", t.lower())
        w = [x for x in re.sub(r"[^a-z ]", " ", t).split() if x not in STOP and len(x) > 2]
        if w:
            return w[:1]
    return []


def extremadura():
    src = json.load(open(os.path.join(DATA, "ext_tramos.json")))
    feats = []
    for t in src["tradicional"]:
        lat, lon = utm_to_ll(t["huso"], t["x"], t["y"])
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]},
                      "properties": {"t": "cys", "n": f"{t['n']} ({t['mun']})", "cod": "",
                                     "d": "Tramo sin muerte de pesca tradicional: solo especies nativas, sin muerte, con un anzuelo sin arponcillo. No se permite pescar al lance (cucharilla, vinilos o pez artificial).", "a": ""}})
    tramos = []
    for t in src["tramos"]:
        pts = [m for m in (muni(x, "ext", "Extremadura") for x in t["munis"]) if m]
        tr = {"t": "cys" if t["g"] == "trucha" else "vedado", "rio": t["rio"], "keys": t["keys"], "d": f"{t['sup']} → {t['inf']}",
              "munis": t["munis"], "pts": pts}
        if t["g"] == "trucha":
            tr["meses"] = [2, 6]
            tr["nota"] = "Tramo sin muerte de trucha con temporada: abierto del 3.er domingo de marzo al 31 de julio, solo con cebos artificiales y un anzuelo sin arponcillo. El resto del año, cerrado (también sus afluentes)."
        else:
            tr["nota"] = "Vedado todo el año, afluentes incluidos."
        tramos.append(tr)
    cotos, rows = [], ods_rows(fetch_bytes(EXT_COTOS))
    hi = next(i for i, r in enumerate(rows) if any("NOMBRE" in c.upper() for c in r))
    head, rows = [h.upper() for h in rows[hi]], rows[hi:]
    col = lambda k: next(i for i, h in enumerate(head) if k in h)
    iN, iM, iA, iI, iF, iE = col("NOMBRE"), col("MUNICIPIO"), col("MASA"), col("INICIO"), col("FIN"), col("ESPECIE")
    for r in rows[1:]:
        if len(r) <= iE or not r[iN]:
            continue
        pt = muni(r[iM], "ext", "Extremadura")
        if pt:
            d = " · ".join(x for x in [f"Del {r[iI]} al {r[iF]}" if r[iI] and r[iF] else "", r[iE].lower(), r[iM]] if x)
            cotos.append({"n": r[iN], "rio": r[iA], "keys": keys_of(r[iA], r[iN]), "d": d, "lat": pt[0], "lon": pt[1]})
    print(f"  Extremadura: {len(feats)} charcas de pesca tradicional, {len(tramos)} tramos, {len(cotos)} cotos")
    return {"type": "FeatureCollection", "fuente": src["fuente"], "features": feats, "tramos": tramos, "cotos": cotos}


# ---------- Castilla-La Mancha (Orden 20/2026 de vedas; tablas del anexo II sacadas con scripts/pdf/extract_clm.py) ----------
CLM_BOX = (37.9, -5.5, 41.4, -0.85)


def clm_pt(name, prov):
    """Municipio de Castilla-La Mancha. El PDF pega palabras («Casade Uceda»): si no aparece, se prueba separándolas,
    sin «superior/inferior» y, por último, sin la provincia (hay tramos que cruzan de una provincia a otra)."""
    deglue = re.sub(r"([a-záéíóúñ])(dela|delos|delas|del|de)(?= |$)", lambda m: m[1] + " " + {"dela": "de la", "delos": "de los", "delas": "de las"}.get(m[2], m[2]), name)
    short = re.sub(r"\s+(superior|inferior|I+)$", "", name, flags=re.I)
    for n, reg, hint in [(name, "clm", f"{prov}, Castilla-La Mancha"), (deglue, "clm", f"{prov}, Castilla-La Mancha"),
                         (short, "clm", f"{prov}, Castilla-La Mancha"), (name, "clm2", "Castilla-La Mancha")]:
        p = muni(n, reg, hint)
        if p and CLM_BOX[0] <= p[0] <= CLM_BOX[2] and CLM_BOX[1] <= p[1] <= CLM_BOX[3]:
            return p
    return None


LAND_STOP = set("""Nacimiento Puente Presa Río Rio Arroyo Embalse Laguna Lagunas Molino Casa Casas Confluencia Desembocadura Límite
Limite Entrada Salida Central Ctra Carretera Azud Paraje Piscifactoría Cruce Término Toda Todas Parque Reserva Monumento Natural
Microrreserva Zona Fuente Barranco Rambla Cola Pie Puerto Cabecera Lím Sólo Solo Margen Masa Agua Aguas Estrecho Inicio Km Refugio
Vedado Temporal Charco Dique Área Recreativa Poza Provincia Ermita Pista Forestal Cortijo Junta Juntas Pol Par Puentes Hoz Sierra
Las Los La El Del De Y Incluidas Quedan Riberas Lugares Todo Entre Desde Hasta Tramo Anexo Punto Parte Faja En Comunidad Autónoma
Confederación Madrid Guadalajara Júcar Tajo Jarama Guadiela Segura Guadiana Bullaque Salado Frío""".split())


def landmarks(text, prov, pts):
    """Pueblos citados en los límites del tramo («Puente de Ctra. Tragacete / Masegosa»): ayudan cuando el municipio
    es muy grande (el de Cuenca llega a la serranía). Solo valen si quedan a menos de 40 km de los municipios del tramo."""
    out = []
    for m in re.finditer(r"\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{3,}(?:\s+(?:de|del|de la|de los)\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?)", text or ""):
        if m[1].split()[0] in LAND_STOP:
            continue
        p = muni(m[1], "clm", f"{prov}, Castilla-La Mancha")
        if p and CLM_BOX[0] <= p[0] <= CLM_BOX[2] and CLM_BOX[1] <= p[1] <= CLM_BOX[3] and p not in pts + out \
                and min(math.hypot((p[0] - q[0]) * 111, (p[1] - q[1]) * 85) for q in pts) < 40:
            out.append(p)
    return out


def castilla_la_mancha():
    src = json.load(open(os.path.join(DATA, "clm_tramos.json")))
    tramos, cotos, seen = [], [], set()
    for t in src["tramos"]:
        k = (t["prov"], t["t"], t["rio"], t.get("n", ""), t["lim"])
        if k in seen:
            continue
        seen.add(k)
        if t["t"] == "coto":
            name = re.sub(r"^(Coto ?de ?la|Puente de|Puente) ", "", t["n"])
            pt = clm_pt(name, t["prov"])
            d = " · ".join(x for x in [t["periodo"] and "Periodo: " + t["periodo"], t["dias"] and "días: " + t["dias"],
                                       t["sm"] and "sin muerte", t["lim"]] if x)
            c = {"n": t["n"], "rio": t["rio"], "keys": keys_of(t["rio"], t["n"]), "d": d, "prov": t["prov"], "sm": t["sm"]}
            if pt:
                c["lat"], c["lon"] = pt
            cotos.append(c)
            continue
        pts = [p for p in (clm_pt(re.sub(r"\s*\(.*?\)", "", m), t["prov"]) for m in t["munis"]) if p]
        if not pts or not t["keys"]:
            continue
        pts += landmarks(t["lim"], t["prov"], pts)
        nota = ("Vedado temporal: del 1 de octubre al 31 de marzo." if t["temporal"] else
                "Refugio de pesca: prohibido pescar y bañarse." if t["refugio"] else
                "Vedado: no se puede pescar." if t["t"] == "vedado" else
                "Tramo de pesca sin muerte: devuelve al agua todas las capturas.")
        tr = {"t": t["t"], "rio": t["rio"], "keys": t["keys"], "d": t["lim"], "munis": t["munis"], "pts": pts, "nota": nota,
              "prov": t["prov"], "parcial": t.get("parcial") or "Ruidera" in t["rio"]}
        if t["temporal"]:
            tr["meses"] = [3, 8]  # abierto de abril a septiembre
        tramos.append(tr)
    print(f"  Castilla-La Mancha: {len(tramos)} tramos, {len(cotos)} cotos ({sum('lat' in c for c in cotos)} situados)")
    return {"type": "FeatureCollection", "fuente": src["fuente"], "features": [], "tramos": tramos, "cotos": cotos}



# ---------- Castilla y León (Orden MAV/1570/2024 y planes de pesca: capas oficiales de la IDECyL) ----------
CYL_WFS = "https://idecyl.jcyl.es/geoserver/ows"
CYL_T = {"AAL": None, "AAL_E": None, "REFUG": "vedado", "COTOP": "coto", "EDS": "eds", "AREC": "arec", "ARE": "are", "APP": "priv"}
MES = {m: i for i, m in enumerate("enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split())}
CYL_TOL = 0.0005  # unos 50 m: la capa trae casi un millón de vértices


def cyl_wfs(layer, sort):
    q = urllib.parse.urlencode({"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": "pesca:" + layer,
                                "outputFormat": "application/json", "srsName": "CRS:84", "sortBy": sort})
    return fetch_json(CYL_WFS + "?" + q)["features"]


def cyl_simplify(c):
    if isinstance(c[0][0], list):
        return [cyl_simplify(x) for x in c]
    return [[round(q[0], 4), round(q[1], 4)] for q in dp([q[:2] for q in c], CYL_TOL)]


def mes_of(txt):
    m = re.search(r"de (\w+)$", (txt or "").strip())
    return MES.get(m.group(1).lower()) if m else None


def nv(v):
    v = " ".join(str(v if v is not None else "").split())
    return "" if v in ("None", "0", "0.0", "Sin dato") else v


def castilla_y_leon():
    feats, otras, counts = [], [], {}
    for f in cyl_wfs("pesca_cyl_tramos_v", "fid"):
        g, p = f.get("geometry"), f["properties"]
        if not g:
            continue
        mod = p.get("modalidad") or ""
        t = CYL_T.get(p.get("carfo"), None)
        if t is None:  # aguas de acceso libre
            t = "cys" if mod == "Sin Muerte" else "libre"
        counts[t] = counts.get(t, 0) + 1
        per = [(p.get("per1_pec_i"), p.get("per1_pec_f")), (p.get("per2_pec_i"), p.get("per2_pec_f"))]
        per = [(a, b) for a, b in per if nv(a) and nv(b)]
        mm = [[mes_of(a), mes_of(b)] for a, b in per]
        if not mm or mm == [[0, 11]] or any(None in x for x in mm):
            mm = None
        def tx(v):  # textos largos repetidos: van una vez en fc.otras y cada tramo guarda su número
            v = nv(v)
            if not v:
                return None
            if v not in otras:
                otras.append(v)
            return otras.index(v)
        props = {"t": t, "n": " ".join(str(p.get("etiqueta") or p.get("nombr_tram") or "").split()), "cod": p.get("codigo") or "",
                 "d": " → ".join(x for x in (nv(p.get("lim_superi")), nv(p.get("lim_inferi"))) if x),
                 "rio": nv(p.get("rio_mas_a")), "tru": p.get("truchera") == "Aguas trucheras", "mod": mod,
                 "per": " y ".join(f"{a} – {b}" for a, b in per), "mm": mm,
                 "dsm": nv(p.get("dp1_pec_sm")), "dcm": nv(p.get("dp1_pec_cm")),
                 "trc": f"Mín. {p['truch_cm']} cm · {p['truch_cup_']} al día" if nv(p.get("truch_cup_")) else "",
                 "canas": p.get("n_canas") or 0,
                 "csm": tx(p.get("cebos_sm")), "cpe": tx(p.get("cys_dcm_pe")), "cpr": tx(p.get("cys_dcm_pr")),
                 "o": tx(p.get("otras_limi")), "flota": p.get("apar_flota") == "Permitido"}
        if mm is None:
            props.pop("mm")
        feats.append({"type": "Feature", "geometry": {"type": g["type"], "coordinates": cyl_simplify(g["coordinates"])},
                      "properties": {k: v for k, v in props.items() if not (v is None or v == "" or v is False)}})
    # aguas donde la carpa y el black bass se pueden pescar en todas sus modalidades (Orden FYM/339/2019)
    exo = []
    for layer, sp in (("pesca_cyl_espec_v_carpa", "carpa"), ("pesca_cyl_espec_v_bbass", "black-bass")):
        fs = cyl_wfs(layer, "zona")
        counts[sp] = len(fs)
        for f in fs:
            if f.get("geometry"):
                exo.append({"type": "Feature", "geometry": {"type": f["geometry"]["type"], "coordinates": cyl_simplify(f["geometry"]["coordinates"])},
                            "properties": {"t": "exo", "sp": sp, "n": f["properties"].get("zona") or "", "prov": f["properties"].get("provincia") or ""}})
    print("  Castilla y León:", ", ".join(f"{k} {v}" for k, v in counts.items()))
    return {"type": "FeatureCollection", "fuente": "IDECyL (Junta de Castilla y León) · Orden MAV/1570/2024 y planes de pesca",
            "otras": otras, "features": feats, "exo": exo}


REGIONS = {"mad": madrid, "ext": extremadura, "clm": castilla_la_mancha, "cyl": castilla_y_leon}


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
