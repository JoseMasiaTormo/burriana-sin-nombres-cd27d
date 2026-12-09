# Burriana sin nombres

Juego para el móvil: un plano de Burriana sin nombres de calles. Tocas un número, escribes el nombre de la calle y la app te corrige. Los aciertos se comparten entre jugadores.

- `public/`: la página, el plano (`mapa.webp`) y la posición de cada calle (`calles.json`).
- `netlify/functions/api.mjs`: comprueba respuestas y guarda la partida en Netlify Blobs.
- Base cartográfica y nombres: © Dirección General del Catastro.
