"""Comprueba que los datos recién generados son razonables comparándolos con los publicados (git HEAD).
Falla (exit 1) si alguna fuente parece haber devuelto datos vacíos o muy incompletos."""
import json, subprocess, sys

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

o_new, o_old = new("web/data/observaciones.json"), old("web/data/observaciones.json") or {}
for sp, d in o_new.items():
    prev = o_old.get(sp, {}).get("zones")
    check(f"zonas de {sp}", len(d.get("zones", [])), len(prev) if prev is not None else None)
for sp in o_old:
    if sp not in o_new:
        errors.append(f"falta la especie {sp}"); print("MAL falta", sp)
for f in ["zonas_controladas", "reservas", "invasoras_anexo3"]:
    p = f"web/data/{f}.geojson"
    prev = old(p)
    check(f, len(new(p)["features"]), len(prev["features"]) if prev else None, 0.9)

if errors:
    print("\nDatos sospechosos, no se publican:", ", ".join(errors)); sys.exit(1)
print("\nDatos correctos.")
