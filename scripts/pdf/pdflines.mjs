// Segmentos horizontales (bordes de tabla) de las páginas de un PDF: [{p, y, x0, x1}]
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';
const [,, file, out, from, to] = process.argv;
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
const O = pdfjs.OPS, res = [];
const mul = (m, n) => [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
for (let p = +from; p <= +to; p++) {
  const pg = await doc.getPage(p); const ol = await pg.getOperatorList();
  let ctm = [1,0,0,1,0,0]; const st = [];
  const tp = (x, y) => [ctm[0]*x+ctm[2]*y+ctm[4], ctm[1]*x+ctm[3]*y+ctm[5]];
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], a = ol.argsArray[i];
    if (fn === O.save) st.push(ctm); else if (fn === O.restore) ctm = st.pop() || ctm;
    else if (fn === O.transform) ctm = mul(ctm, a);
    else if (fn === O.constructPath) {
      // v4/v5: a = [ops, coords, minMax] o [op, [path], minMax]
      const mm = a[2]; if (!mm) continue;
      const [x0, y0] = tp(mm[0], mm[1]), [x1, y1] = tp(mm[2], mm[3]);
      const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
      if (w > 20 && h < 3) res.push({ p, y: Math.round((y0 + y1) / 2 * 10) / 10, x0: Math.round(Math.min(x0, x1)), x1: Math.round(Math.max(x0, x1)) });
      if (h > 20 && w < 3) res.push({ p, v: 1, x: Math.round((x0 + x1) / 2), y0: Math.round(Math.min(y0, y1)), y1: Math.round(Math.max(y0, y1)) });
    }
  }
}
fs.writeFileSync(out, JSON.stringify(res)); console.log(res.length, 'segmentos');
