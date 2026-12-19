// Normativa con detalle por comunidad (además de la Comunitat Valenciana, que va en species.js, campo cv).
// especies: regla por especie de la app. otras: la que se aplica a las especies que la orden no menciona.
// regla: "sin-muerte" | "talla" | "exotica" (se pesca sin talla ni cupo y no se devuelve) | "prohibida"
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
