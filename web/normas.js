// Normativa con detalle por comunidad (además de la Comunitat Valenciana, que va en species.js, campo cv).
// especies: regla por especie de la app. otras: la que se aplica a las especies que la orden no menciona.
// regla: "sin-muerte" | "talla" | "exotica" (se pesca sin talla ni cupo y no se devuelve) | "prohibida"
// prov: cambios de la regla por provincia (la «comarca» de la zona). excepto: {area, regla, regimen} para unas aguas.
// area (exóticas): aguas donde se permite, por provincia («*» = todas): {aguas: [nombres], emb: solo embalses, todo: todas}.
//   Se busca la última palabra de cada nombre en el nombre del agua de la zona.
// capa: data/normas/<id>.geojson con cotos, tramos sin muerte, vedados y zona truchera (scripts/normas.py).
const LUNES_MAD = "Los lunes, solo sin muerte (todas las especies autóctonas).";
const EXOTICA_MAD = (extra) => ({ regla: "exotica", regimen: "Sin talla ni cupo",
  notas: ["Especie exótica: se puede pescar en todas las aguas pescables, sin talla mínima ni cupo, pero no se puede devolver al agua.", ...(extra || [])] });

const NORMAS = {
  mad: {
    fuente: "Orden 815/2026 (BOCM 9-4-2026) y capas oficiales de la IDEM",
    permisos: "https://www.comunidad.madrid/servicios/urbanismo-medio-ambiente/permisos-autorizaciones-pesca",
    capa: true,
    reglas: [
      "Horario: de 1 h antes de que salga el sol a 1 h después de que se ponga.",
      LUNES_MAD,
      "Zona truchera (la sierra, línea azul en el mapa): solo del 2.º domingo de marzo al 3.er domingo de julio y nunca los jueves no festivos. Una caña, y sin asticot, masillas ni huevas. Casi todos sus ríos y arroyos están vedados, salvo cotos y tramos señalados.",
      "Fuera de la zona truchera: todo el año, con hasta dos cañas, en todas las aguas que no estén vedadas ni acotadas.",
      "Exóticas (carpa, black bass, lucio, lucioperca, alburno, trucha arcoíris): sin talla ni cupo, y no se pueden devolver al agua.",
      "Prohibido usar como cebo cualquier especie exótica invasora, viva o muerta.",
      "En abril y mayo, nada de pescar ciprínidos a menos de 50 m de presas y azudes.",
      "En cotos y tramos de pesca controlada o experimental necesitas permiso.",
    ],
    notaCebo: "* En la zona truchera no se permite el asticot; la lombriz sí, con anzuelo sencillo.",
    especies: {
      "barbo-comun": { regla: "talla", regimen: "Mín. 18 cm · 12 al día", notas: [LUNES_MAD] },
      "boga": { regla: "talla", regimen: "Mín. 12 cm · 8 al día", notas: [LUNES_MAD] },
      "tenca": { regla: "talla", regimen: "Mín. 18 cm · 8 al día", notas: [LUNES_MAD] },
      "trucha-comun": { regla: "sin-muerte", regimen: "Sin muerte",
        notas: ["En la zona truchera, solo del 2.º domingo de marzo al 3.er domingo de julio, y nunca los jueves no festivos.", "Cebos en zona truchera: lombriz, canutillo, gusarapa y artificiales con anzuelo sencillo."] },
      "barbo-comizo": { regla: "prohibida", regimen: "Prohibido pescarlo",
        notas: ["Especie protegida en Madrid: si pica, devuélvela al agua enseguida y con cuidado."] },
      "carpa": EXOTICA_MAD(),
      "black-bass": EXOTICA_MAD(),
      "lucio": EXOTICA_MAD(),
      "lucioperca": EXOTICA_MAD(),
      "trucha-arcoiris": EXOTICA_MAD(["Se suelta en algunos cotos intensivos; mira las condiciones de cada coto."]),
    },
    otras: { regla: "prohibida", regimen: "No pescable aquí",
      notas: ["No está en la lista de especies que se pueden pescar en la Comunidad de Madrid (anexo I de la orden)."] },
  },
};

// ---------- Extremadura ----------
const BARBO_EXT = { regla: "talla", regimen: "Mín. 18 cm · 6 al día",
  notas: ["Sin muerte cuando remontan los ríos para frezar (en primavera), y en los tramos sin muerte de trucha (6 al día en el resto)."] };
const EMB_EXT = ["Gabriel y Galán", "Guijo de Granadilla", "Valdeobispo", "Alcántara", "Cedillo", "Borbollón", "Plasencia", "Arrocampo", "Torrejón", "Valdecañas",
  "Peña del Águila", "Sierra Brava", "Cíjara", "Puerto Peña", "Orellana", "La Serena", "Zújar", "Los Canchales", "Alange", "Alqueva"];
const EXOTICA_EXT = (area, txt) => ({ regla: "exotica", regimen: "Sin talla ni cupo", area,
  notas: ["Especie exótica invasora: sin talla ni cupo, y nunca se devuelve al agua.", txt] });
NORMAS.ext = {
  fuente: "Orden de 7-11-2022 general de vedas de pesca de Extremadura y resoluciones de 2024, 2025 y 2026 (DOE)",
  permisos: "http://pescayrios.juntaextremadura.es/pescayrios/web/guest/cotos-de-pesca",
  capa: true,
  reglas: [
    "Aguas libres: se pesca todo el año, con hasta 3 cañas (1 en aguas trucheras).",
    "Trucha común: siempre sin muerte.",
    "Barbos, bogas y cachos: sin muerte cuando remontan los ríos para frezar.",
    "Tramos sin muerte de trucha con temporada: del 3.er domingo de marzo al 31 de julio, solo artificiales con un anzuelo sin arponcillo. El resto del año, cerrados.",
    "Vedados: prohibido pescar todo el año, también en sus afluentes.",
    "Charcas de pesca tradicional: solo especies nativas, sin muerte, un anzuelo sin arponcillo y sin pescar al lance.",
    "Ríos que hacen frontera con Castilla-La Mancha y Andalucía: todo sin muerte.",
    "Las especies exóticas invasoras no se devuelven nunca al agua.",
    "Cebo en los ríos: prohibido usar almejas, mejillones, cangrejos o peces de agua dulce.",
  ],
  notaCebo: "* En los ríos de Extremadura no se pueden usar como cebo cangrejos ni peces de agua dulce.",
  especies: {
    "barbo-comun": BARBO_EXT, "barbo-comizo": BARBO_EXT, "barbo-gitano": BARBO_EXT, "barbo-cabecicorto": BARBO_EXT,
    "boga": { regla: "talla", regimen: "Mín. 12 cm · 6 al día", notas: ["Sin muerte cuando remontan los ríos para frezar."] },
    "tenca": { regla: "talla", regimen: "Mín. 15 cm · 10 al día", notas: [] },
    "trucha-comun": { regla: "sin-muerte", regimen: "Sin muerte",
      notas: ["En los tramos sin muerte de trucha, del 3.er domingo de marzo al 31 de julio, solo con artificiales y un anzuelo sin arponcillo."] },
    "carpa": EXOTICA_EXT({ "*": { emb: true } }, "Solo en aguas embalsadas artificialmente antes de 2007: en la práctica, los embalses."),
    "trucha-arcoiris": EXOTICA_EXT({ "*": { emb: true } }, "Solo en aguas embalsadas artificialmente antes de 2007: en la práctica, los embalses."),
    "black-bass": EXOTICA_EXT({ "*": { aguas: EMB_EXT, emb: true } }, "Solo en los grandes embalses: " + EMB_EXT.join(", ") + "."),
    "lucio": EXOTICA_EXT({ "*": { aguas: EMB_EXT, emb: true } }, "Solo en los grandes embalses: " + EMB_EXT.join(", ") + "."),
  },
  otras: { regla: "prohibida", regimen: "No pescable aquí",
    notas: ["No está entre las especies que se pueden pescar en Extremadura. Si es exótica invasora (siluro, lucioperca, perca…) y pica, no la devuelvas al agua."] },
};

// ---------- Castilla-La Mancha ----------
const SM_CLM = { regla: "sin-muerte", regimen: "Sin muerte" };
const BARBO_CLM = { regla: "talla", regimen: "Mín. 18 cm",
  notas: ["Depende de la provincia: sin muerte en Albacete, Cuenca y Guadalajara (salvo algunos embalses), 5 al día en Ciudad Real y mín. 18 cm en Toledo."],
  prov: {
    "Albacete": { ...SM_CLM, excepto: { area: { aguas: ["Fuensanta", "Cenajo"] }, regla: "talla", regimen: "Mín. 18 cm · 6 al día" } },
    "Ciudad Real": { regla: "talla", regimen: "Mín. 18 cm · 5 al día" },
    "Cuenca": { ...SM_CLM, excepto: { area: { aguas: ["Contreras", "Alarcón", "Buendía"] }, regla: "talla", regimen: "Mín. 18 cm · 6 al día" } },
    "Guadalajara": { ...SM_CLM, excepto: { area: { emb: true }, regla: "talla", regimen: "Mín. 18 cm · 3 al día" } },
  } };
const BARBO_CLM_SM = { ...BARBO_CLM, prov: { ...BARBO_CLM.prov, "Ciudad Real": { regla: "talla", regimen: "Mín. 18 cm · 5 al día",
  excepto: { area: { aguas: ["Ruidera", "Peñarroya"] }, regla: "sin-muerte", regimen: "Sin muerte" } } } };
// exóticas invasoras: solo en las aguas del anexo III de la orden; fuera, si pican, hay que sacrificarlas
const EXOTICA_CLM = (area) => ({ regla: "exotica", regimen: "Sin talla ni cupo", area,
  notas: ["Especie exótica invasora: solo se puede pescar en las aguas que fija la orden (anexo III), sin talla ni cupo. Fuera de ellas, si pica, hay que sacrificarla.",
    "Aguas permitidas: " + Object.entries(area).map(([p, a]) => `${p === "*" ? "" : p + ": "}${a.todo ? "todas" : a.aguas.join(", ")}`).join(" · ") + "."] });
NORMAS.clm = {
  fuente: "Orden 20/2026 de vedas de pesca de Castilla-La Mancha (DOCM 12-2-2026)",
  permisos: "https://cazaypesca.castillalamancha.es/pesca",
  capa: true,
  reglas: [
    "Aguas no trucheras: se pesca todo el año, respetando tallas y cupos.",
    "Aguas trucheras (cabeceras de la serranía): solo de abril a septiembre en baja montaña y de mayo al 15 de octubre en alta montaña, con fechas distintas en algunos tramos. Fuera de esas fechas no se pesca ninguna especie.",
    "En aguas trucheras: solo artificiales con anzuelos sin arponcillo, sin cebar el agua y sin embarcación.",
    "Trucha común: siempre sin muerte.",
    "Barbos: sin muerte en Albacete, Cuenca y Guadalajara (salvo algunos embalses), 5 al día en Ciudad Real y mín. 18 cm en Toledo.",
    "Exóticas (carpa, black bass, lucio, lucioperca, trucha arcoíris): solo en las aguas que fija la orden. Fuera de ellas, si pican, hay que sacrificarlas. Siluro y perca: prohibido pescarlos.",
    "Prohibido usar como cebo peces, cangrejos o moluscos vivos, y las especies invasoras muertas.",
    "Refugios de pesca: prohibido pescar y bañarse.",
  ],
  notaCebo: "* En aguas trucheras de Castilla-La Mancha solo se permiten artificiales; fuera de ellas, cebo natural sin peces ni cangrejos vivos.",
  especies: {
    "barbo-comun": BARBO_CLM, "barbo-gitano": BARBO_CLM, "barbo-ebro": BARBO_CLM, "barbo-colirrojo": BARBO_CLM,
    "barbo-cabecicorto": BARBO_CLM_SM, "barbo-mediterraneo": BARBO_CLM_SM,
    "barbo-comizo": { ...BARBO_CLM_SM, prov: { ...BARBO_CLM_SM.prov, "Toledo": { regla: "talla", regimen: "Mín. 18 cm",
      excepto: { area: { aguas: ["Tajo"] }, regla: "prohibida", regimen: "Prohibido pescarlo", motivo: "prohibida en el Tajo" } } } },
    "boga": { regla: "talla", regimen: "Mín. 10 cm", notas: ["Sin muerte en Albacete, Guadalajara y Toledo."],
      prov: { "Albacete": SM_CLM, "Guadalajara": SM_CLM, "Toledo": SM_CLM } },
    "tenca": { regla: "talla", regimen: "Mín. 18 cm", notas: ["Sin muerte en Albacete y Guadalajara."], prov: { "Albacete": SM_CLM, "Guadalajara": SM_CLM } },
    "trucha-comun": { regla: "sin-muerte", regimen: "Sin muerte",
      notas: ["Solo en temporada de aguas trucheras (abril-septiembre en baja montaña, mayo-15 de octubre en alta) y con artificiales sin arponcillo."] },
    "carpa": EXOTICA_CLM({
      "Albacete": { aguas: ["Júcar", "Segura", "Camarillas", "Fuensanta", "Almansa", "Cenajo", "Talave"] },
      "Ciudad Real": { aguas: ["Cíjara", "Torre de Abraham", "Gasset", "Vicario", "Peñarroya", "Vega del Jabalón", "Vallehermoso", "La Cabezuela", "Castilseras", "Montoro", "Fresnedas", "Bullaque", "Guadiana"] },
      "Cuenca": { aguas: ["Tajo", "Guadiela", "Buendía", "Bolarque", "Molino de Chincha", "La Tosca", "Laguna del Tobar", "Júcar", "Alarcón", "La Toba", "Laguna de Uña", "Cabriel", "Contreras", "Laguna del Marquesado", "Guadiana", "Cigüela", "Záncara", "Riánsares", "Bedija"] },
      "Guadalajara": { aguas: ["Tajo", "Entrepeñas", "Buendía", "Bolarque", "Zorita", "Almoguera", "Atance", "Alcorlo", "Beleña", "La Tajera", "Pálmaces"] },
      "Toledo": { todo: true } }),
    "black-bass": EXOTICA_CLM({
      "Albacete": { aguas: ["Júcar", "Segura", "Fuensanta", "Cenajo", "Talave", "Camarillas", "Laguna del Arquillo"] },
      "Ciudad Real": { aguas: ["Cíjara", "Peñarroya", "Vicario", "Gasset", "Torre de Abraham", "Vallehermoso", "La Cabezuela", "Vega del Jabalón", "Castilseras", "Fresnedas", "Montoro", "Guadiana", "Bullaque"] },
      "Cuenca": { aguas: ["Tajo", "Guadiela", "Buendía", "Bolarque", "Alarcón", "Júcar", "Contreras", "Cabriel"] },
      "Guadalajara": { aguas: ["Tajo", "Entrepeñas", "Buendía", "Bolarque", "Zorita", "Almoguera"] },
      "Toledo": { aguas: ["Rosarito", "Navalcán", "Cazalegas", "Alberche", "Tajo", "Castrejón", "Algodor", "Finisterre", "Tiétar", "Cíjara"] } }),
    "lucio": EXOTICA_CLM({
      "Albacete": { aguas: ["Júcar", "Cabriel", "Segura", "Fuensanta", "Cenajo", "Talave", "Camarillas", "Ojos de Villaverde"] },
      "Ciudad Real": { aguas: ["Peñarroya", "Cíjara", "Gasset", "Vicario", "La Cabezuela", "Vega del Jabalón", "Torre de Abraham", "Guadalmena", "Bullaque", "Guadiana"] },
      "Cuenca": { aguas: ["Escabas", "Guadiela", "Buendía", "Bolarque", "Tajo", "Júcar", "Alarcón", "Cabriel", "Contreras"] },
      "Guadalajara": { aguas: ["Tajo", "Entrepeñas", "Buendía", "Bolarque", "Zorita", "Almoguera"] },
      "Toledo": { aguas: ["Tajo", "Cíjara"] } }),
    "lucioperca": EXOTICA_CLM({
      "Albacete": { aguas: ["Júcar", "Cabriel", "Talave", "Camarillas"] },
      "Cuenca": { aguas: ["Buendía", "Bolarque", "Alarcón", "Contreras"] },
      "Guadalajara": { aguas: ["Buendía", "Entrepeñas", "Bolarque"] },
      "Toledo": { aguas: ["Tajo"] } }),
    "trucha-arcoiris": EXOTICA_CLM({
      "Albacete": { aguas: ["Júcar", "Segura", "Mundo"] },
      "Cuenca": { aguas: ["Júcar", "Cabriel"] },
      "Guadalajara": { aguas: ["Henares", "Tajuña", "Tajo", "Cifuentes"] },
      "Toledo": { aguas: ["Pusa"] } }),
    "siluro": { regla: "prohibida", regimen: "Prohibido pescarlo", motivo: "pesca prohibida", notas: ["Especie invasora de pesca prohibida en Castilla-La Mancha: si pica, hay que sacrificarla."] },
    "perca": { regla: "prohibida", regimen: "Prohibido pescarlo", motivo: "pesca prohibida", notas: ["Especie invasora de pesca prohibida en Castilla-La Mancha: si pica, hay que sacrificarla."] },
  },
  otras: { regla: "prohibida", regimen: "No pescable aquí",
    notas: ["No está entre las especies que se pueden pescar en Castilla-La Mancha (anexo I de la orden)."] },
};

// ---------- Castilla y León ----------
// Orden MAV/1570/2024 (normas reguladoras, en vigor desde 2025) y la capa oficial de tramos de la IDECyL,
// que trae para cada tramo su categoría, fechas, días, cupos de trucha y cebos.
// cero: meses (0 = enero) con cupo cero; julio cuenta entero aunque el cupo vuelva el día 16
const CIPR_CYL = (talla) => ({ regla: "talla", regimen: `Mín. ${talla} cm · 2 al día`, cero: [4, 6],
  notas: ["Del 1 de mayo al 15 de julio, cupo cero: solo sin muerte.", "En cotos, escenarios deportivo-sociales y aguas en régimen especial, según su plan de pesca."] });
const EXOTICA_CYL = (extra) => ({ regla: "exotica", regimen: "Sin talla ni cupo",
  notas: ["Especie exótica invasora: sin talla ni cupo, y no se puede devolver al agua.", ...(extra || [])] });
const CARPA_CYL = { ...EXOTICA_CYL(["Excepción: en las aguas delimitadas por la Orden FYM/339/2019 (sobre todo embalses y los grandes ríos de la meseta) se pesca en todas sus modalidades, también devolviéndola."]), geo: true };
NORMAS.cyl = {
  fuente: "Capa oficial de tramos de pesca de la IDECyL y Orden MAV/1570/2024 de normas reguladoras de la pesca",
  permisos: "https://www.pescacastillayleon.es/",
  capa: true,
  reglas: [
    "Aguas no trucheras de acceso libre: se pesca todo el año.",
    "Aguas trucheras de acceso libre: del último sábado de marzo (tercer sábado en Ávila, Salamanca, Segovia y Valladolid) al 31 de julio, con excepciones por tramo.",
    "Trucha común: sin muerte en todas las aguas de acceso libre. Solo se puede sacar en cotos y aguas en régimen especial, los días con muerte.",
    "Barbos, bogas, bordallo, cacho y madrilla: cupo cero del 1 de mayo al 15 de julio.",
    "Las especies exóticas invasoras no se devuelven al agua, salvo la carpa y el black bass en sus aguas delimitadas.",
    "Refugios de pesca: vedados todo el año.",
    "En cotos necesitas permiso; en escenarios deportivo-sociales y en régimen especial controlado, pase de control.",
    "Cada tramo tiene sus fechas, días, cupos y cebos: los ves en «Normas del tramo».",
  ],
  especies: {
    "barbo-comun": CIPR_CYL(24), "barbo-ebro": CIPR_CYL(24), "barbo-colirrojo": CIPR_CYL(24),
    "boga": CIPR_CYL(18),
    "tenca": { regla: "talla", regimen: "Mín. 25 cm · 2 al día", notas: ["En cotos y aguas en régimen especial, según su plan de pesca."] },
    "trucha-comun": { regla: "sin-muerte", regimen: "Sin muerte",
      notas: ["Cupo cero en las aguas de acceso libre. En cotos y aguas en régimen especial, los días con muerte, la talla y el cupo de cada tramo."] },
    "carpa": CARPA_CYL,
    "black-bass": CARPA_CYL,
    "lucio": EXOTICA_CYL(), "lucioperca": EXOTICA_CYL(), "perca": EXOTICA_CYL(), "siluro": EXOTICA_CYL(),
    "trucha-arcoiris": EXOTICA_CYL(["En los cotos con sueltas, según su plan de pesca."]),
  },
  otras: { regla: "prohibida", regimen: "No pescable aquí",
    notas: ["No está entre las especies pescables de Castilla y León (artículo 1 de la Orden MAV/1570/2024)."] },
};
