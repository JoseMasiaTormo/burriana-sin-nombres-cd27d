// Descarga Burriana de OpenStreetMap (Overpass) y la convierte en datos del juego.
const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.osm.jp/api/interpreter",
];
export const PUEBLOS = [
  { k: "bur", nombre: "Burriana", re: "Burriana|Borriana" },
  { k: "alq", nombre: "Alquerías", re: "Alqueries|Alquer[ií]as" },
];
const consulta = (re) => `[out:json][timeout:80];
area["boundary"="administrative"]["admin_level"="8"]["name"~"${re}"]->.a;
(
  way["highway"](area.a);
  way["landuse"](area.a);
  way["natural"~"^(water|beach|sand|wetland)$"](area.a);
  way["waterway"~"^(river|canal|stream)$"](area.a);
  way["leisure"~"^(park|garden|pitch|playground|marina)$"](area.a);
  rel(pivot.a);
);
out geom;`;

const LAT0 = 39.889, LON0 = -0.085, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110574;
const proj = (lat, lon) => [Math.round((lon - LON0) * KX * 10) / 10, Math.round((LAT0 - lat) * KY * 10) / 10];

const WIDTH = { motorway: 22, trunk: 18, motorway_link: 8, trunk_link: 8, primary: 16, primary_link: 8, secondary: 14, secondary_link: 8, tertiary: 12, tertiary_link: 7, residential: 9, unclassified: 8, living_street: 7, pedestrian: 8, service: 5, track: 4, road: 7, footway: 2.5, path: 2, cycleway: 2.5, bridleway: 2, steps: 2 };
const NOPLAY = new Set(["footway", "path", "cycleway", "bridleway", "steps", "corridor", "platform", "proposed", "construction", "elevator", "motorway", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link", "raceway", "bus_stop"]);
const NODRAW = new Set(["proposed", "construction", "platform", "elevator", "corridor", "bus_stop", "raceway"]);

export function tipoDe(nombre) {
  const w = nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[\s.]+/)[0];
  const T = { carrer: "Calle", calle: "Calle", c: "Calle", avinguda: "Avenida", avenida: "Avenida", av: "Avenida", placa: "Plaza", plaza: "Plaza", placeta: "Plaza", cami: "Camino", camino: "Camino", ronda: "Ronda", passeig: "Paseo", paseo: "Paseo", carretera: "Carretera", travessia: "Travesía", travesia: "Travesía", grup: "Grupo", grupo: "Grupo", urbanitzacio: "Urbanización", urbanizacion: "Urbanización", passatge: "Pasaje", pasaje: "Pasaje", senda: "Senda", via: "Vía", partida: "Partida", glorieta: "Glorieta", rotonda: "Glorieta", raval: "Calle", carrero: "Callejón", carrerò: "Callejón", "carreró": "Callejón" };
  return T[w] || "Calle";
}

function dp(pts, eps) { // Douglas-Peucker sobre [[x,y],...]
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); const [x1, y1] = pts[a], [x2, y2] = pts[b];
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9;
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function dpRing(pts, eps) {
  if (pts.length < 5) return pts;
  let far = 1, md = -1; for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > md) { md = d; far = i; } }
  const a = dp(pts.slice(0, far + 1), eps), b = dp(pts.slice(far), eps);
  return a.concat(b.slice(1));
}
const flat = (pts) => pts.flatMap((p) => [Math.round(p[0]), Math.round(p[1])]);
const plen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };

// Une tramos de la misma calle que comparten extremo
function chains(lines) {
  const key = (p) => p[0].toFixed(1) + "," + p[1].toFixed(1);
  const L = lines.map((l) => l.slice()); const used = new Array(L.length).fill(false); const out = [];
  const ends = new Map();
  L.forEach((l, i) => { for (const k of [key(l[0]), key(l[l.length - 1])]) { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  for (let i = 0; i < L.length; i++) {
    if (used[i]) continue; used[i] = true; let c = L[i].slice();
    let grown = true;
    while (grown) {
      grown = false;
      for (const side of [0, 1]) {
        const k = key(side ? c[c.length - 1] : c[0]);
        for (const j of ends.get(k) || []) {
          if (used[j]) continue; let l = L[j];
          if (side) { if (key(l[0]) !== k) l = l.slice().reverse(); c = c.concat(l.slice(1)); }
          else { if (key(l[l.length - 1]) !== k) l = l.slice().reverse(); c = l.slice(0, -1).concat(c); }
          used[j] = true; grown = true; break;
        }
      }
    }
    out.push(c);
  }
  return out;
}
const P0center = (pueblos) => { const b = pueblos.find((p) => p.k === "bur"); return b && b.n ? b.center : proj(39.8893, -0.0855); };
const fnv = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };

async function bajar(QUERY, intentos, log) {
  const errores = [];
  const enNode = typeof window === "undefined";
  for (let vuelta = 0; vuelta < intentos; vuelta++) {
    for (const u of MIRRORS) {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 90000);
        const headers = { "content-type": "application/x-www-form-urlencoded" };
        if (enNode) headers["user-agent"] = "burriana-sin-nombres/1.0 (juego de calles; https://burriana-sin-nombres.netlify.app)";
        const r = await fetch(u, { method: "POST", body: "data=" + encodeURIComponent(QUERY), headers, signal: ctl.signal });
        clearTimeout(t);
        if (!r.ok) { errores.push(u + " " + r.status); log(u + " " + r.status); continue; }
        const d = await r.json();
        if ((d.elements || []).length > 100) return d;
        errores.push(u + " vacío (" + (d.remark || "") + ")"); log(errores[errores.length - 1]);
      } catch (e) { errores.push(u + " " + (e?.message || e)); log(errores[errores.length - 1]); }
    }
    if (vuelta < intentos - 1) await new Promise((r) => setTimeout(r, 30000));
  }
  throw new Error("Overpass no responde: " + errores.slice(-6).join(" | "));
}
export async function descargarOSM({ intentos = 1, log = () => {} } = {}) {
  const out = [];
  for (const p of PUEBLOS) out.push({ ...p, osm: await bajar(consulta(p.re), intentos, log) });
  return out;
}

export function procesar(lista) {
  if (!Array.isArray(lista)) lista = [{ ...PUEBLOS[0], osm: lista }];
  const land = [], roads = {}, byName = new Map(), seen = new Set();
  let bound = [];
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const P of lista) for (const el of P.osm.elements) {
    const uid = el.type + el.id; if (el.type === "way" && !el.tags?.highway && seen.has(uid)) continue; seen.add(uid);
    if (el.type === "relation" && el.tags?.boundary === "administrative") {
      for (const m of el.members || []) if (m.type === "way" && m.geometry && m.role !== "inner") {
        const pts = m.geometry.map((g) => proj(g.lat, g.lon));
        for (const [x, y] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
        bound.push(flat(dp(pts, 3)));
      }
      continue;
    }
    if (el.type !== "way" || !el.geometry) continue;
    const t = el.tags || {};
    const pts = el.geometry.map((g) => proj(g.lat, g.lon));
    if (t.highway) {
      if (NODRAW.has(t.highway) || t.area === "yes") continue;
      let w = parseFloat(t.width) || WIDTH[t.highway] || 6; w = Math.max(2, Math.min(24, w));
      const s = dp(pts, 0.7);
      const wk = String(Math.round(w));
      (roads[wk] ||= []).push(flat(s));
      const name = (t.name || "").trim();
      if (name && !NOPLAY.has(t.highway)) {
        const k = P.k + "|" + name.toLowerCase();
        if (!byName.has(k)) byName.set(k, { n: name, p: P.k, alts: new Set(), lines: [], w: 0, len: 0 });
        const g = byName.get(k);
        for (const a of ["name:es", "name:ca", "name:va", "alt_name", "official_name", "short_name", "loc_name", "alt_name:es", "old_name"]) if (t[a]) for (const v of String(t[a]).split(";")) g.alts.add(v.trim());
        g.lines.push(s); g.w = Math.max(g.w, w); g.len += plen(s);
      }
      continue;
    }
    const closed = el.geometry.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    let kind = null;
    if (t.landuse && /^(residential|retail|commercial|construction|religious|cemetery|education|garages)$/.test(t.landuse)) kind = "u";
    else if (t.landuse && /^(industrial|port|railway|harbour)$/.test(t.landuse)) kind = "i";
    else if (t.leisure && /^(park|garden|playground)$/.test(t.leisure) || t.landuse === "grass" || t.landuse === "village_green" || t.landuse === "recreation_ground") kind = "p";
    else if (t.leisure === "pitch") kind = "s";
    else if (t.natural === "water" || t.landuse === "basin" || t.landuse === "reservoir" || t.leisure === "marina") kind = "w";
    else if (t.natural === "beach" || t.natural === "sand") kind = "b";
    else if (t.landuse && /^(orchard|farmland|meadow|greenhouse_horticulture|plant_nursery)$/.test(t.landuse)) kind = "f";
    if (kind && closed) land.push([kind, flat(dpRing(pts, 1.2))]);
    else if (t.waterway) land.push(["r" + (t.waterway === "river" ? 14 : 4), flat(dp(pts, 1.2))]);
  }
  // Orden: campos primero, luego urbano, parques, agua
  const ORD = { f: 0, u: 1, i: 1, s: 2, p: 2, b: 2, w: 3 };
  land.sort((a, b) => (ORD[a[0]] ?? 4) - (ORD[b[0]] ?? 4));

  const streets = [], answers = {};
  const ids = new Set();
  for (const g of byName.values()) {
    // Burriana conserva los ids de antes (la partida en curso sigue valiendo)
    let id = fnv((g.p === "bur" ? "" : g.p + "|") + g.n.toLowerCase()); while (ids.has(id)) id += "x"; ids.add(id);
    const ch = chains(g.lines).map((c) => flat(c));
    streets.push({ id, p: g.p, t: tipoDe(g.n), w: Math.round(g.w), c: ch, l: Math.round(g.len) });
    answers[id] = { n: g.n, t: tipoDe(g.n), p: g.p, alts: [...g.alts].filter((a) => a && a !== g.n) };
  }
  streets.sort((a, b) => b.l - a.l);
  // Centro de cada pueblo: mediana de sus calles urbanas
  const pueblos = PUEBLOS.map((P) => {
    const xs = [], ys = [];
    for (const s of streets) if (s.p === P.k && s.w >= 7 && s.l < 1500) { const c = s.c[0]; const m = Math.floor(c.length / 4) * 2; xs.push(c[m]); ys.push(c[m + 1]); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const n = streets.filter((s) => s.p === P.k).length;
    return { k: P.k, nombre: P.nombre, n, center: xs.length ? [xs[xs.length >> 1], ys[ys.length >> 1]] : [0, 0] };
  });
  const [cx, cy] = P0center(pueblos);
  if (!isFinite(minx)) { minx = -4000; miny = -4000; maxx = 6000; maxy = 4000; }
  return {
    pub: { v: 3, pueblos, bbox: [Math.floor(minx), Math.floor(miny), Math.ceil(maxx), Math.ceil(maxy)], center: [cx, cy], bound, land, roads, streets, made: new Date().toISOString(), src: "© OpenStreetMap contributors" },
    answers,
  };
}
