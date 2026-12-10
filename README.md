# Burriana sin nombres

Juego para el móvil: el plano de Burriana y Alquerías del Niño Perdido sin nombres de calles. Tocas una calle, escribes su nombre y la app te corrige. Los aciertos se escriben a lo largo de la calle y se comparten entre jugadores.

- `public/index.html`: la página. Dibuja el plano en SVG con los datos de `/api/mapa`.
- `netlify/functions/lib/osm.mjs`: descarga Burriana de OpenStreetMap (Overpass) y la prepara (calles agrupadas por nombre, manzanas, límite del término).
- `netlify/functions/api.mjs`: sirve el mapa, comprueba respuestas en el servidor y guarda la partida en Netlify Blobs.
- Para volver a descargar el mapa de OSM: `POST /api/rehacer-mapa` con `{"clave":"burriana"}`.

Mapa: © OpenStreetMap contributors (ODbL).
