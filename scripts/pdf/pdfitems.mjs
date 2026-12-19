// Vuelca los textos de un PDF con su posición: página, x, y, ancho, texto (JSON por líneas)
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(process.argv[2])), verbosity: 0 }).promise;
const out = [];
for (let i = 1; i <= doc.numPages; i++) {
  const pg = await doc.getPage(i); const c = await pg.getTextContent();
  for (const it of c.items) if (it.str.trim()) out.push({ p: i, x: Math.round(it.transform[4]), y: Math.round(it.transform[5]), w: Math.round(it.width), s: it.str });
}
fs.writeFileSync(process.argv[3], JSON.stringify(out)); console.log(out.length, 'textos');
