// Comunidades autónomas: nombre, enlace a la normativa oficial de pesca continental y licencia.
// detalle: la app tiene su normativa con detalle (cv en species.js; el resto en normas.js).
// interauto: firmante del convenio de licencia interautonómica de pesca continental (BOJA, marzo de 2026).
// Enlaces comprobados en diciembre de 2026: las páginas oficiales cambian, revisar al actualizar.
const REGIONES = {
  and: { nombre: "Andalucía", interauto: true, normativa: [{ t: "Caza y pesca continental (Junta de Andalucía)", u: "https://www.juntadeandalucia.es/medioambiente/portal/web/caza-y-pesca" }] },
  ara: { nombre: "Aragón", interauto: true, normativa: [{ t: "Pesca (Gobierno de Aragón)", u: "https://www.aragon.es/-/pesca" }] },
  ast: { nombre: "Asturias", interauto: true, normativa: [{ t: "Periodos y cebos (Pesca Fluvial, Principado)", u: "https://pescafluvial.asturias.es/normativa/resumen-de-periodos-y-cebos" }] },
  bal: { nombre: "Illes Balears", normativa: [] },
  icn: { nombre: "Canarias", normativa: [] },
  can: { nombre: "Cantabria", normativa: [{ t: "Orden anual de pesca 2026 (Gobierno de Cantabria)", u: "https://www.cantabria.es/web/comunicados/w/el-gobierno-de-cantabria-aprueba-la-orden-anual-de-pesca-en-aguas-continentales-para-2026" }] },
  clm: { nombre: "Castilla-La Mancha", detalle: true, interauto: true, normativa: [{ t: "Orden 20/2026 de vedas de pesca (DOCM)", u: "https://transparencia.castillalamancha.es/sites/default/files/migrate/actuaciones/77e7e1d9_19._orden_vedas_de_pesca_2026_.pdf" }, { t: "Folleto de pesca 2026", u: "https://cazaypesca.castillalamancha.es/sites/default/files/2026-05/AF_Folleto_de_pesca_2026.pdf" }, { t: "Pesca (Junta de Comunidades)", u: "https://cazaypesca.castillalamancha.es/pesca" }] },
  cyl: { nombre: "Castilla y León", detalle: true, interauto: true, normativa: [{ t: "Orden MAV/1570/2024 de normas de pesca (BOCYL)", u: "https://bocyl.jcyl.es/boletines/2024/12/31/pdf/BOCYL-D-31122024-1.pdf" }, { t: "Visor de pesca de Castilla y León", u: "https://www.pescacastillayleon.es/visor/" }, { t: "Pesca (Junta de Castilla y León)", u: "https://medioambiente.jcyl.es/web/es/caza-pesca/pesca.html" }] },
  cat: { nombre: "Cataluña", normativa: [{ t: "Pesca continental (Generalitat de Catalunya)", u: "https://agricultura.gencat.cat/ca/ambits/medi-natural/pesca-continental/" }] },
  ceu: { nombre: "Ceuta y Melilla", normativa: [] },
  cv: { nombre: "Comunitat Valenciana", detalle: true, interauto: true, normativa: [{ t: "Licencias y normativa (Generalitat Valenciana)", u: "https://mediambient.gva.es/es/web/medio-natural/llicencies-de-caca-i-pesca" }, { t: "Orden 30/2016, modificación de 2020 (DOGV)", u: "https://dogv.gva.es/datos/2020/11/06/pdf/2020_9220.pdf" }] },
  ext: { nombre: "Extremadura", detalle: true, interauto: true, normativa: [{ t: "Tramos y cambios de 2026 (DOE 59, 2026)", u: "https://doe.juntaex.es/pdfs/doe/2026/590o/26060639.pdf" }, { t: "Tallas y cupos (DOE 18, 2025)", u: "https://doe.juntaex.es/pdfs/doe/2025/180o/25060164.pdf" }, { t: "Licencia y orden de vedas (Junta de Extremadura)", u: "https://www.juntaex.es/w/1489" }] },
  gal: { nombre: "Galicia", interauto: true, normativa: [{ t: "Normas de pesca 2026 (DOG)", u: "https://www.xunta.gal/dog/Publicados/2025/20251222/AnuncioG0760-111225-0005_es.html" }] },
  rio: { nombre: "La Rioja", normativa: [{ t: "Normas para el ejercicio de la pesca (Gobierno de La Rioja)", u: "https://www.larioja.org/medio-ambiente/es/caza-pesca/pesca-rioja/normas-ejercicio-pesca" }] },
  mad: { nombre: "Comunidad de Madrid", detalle: true, interauto: true, normativa: [{ t: "Orden 815/2026 de pesca (BOCM)", u: "https://www.bocm.es/boletin/CM_Orden_BOCM/2026/04/09/BOCM-20260409-43.PDF" }, { t: "Especies y normas de pesca (Comunidad de Madrid)", u: "https://www.comunidad.madrid/medio-ambiente/especies-normas-pesca" }] },
  mur: { nombre: "Región de Murcia", interauto: true, normativa: [{ t: "Requisitos para pescar (Caza y Pesca Fluvial, CARM)", u: "https://cazaypesca.carm.es/requisitos-para-pescar" }] },
  nav: { nombre: "Navarra", normativa: [{ t: "Disposición general de vedas de pesca (Gobierno de Navarra)", u: "https://www.navarra.es/es/-/nota-prensa/aprobada-la-disposicion-general-de-vedas-de-pesca-para-este-ano" }] },
  pv: { nombre: "País Vasco", nota: "Cada territorio (Álava, Bizkaia, Gipuzkoa) tiene su propia orden foral.", normativa: [{ t: "Pesca fluvial en Bizkaia (Diputación Foral)", u: "https://www.bizkaia.eus/es/tema-detalle/-/edukia/dt/4342" }, { t: "Orden foral de pesca 2026-2027 de Álava (BOTHA)", u: "https://www.araba.eus/botha/Boletines/2026/029/2026_029_00621_C.pdf" }] },
};
