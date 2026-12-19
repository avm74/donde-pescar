"""Reconstruye las tablas de un PDF a partir de textos posicionados y bordes de celda."""
import json, sys, re
from collections import defaultdict

def load(items_path, lines_path, p0, p1):
    it = [i for i in json.load(open(items_path)) if p0 <= i['p'] <= p1]
    L = [s for s in json.load(open(lines_path)) if p0 <= s['p'] <= p1]
    # bandas: grupos de verticales con el mismo (p, y0, y1)
    bands = defaultdict(set)
    for s in L:
        if s.get('v'):
            bands[(s['p'], s['y0'], s['y1'])].add(s['x'])
    rows = []
    for (p, y0, y1), xs in bands.items():
        xs = sorted(xs)
        # fusionar x casi iguales
        m = [xs[0]]
        for x in xs[1:]:
            if x - m[-1] > 3: m.append(x)
        cells = [[] for _ in range(len(m) - 1)]
        for i in it:
            if i['p'] != p: continue
            cy = i['y'] + 3
            if not (y0 - 1 <= cy <= y1 + 1): continue
            cx = i['x'] + 1
            for k in range(len(m) - 1):
                if m[k] <= cx < m[k + 1]:
                    cells[k].append(i); break
        txt = []
        for c in cells:
            c.sort(key=lambda i: (-i['y'], i['x']))
            lines, cur, cy = [], [], None
            for i in c:
                if cy is not None and abs(i['y'] - cy) > 2:
                    lines.append(''.join(x['s'] for x in cur)); cur = []
                cur.append(i); cy = i['y']
            if cur: lines.append(''.join(x['s'] for x in cur))
            txt.append(re.sub(r'\s+', ' ', ' '.join(lines)).strip())
        # open[k]: la celda k no tiene borde arriba (celda combinada con la fila de encima)
        hz = [s for s in L if not s.get('v') and s['p'] == p and abs(s['y'] - y1) <= 1.5]
        op = [not any(s['x0'] - 2 <= (m[k] + m[k + 1]) / 2 <= s['x1'] + 2 for s in hz) for k in range(len(m) - 1)]
        rows.append({'p': p, 'y0': y0, 'y1': y1, 'xs': m, 'c': txt, 'open': op})
    rows.sort(key=lambda r: (r['p'], -r['y1']))
    # rellenar celdas combinadas en vertical con el texto del grupo
    for k in range(12):
        i = 0
        while i < len(rows):
            j = i
            while j + 1 < len(rows) and rows[j + 1]['p'] == rows[i]['p'] and len(rows[j + 1]['c']) == len(rows[i]['c']) > k \
                    and rows[j + 1]['open'][k] and abs(rows[j + 1]['y1'] - rows[j]['y0']) <= 2:
                j += 1
            if j > i:
                parts = []
                for r in rows[i:j + 1]:
                    if r['c'][k] and r['c'][k] not in parts:
                        parts.append(r['c'][k])
                t = ' '.join(parts).strip()
                for r in rows[i:j + 1]:
                    r['c'][k] = t
            i = j + 1
    return it, rows

if __name__ == '__main__':
    it, rows = load(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))
    for r in rows:
        print(r['p'], r['y1'], len(r['c']), ' | '.join(r['c'])[:230])
