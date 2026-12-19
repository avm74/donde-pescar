"""Comprueba que los datos recién generados son razonables comparándolos con los publicados (git HEAD).
Falla (exit 1) si alguna fuente parece haber devuelto datos vacíos o muy incompletos."""
import json, os, subprocess, sys

def old(path):
    try:
        return json.loads(subprocess.run(["git", "show", f"HEAD:{path}"], capture_output=True, check=True).stdout)
    except Exception:
        return None

def new(path):
    return json.load(open(path))

errors = []
def check(name, n_new, n_old, ratio=0.8):
    ok = n_old is None or n_new >= n_old * ratio
    print(f"{'OK ' if ok else 'MAL'} {name}: {n_new} (antes {n_old})")
    if not ok:
        errors.append(name)

# Observaciones: zonas por especie (toda España) y por comunidad
idx_new, idx_old = new("web/data/regiones.json"), old("web/data/regiones.json")
def totals(idx):
    sp, reg = {}, {}
    for r, info in idx["regions"].items():
        reg[r] = sum(info["n"].values())
        for s, n in info["n"].items():
            sp[s] = sp.get(s, 0) + n
    return sp, reg
sp_new, reg_new = totals(idx_new)
sp_old, reg_old = totals(idx_old) if idx_old else ({}, {})
for s in idx_new["species"]:
    check(f"zonas de {s}", sp_new.get(s, 0), sp_old.get(s))
for s in sp_old:
    if s not in idx_new["species"]:
        errors.append(f"falta la especie {s}"); print("MAL falta", s)
for r in sorted(set(reg_new) | set(reg_old)):
    check(f"zonas en {r}", reg_new.get(r, 0), reg_old.get(r))
    if r in reg_new and not os.path.exists(f"web/data/obs/{r}.json"):
        errors.append(f"falta obs/{r}.json"); print("MAL falta obs de", r)

# Comunidades (límites)
check("límites de comunidades", len(new("web/data/ccaa.geojson")["features"]), None)
if len(new("web/data/ccaa.geojson")["features"]) < 19:
    errors.append("límites de comunidades")

# Capas de la Comunitat Valenciana (ICV)
for f in ["zonas_controladas", "reservas", "invasoras_anexo3"]:
    p = f"web/data/{f}.geojson"
    prev = old(p)
    check(f, len(new(p)["features"]), len(prev["features"]) if prev else None, 0.9)

# Normativa de otras comunidades (scripts/normas.py)
for p in sorted(os.listdir("web/data/normas")) if os.path.isdir("web/data/normas") else []:
    prev = old(f"web/data/normas/{p}")
    cur = new(f"web/data/normas/{p}")
    size = lambda d: len(d["features"]) + len(d.get("tramos", [])) + len(d.get("cotos", []))
    check(f"normas {p}", size(cur), size(prev) if prev else None, 0.9)
    if not size(cur):
        errors.append(f"normas {p} vacía")

if errors:
    print("\nDatos sospechosos, no se publican:", ", ".join(errors)); sys.exit(1)
print("\nDatos correctos.")
