// Fichas de especie.
// Parte legal: Orden 30/2016 (mod. Resolución 30-10-2020). Temporada, cebos y técnicas: orientativo.
// meses: 0 = poco activo, 1 = se puede, 2 = buena época. freza: meses de reproducción (1-12).
// regla: "sin-muerte" | "invasora" | "talla" | "restringida"
const RULES_GENERAL = [
  "Horario: de 1 h antes de que salga el sol a 1 h después de que se ponga. De noche no se puede pescar.",
  "Prohibido como cebo: peces (vivos o muertos), cangrejos, huevas y anfibios.",
  "Lombriz y asticot, solo en aguas no trucheras.",
  "Sin muerte: un solo anzuelo por caña.",
  "En los cotos necesitas además el permiso del club que lo gestiona.",
];

const SPECIES = [
  {
    id: "barbo-mediterraneo", nombre: "Barbo mediterráneo", cientifico: "Luciobarbus guiraonis", tipo: "nativa",
    regla: "sin-muerte", regimen: "Sin muerte",
    corto: "El barbo de aquí: Júcar, Turia, Cabriel, Magro, Serpis, Palancia, Mijares y embalses.",
    meses: [0, 0, 1, 1, 2, 2, 2, 2, 2, 1, 1, 0], freza: [4, 5, 6],
    cebos: ["Maíz dulce", "Masilla", "Lombriz*", "Asticot*", "Ninfa", "Vinilo pequeño"],
    mas: [
      "Mejor de mayo a septiembre, con el agua por encima de unos 15 °C.",
      "En la freza (abril-junio) no molestes a los peces en los frezaderos.",
      "En invierno: pozas profundas y horas centrales del día.",
      "Técnicas: fondo con feeder, coup o inglesa, ninfa, spinning ultraligero.",
      "* Lombriz y asticot, solo en aguas no trucheras.",
      "Especie vulnerable: anzuelo sin arponcillo, manos mojadas y suéltalo rápido.",
    ],
  },
  {
    id: "barbo-ebro", nombre: "Barbo de Graells", cientifico: "Luciobarbus graellsii", tipo: "nativa",
    regla: "sin-muerte", regimen: "Sin muerte",
    corto: "Solo en el norte de Castellón (cuenca del Ebro). Pocos registros.",
    meses: [0, 0, 1, 1, 2, 2, 2, 2, 2, 1, 1, 0], freza: [5, 6],
    cebos: ["Maíz dulce", "Masilla", "Lombriz*", "Ninfa"],
    mas: ["Igual que el mediterráneo: de mayo a septiembre.", "Técnicas: fondo, ninfa, spinning ultraligero.", "* Lombriz, solo en aguas no trucheras."],
  },
  {
    id: "barbo-colirrojo", nombre: "Barbo colirrojo", cientifico: "Barbus haasi", tipo: "nativa",
    regla: "sin-muerte", regimen: "Sin muerte",
    corto: "Barbo pequeño de cabeceras con corriente. Especie amenazada.",
    meses: [0, 0, 1, 2, 2, 2, 2, 2, 1, 1, 0, 0], freza: [4, 5, 6],
    cebos: ["Ninfa pequeña", "Lombriz*", "Masilla"],
    mas: ["Primavera y verano, en agua clara.", "Muchas de sus zonas son trucheras o vedados: mira los tramos.", "* Lombriz, solo en aguas no trucheras."],
  },
  {
    id: "carpa", nombre: "Carpa", cientifico: "Cyprinus carpio", tipo: "invasora",
    regla: "invasora", regimen: "Solo en área permitida",
    corto: "Embalses, tramos bajos y la Albufera.",
    meses: [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 1, 0], freza: [5, 6],
    cebos: ["Boilie", "Maíz", "Pellet", "Masilla", "Pan"],
    mas: [
      "Especie invasora: solo se puede pescar dentro de las cuadrículas del anexo III (moradas en el mapa). Fuera no, y si sale una no se puede devolver al agua.",
      "Técnicas: carpfishing con pelo, method feeder, superficie.",
    ],
  },
  {
    id: "black-bass", nombre: "Black bass", cientifico: "Micropterus salmoides", tipo: "invasora",
    regla: "invasora", regimen: "Solo en área permitida",
    corto: "Depredador de embalses y tramos lentos.",
    meses: [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 1, 0], freza: [4, 5],
    cebos: ["Vinilo", "Crankbait", "Spinnerbait", "Paseante o popper"],
    mas: [
      "Especie invasora: solo dentro de las cuadrículas del anexo III (moradas en el mapa). Fuera no, y si sale uno no se puede devolver al agua.",
      "Solo señuelos: los peces como cebo están prohibidos.",
      "Con el agua fría baja al fondo y se vuelve lento.",
    ],
  },
  {
    id: "lucioperca", nombre: "Lucioperca", cientifico: "Sander lucioperca", tipo: "invasora",
    regla: "invasora", regimen: "Solo en área permitida",
    corto: "Depredador de embalses grandes. Más activo con poca luz.",
    meses: [2, 2, 2, 1, 0, 1, 1, 1, 2, 2, 2, 2], freza: [4, 5],
    cebos: ["Vinilo con cabeza plomada", "Jig", "Crankbait de profundidad"],
    mas: [
      "Especie invasora: solo dentro de las cuadrículas del anexo III. Fuera no, y no se puede devolver al agua.",
      "Mejor del otoño a la primavera, al amanecer y al atardecer (dentro del horario permitido).",
    ],
  },
  {
    id: "lucio", nombre: "Lucio", cientifico: "Esox lucius", tipo: "invasora",
    regla: "invasora", regimen: "Solo en área permitida",
    corto: "Depredador de aguas tranquilas. Hay registros sobre todo en el Cabriel, el Turia y embalses como Contreras o Benagéber.",
    meses: [2, 1, 0, 1, 1, 1, 0, 0, 1, 2, 2, 2], freza: [2, 3, 4],
    cebos: ["Cucharilla", "Jerkbait", "Vinilo grande", "Spinnerbait"],
    mas: [
      "Especie invasora: solo dentro de las cuadrículas del anexo III. Fuera no, y no se puede devolver al agua.",
      "Mejor de otoño a principios de invierno. En verano, a primera hora.",
      "Usa un bajo de acero o fluorocarbono grueso: sus dientes cortan el sedal.",
      "Solo señuelos: los peces como cebo están prohibidos.",
    ],
  },
  {
    id: "trucha-comun", nombre: "Trucha común", cientifico: "Salmo trutta", tipo: "nativa",
    regla: "restringida", regimen: "Casi siempre prohibida",
    corto: "Prohibida en general, salvo tramos concretos y sin muerte.",
    meses: [0, 0, 0, 2, 2, 2, 2, 2, 0, 0, 0, 0], freza: [11, 12, 1],
    cebos: ["Mosca seca", "Ninfa", "Cucharilla (1 anzuelo sin muerte)"],
    mas: [
      "Excepción conocida: tramo común del Cabriel con Castilla-La Mancha, del 1 de abril al 30 de agosto, sin muerte y solo con artificiales o insectos.",
      "Las reservas de trucha no son pescables.",
    ],
  },
  {
    id: "llobarro", nombre: "Lubina (llobarro)", cientifico: "Dicentrarchus labrax", tipo: "nativa",
    regla: "talla", regimen: "Mín. 25 cm · 4 al día",
    corto: "Entra en desembocaduras y golas.",
    meses: [2, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 2], freza: [1, 2, 3],
    cebos: ["Vinilo tipo shad", "Minnow", "Paseante", "Sardina o boquerón comprados*"],
    mas: [
      "Mejor en otoño e invierno, y con el agua algo movida.",
      "Vinilos de 9-12 cm y minnows a media agua; el paseante, al amanecer y al atardecer.",
      "* En las desembocaduras se pueden usar peces muertos comprados en tienda (sardina, boquerón, caballa, jurel).",
    ],
  },
  {
    id: "lisas", nombre: "Lisas (mugílidos)", cientifico: "Mugilidae", tipo: "nativa",
    regla: "talla", regimen: "Mín. 25 cm · 4 al día",
    corto: "Desembocaduras, acequias y tramos bajos.",
    meses: [1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 1], freza: [10, 11, 12],
    cebos: ["Pan", "Masilla", "Asticot*"],
    mas: ["Técnicas: flotador fino, inglesa o boloñesa, cebando con pan.", "* Asticot, solo en aguas no trucheras."],
  },
];

const MESES = ["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const INVASORA_NOMBRE = { carpa: "Cyprinus carpio", "black-bass": "Micropterus salmoides", lucioperca: "Sander lucioperca", lucio: "Esox lucius" };

// Qué es cada cebo (se muestra al pulsarlo en la ficha)
const GLOSARIO = {
  "maiz dulce": "Granos de maíz de lata. Se ponen 2-3 en el anzuelo y se ceba la zona con un puñado.",
  "maiz": "Maíz cocido o de lata, en el anzuelo o en un pelo. También para cebar la zona.",
  "masilla": "Pasta hecha con pan, harina o galleta, a veces con queso o un aroma (vainilla, anís). Se moldea alrededor del anzuelo.",
  "lombriz": "Gusano de tierra vivo. Solo en aguas no trucheras.",
  "asticot": "Larva de mosca (gusano de carne), se vende en tiendas de pesca. Solo en aguas no trucheras.",
  "ninfa": "Imitación de larva de insecto acuático, con plomo para que vaya cerca del fondo. Se pesca con mosca o con boya.",
  "ninfa pequena": "Ninfa de tamaño pequeño (anzuelo del 14-18), para peces pequeños o desconfiados.",
  "vinilo": "Señuelo blando de goma que imita un pececillo, un gusano o un cangrejo. Se monta en un anzuelo o una cabeza plomada.",
  "vinilo pequeno": "Vinilo de 3-5 cm, para pesca ligera con caña fina.",
  "vinilo grande": "Vinilo de 10-20 cm que imita un pez, para depredadores grandes.",
  "vinilo con cabeza plomada": "Vinilo montado en un anzuelo con plomo en la cabeza. Se deja caer al fondo y se recoge a saltos.",
  "vinilo tipo shad": "Vinilo con forma de pez y cola de pala que vibra al recogerlo. De 9-12 cm para la lubina.",
  "crankbait": "Pez artificial rígido con una pala delante que lo hace bajar y vibrar al recogerlo.",
  "crankbait de profundidad": "Crankbait con pala grande para bajar a 3-6 m, donde suele estar la lucioperca.",
  "spinnerbait": "Señuelo con un alambre en V, una o dos palas metálicas que giran y una falda de goma. Se recoge a ritmo constante.",
  "paseante o popper": "Señuelos de superficie. El paseante va en zigzag y el popper chapotea. Mejor al amanecer y al atardecer en verano.",
  "paseante": "Señuelo que flota y se mueve en zigzag por la superficie al recogerlo a tirones cortos.",
  "minnow": "Pez artificial alargado y rígido que nada a media agua. Se recoge despacio, con alguna parada.",
  "jerkbait": "Pez artificial alargado que se mueve a tirones bruscos de la caña, simulando un pez herido.",
  "cucharilla": "Señuelo metálico con una pala que gira alrededor de un eje al recogerlo. Brilla y vibra.",
  "cucharilla 1 anzuelo sin muerte": "Cucharilla con un solo anzuelo y sin arponcillo, como exige la norma para la trucha.",
  "jig": "Plomo con anzuelo y falda o vinilo. Se trabaja a saltos pegado al fondo.",
  "boilie": "Bola dura de pasta cocida, con aromas. Se monta en un pelo (hilo junto al anzuelo), sin clavarla.",
  "pellet": "Bolitas de pienso para peces. Para cebar o como cebo en el pelo.",
  "pan": "Miga o corteza de pan. La corteza flota y sirve para pescar en superficie.",
  "mosca seca": "Imitación de insecto adulto que flota. Se pesca con caña y línea de mosca.",
  "sardina o boqueron comprados": "Pescado muerto comprado en tienda, entero o en trozos. Solo en desembocaduras.",
};
