// Extrae la tabla del anexo I (tramos de ríos) del PDF del DOGV 2020/9220.
// Uso: node scripts/tramos.mjs cache/dogv_2020_9220.pdf cache/tramos_raw.json
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';
const doc=await pdfjs.getDocument({data:new Uint8Array(fs.readFileSync(process.argv[2]))}).promise;
const cols=[['id',37],['demarcacion',56],['codMasa',110],['tipoMasa',141],['masa',198],['codTramo',283],['tramo',323],['inicio',407],['fin',500],['vocacion',594],['regimen',665],['aprov',717]];
const colOf=y=>{let b=cols[0];for(const c of cols)if(y>=c[1]-6)b=c;return b[0]};
const rows={};
for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n);const t=await p.getTextContent();
 const its=t.items.filter(i=>i.str.trim());
 const isEs=its.some(i=>/Régimen|Denominación masa/.test(i.str));
 if(!isEs&&!its.some(i=>/Règim|Denominació massa/.test(i.str)))continue;
 const anchors=its.filter(i=>Math.abs(i.transform[5]-37)<3&&/^\d+$/.test(i.str.trim())).map(i=>({x:i.transform[4],id:+i.str.trim(),cells:{}}));
 if(!anchors.length)continue;
 for(const i of its){const x=i.transform[4],y=i.transform[5];if(x<65)continue;
  let a=anchors.reduce((b,c)=>Math.abs(c.x-x)<Math.abs(b.x-x)?c:b);
  if(Math.abs(a.x-x)>14)continue;
  const k=colOf(y);(a.cells[k]??=[]).push([x,y,i.str.trim()]);}
 for(const a of anchors){const r={lang:isEs?'es':'va',page:n};for(const[k,v]of Object.entries(a.cells)){v.sort((p,q)=>p[1]-q[1]||p[0]-q[0]);
  // group by y bucket (col) then x order
  v.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);r[k]=v.map(z=>z[2]).join(' ').replace(/\s+/g,' ').replace(/ - /g,'');}
  if(!rows[a.id]||isEs)rows[a.id]=r;}
}
const out=Object.values(rows);fs.writeFileSync(process.argv[3],JSON.stringify(out,null,0));
console.log(out.length, out.filter(r=>r.lang==='es').length);
const c={};for(const r of out){c[r.regimen]=(c[r.regimen]||0)+1};console.log(c);
const v={};for(const r of out){v[r.vocacion]=(v[r.vocacion]||0)+1};console.log(v);
const ap={};for(const r of out){ap[r.aprov]=(ap[r.aprov]||0)+1};console.log(ap);
