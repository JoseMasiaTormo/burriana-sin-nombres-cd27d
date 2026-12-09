const STOP = new Set(['calle','carrer','c','cl','avenida','avinguda','av','avda','plaza','placa','pl','pz','plazoleta','placeta','ronda','rd','camino','cami','cm','paseo','passeig','ps','carretera','cr','ctra','travessia','travesia','grup','grupo','passatge','pasaje','urbanitzacio','urbanizacion','glorieta','via','senda','de','del','dels','la','las','les','el','los','l','d','y','en','na','lo','al','a']);
const ROM = { i:'1', ii:'2', iii:'3', iv:'4', v:'5', vi:'6', vii:'7', viii:'8', ix:'9', x:'10', xi:'11', xii:'12', xiii:'13', pio:'pius', jaume:'jaime', u:'1', un:'1', dos:'2', tres:'3' };
const SYN = { sant:'san', santa:'santa', mare:'virgen', deu:'', josep:'jose', joan:'juan', vicent:'vicente', bautista:'bta', baptista:'bta', lluis:'luis', angels:'angeles', pere:'pedro', jaume:'jaime', francesc:'francisco', miquel:'miguel', antoni:'antonio', jordi:'jorge', blai:'blas', mestre:'maestro', doctor:'dr', dr:'dr', germans:'hermanos', hermanos:'hermanos', mossen:'mosen', mosen:'mosen' };
export function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/·/g, '').replace(/['’`´.\-]/g, ' ').replace(/[^a-z0-9ñ ]/g, ' ')
    .split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => ROM[w] ?? SYN[w] ?? w).filter(Boolean).join(' ');
}
function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[n]; }
// 1 = correcta, 0.5 = casi, 0 = no
function uno(texto, nombre) {
  const a = norm(texto), b = norm(nombre); if (!a || !b) return 0; if (a === b) return 1;
  const sim = 1 - lev(a, b) / Math.max(a.length, b.length); if (sim >= 0.8) return 1;
  const bw = b.split(' '), aw = a.split(' '); const last = bw[bw.length - 1];
  if (bw.length > 2 && aw.includes(last) && last.length > 4 && a.length >= b.length * 0.5) return 1;
  return sim >= 0.6 ? 0.5 : 0;
}
export function comprobar(texto, nombre, alts = []) { let best = 0; for (const n of [nombre, ...alts]) { const r = uno(texto, n); if (r > best) best = r; if (best === 1) break; } return best; }
