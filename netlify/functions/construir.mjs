import { getStore } from "@netlify/blobs";
import { descargarOSM, procesar } from "../../public/osm.mjs";
// Función en segundo plano: descarga OpenStreetMap y guarda el mapa (puede tardar más de 30 s)
export default async () => {
  const store = getStore({ name: "burriana", consistency: "strong" });
  if (await store.get("mapa-v2")) return;
  const { pub, answers } = procesar(await descargarOSM({ intentos: 6, log: (m) => console.log(m) }));
  await store.setJSON("respuestas-v2", answers);
  await store.set("mapa-v2", JSON.stringify(pub));
};
export const config = { background: true, path: "/api/construir" };
