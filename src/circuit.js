// คำนวณแรงดันและกระแสด้วยวิธีแรงดันโนด (nodal analysis) ทุกแหล่งจ่ายมีความต้านทานภายใน
import { strip } from './bb.js';
export const LED_VF = { red: 1.9, yellow: 2.0, green: 2.1, blue: 2.8, white: 2.8 };
const LEAK = 1e-9, GSUP = 5, RD = 12, GSW = 100;

export const ldrOhm = pos => 10 ** (5.3 - 2.7 * pos); // มืด 200 kΩ สว่างจ้า 400 Ω
const DEV = { buzzer: ['P', 'N'], servo: ['GND', 'V', 'S'], sonar: ['VCC', 'TRIG', 'ECHO', 'GND'], dht: ['VCC', 'DATA', 'GND'], lcd: ['GND', 'VCC', 'SDA', 'SCL'] };

export class Circuit {
  // parts: [{id,type,...}], wires: [{a:'part:pin', b:'part:pin'}]
  constructor(board, parts, wires) {
    this.board = board; this.parts = parts; this.cache = new Map();
    const up = new Map(), f = k => { k = strip(k); if (!up.has(k)) up.set(k, k); while (up.get(k) !== k) k = up.get(k); return k; };
    const un = (a, b) => up.set(f(a), f(b));
    const byG = new Map(); for (const p of board.pins) { f('board:' + p.id); if (p.gpio != null) { if (byG.has(p.gpio)) un('board:' + p.id, byG.get(p.gpio)); byG.set(p.gpio, 'board:' + p.id); } if (p.id.startsWith('GND')) un('board:' + p.id, 'gnd'); }
    for (const p of parts) if (p.type === 'button') { un(p.id + ':1a', p.id + ':1b'); un(p.id + ':2a', p.id + ':2b'); }
    for (const w of wires) un(w.a, w.b);
    const gnd = f('gnd'), ids = new Map([[gnd, 0]]);
    this.node = k => { const r = f(k); if (!ids.has(r)) ids.set(r, ids.size); return ids.get(r); };
    this.pinNode = new Map(); for (const p of board.pins) if (p.gpio != null) this.pinNode.set(p.gpio, this.node('board:' + p.id));
    this.sup = board.pins.filter(p => board.supply[p.id]).map(p => ({ id: p.id, n: this.node('board:' + p.id), v: board.supply[p.id] }));
    this.R = []; this.leds = []; this.sw = []; this.pots = [];
    for (const p of parts) {
      const n = k => this.node(p.id + ':' + k);
      if (p.type === 'resistor') this.R.push([n('1'), n('2'), 1 / Math.max(p.ohm, 0.1)]);
      if (p.type === 'led') this.leds.push({ id: p.id, a: n('A'), k: n('K'), vf: LED_VF[p.color] });
      if (p.type === 'button') this.sw.push({ p, a: n('1a'), b: n('2a') });
      if (p.type === 'pot') this.pots.push({ p, a: n('1'), w: n('S'), b: n('2') });
    }
    this.vr = []; this.dev = []; this.shorted = [];
    for (const p of parts) {
      const n = k => this.node(p.id + ':' + k);
      const same = { led: ['A', 'K'], resistor: ['1', '2'], ldr: ['1', '2'], buzzer: ['P', 'N'] }[p.type]; if (same && n(same[0]) === n(same[1])) this.shorted.push(p);
      if (p.type === 'rgb') for (const [c, vf] of [['R', 1.9], ["G", 2.8], ["B", 2.8]]) this.leds.push({ id: p.id + '.' + c, a: n(c), k: n('K'), vf });
      if (p.type === 'ldr') this.vr.push({ p, a: n('1'), b: n('2') });
      if (p.type === 'buzzer') this.R.push([n('P'), n('N'), 1 / 1000]);
      if (DEV[p.type]) this.dev.push({ p, type: p.type, n: Object.fromEntries(DEV[p.type].map(k => [k, n(k)])) });
    }
    this.N = ids.size;
  }
  // drive: Map gpio -> {out:0|1} | {pull:1|-1} | {} ; คืน {v:[], led:{}, isup:{}, igpio:{}, driven:Set}
  solve(drive) {
    let key = ''; for (const [g, d] of drive) key += g + (d.src != null ? 's' + d.src : d.out != null ? 'o' + d.out : d.pull ? 'p' + d.pull : '') + ',';
    for (const s of this.sw) key += s.p.down ? 'D' : 'U'; for (const p of this.pots) key += ';' + p.p.pos; for (const p of this.vr) key += ';' + p.p.pos;
    let r = this.cache.get(key); if (r) return r;
    r = this.#calc(drive); if (this.cache.size > 4000) this.cache.clear(); this.cache.set(key, r); return r;
  }
  #calc(drive) {
    const N = this.N, bd = this.board, G = [], I = new Float64Array(N); for (let i = 0; i < N; i++) { G.push(new Float64Array(N)); G[i][i] = LEAK; }
    const link = []; // เส้นที่นำกระแสได้ ใช้หาขาลอย
    const cond = (M, a, b, g) => { M[a][a] += g; M[b][b] += g; M[a][b] -= g; M[b][a] -= g; };
    const src = new Set([0]), norton = (n, v, g) => { G[n][n] += g; I[n] += v * g; src.add(n); };
    for (const s of this.sup) norton(s.n, s.v, GSUP);
    for (const [g, d] of drive) { if (d.src != null) { norton(d.n, d.src, 1 / 100); continue; } const n = this.pinNode.get(g); if (n == null) continue; if (d.out != null) norton(n, d.out ? bd.vcc : 0, 1 / bd.rout); else if (d.pull) norton(n, d.pull > 0 ? bd.vcc : 0, 1 / bd.rpull); }
    for (const [a, b, g] of this.R) { cond(G, a, b, g); link.push([a, b]); }
    for (const s of this.sw) if (s.p.down) { cond(G, s.a, s.b, GSW); link.push([s.a, s.b]); }
    for (const p of this.pots) { const x = Math.min(0.9999, Math.max(0.0001, p.p.pos)); cond(G, p.a, p.w, 1 / (p.p.ohm * x)); cond(G, p.w, p.b, 1 / (p.p.ohm * (1 - x))); link.push([p.a, p.w], [p.w, p.b]); }
    for (const p of this.vr) { cond(G, p.a, p.b, 1 / ldrOhm(p.p.pos)); link.push([p.a, p.b]); }
    const on = this.leds.map(() => false); let v;
    for (let it = 0; it < 60; it++) {
      const M = G.map(r => r.slice()), J = I.slice();
      this.leds.forEach((d, i) => { if (on[i]) { cond(M, d.a, d.k, 1 / RD); J[d.a] += d.vf / RD; J[d.k] -= d.vf / RD; } });
      v = gauss(M, J); let ch = 0;
      for (let i = 0; i < on.length; i++) { const w = v[this.leds[i].a] - v[this.leds[i].k] > this.leds[i].vf; if (w !== on[i] && (it < 12 || !ch)) { on[i] = w; ch++; } }
      if (!ch) break;
    }
    const led = {}; this.leds.forEach((d, i) => { led[d.id] = on[i] ? Math.max(0, (v[d.a] - v[d.k] - d.vf) / RD) : 0; link.push([d.a, d.k]); });
    const isup = {}; for (const s of this.sup) isup[s.id] = (s.v - v[s.n]) * GSUP;
    const igpio = {}; for (const [g, d] of drive) if (d.out != null) igpio[g] = ((d.out ? bd.vcc : 0) - v[this.pinNode.get(g)]) / bd.rout;
    for (let ch = true; ch;) { ch = false; for (const [a, b] of link) if (src.has(a) !== src.has(b)) { src.add(a); src.add(b); ch = true; } }
    return { v, led, isup, igpio, driven: src };
  }
}
function gauss(A, b) { // โนด 0 คือ GND = 0V
  const n = b.length, x = new Float64Array(n);
  for (let i = 1; i < n; i++) { const p = A[i][i]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / p; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  for (let i = n - 1; i > 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
