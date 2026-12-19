"""Saca de la Orden de vedas de pesca de Castilla-La Mancha (PDF) los vedados, tramos sin muerte y cotos
del anexo II y los deja en scripts/data/clm_tramos.json. Se ejecuta a mano cuando sale una orden nueva:

  node scripts/pdf/pdfitems.mjs orden.pdf /tmp/items.json
  node scripts/pdf/pdflines.mjs orden.pdf /tmp/lines.json 20 48
  python3 scripts/pdf/extract_clm.py /tmp/items.json /tmp/lines.json

Las páginas y los títulos de sección (MARKS) son los de la Orden 20/2026; con otra orden hay que revisarlos."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tables import load

FUENTE = "Orden 20/2026 de vedas de pesca de Castilla-La Mancha (DOCM 12-2-2026), anexo II"
P0, P1 = 20, 48
# (página, y del título): provincia y tipo de tabla que empieza ahí
MARKS = [(20, 325, "Albacete", "vedado"), (23, 208, "Albacete", "cys"), (24, 425, "Albacete", "coto"),
         (26, 191, "Albacete", "coto"), (27, 306, "Albacete", "coto-sm"),
         (29, 478, "Ciudad Real", "vedado"), (31, 501, "Ciudad Real", "cys"),
         (32, 478, "Cuenca", "vedado"), (34, 152, "Cuenca", "coto"), (36, 417, "Cuenca", "coto-sm"),
         (38, 478, "Guadalajara", "vedado"), (42, 164, "Guadalajara", "coto"), (44, 283, "Guadalajara", "coto-sm"),
         (47, 454, "Toledo", "vedado"), (48, 226, "Toledo", None)]
STOP = {"rio", "arroyo", "embalse", "laguna", "lagunas", "de", "del", "la", "las", "los", "el", "y", "afluentes",
        "masa", "agua", "pn", "p.n.", "rambla", "barranco", "garganta", "toda", "todas", "sus", "en", "a", "o"}


def fix(s):
    "El PDF pega palabras: «delEscorial» → «del Escorial»."
    return re.sub(r"([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])", r"\1 \2", s or "").strip()


def keys_of(masa):
    import unicodedata
    s = "".join(ch for ch in unicodedata.normalize("NFD", masa) if unicodedata.category(ch) != "Mn")
    s = re.sub(r"\(.*?\)", " ", s.lower())
    s = re.sub(r"[^a-zñ ]", " ", s)
    w = [x for x in s.split() if x not in STOP and len(x) > 2]
    return w[:1]  # la primera palabra con nombre propio: en la app se exige además estar cerca de sus municipios


def section(p, y):
    cur = None
    for m in MARKS:
        if (m[0], -m[1]) <= (p, -y):
            cur = m
    return cur


def main(items, lines):
    it, rows = load(items, lines, P0, P1)
    out, head, cuenca = [], None, ""
    for r in rows:
        sec = section(r["p"], r["y1"])
        if not sec or not sec[3] or not any(r["c"]):
            continue
        prov, kind = sec[2], sec[3]
        c = [fix(x) for x in r["c"]]
        txt = " ".join(c)
        if re.search(r"Masa de agua|Río ?/ ?Masa|^Río$|Nombre ?del", txt) or (c and c[0] in ("Río", "Río/Masa", "Río /Masa")):
            if not re.search(r"\d", txt):
                head = {"kind": kind, "p": r["p"], "cols": [(r["xs"][k], r["xs"][k + 1], c[k].lower()) for k in range(len(c))]} \
                    if not head or head.get("p") != r["p"] or head.get("kind") != kind or "masa" in txt.lower() or "río" in c[0].lower() else head
                continue
        if re.match(r"^(de agua|coto|hábil)", c[0] or "") or (len(c) > 1 and c[1] in ("coto", "cotohábil")):
            continue
        if kind in ("vedado", "cys"):
            if len(c) != 5:
                continue
            if c[0]: cuenca = c[0]
            masa, lim, lon, mun = c[1], c[2], c[3], c[4]
            first = not any(q["p"] == r["p"] and q["y1"] > r["y1"] and len(q["c"]) == 5 and any(q["c"][1:]) for q in rows)
            if not masa and first and out and out[-1]["prov"] == prov:  # fila partida entre páginas
                out[-1]["lim"] += " " + lim; out[-1]["munis"] += [m for m in re.split(r",| y ", mun) if m.strip()]
                continue
            if not masa:
                continue
            parcial = bool(re.match(r"(embalse|laguna)", masa.lower())) and not re.match(r"tod[ao]s? (la|las) (masa|laguna)|embalse incluido", lim.lower())
            out.append({"prov": prov, "t": "vedado" if kind == "vedado" else "cys", "parcial": parcial, "rio": masa, "keys": keys_of(masa), "lim": lim,
                        "long": lon, "munis": [m.strip() for m in re.split(r",| y ", mun) if m.strip()],
                        "temporal": "VEDADO TEMPORAL" in lim, "refugio": "REFUGIO" in lim})
        else:
            if not head:
                continue
            cell = {}
            for k, v in enumerate(c):
                cx = (r["xs"][k] + r["xs"][k + 1]) / 2
                for x0, x1, name in head["cols"]:
                    if x0 - 2 <= cx <= x1 + 2:
                        cell[name] = (cell.get(name, "") + " " + v).strip(); break
            g = lambda *ks: next((v for n, v in cell.items() if any(k in n for k in ks)), "")
            masa, n = g("río", "masa"), g("nombre")
            if not masa or not n or re.search(r"repoblaci|concesionaria|^Masa$", n + "|" + masa) \
                    or not (g("periodo") or g("días", "dias") or g("límite", "limite")):
                continue
            out.append({"prov": prov, "t": "coto", "sm": kind == "coto-sm" or "sin muerte" in txt.lower(), "rio": masa, "keys": keys_of(masa),
                        "n": n, "periodo": g("periodo"), "dias": g("días", "dias"), "cebos": g("cebos"),
                        "lim": g("límite", "limite"), "long": g("longitud"), "obs": g("observ")})
    return out


if __name__ == "__main__":
    data = main(sys.argv[1], sys.argv[2])
    dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "clm_tramos.json")
    json.dump({"fuente": FUENTE, "tramos": data}, open(dst, "w"), ensure_ascii=False, indent=1)
    from collections import Counter
    print(Counter((d["prov"], d["t"]) for d in data))
