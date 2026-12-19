# Dónde pescar · Comunitat Valenciana (prototipo)

App web estática: eliges especie, época y lugar. Muestra qué se pesca ese mes, las zonas cercanas con
registros reales, si están en coto, reserva o área permitida, el horario y el tiempo, y la ruta en coche
desde donde digas (o hasta cualquier punto que pulses en el mapa).

## Uso

```bash
npm run serve          # http://localhost:8765
```

## Regenerar datos

```bash
npm install
npm run tramos         # PDF del DOGV 2020/9220 -> cache/tramos_raw.json
npm run data           # GBIF + OSM + capas ICV -> web/data/
npm run tramos-geo     # sitúa en el mapa los tramos libres/vedados (añade --check para validar)
```
Overpass: por defecto usa el espejo de maps.mail.ru (variable `OVERPASS` para cambiarlo).
Las descargas se guardan en `cache/`: borra la carpeta para forzar datos nuevos.

## Fuentes

| Qué | De dónde | Cuándo |
|---|---|---|
| Observaciones por especie | API de GBIF (`gadmGid=ESP.10_1`) | al generar |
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

La web está en https://avm74.github.io/donde-pescar/ y se sirve desde la rama `gh-pages`, que contiene solo la carpeta `web/`.
Para publicar cambios: haz commit en `main` y ejecuta `npm run publish`.

## PWA

La app es instalable (manifiesto en `web/manifest.webmanifest`, service worker en `web/sw.js`, iconos en `web/icons/`).

- Sin conexión funcionan las zonas, las fichas, los cotos, las reservas y los tramos (se guardan al instalar) y las teselas del mapa ya vistas (hasta 2000).
- El tiempo, el caudal, las rutas y la búsqueda de pueblos necesitan conexión.
- **Al publicar una versión nueva, sube `VERSION` en `web/sw.js`** para que se renueven las copias guardadas.
- Para instalarla en el móvil hay que servirla por HTTPS (en el ordenador vale `localhost`).
