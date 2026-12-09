import { getStore } from "@netlify/blobs";
import R from "./respuestas.mjs";
import { comprobar } from "./comprobar.mjs";

const KEY = "partida";
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const limpia = (s, n = 20) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

async function leer(store) {
  const r = await store.getWithMetadata(KEY, { type: "json", consistency: "strong" });
  return r ? { data: r.data || { found: {} }, etag: r.etag } : { data: { found: {} }, etag: null };
}
// Escribe con control de concurrencia: si otro jugador ha guardado a la vez, se reintenta
async function cambiar(store, fn) {
  for (let i = 0; i < 5; i++) {
    const { data, etag } = await leer(store);
    const res = fn(data);
    if (res.noSave) return { data, res };
    const opts = etag ? { onlyIfMatch: etag } : { onlyIfNew: true };
    const w = await store.setJSON(KEY, data, opts);
    if (w?.modified !== false) return { data, res };
  }
  throw new Error("conflicto");
}
const vista = (d) => {
  const out = {};
  for (const [id, f] of Object.entries(d.found || {})) out[id] = { ...f, n: R[id][1], t: R[id][0] };
  return { found: out, total: Object.keys(R).length };
};

export default async (req) => {
  const store = getStore({ name: "burriana", consistency: "strong" });
  const url = new URL(req.url);
  const accion = url.pathname.split("/").pop();
  try {
    if (req.method === "GET" && accion === "estado") return json(vista((await leer(store)).data));
    if (req.method !== "POST") return json({ error: "método" }, 405);
    const b = await req.json().catch(() => ({}));
    const id = String(parseInt(b.id, 10));
    const by = limpia(b.by);

    if (accion === "pista") {
      if (!R[id]) return json({ error: "calle" }, 400);
      const n = R[id][1], w = n.split(" "), lvl = Math.max(1, Math.min(10, parseInt(b.nivel, 10) || 1));
      const pista = lvl === 1 ? `Empieza por «${n[0]}» y tiene ${w.length} palabra${w.length > 1 ? "s" : ""}` : `Empieza por «${n.slice(0, Math.min(n.length - 1, lvl * 2))}…»`;
      return json({ pista });
    }
    if (accion === "responder" || accion === "rendirse") {
      if (!R[id] || !by) return json({ error: "datos" }, 400);
      let r = 1;
      if (accion === "responder") {
        r = comprobar(limpia(b.texto, 80), R[id][1]);
        if (r !== 1) return json({ ok: false, casi: r === 0.5 });
      }
      const { data, res } = await cambiar(store, (d) => {
        d.found ||= {};
        if (d.found[id]) return { noSave: true, antes: d.found[id] };
        d.found[id] = accion === "rendirse" ? { by, given: true, at: Date.now() } : { by, at: Date.now(), hints: Math.min(10, parseInt(b.hints, 10) || 0) };
        return {};
      });
      return json({ ok: accion === "responder", n: R[id][1], t: R[id][0], antes: res.antes || null, ...vista(data) });
    }
    if (accion === "reiniciar") {
      if (limpia(b.clave, 40).toLowerCase() !== "burriana") return json({ error: "clave" }, 403);
      await store.setJSON(KEY, { found: {} });
      return json({ ok: true, found: {} });
    }
    return json({ error: "acción" }, 404);
  } catch (e) {
    return json({ error: "servidor" }, 500);
  }
};

export const config = { path: "/api/*" };
