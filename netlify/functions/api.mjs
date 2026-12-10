import { getStore } from "@netlify/blobs";
import { comprobar } from "./comprobar.mjs";
import { descargarOSM, procesar } from "../../public/osm.mjs";

const PARTIDA = "partida-osm", MAPA = "mapa-v3", RESP = "respuestas-v3";
const json = (d, s = 200, extra = {}) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const limpia = (s, n = 20) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
let RCACHE = null;

async function construir(store) {
  const { pub, answers } = procesar(await descargarOSM());
  await store.setJSON(RESP, answers);
  await store.set(MAPA, JSON.stringify(pub));
  RCACHE = answers;
  return pub;
}
async function respuestas(store) {
  if (RCACHE) return RCACHE;
  RCACHE = await store.get(RESP, { type: "json" });
  return RCACHE || {};
}
function valida(pub, answers) {
  if (!pub || !answers || !Array.isArray(pub.streets) || !pub.roads || !Array.isArray(pub.land) || pub.streets.length < 20) return false;
  for (const s of pub.streets) if (!answers[s.id] || typeof answers[s.id].n !== "string") return false;
  return true;
}
async function leer(store) {
  const r = await store.getWithMetadata(PARTIDA, { type: "json" });
  return r ? { data: r.data || { found: {} }, etag: r.etag } : { data: { found: {} }, etag: null };
}
async function cambiar(store, fn) {
  for (let i = 0; i < 6; i++) {
    const { data, etag } = await leer(store);
    const res = fn(data);
    if (res.noSave) return { data, res };
    const w = await store.setJSON(PARTIDA, data, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (w?.modified !== false) return { data, res };
  }
  throw new Error("conflicto");
}
const vista = (d, R) => {
  const out = {};
  for (const [id, f] of Object.entries(d.found || {})) if (R[id]) out[id] = { ...f, n: R[id].n, t: R[id].t, p: R[id].p };
  return { found: out, players: d.players || {}, total: Object.keys(R).length };
};
// Color aleatorio para cada jugador nuevo, lejos de los colores de los demás
function colorNuevo(players) {
  const usados = Object.values(players).map((p) => p.h);
  let best = 0, bd = -1;
  for (let i = 0; i < 40; i++) {
    const h = Math.floor(Math.random() * 360);
    const d = usados.length ? Math.min(...usados.map((u) => Math.min(Math.abs(h - u), 360 - Math.abs(h - u)))) : 360;
    if (d > bd) { bd = d; best = h; }
  }
  const l = best > 40 && best < 200 ? 34 : 46; // verdes y amarillos más oscuros para que se lean
  return { h: best, c: `hsl(${best},72%,${l}%)` };
}
function asegurarJugador(d, by) {
  d.players ||= {};
  if (!d.players[by]) { d.players[by] = colorNuevo(d.players); return true; }
  return false;
}

export default async (req) => {
  const store = getStore({ name: "burriana", consistency: "strong" });
  const accion = new URL(req.url).pathname.split("/").pop();
  try {
    if (req.method === "GET" && accion === "mapa") {
      const txt = await store.get(MAPA);
      if (!txt) return json({ pendiente: true }, 404);
      return new Response(txt, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
    }
    if (req.method === "POST" && accion === "subir-mapa") {
      // El primer móvil que abre el juego descarga OSM y sube el mapa ya preparado
      const b = await req.json().catch(() => null);
      const existe = await store.get(MAPA);
      if (existe && b?.clave !== "burriana") return json({ ok: true, ya: true });
      if (!valida(b?.pub, b?.answers)) return json({ error: "datos" }, 400);
      await store.setJSON(RESP, b.answers);
      await store.set(MAPA, JSON.stringify(b.pub));
      RCACHE = b.answers;
      return json({ ok: true, calles: b.pub.streets.length });
    }
    const R = await respuestas(store);
    if (req.method === "GET" && accion === "estado") return json(vista((await leer(store)).data, R));
    if (req.method !== "POST") return json({ error: "método" }, 405);
    const b = await req.json().catch(() => ({}));
    const id = limpia(b.id, 16);
    const by = limpia(b.by);

    if (accion === "jugador") {
      if (!by) return json({ error: "nombre" }, 400);
      const { data } = await cambiar(store, (d) => (asegurarJugador(d, by) ? {} : { noSave: true }));
      return json(vista(data, R));
    }
    if (accion === "pista") {
      if (!R[id]) return json({ error: "calle" }, 400);
      const n = R[id].n.replace(/^(carrer|calle|avinguda|avenida|plaça|plaza|camí|camino|ronda|passeig|paseo|carretera|travessia|travesía|grup|grupo|passatge|pasaje)\s+(de\s+l'|de\s+la\s+|de\s+les\s+|del\s+|dels\s+|de\s+|d'|l')?/i, "");
      const w = n.split(" "), lvl = Math.max(1, Math.min(10, parseInt(b.nivel, 10) || 1));
      const pista = lvl === 1 ? `El nombre empieza por «${n[0]}» y tiene ${w.length} palabra${w.length > 1 ? "s" : ""}` : `Empieza por «${n.slice(0, Math.min(n.length - 1, lvl * 2))}…»`;
      return json({ pista });
    }
    if (accion === "responder" || accion === "rendirse") {
      if (!R[id] || !by) return json({ error: "datos" }, 400);
      if (accion === "responder") {
        const r = comprobar(limpia(b.texto, 80), R[id].n, R[id].alts);
        if (r !== 1) return json({ ok: false, casi: r === 0.5 });
      }
      const { data, res } = await cambiar(store, (d) => {
        d.found ||= {};
        if (d.found[id]) return { noSave: true, antes: d.found[id] };
        if (accion === "responder") asegurarJugador(d, by);
        d.found[id] = accion === "rendirse" ? { by, given: true, at: Date.now() } : { by, at: Date.now(), hints: Math.min(10, parseInt(b.hints, 10) || 0) };
        return {};
      });
      return json({ ok: accion === "responder", n: R[id].n, t: R[id].t, antes: res.antes || null, ...vista(data, R) });
    }
    if (accion === "reiniciar" || accion === "rehacer-mapa") {
      if (limpia(b.clave, 40).toLowerCase() !== "burriana") return json({ error: "clave" }, 403);
      if (accion === "rehacer-mapa") { await store.delete(MAPA); RCACHE = null; return json({ ok: true }); }
      const { data } = await leer(store);
      await store.setJSON(PARTIDA, { found: {}, players: data.players || {} });
      return json({ ok: true, found: {}, players: data.players || {} });
    }
    return json({ error: "acción" }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: "servidor", detalle: String(e?.message || e).slice(0, 200) }, 500);
  }
};

export const config = { path: "/api/*", excludedPath: ["/api/construir"] };
