// เบรดบอร์ด: ตำแหน่งรู การเสียบขา และการแปลงวงจรต่อตรงเป็นวงจรบนเบรดบอร์ด
import { PARTS, ROWS, COLS } from './draw.js';
export const rotv = (x, y, r) => r === 1 ? [-y, x] : r === 2 ? [-x, -y] : r === 3 ? [y, -x] : [x, y];
export const partPins = p => PARTS[p.type].pins.map(q => { const [x, y] = rotv(q.x, q.y, p.rot || 0), [dx, dy] = rotv(q.dx, q.dy, p.rot || 0); return { key: p.id + ':' + q.id, x: p.x + x, y: p.y + y, dx, dy, name: `${p.type === 'breadboard' ? '' : PARTS[p.type].name + ' '}${q.name}` }; });
const CABLE = new Set(['lcd', 'servo', 'breadboard']); // อุปกรณ์ที่ต่อด้วยสายเท่านั้น
const holeAt = (b, x, y) => { const c = (x - b.x) / 16 + (COLS + 1) / 2, C = Math.round(c), r = Object.keys(ROWS).find(k => Math.abs(b.y + ROWS[k] - y) < 3); return r && C >= 1 && C <= COLS && Math.abs(c - C) < 0.19 ? `${b.id}:${r}${C}` : null; };
export function plugs(parts) { const bs = parts.filter(p => p.type === 'breadboard'), out = []; if (bs.length) for (const p of parts) if (!CABLE.has(p.type)) for (const q of partPins(p)) for (const b of bs) { const h = holeAt(b, q.x, q.y); if (h) { out.push({ a: q.key, b: h }); break; } } return out; }
export function snap(p, parts) { // ดูดเข้ารูเมื่อขาอยู่เหนือเบรดบอร์ด
  if (CABLE.has(p.type)) return; const qs = partPins(p);
  for (const b of parts) if (b.type === 'breadboard' && qs.some(q => Math.abs(q.x - b.x) < COLS * 8 && Math.abs(q.y - b.y) < 134)) { const q = qs[0]; p.x += b.x + 8 + Math.round((q.x - b.x - 8) / 16) * 16 - q.x; p.y += b.y + Math.round((q.y - b.y) / 16) * 16 - q.y; return; }
}
export const strip = k => k.replace(/:([a-e])(\d+)$/, ':T$2').replace(/:([f-j])(\d+)$/, ':B$2').replace(/:(tp|tn|bp|bn)\d+$/, ':$1');

export function toBreadboard(work, bid) {
  const up = new Map(), f = k => { if (!up.has(k)) up.set(k, k); while (up.get(k) !== k) k = up.get(k); return k; };
  for (const w of work.wires) up.set(f(w.a), f(w.b)); for (const p of work.parts) if (p.type === 'button') { up.set(f(p.id + ':1a'), f(p.id + ':1b')); up.set(f(p.id + ':2a'), f(p.id + ':2b')); }
  const isG = k => k.startsWith('board:GND'), isV = k => /^board:(5V|3V3|VIN)$/.test(k); for (const w of work.wires) for (const k of [w.a, w.b]) if (isG(k)) up.set(f(k), f('gnd'));
  const bb = { id: 'breadboard1', type: 'breadboard', rot: 0, ...(bid === 'uno' ? { x: 262, y: 86 } : { x: 650, y: 172 }) }, X = c => bb.x + (c - (COLS + 1) / 2) * 16, Y = r => bb.y + ROWS[r];
  const parts = [bb], used = new Set(), wires = [], at = new Map(), take = (k, r, c) => { used.add(r + c); at.set(k, (ROWS[r] < 0 ? 'abcde' : 'jihgf') + '|' + c); };
  const src = work.parts.map(p => ({ ...p })), res = src.filter(p => p.type === 'resistor'), W = { led: 4, rgb: 5, button: 5, pot: 5, ldr: 4, buzzer: 4, sonar: 9, dht: 4 }; let col = 2;
  let cable = 0;
  for (const p of src) {
    if (p.type === 'resistor') continue;
    if (CABLE.has(p.type)) { Object.assign(p, bid === 'uno' ? { x: p.type === 'lcd' ? 640 : 560, y: 300 + cable * 110 } : { x: 600, y: 376 + cable * 100 }, { rot: 0 }); cable++; parts.push(p); continue; }
    const n = p.type === 'button' ? 4 : PARTS[p.type].pins.length, c0 = col + Math.floor((W[p.type] - n) / 2); p.rot = 0; const q0 = PARTS[p.type].pins[0], row = p.type === 'button' ? 'e' : 'd'; p.x = X(c0) - q0.x; p.y = Y(row) - q0.y; parts.push(p); col += W[p.type];
    PARTS[p.type].pins.forEach(q => take(p.id + ':' + q.id, p.type !== 'button' ? 'd' : q.y < 0 ? 'e' : 'f', c0 + (q.x - q0.x) / 16));
  }
  for (let left = [...res], n = 0; left.length && n < 9; n++) for (const r of [...left]) { // ตัวต้านทานแนวตั้งคร่อมร่องกลางใต้ขาที่ต่อด้วย มิฉะนั้นวางแนวนอน
    const ends = ['1', '2'].map(e => r.id + ':' + e), hit = ends.map(e => { const o = [...at].filter(([k]) => k !== e && f(k) === f(e)); return o.find(([k]) => !k.startsWith('btn')) || o[0]; }); let e = hit[0] ? 0 : 1; if (hit[0] && hit[1] && f(ends[0]) === f('gnd')) e = 1; if (!hit[e]) continue; const [rows, cs] = hit[e][1].split('|'), c = +cs;
    if (rows[0] === 'a' && !used.has('e' + c) && !used.has('j' + c)) { r.rot = e === 0 ? 1 : 3; r.x = X(c); r.y = (Y('e') + Y('j')) / 2; take(ends[e], 'e', c); take(ends[1 - e], 'j', c); }
    else { const row = rows[0] === 'a' ? 'c' : 'h', d = c + 6 <= COLS ? 1 : -1; r.rot = (e === 0) === (d > 0) ? 0 : 2; r.x = X(c + 3 * d); r.y = Y(row); take(ends[e], row, c); take(ends[1 - e], row, c + 6 * d); }
    parts.push(r); left = left.filter(x => x !== r);
  }
  const free = v => { const [rows, c] = v.split('|'), r = [...rows].find(r => !used.has(r + c)); used.add(r + c); return `breadboard1:${r}${c}`; }, rail = (r, c) => { while (used.has(r + c)) c = c < COLS ? c + 1 : 1; used.add(r + c); return `breadboard1:${r}${c}`; };
  const colOf = k => at.has(k) ? +at.get(k).split('|')[1] : 28, nets = new Map(); for (const k of up.keys()) { const r = f(k); if (!nets.has(r)) nets.set(r, new Set()); nets.get(r).add(k); }
  const vs = [...new Set(work.wires.flatMap(w => [w.a, w.b]).filter(isV))];
  for (const ks of nets.values()) {
    const dev = [...ks].filter(k => k !== 'gnd' && !k.startsWith('board:')).filter(k => !/:(1b|2b)$/.test(k) || !k.startsWith('btn')), bp = [...ks].filter(k => k.startsWith('board:')), G = ks.has('gnd'), v = bp.find(isV); if (!dev.length) continue;
    if (G || v) { const r = G ? 'tn' : vs.indexOf(v) ? 'bp' : 'tp'; wires.push({ a: G ? bp[0] : v, b: rail(r, bid === 'uno' ? (G ? 1 : 30) : 1) }); const seen = new Set(); for (const k of dev) { const s = at.get(k); if (s && seen.has(s)) continue; seen.add(s); wires.push({ a: s ? free(s) : k, b: rail(r, colOf(k)) }); } continue; }
    const ss = [...new Set(dev.map(k => at.get(k) || k))], h = s => s.includes('|') ? free(s) : s; ss.sort((a, b) => a.startsWith('a') - b.startsWith('a')); if (bp[0]) wires.push({ a: bp[0], b: h(ss[0]) }); for (let i = 1; i < ss.length; i++) wires.push({ a: h(ss[i - 1]), b: h(ss[i]) });
  }
  return { ...work, parts, wires };
}
