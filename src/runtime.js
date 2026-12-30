// รันโค้ดที่แปลแล้วด้วยเวลาจำลอง (ไมโครวินาที) และเชื่อมขาบอร์ดกับวงจร
import { compile } from './lang.js';
export class SimError extends Error { constructor(m, line) { super(m); this.line = line; } }
const dec = new TextDecoder(), toB = s => { let r = ''; for (const b of new TextEncoder().encode(s)) r += String.fromCharCode(b); return r; };

/* ---------- ตัวช่วยของโค้ดที่แปลแล้ว ---------- */
const die = m => { throw new SimError(m); };
const $ix = (a, i) => { if (typeof i === 'string' || (i >= 0 && i < a.length)) return i; die(`ใช้อาร์เรย์ลำดับ [${i}] แต่มีแค่ 0 ถึง ${a.length - 1}`); };
const $nn = p => p ?? die('ใช้ตัวชี้ที่เป็น NULL');
const $pa = (p, n) => { $nn(p); return { a: p.a, i: p.i + n }; };
const $pe = (a, b) => a === b || (!!a && !!b && ((a.a === b.a && a.i === b.i) || (typeof a.a[a.i] === 'object' && a.a[a.i] === b.a[b.i])));
const $cs = p => { $nn(p); let s = ''; for (let i = p.i; ; i++) { if (i >= p.a.length) die('ข้อความ char ไม่มีตัวปิดท้าย (\\0)'); if (!p.a[i]) return s; s += String.fromCharCode(p.a[i] & 255); } };
const $ci = (s, n) => { const a = new Int8Array(n); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const $ai = (a, v) => { for (let i = 0; i < v.length; i++) a[i] = v[i]; return a; };
const $cpy = (p, s) => { $nn(p); if (p.i + s.length + 1 > p.a.length) die(`ข้อความยาว ${s.length} ตัว ใส่ในอาร์เรย์ขนาด ${p.a.length - p.i} ไม่พอ`); for (let i = 0; i < s.length; i++) p.a[p.i + i] = s.charCodeAt(i); p.a[p.i + s.length] = 0; return s.length; };
const $cl = o => { if (Array.isArray(o)) return o.map($cl); if (ArrayBuffer.isView(o)) return o.slice(); if (o && typeof o === 'object' && !('i' in o && 'a' in o && Object.keys(o).length === 2)) { const r = {}; for (const k in o) r[k] = $cl(o[k]); return r; } return o; };
const $cp = (d, s) => Object.assign(d, $cl(s));
const $dv = (a, b) => b ? Math.trunc(a / b) : die('หารด้วย 0'), $md = (a, b) => b ? a % b : die('หารเอาเศษด้วย 0');
const $cn = (x, a, b) => x < a ? a : x > b ? b : x, $bw = (x, n, v) => v ? x | (1 << n) : x & ~(1 << n);
const $fs = (x, d) => Number.isNaN(x) ? 'nan' : !Number.isFinite(x) ? (x < 0 ? '-inf' : 'inf') : Math.abs(x) > 4294967040 ? 'ovf' : x.toFixed(Math.min(20, Math.max(0, d)));
const $bs = (x, b) => b === 0 ? String.fromCharCode(x & 255) : b === 10 || b < 2 || b > 36 ? String(x) : (x < 0 ? x >>> 0 : x).toString(b).toUpperCase();
const $ca = (s, i) => i >= 0 && i < s.length ? s.charCodeAt(i) << 24 >> 24 : 0;
const $sc = (s, i, c) => i >= 0 && i < s.length ? s.slice(0, i) + String.fromCharCode(c & 255) + s.slice(i + 1) : s;
function $pf(f, a, flt) {
  let k = 0; return f.replace(/%([-+0 #]*)(\d+)?(?:\.(\d+))?(hh|h|ll|l|z)?([diuxXcsfeg%])/g, (m, fl, w, pr, _, c) => {
    if (c === '%') return '%'; if (k >= a.length) die(`printf มี ${m} แต่ใส่ค่าไม่ครบ`); let v = a[k++], s;
    if (c === 's') { s = $cs(typeof v === 'object' ? v : die('%s ต้องใช้กับข้อความ')); if (pr != null) s = s.slice(0, +pr); }
    else if (typeof v === 'object') die(`${m} ต้องใช้กับตัวเลข ไม่ใช่ข้อความ`);
    else if (c === 'c') s = String.fromCharCode(v & 255); else if ('feg'.includes(c)) s = !flt ? '?' : c === 'e' ? v.toExponential(pr ?? 6) : v.toFixed(pr ?? 6);
    else { v = Math.trunc(v); s = c === 'x' ? (v < 0 ? v >>> 0 : v).toString(16) : c === 'X' ? (v < 0 ? v >>> 0 : v).toString(16).toUpperCase() : c === 'u' && v < 0 ? String(v >>> 0) : String(v); }
    if (fl.includes('+') && 'dif'.includes(c) && v >= 0) s = '+' + s;
    if (w && s.length < +w) s = fl.includes('-') ? s.padEnd(+w) : fl.includes('0') && c !== 's' ? (/^[-+]/.test(s) ? s[0] + s.slice(1).padStart(w - 1, '0') : s.padStart(+w, '0')) : s.padStart(+w); return s;
  });
}
const num = s => { const m = /^\s*[+-]?\d+/.exec(s); return m ? parseInt(m[0]) | 0 : 0; }, flo = s => { const m = /^\s*[+-]?(\d+\.?\d*|\.\d+)/.exec(s); return m ? parseFloat(m[0]) : 0; };
const low = s => s.replace(/[A-Z]/g, c => c.toLowerCase()), upp = s => s.replace(/[a-z]/g, c => c.toUpperCase());
const $str = {
  length: s => s.length, charAt: $ca, substring: (s, a, b = s.length) => s.substring(a, b), toInt: num, toFloat: s => Math.fround(flo(s)), toDouble: flo, equals: (a, b) => +(a === b), equalsIgnoreCase: (a, b) => +(low(a) === low(b)),
  startsWith: (a, b) => +a.startsWith(b), endsWith: (a, b) => +a.endsWith(b), indexOf: (s, x, i = 0) => s.indexOf(x, i), lastIndexOf: (s, x, i = Infinity) => s.lastIndexOf(x, i), compareTo: (a, b) => a < b ? -1 : a > b ? 1 : 0, isEmpty: s => +!s, c_str: s => ({ a: $ci(s, s.length + 1), i: 0 }),
  trim: s => s.replace(/^[ \t\r\n\v\f]+|[ \t\r\n\v\f]+$/g, ''), toUpperCase: upp, toLowerCase: low, replace: (s, a, b) => a ? s.split(a).join(b) : s, remove: (s, i, n = Infinity) => s.slice(0, i) + (n === Infinity ? '' : s.slice(i + n)), concat: (s, x) => s + x, setCharAt: $sc, reserve: s => s,
};
const is = re => c => +(c > 0 && re.test(String.fromCharCode(c)));
const $lib = {
  ...Object.fromEntries('sqrt pow sin cos tan asin acos atan atan2 exp log log10 floor ceil'.split(' ').map(k => [k, Math[k]])), fabs: Math.abs, fmod: (a, b) => a % b, round: x => Math.sign(x) * Math.round(Math.abs(x)) | 0, radians: x => x * Math.PI / 180, degrees: x => x * 180 / Math.PI, isnan: x => +Number.isNaN(x),
  map: (x, a, b, c, d) => b === a ? die('map() ช่วงเดิมกว้าง 0') : Math.trunc((x - a) * (d - c) / (b - a)) + c | 0,
  isDigit: is(/\d/), isAlpha: is(/[a-z]/i), isAlphaNumeric: is(/[a-z\d]/i), isSpace: is(/\s/), isUpperCase: is(/[A-Z]/), isLowerCase: is(/[a-z]/), isPunct: is(/[!-/:-@[-`{-~]/), toUpperCase: c => c >= 97 && c <= 122 ? c - 32 : c, toLowerCase: c => c >= 65 && c <= 90 ? c + 32 : c,
  strlen: p => $cs(p).length, strcmp: (a, b) => $str.compareTo($cs(a), $cs(b)), strncmp: (a, b, n) => $str.compareTo($cs(a).slice(0, n), $cs(b).slice(0, n)), strcpy: (d, s) => ($cpy(d, $cs(s)), d), strncpy: (d, s, n) => { const t = $cs(s).slice(0, n); for (let i = 0; i < n; i++) d.a[$ix(d.a, d.i + i)] = t.charCodeAt(i) || 0; return d; }, strcat: (d, s) => ($cpy(d, $cs(d) + $cs(s)), d), atoi: p => num($cs(p)), atol: p => num($cs(p)), atof: p => flo($cs(p)),
};
Object.assign($lib, { lround: $lib.round, isdigit: $lib.isDigit, isalpha: $lib.isAlpha, isspace: $lib.isSpace, isupper: $lib.isUpperCase, islower: $lib.isLowerCase, toupper: $lib.toUpperCase, tolower: $lib.toLowerCase });
/* ---------- ไลบรารีอุปกรณ์ ---------- */
class ServoL {
  constructor(m) { this.m = m; this.g = null; this.us = 1472; }
  attach(g) { this.g = g; this.m.servoOn = true; this.#out(); return 1; } attached() { return this.g == null ? 0 : 1; } detach() { if (this.g != null) this.m.noTone(this.g); this.g = null; }
  write(a) { this.writeMicroseconds(a >= 200 ? a : 544 + $cn(a, 0, 180) * 1856 / 180); } writeMicroseconds(us) { this.us = $cn(us, 544, 2400); if (this.g == null) this.m.warn('sv', 'สั่งเซอร์โวก่อนเรียก attach(ขา) เซอร์โวจึงยังไม่หมุน'); else this.#out(); }
  read() { return Math.round((this.us - 544) * 180 / 1856); } readMicroseconds() { return Math.round(this.us); } setPeriodHertz() { }
  #out() { this.m.t += 5; this.m.setPwm(this.g, this.us / 20000, 50); }
}
class DhtL {
  constructor(m, g, type) { Object.assign(this, { m, g, type, last: -1e12, v: null }); }
  begin() { this.ok = true; }
  *#read() {
    const m = this.m; if (m.t - this.last < 2e6 && this.v) return this.v; yield* m.wait(25000); this.last = m.t; const n = m.ckt.pinNode.get(this.g), d = m.ckt.dev.find(d => d.type === 'dht' && d.n.DATA === n); this.v = [NaN, NaN];
    if (!d) m.warn('dht', `ไม่พบ DHT11 ที่ขา ${this.g} ตรวจว่าสาย DATA ต่อถูกขา`); else if (m.volts(d.n.VCC, d.n.GND) < 2.9) m.warn('dhtp', 'DHT11 ยังไม่ได้รับไฟเลี้ยง ต่อ VCC และ GND ให้ครบ'); else if (this.type !== 11) m.warn('dhtt', 'เซนเซอร์ในตัวจำลองเป็นรุ่น DHT11 ให้ใช้ DHT11 ในโค้ด'); else if (!this.ok) m.warn('dhtb', 'ยังไม่ได้เรียก begin() ของ DHT ใน setup()'); else this.v = [Math.round(d.p.temp), Math.round(d.p.hum)]; return this.v;
  }
  *readTemperature(f) { const t = (yield* this.#read())[0]; return f ? Math.fround(t * 1.8 + 32) : t; } *readHumidity() { return (yield* this.#read())[1]; }
  computeHeatIndex(t, h, f = 1) { if (!f) t = t * 1.8 + 32; let r = 0.5 * (t + 61 + (t - 68) * 1.2 + h * 0.094); if (r > 79) r = -42.379 + 2.04901523 * t + 10.14333127 * h - 0.22475541 * t * h - 0.00683783 * t * t - 0.05481717 * h * h + 0.00122874 * t * t * h + 0.00085282 * t * h * h - 0.00000199 * t * t * h * h; return Math.fround(f ? r : (r - 32) / 1.8); }
}
class LcdL {
  constructor(m, addr, cols, rows) { Object.assign(this, { m, addr, cols, rows, on: true, light: false, ready: false, x: 0, y: 0, cur: 0, shift: 0, mem: new Uint8Array(80).fill(32), cg: [], ver: 0 }); m.lcds.push(this); }
  #t(us) { this.m.t += us; this.ver++; } init() { this.ready = true; this.clear(); if (this.addr !== 0x27) this.m.warn('lcda', 'จอ LCD ในตัวจำลองใช้ที่อยู่ 0x27'); this.m.lcdCheck(); } begin() { this.init(); }
  backlight() { this.light = true; this.#t(500); } noBacklight() { this.light = false; this.#t(500); } clear() { this.mem.fill(32); this.home(); } home() { this.x = this.y = this.shift = 0; this.#t(2000); } setCursor(x, y) { this.x = $cn(x, 0, 39); this.y = $cn(y, 0, 1); this.#t(500); }
  cursor() { this.cur |= 1; this.#t(500); } noCursor() { this.cur &= 2; this.#t(500); } blink() { this.cur |= 2; this.#t(500); } noBlink() { this.cur &= 1; this.#t(500); } display() { this.on = true; this.#t(500); } noDisplay() { this.on = false; this.#t(500); } scrollDisplayLeft() { this.shift = (this.shift + 1) % 40; this.#t(500); } scrollDisplayRight() { this.shift = (this.shift + 39) % 40; this.#t(500); }
  createChar(i, p) { this.cg[i & 7] = Array.from({ length: 8 }, (_, k) => p.a[$ix(p.a, p.i + k)] & 31); this.#t(4000); }
  print(s) { if (!this.ready) this.m.warn('lcdi', 'ยังไม่ได้เรียก init() ของจอ LCD ใน setup()'); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c === 0xE0) this.m.warn('lcdt', 'จอ LCD แบบนี้แสดงภาษาไทยไม่ได้ ใช้ได้เฉพาะภาษาอังกฤษและตัวเลข'); this.mem[this.y * 40 + this.x] = c; if (++this.x > 39) { this.x = 0; this.y ^= 1; } } this.#t(s.length * 500); return s.length; }
}
const HELP = { $ix, $nn, $pa, $pe, $cs, $ci, $ai, $cpy, $cl, $cp, $dv, $md, $cn, $bw, $fs, $bs, $ca, $sc, $pf, $str, $lib };

/* ---------- บอร์ด ---------- */
export class Machine {
  constructor(board, circuit, { onSerial = () => { }, onWarn = () => { } } = {}) {
    Object.assign(this, { bd: board, onSerial, onWarn, t: 0, lim: 0, l: 0, pins: new Map(), rx: '', baud: 0, txEnd: 0, timeout: 1000, irqs: new Map(), pend: [], irqOn: true, adcBits: 0, pwmMax: 255, chan: new Map(), warned: new Set(), accT: 0, ledQ: {}, seed: 1, evs: [], ds: new Map(), lcds: [], wire: { begin() { }, setClock() { } } });
    this.fast = board.id === 'esp32'; this.setCircuit(circuit); this.dec = new TextDecoder();
  }
  load(src) { const r = compile(src, this.bd); this.gen = new Function('R', ...Object.keys(HELP), r.code)(this, ...Object.values(HELP))(); return r.warnings; }
  setCircuit(c) { this.integrate?.(); this.ckt = c; for (const p of c.shorted) this.warn('same' + p.id, `ขาทั้งสองของ${{ led: ' LED ', resistor: 'ตัวต้านทาน', ldr: 'เซนเซอร์แสง', buzzer: 'บัซเซอร์' }[p.type]}ต่อถึงกันอยู่ ไฟจึงไม่ผ่านตัวมัน ถ้าใช้เบรดบอร์ดให้เสียบสองขาคนละช่อง`); this.touch(); }
  warn(id, m) { if (this.warned.has(id)) return; this.warned.add(id); this.onWarn(m, this.l); }
  touch() { this.ver = null; if (this.ckt.dev.length) this.sense(); if (this.irqs?.size) this.edges(); }

  /* วงจร */
  levels(phaseT) {
    const m = new Map();
    for (const [g, p] of this.pins) {
      if (p.mode === 1) { let out = p.out; if (p.pwm) { const T = 1e6 / p.pwm.hz; out = (phaseT % T) / T < p.pwm.d ? 1 : 0; } m.set(g, { out }); }
      else m.set(g, p.mode === 2 || (!this.fast && p.out) ? { pull: 1 } : p.mode === 9 ? { pull: -1 } : {});
    }
    for (const d of this.ckt.dev) if (d.type === 'sonar') { const s = this.st(d); if (s.on) m.set('x' + d.p.id, { src: s.echo ? s.vcc : 0, n: d.n.ECHO }); }
    return m;
  }
  now() { if (this.evs.length && this.evs[0].t <= this.t) this.fire(); if (this.ver && !this.hasPwm) return this.ver; this.hasPwm = [...this.pins.values()].some(p => p.pwm && p.pwm.d > 0 && p.pwm.d < 1); this.ver = this.ckt.solve(this.levels(this.t)); this.guard(this.ver); return this.last = this.ver; }
  /* อุปกรณ์และเหตุการณ์ตามเวลา */
  st(d) { let s = this.ds.get(d.p.id); if (!s) this.ds.set(d.p.id, s = { angle: 90, n: 0 }); return s; }
  volts(a, b) { const v = (this.last || this.now()).v; return (v[a] || 0) - (v[b] || 0); }
  at(t, f, key) { this.evs.push({ t, f, key }); this.evs.sort((a, b) => a.t - b.t); }
  fire() { while (this.evs.length && this.evs[0].t <= this.t) { const e = this.evs.shift(), t = this.t; this.t = Math.max(this.accT, Math.min(e.t, t)); this.integrate(); e.f(); this.ver = null; if (this.irqs.size) this.edges(); this.t = t; } }
  sense() {
    for (const d of this.ckt.dev) {
      const s = this.st(d);
      if (d.type === 'buzzer') { this.now(); const h = Math.abs(this.volts(d.n.P, d.n.N)) > 1; if (h !== s.h) { s.n++; s.h = h; } }
      if (d.type !== 'sonar') continue;
      this.now(); const v = this.volts(d.n.VCC, d.n.GND), on = v > 4.4; if (v > 2.5 && !on) this.warn('sonp', 'HC-SR04 ต้องใช้ไฟ 5 V ที่ 3.3 V ทำงานไม่ได้'); if (on !== s.on) { s.on = on; s.vcc = Math.round(v * 10) / 10; this.ver = null; }
      const h = on && this.volts(d.n.TRIG, d.n.GND) > 2; if (h && !s.trig) s.tt = this.t; const fell = !h && s.trig; s.trig = h;
      if (fell && !s.busy) { if (this.t - s.tt < 9) { this.warn('sont', 'ขา TRIG ต้องเป็น HIGH อย่างน้อย 10 ไมโครวินาที'); continue; } s.busy = true; const w = d.p.cm > 400 ? 38000 : d.p.cm * 58.2; this.at(this.t + 450, () => { s.echo = true; }); this.at(this.t + 450 + w, () => { s.echo = false; s.busy = false; }); }
    }
  }
  lcdCheck() { const g = this.bd.consts, a = this.ckt.pinNode.get(g.SDA), c = this.ckt.pinNode.get(g.SCL), ds = this.ckt.dev.filter(d => d.type === 'lcd'), names = this.fast ? 'SDA=21, SCL=22' : 'SDA=A4, SCL=A5'; if (!ds.length) return this.warn('lcd0', 'ในวงจรยังไม่มีจอ LCD'); const d = ds[0]; if (d.n.SDA === c && d.n.SCL === a) this.warn('lcds', `สาย SDA กับ SCL ของจอสลับกัน (${names})`); else if (d.n.SDA !== a || d.n.SCL !== c) this.warn('lcdw', `สายจอ LCD ยังไม่ถูก ต้องต่อ ${names}`); else if (this.volts(d.n.VCC, d.n.GND) < 4.4) this.warn('lcdp', 'จอ LCD ต้องต่อไฟ 5 V และ GND จึงจะเห็นตัวอักษร'); }
  devices(dt) { // สถานะสำหรับแสดงผล
    const o = {}; if (!this.ckt.dev.length) return o; this.now(); const pw = [...this.pins].filter(([, p]) => p.mode === 1 && p.pwm);
    for (const d of this.ckt.dev) {
      const s = this.st(d), id = d.p.id;
      if (d.type === 'servo') { const q = pw.find(([g, p]) => this.ckt.pinNode.get(g) === d.n.S && p.pwm.hz >= 40 && p.pwm.hz <= 60 && p.pwm.d > 0); if (q) { const v = this.volts(d.n.V, d.n.GND); if (v < 2.9) this.warn('svp' + id, 'เซอร์โวยังไม่ได้รับไฟเลี้ยง ต่อสายแดงกับ 5 V และสายน้ำตาลกับ GND'); else { if (v < 4.4) this.warn('svl' + id, 'เซอร์โวควรใช้ไฟ 5 V ที่ 3.3 V ของจริงแรงไม่พอ'); const to = $cn((q[1].pwm.d * 1e6 / q[1].pwm.hz - 544) / 1856 * 180, 0, 180), k = dt / 1e6 * 600; s.angle += $cn(to - s.angle, -k, k); } } o[id] = s.angle; }
      if (d.type === 'buzzer') { let hz = 0; for (const [g, p] of pw) if (p.pwm.d > 0 && p.pwm.d < 1) { const l = this.levels(0), f = x => { const m = new Map(l); m.set(g, { out: x }); const v = this.ckt.solve(m).v; return v[d.n.P] - v[d.n.N]; }; if (Math.abs(f(1) - f(0)) > 1) hz = p.pwm.hz; } if (!hz && s.n > 3) hz = s.n / 2 / (dt / 1e6); s.n = 0; o[id] = hz >= 31 && hz < 15000 ? hz : 0; }
      if (d.type === 'lcd') { const g = this.bd.consts, w = d.n.SDA === this.ckt.pinNode.get(g.SDA) && d.n.SCL === this.ckt.pinNode.get(g.SCL), on = this.volts(d.n.VCC, d.n.GND) > 4.4; o[id] = { power: on, lcd: on && w ? this.lcds.find(l => l.ready && l.addr === 0x27) : null }; }
    } return o;
  }
  mk_Servo() { return new ServoL(this); } mk_DHT(g, t) { return new DhtL(this, g, t); } mk_LiquidCrystal_I2C(a, c, r) { return new LcdL(this, a, c, r); }
  avg() { // ค่าเฉลี่ยกระแส LED เมื่อมี PWM: แบ่งคาบตามค่า duty
    const s = this.now(); if (!this.hasPwm) return s.led;
    const ds = [...new Set([0, 1, ...[...this.pins.values()].filter(p => p.mode === 1 && p.pwm).map(p => p.pwm.d)])].sort((a, b) => a - b), o = {};
    for (let i = 0; i + 1 < ds.length; i++) { const mid = (ds[i] + ds[i + 1]) / 2, m = this.levels(0); for (const [g, p] of this.pins) if (p.mode === 1 && p.pwm) m.set(g, { out: mid < p.pwm.d ? 1 : 0 }); const r = this.ckt.solve(m); this.guard(r); for (const k in r.led) o[k] = (o[k] || 0) + r.led[k] * (ds[i + 1] - ds[i]); }
    return o;
  }
  integrate() { if (!this.ckt || this.t <= this.accT) return; const dt = this.t - this.accT, a = this.avg(); for (const k in a) this.ledQ[k] = (this.ledQ[k] || 0) + a[k] * dt; this.accT = this.t; const b = this.pins.get(this.bd.led), on = b && b.mode === 1 ? (b.pwm ? b.pwm.d : b.out) : 0; this.ledQ['*'] = (this.ledQ['*'] || 0) + on * dt; }
  guard(s) {
    if (s.seen) return; s.seen = true; const B = this.bd;
    for (const k in s.isup) if (s.isup[k] > 0.4) this.warn('short', `ไฟลัดวงจร: ขา ${k} ต่อถึง GND โดยไม่มีตัวต้านทานคั่น ของจริงบอร์ดอาจเสียหาย`);
    for (const k in s.led) if (s.led[k] > 0.025) this.warn('led' + k, `LED ได้รับกระแส ${Math.round(s.led[k] * 1000)} mA มากเกินไป ของจริงอาจขาดได้ ให้ต่อตัวต้านทาน 220-330 Ω คั่น`);
    for (const g in s.igpio) if (Math.abs(s.igpio[g]) > 0.04) this.warn('io' + g, `ขา ${g} จ่ายกระแส ${Math.round(Math.abs(s.igpio[g]) * 1000)} mA เกินที่ขารับได้ (40 mA)`);
    if (this.fast) for (const [g, n] of this.ckt.pinNode) if (s.v[n] > 3.7) this.warn('ov' + g, `ขา GPIO ${g} ของ ESP32 ได้รับ ${s.v[n].toFixed(1)} V รับได้ไม่เกิน 3.3 V ของจริงบอร์ดเสียได้`);
  }
  pin(g, w) { g = Math.trunc(g); if (!this.bd.valid(g)) { this.warn('np' + g, `บอร์ด ${this.bd.name} ไม่มีขา ${g} ให้ใช้`); return null; } let p = this.pins.get(g); if (!p) this.pins.set(g, p = { mode: 0, out: 0, set: false }); return p; }
  change(f) { this.integrate(); f(); this.touch(); }
  pinMode(g, m) { this.t += this.fast ? 1 : 4; const p = this.pin(g); if (!p) return; if (m === 1 && !this.bd.outOk(g)) return this.warn('in' + g, `ขา ${g} ของ ESP32 เป็นขารับเข้าอย่างเดียว ตั้งเป็น OUTPUT ไม่ได้`); if (m === 2 && !this.bd.outOk(g)) { this.warn('pu' + g, `ขา ${g} ของ ESP32 ไม่มี PULLUP ในตัว ต้องต่อตัวต้านทานเอง`); m = 0; } this.change(() => { p.mode = m; p.set = true; if (m !== 1) p.pwm = null; if (!this.fast && m === 0) p.out = 0; if (!this.fast && m === 2) p.out = 1; }); }
  digitalWrite(g, v) { this.t += this.fast ? 0.1 : 3.5; const p = this.pin(g); if (!p) return; v = v ? 1 : 0; if (p.mode !== 1) this.warn('dw' + g, `สั่ง digitalWrite ขา ${g} โดยยังไม่ได้ตั้ง pinMode(${g}, OUTPUT)`); if (p.out === v && !p.pwm) return; this.change(() => { p.out = v; p.pwm = null; }); }
  volt(g) { const n = this.ckt.pinNode.get(g); if (n == null) return null; const s = this.now(); return s.driven.has(n) ? s.v[n] : null; }
  rnd() { this.seed = Math.imul(this.seed, 1103515245) + 12345 & 0x7fffffff; return this.seed / 0x80000000; }
  digitalRead(g) { this.t += this.fast ? 0.2 : 3.5; const p = this.pin(g); if (!p) return 0; const v = this.volt(g); if (v == null) { this.warn('fl' + g, `ขา ${g} ลอยอยู่ (ไม่ได้ต่อกับอะไร) ค่าที่อ่านได้จึงสุ่ม ให้ใช้ INPUT_PULLUP หรือต่อตัวต้านทานลง GND`); return Math.sin(this.t / 7000) + this.rnd() > 0.5 ? 1 : 0; } const h = v > this.bd.vcc * (p.last ? 0.4 : 0.6) ? 1 : 0; p.last = h; return h; }
  analogRead(g) {
    if (!this.fast && g < 6) g += 14; this.t += this.fast ? 60 : 112; if (!this.bd.adc(g)) { this.warn('ad' + g, `ขา ${g} อ่านค่าแบบแอนะล็อกไม่ได้`); return 0; } const p = this.pin(g); if (!p) return 0; const max = this.adcBits ? 2 ** this.adcBits - 1 : this.bd.adcMax, v = this.volt(g);
    if (v == null) { this.warn('fl' + g, `ขา ${this.fast ? g : 'A' + (g - 14)} ลอยอยู่ (ไม่ได้ต่อกับอะไร) ค่าที่อ่านได้จึงสุ่ม`); return Math.floor((0.3 + 0.2 * Math.sin(this.t / 90000) + 0.1 * this.rnd()) * max); }
    return Math.max(0, Math.min(max, Math.round(v / this.bd.vcc * max + (this.rnd() - 0.5) * (this.fast ? 6 : 0.6))));
  }
  setPwm(g, d, hz) { if (this.servoOn && !this.fast && (g === 9 || g === 10) && hz > 60) this.warn('svpwm', 'เมื่อใช้ Servo บน Uno ขา 9 และ 10 จะใช้ analogWrite ไม่ได้'); const p = this.pin(g); if (!p) return; if (!this.bd.outOk(g)) return this.warn('in' + g, `ขา ${g} ของ ESP32 เป็นขารับเข้าอย่างเดียว`); this.change(() => { p.mode = 1; p.pwm = { d: Math.max(0, Math.min(1, d)), hz }; }); }
  analogWrite(g, v) { this.t += this.fast ? 2 : 8; if (v < 0 || v > this.pwmMax) { this.warn('aw' + g, `analogWrite ขา ${g} ได้ค่า ${v} ช่วงที่ใช้ได้คือ 0 ถึง ${this.pwmMax}`); v = this.fast ? $cn(v, 0, this.pwmMax) : v & 255; } if (!this.bd.pwm(g)) { this.warn('pw' + g, `ขา ${g} ไม่ใช่ขา PWM (~) จึงได้แค่ติดหรือดับ`); this.pinMode(g, 1); return this.digitalWrite(g, v >= 128); } this.setPwm(g, v >= this.pwmMax ? 1 : v / (this.pwmMax + 1), this.bd.pwmHz(g)); }
  analogWriteResolution(a, b) { this.pwmMax = 2 ** (b ?? a) - 1; } analogReadResolution(b) { this.adcBits = Math.min(16, Math.max(1, b)); } analogReference() { }
  ledcSetup(c, f, b) { this.chan.set('c' + c, { hz: f, max: 2 ** b - 1 }); return f; } ledcAttachPin(g, c) { const k = this.chan.get('c' + c) || { hz: 1000, max: 255 }; k.pins = [...(k.pins || []), g]; this.chan.set('c' + c, k); this.setPwm(g, 0, k.hz); }
  ledcAttach(g, f, b) { this.chan.set('p' + g, { hz: f, max: 2 ** b - 1, pins: [g] }); this.setPwm(g, 0, f); return 1; }
  ledcWrite(x, v) { this.t += 2; const k = this.chan.get('p' + x) || this.chan.get('c' + x); if (!k?.pins) return this.warn('lc', 'เรียก ledcWrite ก่อน ledcAttach'); for (const g of k.pins) this.setPwm(g, v >= k.max ? 1 : v / (k.max + 1), k.hz); }
  tone(g, f, ms) { this.t += 5; if (f <= 0) return this.noTone(g); this.evs = this.evs.filter(e => e.key !== 'tone' + g); this.setPwm(g, 0.5, Math.max(31, f)); if (ms > 0) this.at(this.t + ms * 1000, () => { const p = this.pins.get(g); p.pwm = null; p.out = 0; }, 'tone' + g); }
  ledcWriteTone(x, f) { const k = this.chan.get('p' + x) || this.chan.get('c' + x); for (const g of k?.pins || []) this.tone(g, f); return f; } ledcDetach(g) { this.noTone(g); } noTone(g) { this.evs = this.evs.filter(e => e.key !== 'tone' + g); const p = this.pin(g); if (p) this.change(() => { p.pwm = null; p.out = 0; }); }
  shiftOut(d, c, o, v) { for (let i = 0; i < 8; i++) { this.digitalWrite(d, o === 0 ? v >> i & 1 : v >> 7 - i & 1); this.digitalWrite(c, 1); this.digitalWrite(c, 0); } }

  /* interrupt */
  digitalPinToInterrupt(g) { return this.bd.irq(g) ? g : (this.warn('iq' + g, `ขา ${g} ใช้ interrupt ไม่ได้ บน Uno ใช้ได้เฉพาะขา 2 และ 3`), -1); }
  lvl(g) { const v = this.volt(g); return v == null ? 0 : v > this.bd.vcc / 2 ? 1 : 0; }
  attachInterrupt(g, f, m) { if (!this.bd.irq(g)) return; this.pin(g); this.irqs.set(g, { f, m, last: this.lvl(g) }); } detachInterrupt(g) { this.irqs.delete(g); }
  interrupts() { this.irqOn = true; } noInterrupts() { this.irqOn = false; }
  edges() { for (const [g, q] of this.irqs) { const v = this.lvl(g); if (v !== q.last && (q.m === 1 || (q.m === 3) === !!v)) this.pend.push(q.f); q.last = v; } }
  isr() { while (this.pend.length && this.irqOn) { const f = this.pend.shift(), t = this.t, lim = this.lim; this.lim = t + 20000; const r = f()?.next(); this.lim = lim; if (r && !r.done) throw new SimError('ฟังก์ชันของ interrupt ใช้เวลานานเกินไป อย่าใช้ delay หรือลูปยาวในนั้น', this.l); } }

  /* เวลา */
  *wait(us) { const w = this.t + us; while (w > this.lim) { this.t = Math.max(this.t, this.lim); yield; } this.t = Math.max(w, this.t); }
  *delay(ms) { yield* this.wait((ms < 0 ? ms >>> 0 : ms) * 1000); } *delayMicroseconds(us) { yield* this.wait(us); } *yield() { yield* this.wait(1); }
  millis() { this.t += this.fast ? 0.1 : 1.5; return Math.floor(this.t / 1000) >>> 0; } micros() { this.t += this.fast ? 0.1 : 3; return (this.fast ? Math.floor(this.t) : Math.floor(this.t / 4) * 4) >>> 0; }
  *pulseIn(g, v, to = 1e6) { const end = this.t + to, w = function* (c) { while (c()) { if (this.t > end) return false; yield* this.wait(5); } return true; }.bind(this); v = v ? 1 : 0; if (!(yield* w(() => this.digitalRead(g) === v)) || !(yield* w(() => this.digitalRead(g) !== v))) return 0; const s = this.t; return (yield* w(() => this.digitalRead(g) === v)) ? Math.round(this.t - s) : 0; }
  random(a, b) { if (b == null) { b = a; a = 0; } return a >= b ? a : a + Math.floor(this.rnd() * (b - a)); } randomSeed(s) { if (s) { this.seed = s & 0x7fffffff; this.rnd(); this.rnd(); } }

  /* Serial */
  ser_begin(b) { this.baud = b; } ser_end() { this.baud = 0; } ser_flush() { if (this.txEnd > this.t) this.t = this.txEnd; } ser_setTimeout(t) { this.timeout = t; } ser_available() { this.t += 1; return this.baud ? this.rx.length : 0; } ser_availableForWrite() { return 63; }
  ser_read() { this.t += 1; if (!this.rx || !this.baud) return -1; const c = this.rx.charCodeAt(0); this.rx = this.rx.slice(1); return c; } ser_peek() { this.t += 1; return this.rx && this.baud ? this.rx.charCodeAt(0) : -1; }
  tx(s) { if (!this.baud) { this.warn('ser', 'ใช้ Serial แต่ยังไม่ได้เขียน Serial.begin(9600); ใน setup() จึงไม่มีข้อความออกมา'); return 0; } const b = 1e7 / this.baud; this.t += s.length * 2; this.txEnd = Math.max(this.txEnd, this.t) + s.length * b; this.t = Math.max(this.t, this.txEnd - (this.fast ? 128 : 64) * b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); this.onSerial(this.dec.decode(u, { stream: true })); return s.length; }
  send(text) { this.rx = (this.rx + toB(text)).slice(-(this.fast ? 256 : 64)); }
  *rch() { const end = this.t + this.timeout * 1000; while (!this.rx || !this.baud) { if (this.t >= end) return -1; yield* this.wait(200); } return this.ser_read(); }
  *ser_readString() { let s = ''; for (; ;) { const c = yield* this.rch(); if (c < 0) return s; s += String.fromCharCode(c); } }
  *ser_readStringUntil(e) { let s = ''; for (; ;) { const c = yield* this.rch(); if (c < 0 || c === (e & 255)) return s; s += String.fromCharCode(c); } }
  *num(re) { let s = '', c; for (; ;) { while (!this.rx) { c = yield* this.rch(); if (c < 0) return s; this.rx = String.fromCharCode(c) + this.rx; } const ch = this.rx[0]; if (s ? re.test(ch) : /[-\d]/.test(ch)) { s += ch; this.ser_read(); } else if (s) return s; else this.ser_read(); } }
  *ser_parseInt() { return num(yield* this.num(/\d/)); } *ser_parseFloat() { return flo(yield* this.num(/[\d.]/)); }

  /* เดินเวลา dt ไมโครวินาที ใช้เวลาจริงไม่เกิน budget ms คืนจำนวนที่เดินได้ */
  step(dt, budget = 12) {
    const t0 = this.t0 ?? 0, end = t0 + dt, real = performance.now(), sl = this.fast ? 400 : 1000; let lim = t0;
    try {
      while (lim < end) {
        lim = Math.min(end, lim + sl); if (this.evs.length && this.evs[0].t > (this.lim || 0)) lim = Math.min(lim, this.evs[0].t); this.lim = lim; if (this.t <= lim) { this.fire(); this.isr(); this.gen.next(); if (this.pend.length) this.isr(); }
        if (performance.now() - real > budget) break;
      }
    } catch (e) { if (e instanceof SimError) { e.line ??= this.l; throw e; } if (e instanceof RangeError) throw new SimError('ฟังก์ชันเรียกตัวเองซ้ำไม่รู้จบ หน่วยความจำเต็ม', this.l); throw e; }
    this.t0 = lim; const t = this.t; if (t < lim) this.t = lim; this.integrate(); const d = Math.max(1, this.accT - (this.frameT ?? 0)); this.frameT = this.accT;
    const led = {}; for (const k in this.ledQ) led[k] = this.ledQ[k] / d; this.ledQ = {}; return { led, dev: this.devices(d), done: lim - t0 };
  }
}
