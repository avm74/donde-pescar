# Dónde pescar (España)

App web estática: eliges especie, época y lugar en cualquier parte de España. Muestra qué se pesca ese mes
en esa comunidad, las zonas cercanas con registros reales, el horario y el tiempo, y la ruta en coche desde
donde digas (o hasta cualquier punto que pulses en el mapa).

**Normativa con detalle** (cotos, vedados, tramos libres y sin muerte, tallas y cupos por especie):
- Comunitat Valenciana: `web/species.js` (campo `cv`) y capas del ICV.
- Comunidad de Madrid: `web/normas.js` y capas oficiales de la IDEM (`scripts/normas.py` -> `web/data/normas/mad.geojson`),
  según la Orden 815/2026. Incluye la zona truchera y su temporada.
- Extremadura y Castilla-La Mancha: `web/normas.js` y tramos de sus órdenes (`scripts/normas.py` -> `web/data/normas/ext.geojson` y `clm.geojson`).
  Sus órdenes no publican el trazado de los tramos, solo el río, los límites y los municipios: la app los sitúa por el nombre del agua
  y la cercanía (10 km) a esos municipios, y lo marca como aproximado («Posible vedado», «Sin vedado conocido»).

En el resto de comunidades la app enlaza a su normativa oficial (`web/regions.js`).
- Castilla y León: `web/normas.js` y la capa oficial de tramos de la IDECyL con fechas, días, cupos y cebos de cada tramo (`scripts/normas.py` -> `web/data/normas/cyl.geojson`), más las aguas delimitadas de carpa y black bass.

## Uso

```bash
npm run serve          # http://localhost:8765
```

## Regenerar datos

```bash
npm install
npm run tramos         # PDF del DOGV 2020/9220 -> cache/tramos_raw.json
npm run data           # GBIF (toda España) + OSM + capas ICV -> web/data/
npm run tramos-geo     # sitúa en el mapa los tramos libres/vedados (añade --check para validar)
python3 scripts/normas.py   # solo las capas de normativa de otras comunidades (también lo hace npm run data)
```
Overpass: por defecto usa el espejo de maps.mail.ru (variable `OVERPASS` para cambiarlo).
Las descargas se guardan en `cache/`: borra la carpeta para forzar datos nuevos.

- Observaciones: una por comunidad en `web/data/obs/<id>.json`; índice en `web/data/regiones.json`.
  La app solo carga las comunidades cercanas al lugar elegido y las que se ven en el mapa.
- Nombres de río o embalse de cada zona: se calculan una vez con OSM (teselas de 1°) y se guardan en
  `scripts/data/nombres_zonas.json`; luego solo se buscan los de zonas nuevas.

## Fuentes

| Qué | De dónde | Cuándo |
|---|---|---|
| Observaciones por especie | API de GBIF (`country=ES`, desde 2005; comunidad según GADM). Los registros de cuadrícula de 10 km (Inventario Nacional de Biodiversidad 2007) y los redondeados a 0,01° se colocan sobre el río o embalse con nombre más cercano (hasta 6 y 3 km) y se descartan si no hay ninguno | al generar |
| Límites de comunidades | Eurostat GISCO, NUTS 2 1:3M (© EuroGeographics) | al generar |
| Cotos, sin muerte, vedados y zona truchera de Madrid | WFS IDEM `geoidem/Zonas` (capas `IDEM_MA_PESCA_*`) | al generar |
| Tallas, cupos y especies de Madrid | Orden 815/2026 (BOCM 9-4-2026), a mano en `web/normas.js` | a mano |
| Tramos de Extremadura (vedados, sin muerte de trucha, charcas de pesca tradicional) | Resoluciones de 2024, 2025 y 2026 (DOE), a mano en `scripts/data/ext_tramos.json` | a mano |
| Cotos de Extremadura | Junta de Extremadura, `Cotos_Pesca.ods` | al generar |
| Tallas, cupos y especies de Extremadura | Orden de 7-11-2022 y Resolución de 14-1-2025 (DOE 18), a mano en `web/normas.js` | a mano |
| Vedados, sin muerte y cotos de Castilla-La Mancha | Orden 20/2026 (DOCM 12-2-2026), anexo II, sacados del PDF con `scripts/pdf/extract_clm.py` -> `scripts/data/clm_tramos.json` | con cada orden nueva |
| Tallas, cupos y aguas de exóticas de Castilla-La Mancha | Orden 20/2026, anexos I y III y artículo 7, a mano en `web/normas.js` | a mano |
| Tramos de Castilla y León (libres, sin muerte, refugios, cotos, régimen especial, escenarios deportivo-sociales) con sus fechas, días, cupos y cebos | IDECyL, WFS `pesca:pesca_cyl_tramos_v` | al generar |
| Aguas de carpa y black bass de Castilla y León (Orden FYM/339/2019) | IDECyL, WFS `pesca:pesca_cyl_espec_v_carpa` y `_bbass` | al generar |
| Especies, tallas y cupos generales de Castilla y León | Orden MAV/1570/2024 (BOCYL 31-12-2024), a mano en `web/normas.js` | a mano |
| Pueblos para las sugerencias del buscador (`web/data/lugares.json`) | OpenStreetMap (place=city/town/village, vía Overpass) y provincias NUTS 3 de Eurostat GISCO, con `scripts/lugares.py` | a mano, de vez en cuando |
| Municipios de los tramos | Nominatim, caché en `scripts/data/municipios.json` | al generar |
| Enlaces a la normativa de cada comunidad | páginas oficiales, revisadas a mano (`web/regions.js`) | a mano |
| Nombre del río/embalse de cada zona | OpenStreetMap (Overpass) | al generar |
| Cotos, reservas, cuadrículas de invasoras (anexo III) | WFS ICV `0504_CazaPesca` | al generar |
| Tramos de ríos (anexo I) | PDF DOGV 2020/9220, extraído con pdf.js | al generar |
| Trazado de tramos libres/vedados | `scripts/tramos_geo.py`: extremos del texto localizados en OSM (embalses, azudes, puentes de carretera, confluencias, límite autonómico) y recorrido por el río. Aproximado; solo se dibuja lo que pasa los filtros de seguridad | al generar |
| Tiempo, orto/ocaso, presión | Open-Meteo forecast | en vivo |
| Caudal estimado | Open-Meteo flood (GloFAS) | en vivo |
| Búsqueda de pueblos | Nominatim | en vivo |
| Rutas en coche | OSRM (servidor demo público) | en vivo |

Cebos, temporada y técnicas (`web/species.js`) son contenido escrito a mano, orientativo.
La normativa es la Orden 30/2016 modificada en 2020; hubo otra modificación en 2024 que aún no está incorporada.

## Publicación (GitHub Pages)

La web está en https://avm74.github.io/donde-pescar/ y se publica sola con GitHub Actions (`.github/workflows/pages.yml`):

- **Cada subida a `main`** publica la carpeta `web/` en un minuto.
- **El día 1 de cada mes** regenera los datos (`scripts/build_data.py`), los valida (`scripts/check_data.py`: si alguna fuente devuelve datos vacíos o muy incompletos, falla y no se cambia nada) y, si han cambiado, los guarda en `main` y publica.
- A mano: pestaña *Actions* → *Publicar* → *Run workflow* (con la casilla para actualizar datos).

Los tramos del anexo I (`tramos.json`, `tramos_geo.geojson`) no se regeneran en GitHub: salen del PDF de la orden y de cachés de OSM locales.

## PWA

La app es instalable (manifiesto en `web/manifest.webmanifest`, service worker en `web/sw.js`, iconos en `web/icons/`).

- Sin conexión funcionan las zonas, las fichas, los cotos, las reservas y los tramos (se guardan al instalar) y las teselas del mapa ya vistas (hasta 2000).
- El tiempo, el caudal, las rutas y la búsqueda de pueblos necesitan conexión.
- La publicación pone en `VERSION` (`web/sw.js`) el commit publicado, así los móviles renuevan la app en cada versión.
- Para instalarla en el móvil hay que servirla por HTTPS (en el ordenador vale `localhost`).
