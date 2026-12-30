// แปลสเก็ตช์ Arduino (C++ ส่วนที่ใช้ในห้องเรียน) เป็น JavaScript
// ผลลัพธ์รันใน runtime.js โดยใช้เวลาจำลอง ไม่ใช่การจำลองชิป
export class CodeError extends Error { constructor(msg, line) { super(msg); this.line = line; } }
const fail = (msg, line) => { throw new CodeError(msg, line); };

/* ---------- ชนิดข้อมูล ---------- */
const int = (bits, signed, name, ch) => ({ k: 'int', bits, signed, name, ch });
const VOID = { k: 'void', name: 'void' }, BOOL = { k: 'bool', bits: 8, name: 'bool' }, STR = { k: 'str', name: 'String' };
const CHAR = int(8, true, 'char', true), U8 = int(8, false, 'byte'), I8 = int(8, true, 'int8_t');
const I16 = int(16, true, 'int16_t'), U16 = int(16, false, 'uint16_t'), I32 = int(32, true, 'long'), U32 = int(32, false, 'unsigned long');
const I64 = int(64, true, 'long long'), U64 = int(64, false, 'unsigned long long');
const F32 = { k: 'flt', bits: 32, name: 'float' }, F64 = { k: 'flt', bits: 64, name: 'double' };
const SERIAL = { k: 'serial', name: 'Serial' }, NULLT = { k: 'null', name: 'nullptr' }, AUTO = { k: 'auto', name: 'auto' };
const ptr = of => ({ k: 'ptr', of, get name() { return of.name + '*'; } });
const arr = (of, n) => ({ k: 'arr', of, n, get name() { return of.name + '[]'; } });
const isNum = t => t.k === 'int' || t.k === 'flt' || t.k === 'bool' || t.k === 'enum';
const isInt = t => t.k === 'int' || t.k === 'bool' || t.k === 'enum';
const isCharP = t => (t.k === 'arr' || t.k === 'ptr') && t.of.ch;
const same = (a, b) => a === b || (a.k === b.k && ((a.k === 'ptr' || a.k === 'arr') ? same(a.of, b.of) : a.k === 'int' ? a.bits === b.bits && a.signed === b.signed && !a.ch === !b.ch : isObj(a) || a.k === 'enum' ? a.name === b.name : a.k === 'flt' ? a.bits === b.bits : true));
const bytes = s => { let r = ''; for (const b of new TextEncoder().encode(s)) r += String.fromCharCode(b); return r; };

/* ---------- ตัดคำและ preprocessor ---------- */
const OPS = ['<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::', ...'+-*/%=<>!&|^~?:;,.(){}[]'];
const ESC = { n: 10, t: 9, r: 13, 0: 0, a: 7, b: 8, f: 12, v: 11, '\\': 92, "'": 39, '"': 34, '?': 63 };
const KNOWN_H = new Set(['Arduino.h', 'math.h', 'stdio.h', 'stdlib.h', 'string.h', 'stdint.h', 'stdbool.h', 'ctype.h', 'WString.h', 'avr/pgmspace.h', 'cmath', 'cstdint', 'cstdio', 'cstring', 'cstdlib']);

// ไลบรารีที่ตัวจำลองมีให้ เปิดใช้เมื่อ #include
const LIBT = {
  Servo: { ctor: '', m: { attach: 'I:i?ii', write: 'v:i', writeMicroseconds: 'v:i', read: 'I:', readMicroseconds: 'I:', detach: 'v:', attached: 'B:', setPeriodHertz: 'v:i' } },
  DHT: { ctor: 'ii?i', m: { begin: 'v:?i', readTemperature: 'F:?ii:g', readHumidity: 'F:?i:g', computeHeatIndex: 'F:ff?i' } },
  LiquidCrystal_I2C: { ctor: 'iii', print: true, m: { init: 'v:', begin: 'v:?iii', backlight: 'v:', noBacklight: 'v:', clear: 'v:', home: 'v:', setCursor: 'v:ii', cursor: 'v:', noCursor: 'v:', blink: 'v:', noBlink: 'v:', display: 'v:', noDisplay: 'v:', scrollDisplayLeft: 'v:', scrollDisplayRight: 'v:', createChar: 'v:iA' } },
};
for (const k in LIBT) Object.assign(LIBT[k], { k: 'lib', name: k });
const WIRE = { k: 'lib', name: 'Wire', m: { begin: 'v:?ii', setClock: 'v:i' } };
const LIBH = { 'Servo.h': 'Servo', 'ESP32Servo.h': 'Servo', 'DHT.h': 'DHT', 'LiquidCrystal_I2C.h': 'LiquidCrystal_I2C', 'Wire.h': 'Wire', 'pitches.h': '', 'Adafruit_Sensor.h': '', 'DHT_U.h': '' };
const libHint = n => { const h = n === 'Wire' ? 'Wire.h' : Object.keys(LIBH).find(h => LIBH[h] === n); return h ? ` น่าจะลืม #include <${h}>` : ''; };
const isObj = t => t.k === 'cls' || t.k === 'lib';

function lex(src, line0 = 1) {
  const out = []; let i = 0, line = line0, bol = true; const n = src.length;
  const esc = () => { // src[i] คือตัวหลัง backslash
    let c = src[i++];
    if (c === 'x') { let h = ''; while (/[0-9a-f]/i.test(src[i] || '') && h.length < 2) h += src[i++]; return String.fromCharCode(parseInt(h || '0', 16)); }
    if (/[0-7]/.test(c)) { let h = c; while (/[0-7]/.test(src[i] || '') && h.length < 3) h += src[i++]; return String.fromCharCode(parseInt(h, 8) & 255); }
    return c in ESC ? String.fromCharCode(ESC[c]) : c;
  };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; bol = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\u00a0' || c === '\u200b' || c === '\ufeff') { i++; continue; }
    if (c === '\\' && /^\\\r?\n/.test(src.slice(i, i + 3))) { i = src.indexOf('\n', i) + 1; line++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const s = line; const e = src.indexOf('*/', i + 2); if (e < 0) fail('คอมเมนต์ /* ไม่มี */ ปิด', s); for (; i < e + 2; i++) if (src[i] === '\n') line++; continue; }
    if (c === '#' && bol) {
      const l = line; let s = ''; i++;
      while (i < n && src[i] !== '\n') { if (src[i] === '\\' && /^\\\r?\n/.test(src.slice(i, i + 3))) { i = src.indexOf('\n', i) + 1; line++; s += ' '; continue; } s += src[i++]; }
      out.push({ t: 'pp', v: s.trim(), line: l }); continue;
    }
    bol = false;
    if (/[A-Za-z_]/.test(c)) { let j = i + 1; while (j < n && /\w/.test(src[j])) j++; out.push({ t: 'id', v: src.slice(i, j), line }); i = j; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([uUlLfF]*)/.exec(src.slice(i, i + 60));
      const body = m[1], suf = m[2].toLowerCase(), hex = /^0[xXbB]/.test(body), flt = !hex && (/[.eE]/.test(body) || suf.includes('f'));
      i += m[0].length;
      if (/\w/.test(src[i] || '')) fail(`เขียนตัวเลขหรือชื่อผิด: "${m[0]}${src[i]}..." ชื่อตัวแปรขึ้นต้นด้วยตัวเลขไม่ได้`, line);
      out.push({ t: 'num', v: flt ? parseFloat(body) : /^0\d+$/.test(body) ? parseInt(body, 8) : Number(body), flt, suf, hex, line }); continue;
    }
    if (c === '"' || c === "'") {
      let s = ''; const l = line; i++;
      while (true) {
        if (i >= n || src[i] === '\n') fail(`ลืมปิดเครื่องหมาย ${c}`, l);
        if (src[i] === c) { i++; break; }
        if (src[i] === '\\') { i++; s += esc(); } else { const cp = String.fromCodePoint(src.codePointAt(i)); s += bytes(cp); i += cp.length; }
      }
      if (c === '"') { const p = out[out.length - 1]; if (p && p.t === 'str') p.v += s; else out.push({ t: 'str', v: s, line: l }); }
      else { if (!s.length) fail("ใน '' ต้องมีตัวอักษร 1 ตัว", l); if (s.length > 1) fail(`'...' ใช้กับตัวอักษรภาษาอังกฤษตัวเดียว ถ้าเป็นข้อความให้ใช้ "..."`, l); out.push({ t: 'chr', v: s.charCodeAt(0) << 24 >> 24, line: l }); }
      continue;
    }
    if (/[“”‘’]/.test(c)) fail(`เครื่องหมายคำพูด ${c} ใช้ในโค้ดไม่ได้ ให้พิมพ์ " หรือ ' จากคีย์บอร์ดภาษาอังกฤษ`, line);
    const op = OPS.find(o => src.startsWith(o, i));
    if (!op) fail(/[\u0e00-\u0e7f]/.test(c) ? `มีตัวอักษรไทย "${c}" อยู่นอกข้อความและคอมเมนต์ (ลืมเปลี่ยนภาษา หรือลืม // ?)` : `มีเครื่องหมาย "${c}" ที่ใช้ในโค้ดไม่ได้`, line);
    out.push({ t: 'op', v: op, line }); i += op.length;
  }
  return out;
}

function preprocess(src, board, inc) {
  const defs = new Map(), D = (n, v = '1') => defs.set(n, { body: lex(v) });
  D('ARDUINO', '10819'); if (board.id === 'esp32') { D('ESP32'); D('ARDUINO_ARCH_ESP32'); } else { D('__AVR__'); D('ARDUINO_ARCH_AVR'); D('ARDUINO_AVR_UNO'); }
  const toks = lex(src), out = [], st = [];
  const live = () => st.every(s => s.on);
  const expand = (list, hide, sink) => {
    for (let i = 0; i < list.length; i++) {
      const k = list[i], d = k.t === 'id' && !hide.has(k.v) && defs.get(k.v);
      if (!d) { sink.push(k); continue; }
      let body = d.body;
      if (d.params) {
        if (list[i + 1]?.v !== '(' || list[i + 1].t !== 'op') { sink.push(k); continue; }
        const args = [[]]; let dep = 0; i += 2;
        for (; ; i++) { const a = list[i]; if (!a) fail(`เรียก ${k.v}(...) ไม่ได้ปิดวงเล็บ`, k.line); if (a.t === 'op') { if (a.v === '(') dep++; if (a.v === ')' && dep-- === 0) break; if (a.v === ',' && dep === 0) { args.push([]); continue; } } args[args.length - 1].push(a); }
        if (d.params.length !== args.length && !(d.params.length === 0 && !args[0].length)) fail(`${k.v} ต้องการ ${d.params.length} ค่า แต่ได้ ${args.length}`, k.line);
        body = body.flatMap(b => { const p = b.t === 'id' ? d.params.indexOf(b.v) : -1; if (p < 0) return [b]; const r = []; expand(args[p], hide, r); return r; });
      }
      const h = new Set(hide); h.add(k.v);
      expand(body.map(b => ({ ...b, line: k.line, mac: k.v })), h, sink);
    }
  };
  let run = []; const flush = () => { expand(run, new Set(), out); run = []; };
  const evalIf = (s, line) => { s = s.replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, n) => defs.has(n) ? '1' : '0'); const r = []; expand(lex(s, line), new Set(), r); const js = r.map(k => k.t === 'id' ? '0' : k.v).join(' '); if (!/^[\d\s()&|!<>=+\-*/%.]*$/.test(js)) fail('#if แบบนี้ยังไม่รองรับ', line); try { return !!new Function('return (' + (js || '0') + ')')(); } catch { fail('เขียนเงื่อนไข #if ผิด', line); } };
  for (const k of toks) {
    if (k.t !== 'pp') { if (live()) run.push(k); continue; }
    flush();
    const m = /^(\w+)\s*([\s\S]*)$/.exec(k.v) || [0, '', '']; const [, cmd, rest] = m;
    if (cmd === 'ifdef' || cmd === 'ifndef') { const on = defs.has(rest.split(/\s/)[0]) === (cmd === 'ifdef'); st.push({ on, done: on }); continue; }
    if (cmd === 'if') { const on = live() && evalIf(rest, k.line); st.push({ on, done: on }); continue; }
    if (cmd === 'elif' || cmd === 'else') { const s = st[st.length - 1] || fail('#' + cmd + ' ไม่มี #if', k.line); s.on = !s.done && (cmd === 'else' || evalIf(rest, k.line)); s.done ||= s.on; continue; }
    if (cmd === 'endif') { if (!st.pop()) fail('#endif ไม่มี #if', k.line); continue; }
    if (!live()) continue;
    if (cmd === 'include') { const h = (/[<"]([^>"]+)[>"]/.exec(rest) || fail('เขียน #include ผิด ต้องเป็น #include <ชื่อ.h>', k.line))[1]; if (h in LIBH) { if (h === 'Servo.h' && board.id === 'esp32') fail('บน ESP32 ให้ใช้ #include <ESP32Servo.h> แทน Servo.h', k.line); if (h === 'ESP32Servo.h' && board.id !== 'esp32') fail('บน Arduino Uno ให้ใช้ #include <Servo.h>', k.line); inc.add(LIBH[h]); if (h === 'pitches.h') for (let i = 23; i < 112; i++) D('NOTE_' + ['C', 'CS', 'D', 'DS', 'E', 'F', 'FS', 'G', 'GS', 'A', 'AS', 'B'][i % 12] + (Math.floor(i / 12) - 1), String(Math.round(440 * 2 ** ((i - 69) / 12)))); } else if (!KNOWN_H.has(h)) fail(`ตัวจำลองรุ่นทดลองนี้ยังไม่มีไลบรารี ${h}`, k.line); }
    else if (cmd === 'define') {
      const d = /^(\w+)(\(([^)]*)\))?\s*([\s\S]*)$/.exec(rest) || fail('เขียน #define ผิด', k.line);
      if (/^=/.test(d[4])) fail(`#define ไม่ใช้เครื่องหมาย = ให้เขียน #define ${d[1]} ${d[4].slice(1).trim()}`, k.line);
      if (/;\s*(\/\/.*)?$/.test(d[4])) fail(`#define ไม่ต้องมี ; ปิดท้าย`, k.line);
      defs.set(d[1], { params: d[2] ? d[3].split(',').map(s => s.trim()).filter(Boolean) : null, body: lex(d[4], k.line) });
    } else if (cmd === 'undef') defs.delete(rest);
    else if (cmd === 'error') fail(rest, k.line);
    else if (!['pragma', 'warning', 'line', ''].includes(cmd)) fail(`ไม่รู้จัก #${cmd}`, k.line);
  }
  flush(); if (st.length) fail('#if ไม่มี #endif ปิด', toks[toks.length - 1].line);
  return out;
}

/* ---------- แยกโครงสร้าง ---------- */
const QUAL = new Set(['const', 'volatile', 'static', 'inline', 'extern', 'register', 'constexpr', 'IRAM_ATTR', 'ICACHE_RAM_ATTR', 'PROGMEM', 'mutable', 'virtual', 'explicit']);
const BASEW = new Set(['unsigned', 'signed', 'long', 'short', 'int', 'char', 'float', 'double', 'bool', 'void']);
const BIN = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
const NOPE = { template: 'template', namespace: 'namespace', goto: 'goto', try: 'try/catch', throw: 'throw', new: 'new', delete: 'delete', union: 'union', operator: 'operator', asm: 'asm' };

function parse(toks, board, inc) {
  const wide = board.id === 'esp32', INT = wide ? { ...I32, name: 'int' } : { ...I16, name: 'int' }, UINT = wide ? { ...U32, name: 'unsigned int' } : { ...U16, name: 'unsigned int' }, DBL = wide ? F64 : { ...F32, name: 'double' };
  const types = new Map(Object.entries({ String: STR, byte: U8, boolean: BOOL, word: wide ? U16 : UINT, uint8_t: U8, int8_t: I8, uint16_t: U16, int16_t: I16, uint32_t: U32, int32_t: I32, uint64_t: U64, int64_t: I64, size_t: UINT, auto: AUTO, uint: UINT, ulong: U32 }));
  for (const n of inc) if (LIBT[n]) types.set(n, LIBT[n]);
  let p = 0; const EOF = { t: 'eof', v: 'จบไฟล์', line: toks.length ? toks[toks.length - 1].line : 1 };
  const tk = (o = 0) => toks[p + o] || EOF, is = (v, o = 0) => { const k = tk(o); return k.v === v && (k.t === 'op' || k.t === 'id'); };
  const eat = v => is(v) && ++p;
  const show = k => k.t === 'eof' ? 'จบไฟล์' : k.t === 'str' ? 'ข้อความ "..."' : k.mac || k.v;
  const need = (v, why) => {
    if (eat(v)) return; const k = tk(), prev = toks[p - 1] || k;
    if (v === ';') fail(`น่าจะลืม ; ท้ายบรรทัดที่ ${prev.line}`, prev.line);
    if (k.t === 'eof' && v === '}') fail(`ปีกกาไม่ครบ: ขาด } ${why || ''}`, prev.line);
    fail(`ตรงนี้ต้องมี ${v} แต่เจอ ${show(k)}${why ? ' (' + why + ')' : ''}`, k.line);
  };
  const ident = what => { const k = tk(); if (k.t !== 'id') fail(`ต้องมี${what} แต่เจอ ${show(k)}`, k.line); p++; return k.v; };
  const isType = (o = 0) => { const k = tk(o); return k.t === 'id' && (BASEW.has(k.v) || types.has(k.v) || QUAL.has(k.v) || ((k.v === 'struct' || k.v === 'enum' || k.v === 'class') && true)); };
  const E = (n, line, o) => ({ n, line, ...o });

  function spec() { // คำนำหน้าชนิดข้อมูล
    const q = {}, line = tk().line, w = []; let t = null;
    for (; ;) {
      const k = tk(); if (k.t !== 'id') break;
      if (QUAL.has(k.v)) { q[k.v === 'constexpr' ? 'const' : k.v] = true; p++; continue; }
      if (BASEW.has(k.v) && !t) { w.push(k.v); p++; continue; }
      if (!t && !w.length && (k.v === 'struct' || k.v === 'enum' || k.v === 'class') && tk(1).t === 'id' && types.has(tk(1).v)) { p += 2; t = types.get(tk(-1).v); continue; }
      if (!t && !w.length && types.has(k.v)) { t = types.get(k.v); p++; continue; }
      break;
    }
    if (w.length) {
      const has = x => w.includes(x), L = w.filter(x => x === 'long').length, u = has('unsigned');
      t = has('void') ? VOID : has('bool') ? BOOL : has('float') ? F32 : has('double') ? DBL : has('char') ? (u ? { ...U8, name: 'unsigned char' } : has('signed') ? I8 : CHAR) : L > 1 ? (u ? U64 : I64) : L ? (u ? U32 : I32) : has('short') ? (u ? U16 : I16) : u ? UINT : INT;
    }
    if (!t) fail(`ไม่รู้จักชนิดข้อมูล ${show(tk())}`, line);
    return { t, q };
  }
  function params() { const r = []; if (eat(')')) return r; if (is('void') && is(')', 1)) { p += 2; return r; } do { const s = spec(); const d = declarator(s.t, true); let def = null; if (eat('=')) def = assign(); let t = d.t; if (t.k === 'arr') t = ptr(t.of); r.push({ name: d.name, t, ref: d.ref, con: s.q.const, def, line: d.line }); } while (eat(',')); need(')', 'ปิดรายการตัวแปรของฟังก์ชัน'); return r; }
  function declarator(t, anon) {
    let ref = false; const line = tk().line;
    while (true) { if (eat('*')) { t = ptr(t); while (eat('const') || eat('volatile')); } else if (eat('&')) ref = true; else break; }
    if (is('(') && is('*', 1)) { p += 2; const name = tk().t === 'id' ? ident('ชื่อ') : ''; need(')'); need('('); const ps = params(); return { name, t: { k: 'fn', ret: t, ps, name: 'ฟังก์ชัน' }, line }; }
    let name = '';
    if (tk().t === 'id' && !isType()) { name = tk().v; p++; } else if (!anon) { const k = tk(); fail(isType() && k.t === 'id' ? `"${k.v}" เป็นชื่อชนิดข้อมูล ใช้ตั้งชื่อไม่ได้` : `ต้องมีชื่อตัวแปร แต่เจอ ${show(k)}`, k.line); }
    const dims = []; while (eat('[')) { dims.push(is(']') ? null : assign()); need(']', 'ปิดขนาดอาร์เรย์'); }
    for (const d of dims.reverse()) t = arr(t, d);
    return { name, t, ref, line };
  }
  const init = () => { if (is('{')) { const line = tk().line; p++; const l = []; while (!eat('}')) { l.push(init()); if (!eat(',')) { need('}', 'ปิดรายการค่า'); break; } } return E('list', line, { l }); } return assign(); };
  function decls(s, first) { // หลังรู้ชนิดแล้ว อ่านตัวแปรจนถึง ;
    const r = []; let d = first;
    do {
      d ||= declarator(s.t); const v = { ...d, con: !!s.q.const, stat: !!s.q.static, ext: !!s.q.extern, init: null, ctor: null };
      if (eat('=')) v.init = init(); else if (is('{')) v.init = init(); else if (eat('(')) { v.ctor = []; if (!eat(')')) { do v.ctor.push(assign()); while (eat(',')); need(')'); } }
      r.push(v); d = null;
    } while (eat(','));
    need(';'); return r;
  }
  const typeAhead = (o = 0) => { // วงเล็บนี้เป็นการแปลงชนิดหรือไม่
    if (!isType(o)) return false; let i = o; while (isType(i)) i++; while (is('*', i) || is('&', i)) i++; return is(')', i);
  };
  const castT = end => { const s = spec(); let t = s.t; while (eat('*')) { t = ptr(t); eat('const'); } need(end); return t; };

  const expr = () => { let e = assign(); while (is(',')) { const line = tk().line; p++; e = E('comma', line, { a: e, b: assign() }); } return e; };
  function assign() {
    const c = binary(0), k = tk();
    if (k.t !== 'op') return c;
    if (k.v === '?') { p++; const a = assign(); need(':', 'คู่ของ ?'); const b = assign(); return E('cond', k.line, { c, a, b }); }
    if (/^([-+*/%&|^]|<<|>>)?=$/.test(k.v)) { p++; return E('assign', k.line, { op: k.v.slice(0, -1), a: c, b: is('{') ? init() : assign() }); }
    return c;
  }
  function binary(min) { let a = unary(); for (; ;) { const k = tk(), pr = k.t === 'op' && BIN[k.v]; if (!pr || pr <= min) return a; p++; const b = binary(pr); a = E('bin', k.line, { op: k.v, a, b }); } }
  function unary() {
    const k = tk();
    if (k.t === 'op') {
      if (k.v === '++' || k.v === '--') { p++; return E('inc', k.line, { op: k.v[0], a: unary(), pre: true }); }
      if ('+-!~*&'.includes(k.v)) { p++; return E('un', k.line, { op: k.v, a: unary() }); }
      if (k.v === '(' && typeAhead(1)) { p++; const t = castT(')'); return E('cast', k.line, { t, a: unary() }); }
    }
    if (is('sizeof')) { p++; if (is('(') && isType(1)) { p++; const s = spec(); const d = declarator(s.t, true); need(')'); return E('sizeof', k.line, { t: d.t }); } return E('sizeof', k.line, { a: unary() }); }
    return postfix(primary());
  }
  const args = () => { const r = []; if (eat(')')) return r; do r.push(is('{') ? init() : assign()); while (eat(',')); need(')', 'ปิดวงเล็บของการเรียกใช้'); return r; };
  function postfix(e) {
    for (; ;) {
      const k = tk(); if (k.t !== 'op') return e;
      if (k.v === '(') { p++; e = E('call', k.line, { f: e, args: args() }); }
      else if (k.v === '[') { p++; const i = expr(); need(']', 'ปิดวงเล็บก้ามปู'); e = E('idx', k.line, { a: e, i }); }
      else if (k.v === '.' || k.v === '->') { p++; e = E('mem', k.line, { a: k.v === '.' ? e : E('un', k.line, { op: '*', a: e }), m: ident('ชื่อหลังจุด') }); }
      else if (k.v === '++' || k.v === '--') { p++; e = E('inc', k.line, { op: k.v[0], a: e, pre: false }); }
      else return e;
    }
  }
  function primary() {
    const k = tk();
    if (k.t === 'num' || k.t === 'chr' || k.t === 'str') { p++; return E(k.t, k.line, { v: k.v, flt: k.flt, suf: k.suf, hex: k.hex }); }
    if (eat('(')) { const e = expr(); need(')', 'ปิดวงเล็บ'); return E('par', k.line, { a: e }); }
    if (k.t === 'id') {
      if (NOPE[k.v]) fail(`ตัวจำลองนี้ยังไม่รองรับ ${NOPE[k.v]}`, k.line);
      if (/^(static|reinterpret|const|dynamic)_cast$/.test(k.v)) { p++; need('<'); const t = castT('>'); need('('); const a = expr(); need(')'); return E('cast', k.line, { t, a }); }
      if (isType()) { const s = spec(); if (is('::')) { p++; return E('id', k.line, { v: ident('ชื่อ'), scope: s.t.name }); } if (eat('(')) return E('make', k.line, { t: s.t, args: args() }); if (is('{')) return E('make', k.line, { t: s.t, args: init().l }); fail(`"${k.v}" เป็นชื่อชนิดข้อมูล ใช้ตรงนี้ไม่ได้`, k.line); }
      if (/^(if|else|for|while|do|switch|case|return|break|continue)$/.test(k.v)) fail(`เจอ ${k.v} ผิดที่ ตรวจวงเล็บหรือ ; ก่อนหน้านี้`, k.line);
      p++; return E('id', k.line, { v: k.v });
    }
    if (k.t === 'op' && k.v === '[' && is(']', 1)) fail('ตัวจำลองนี้ยังไม่รองรับ lambda []() ให้แยกเป็นฟังก์ชันปกติ', k.line);
    if (k.t === 'op' && (k.v === ')' || k.v === ';' || k.v === '}')) fail(`ก่อน ${k.v} ขาดค่าหรือตัวแปรไป`, (toks[p - 1] || k).line);
    fail(`อ่านไม่เข้าใจตรง ${show(k)}`, k.line);
  }
  const isDecl = () => { if (!isType()) return false; let i = 0; while (isType(i)) i++; if (is('::', i)) return false; return !(is('(', i) && !is('*', i + 1)) && !is('{', i); };
  function block() { const line = tk().line; need('{'); const l = []; while (!is('}')) { if (tk().t === 'eof') fail(`ปีกกาไม่ครบ: { ที่บรรทัด ${line} ไม่มี } ปิด`, line); l.push(stmt()); } p++; return E('block', line, { l }); }
  function paren(w) { need('(', `หลัง ${w} ต้องมีวงเล็บ`); const e = expr(); need(')', `ปิดวงเล็บของ ${w}`); return e; }
  function stmt() {
    const k = tk(), line = k.line;
    if (is('{')) return block();
    if (eat(';')) return E('empty', line);
    if (k.t === 'id') switch (k.v) {
      case 'if': { p++; const c = paren('if'); if (is(';')) fail('หลัง if (...) มี ; เกินมา ทำให้คำสั่งใน if ไม่ขึ้นกับเงื่อนไข', line); const a = stmt(); return E('if', line, { c, a, b: eat('else') ? stmt() : null }); }
      case 'else': fail('else ไม่มี if คู่กัน (ตรวจปีกกาหรือ ; ก่อนหน้า)', line);
      case 'while': { p++; const c = paren('while'); return E('while', line, { c, a: stmt() }); }
      case 'do': { p++; const a = stmt(); if (!eat('while')) fail('do ต้องจบด้วย while (...);', tk().line); const c = paren('while'); need(';'); return E('do', line, { c, a }); }
      case 'for': {
        p++; need('(', 'หลัง for ต้องมีวงเล็บ'); let i = null;
        if (!eat(';')) { if (isDecl()) { const s = spec(), d = declarator(s.t); if (eat(':')) { const over = expr(); need(')'); return E('foreach', line, { v: { ...d, con: !!s.q.const }, over, a: stmt() }); } i = E('decl', line, { l: decls(s, d) }); } else { i = E('expr', line, { e: expr() }); if (is(',')) fail('ใน for ให้คั่นแต่ละส่วนด้วย ; ไม่ใช่ ,', line); if (!eat(';')) fail('ใน for (เริ่ม; เงื่อนไข; เพิ่มค่า) ต้องคั่นด้วย ;', line); } }
        let c = null, s = null; if (!is(';')) c = expr(); if (!eat(';')) fail('ใน for (เริ่ม; เงื่อนไข; เพิ่มค่า) ต้องคั่นด้วย ;', line); if (!is(')')) s = expr(); need(')', 'ปิดวงเล็บของ for');
        return E('for', line, { i, c, s, a: stmt() });
      }
      case 'switch': { p++; const e = paren('switch'); need('{'); const l = []; while (!eat('}')) { if (tk().t === 'eof') fail('switch ไม่มี } ปิด', line); if (eat('case')) { const v = binary(0); need(':', 'หลัง case'); l.push(E('case', line, { v })); } else if (is('default')) { p++; need(':', 'หลัง default'); l.push(E('case', line, { v: null })); } else l.push(stmt()); } return E('switch', line, { e, l }); }
      case 'return': { p++; const e = is(';') ? null : expr(); need(';'); return E('return', line, { e }); }
      case 'break': case 'continue': p++; need(';'); return E(k.v, line);
      case 'case': fail('case ต้องอยู่ใน switch', line);
    }
    if (isDecl()) { const s = spec(); const d = declarator(s.t); if (is('(') && (is(')', 1) || isType(1)) && is('{', 0) === false) { let i = 1, dep = 1; while (dep && tk(i).t !== 'eof') { if (is('(', i)) dep++; if (is(')', i)) dep--; i++; } if (is('{', i)) fail(`สร้างฟังก์ชัน ${d.name} ข้างในฟังก์ชันอื่นไม่ได้ น่าจะลืม } ก่อนหน้านี้`, line); } return E('decl', line, { l: decls(s, d) }); }
    const e = expr(); need(';'); return E('expr', line, { e });
  }

  const prog = { funcs: [], globals: [], classes: [], enums: new Map(), INT, UINT, DBL };
  function enumDef() {
    p++; eat('class') || eat('struct'); const scoped = is('class', -1) || is('struct', -1); const line = tk().line; const name = tk().t === 'id' ? ident('ชื่อ') : ''; if (eat(':')) spec();
    const t = { k: 'enum', name: name || 'enum', scoped }; if (name) types.set(name, t); need('{'); let prev = null;
    while (!eat('}')) { const n = ident('ชื่อค่าใน enum'); let v = null; if (eat('=')) v = assign(); const item = { t, v, prev, line }; prog.enums.set(scoped ? name + '::' + n : n, item); if (!scoped && name) prog.enums.set(name + '::' + n, item); prev = item; if (!eat(',')) { need('}', 'ปิด enum'); break; } }
    return t;
  }
  function classDef() {
    p++; const line = tk().line; const name = tk().t === 'id' ? ident('ชื่อ') : '_s' + p; const c = { k: 'cls', name, fields: [], methods: [], ctors: [], line }; types.set(name, c); prog.classes.push(c);
    if (is(':')) fail('ตัวจำลองนี้ยังไม่รองรับการสืบทอดคลาส', line); need('{');
    while (!eat('}')) {
      if (tk().t === 'eof') fail(`${name} ไม่มี }; ปิด`, line);
      if (/^(public|private|protected)$/.test(tk().v) && is(':', 1)) { p += 2; continue; }
      if (is('~')) { p += 2; need('('); need(')'); if (!eat(';')) block(); continue; }
      while (is('explicit')) p++;
      if (is(name) && is('(', 1)) { const l = tk().line; p += 2; c.ctors.push(fnRest({ name, line: l, ret: VOID, ps: params(), cls: c, ctor: true })); continue; }
      const s = spec(), d = declarator(s.t);
      if (eat('(')) { const f = fnRest({ name: d.name, line: d.line, ret: d.t, retRef: d.ref, ps: params(), cls: c }); c.methods.push(f); } else c.fields.push(...decls(s, d));
    }
    return c;
  }
  function fnRest(f) {
    while (eat('const') || eat('override'));
    f.inits = [];
    if (f.ctor && eat(':')) do { const n = ident('ชื่อ'); const br = is('{'); p++; f.inits.push({ n, args: br ? (p--, init().l) : args(), line: tk().line }); } while (eat(','));
    f.body = eat(';') ? null : block(); return f;
  }
  while (p < toks.length) {
    const k = tk();
    if (eat(';')) continue;
    if (is('}')) fail('มี } เกินมา', k.line);
    if (NOPE[k.v]) fail(`ตัวจำลองนี้ยังไม่รองรับ ${NOPE[k.v]}`, k.line);
    if (eat('typedef')) { let t; if ((is('struct') || is('class')) && (is('{', 1) || is('{', 2))) t = classDef(); else if (is('enum') && (is('{', 1) || is('{', 2))) t = enumDef(); else t = spec().t; const d = declarator(t); if (d.t.k === 'cls' && d.t.name.startsWith('_s')) d.t.name = d.name; types.set(d.name, d.t); need(';'); continue; }
    if (is('using')) { p++; const n = ident('ชื่อ'); if (n === 'namespace') { ident('ชื่อ'); need(';'); continue; } need('='); types.set(n, castT(';')); continue; }
    const q0 = p; let pre = false; while (QUAL.has(tk().v)) { p++; pre = true; }
    if ((is('struct') || is('class')) && (is('{', 1) || is('{', 2) || is(':', 2)) || (is('enum') && !(tk(1).t === 'id' && types.has(tk(1).v)))) { const t = is('enum') ? enumDef() : classDef(); if (is(';')) { p++; continue; } if (tk().t !== 'id' && !is('*')) fail(`หลัง } ของ ${t.name} ต้องมี ;`, (toks[p - 1]).line); prog.globals.push(...decls({ t, q: {} })); continue; }
    p = q0;
    if (k.t === 'id' && !isType() || (isType() && is('::', 1))) {
      if (is('::', 1)) { const c = types.get(k.v); if (!c || c.k !== 'cls') fail(`ไม่รู้จัก ${k.v}`, k.line); if (is(c.name, 2) && is('(', 3)) { p += 4; const f = fnRest({ name: c.name, line: k.line, ret: VOID, ps: params(), cls: c, ctor: true }); attach(c.ctors, f); continue; } }
      if (is('(', 1)) fail(k.v === 'setup' || k.v === 'loop' ? `หน้า ${k.v}() ต้องมีคำว่า void` : `คำสั่ง ${k.v}(...) อยู่นอกฟังก์ชัน ต้องอยู่ใน setup() หรือ loop() (ตรวจปีกกาว่าปิดเร็วไปหรือไม่)`, k.line);
      fail(/^(if|for|while|switch|return)$/.test(k.v) ? `${k.v} อยู่นอกฟังก์ชัน (ตรวจปีกกาว่าปิดเร็วไปหรือไม่)` : tk(1).t === 'id' ? `ไม่รู้จักชนิดข้อมูล ${k.v}${libHint(k.v)}` : `บรรทัดนี้อยู่นอกฟังก์ชัน หรือเขียนผิดตรง ${k.v}`, k.line);
    }
    if (k.t !== 'id') fail(`เจอ ${show(k)} นอกฟังก์ชัน (ตรวจปีกกาก่อนหน้านี้)`, k.line);
    const s = spec(), m = { t: s.t }; let ref = false; const p1 = p; while (is('*') || is('&')) { if (is('*')) m.t = ptr(m.t); else ref = true; p++; }
    if (tk().t === 'id' && is('::', 1)) { const c = types.get(tk().v); if (!c || c.k !== 'cls') fail(`ไม่รู้จัก ${tk().v}`, k.line); p += 2; const n = ident('ชื่อ'); need('('); attach(c.methods, fnRest({ name: n, line: k.line, ret: m.t, retRef: ref, ps: params(), cls: c })); continue; }
    p = p1; const d = declarator(s.t);
    if (is('(') && (is(')', 1) || isType(1))) { p++; const f = { name: d.name, line: d.line, ret: d.t, retRef: d.ref, ps: params() }; f.body = eat(';') ? null : block(); attach(prog.funcs, f); }
    else if (is('{') && d.t.k === 'void') fail(`หลังชื่อ ${d.name} ต้องมี ()`, d.line);
    else prog.globals.push(...decls(s, d));
  }
  function attach(list, f) {
    const old = list.find(g => g.name === f.name && g.ps.length === f.ps.length && g.ps.every((x, i) => same(x.t, f.ps[i].t)));
    if (!old) { if (f.cls && !f.inits) f.inits = []; list.push(f); return; }
    if (old.body && f.body) fail(`มีฟังก์ชัน ${f.name} ซ้ำกัน (อีกอันอยู่บรรทัด ${old.line})`, f.line);
    if (f.body) { f.ps.forEach((x, i) => x.def ||= old.ps[i].def); Object.assign(old, f); }
  }
  return prog;
}

/* ---------- คำสั่งมาตรฐาน ---------- */
// ลายเซ็น: ผลลัพธ์, พารามิเตอร์ (i จำนวนเต็ม, f ทศนิยม, p ตัวชี้ข้อความ, F ฟังก์ชัน, ? หลังจากนี้ไม่บังคับ), g = ต้องหยุดรอเวลาได้
const LIB = {
  pinMode: 'v:ii', digitalWrite: 'v:ii', digitalRead: 'I:i', analogRead: 'I:i', analogWrite: 'v:ii', analogReference: 'v:i', analogReadResolution: 'v:i', analogWriteResolution: 'v:i?i',
  delay: 'v:i:g', delayMicroseconds: 'v:i:g', millis: 'U:', micros: 'U:', pulseIn: 'U:ii?i:g', yield: 'v::g', tone: 'v:ii?i', noTone: 'v:i',
  random: 'L:i?i', randomSeed: 'v:i', map: 'L:iiiii', attachInterrupt: 'v:iFi', detachInterrupt: 'v:i', digitalPinToInterrupt: 'I:i', interrupts: 'v:', noInterrupts: 'v:',
  shiftOut: 'v:iiii', ledcSetup: 'U:iii', ledcAttachPin: 'v:ii', ledcAttach: 'I:iii', ledcWrite: 'v:ii', ledcWriteTone: 'U:ii', ledcDetach: 'v:i',
  sqrt: 'D:f', pow: 'D:ff', sin: 'D:f', cos: 'D:f', tan: 'D:f', asin: 'D:f', acos: 'D:f', atan: 'D:f', atan2: 'D:ff', exp: 'D:f', log: 'D:f', log10: 'D:f', floor: 'D:f', ceil: 'D:f', fabs: 'D:f', fmod: 'D:ff', round: 'L:f', lround: 'L:f', radians: 'D:f', degrees: 'D:f', isnan: 'I:f',
  isDigit: 'I:i', isAlpha: 'I:i', isAlphaNumeric: 'I:i', isSpace: 'I:i', isUpperCase: 'I:i', isLowerCase: 'I:i', isPunct: 'I:i', isdigit: 'I:i', isalpha: 'I:i', isspace: 'I:i', isupper: 'I:i', islower: 'I:i', toupper: 'I:i', tolower: 'I:i', toUpperCase: 'I:i', toLowerCase: 'I:i',
  strlen: 'n:p', strcmp: 'I:pp', strncmp: 'I:ppi', strcpy: 'P:pp', strncpy: 'P:ppi', strcat: 'P:pp', atoi: 'I:p', atol: 'L:p', atof: 'D:p',
};
const PURE = new Set('sqrt pow sin cos tan asin acos atan atan2 exp log log10 floor ceil fabs fmod round lround radians degrees'.split(' '));
const CONSTS = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 9, DEC: 10, HEX: 16, BIN: 2, OCT: 8, CHANGE: 1, FALLING: 2, RISING: 3, LSBFIRST: 0, MSBFIRST: 1, DEFAULT: 1, INTERNAL: 3, INT16_MAX: 32767, DHT11: 11, DHT12: 12, DHT21: 21, DHT22: 22, AM2301: 21, AM2302: 22, SERIAL_8N1: 6 };
const FCONST = { PI: Math.PI, HALF_PI: Math.PI / 2, TWO_PI: Math.PI * 2, DEG_TO_RAD: Math.PI / 180, RAD_TO_DEG: 180 / Math.PI, M_PI: Math.PI, EULER: Math.E, NAN: NaN, INFINITY: Infinity };
const SER = { begin: 'v:i?i', end: 'v:', available: 'I:', read: 'I:', peek: 'I:', flush: 'v:', setTimeout: 'v:i', parseInt: 'L::g', parseFloat: 'D::g', readString: 'S::g', readStringUntil: 'S:i:g', availableForWrite: 'I:' };
const STRM = { length: 'n:', charAt: 'C:i', substring: 'S:i?i', toInt: 'L:', toFloat: 'F:', toDouble: 'D:', equals: 'B:s', equalsIgnoreCase: 'B:s', startsWith: 'B:s', endsWith: 'B:s', indexOf: 'I:x?i', lastIndexOf: 'I:x?i', compareTo: 'I:s', isEmpty: 'B:', c_str: 'P:' };
const STRMUT = { trim: '', toUpperCase: '', toLowerCase: '', replace: 'xx', remove: 'i?i', concat: 'a', setCharAt: 'ii', reserve: 'i' };

/* ---------- สร้าง JavaScript ---------- */
export function compile(src, board) {
  const inc = new Set(), prog = parse(preprocess(src, board, inc), board, inc), { INT, UINT, DBL } = prog;
  if (!prog.funcs.some(f => f.name === 'setup' && f.body)) fail('ไม่พบฟังก์ชัน void setup() ทุกโปรแกรม Arduino ต้องมี', 1);
  if (!prog.funcs.some(f => f.name === 'loop' && f.body)) fail('ไม่พบฟังก์ชัน void loop() ทุกโปรแกรม Arduino ต้องมี', 1);
  const TY = { v: VOID, I: INT, U: U32, L: I32, D: DBL, F: F32, S: STR, C: CHAR, B: BOOL, P: ptr(CHAR), n: UINT };
  const usCost = board.id === 'esp32' ? 0.03 : 0.25, consts = { ...CONSTS, ...board.consts };
  let changed = true, uid, scopes, fn, tmps, nodes, statics, lits, pass = 0;

  const isGen = f => !!f.gen, setGen = f => { if (f && !f.gen) { f.gen = true; changed = true; } };
  const tmp = () => { const n = '$t' + uid++; tmps.push(n); return n; };
  const R = (t, c, o) => ({ t, c, pure: false, ...o });
  const find = n => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(n)) return scopes[i].get(n); return null; };
  const declare = (d, name) => { const s = scopes[scopes.length - 1]; if (name && s.has(name)) fail(`ประกาศตัวแปร ${name} ซ้ำ`, d.line); d.js = name.replace(/\W/g, '') + '$' + uid++; if (name) s.set(name, d); return d; };
  const scoped = f => { scopes.push(new Map()); try { return f(); } finally { scopes.pop(); } };

  const wrap = (t, c) => t.bits === 64 ? `Math.trunc(${c})` : t.bits === 32 ? (t.signed ? `(${c}|0)` : `(${c}>>>0)`) : t.signed ? `(${c}<<${32 - t.bits}>>${32 - t.bits})` : `(${c}&${t.bits === 8 ? 255 : 65535})`;
  const eff = t => t.k === 'enum' ? INT : t.k === 'bool' ? { k: 'int', bits: 1, signed: false } : t;
  const fits = (s, d) => { s = eff(s); return s.k === 'int' && (d.signed ? s.bits < d.bits || (s.bits === d.bits && s.signed) : !s.signed && s.bits <= d.bits); };
  const prom = t => { t = eff(t); return t.k === 'int' && t.bits < INT.bits ? INT : t; };
  const common = (a, b) => { a = prom(a); b = prom(b); if (a.k === 'flt' || b.k === 'flt') return a.k !== 'flt' ? b : b.k !== 'flt' ? a : a.bits >= b.bits ? a : b; if (a.bits !== b.bits) return a.bits > b.bits ? a : b; return a.signed ? b : a; };
  const lit = s => { let i = lits.indexOf(s); if (i < 0) i = lits.push(s) - 1; return `$S[${i}]`; };
  const decay = e => e.t.k === 'arr' ? R(ptr(e.t.of), `{a:${e.c},i:0}`) : e;
  const toStr = e => { // เป็น String ของ Arduino
    if (e.t.k === 'str') return e.c; if (e.lit != null) return JSON.stringify(e.lit); if (isCharP(e.t)) return `$cs(${decay(e).c})`;
    if (e.t.ch) return `String.fromCharCode(${e.c}&255)`; if (e.t.k === 'flt') return `$fs(${e.c},2)`; if (isNum(e.t)) return `String(${e.c})`; return null;
  };
  function conv(e, t, line, what = '', explicit) {
    const bad = () => fail(`${what ? what + ': ' : ''}เอา ${e.t.name} ไปใช้แทน ${t.name} ไม่ได้${t.k === 'str' && isNum(e.t) ? ' ให้ใช้ String(...) แปลงก่อน' : ''}`, line);
    if (e.t.k === 'void') fail('ฟังก์ชันนี้เป็น void ไม่คืนค่า จึงเอาค่าไปใช้ไม่ได้', line);
    if (t.k === 'int') { if (e.t.k === 'flt') return wrap(t, e.c); if (isInt(e.t)) return fits(e.t, t) ? e.c : e.num != null && inRange(e.num, t) ? e.c : wrap(t, e.c); if (isCharP(e.t) || e.t.k === 'str') fail(`${what ? what + ': ' : ''}เอาข้อความไปเก็บในตัวแปร ${t.name} ไม่ได้${e.lit?.length === 1 ? ` ถ้าหมายถึงตัวอักษรเดียวให้ใช้ '${e.lit}'` : ''}`, line); return bad(); }
    if (t.k === 'bool') { if (e.raw) return e.c; if (e.t.k === 'bool') return e.c; if (isNum(e.t)) return `(${e.c}?1:0)`; if (e.t.k === 'ptr') return `(${e.c}?1:0)`; return bad(); }
    if (t.k === 'flt') return !isNum(e.t) ? bad() : t.bits === 64 || (e.t.k === 'flt' && e.t.bits === 32) || (isInt(e.t) && eff(e.t).bits <= 16) ? e.c : `Math.fround(${e.c})`;
    if (t.k === 'enum') return e.t.k === 'enum' && e.t.name === t.name ? e.c : explicit && isNum(e.t) ? wrap(INT, e.c) : bad();
    if (t.k === 'str') { if (!explicit && isNum(e.t) && !e.t.ch) bad(); return toStr(e) ?? bad(); }
    if (t.k === 'ptr') { if (e.t.k === 'null' || (e.num === 0 && isInt(e.t))) return 'null'; const d = decay(e); if (d.t.k !== 'ptr' || !(explicit || same(d.t.of, t.of) || t.of.k === 'void')) bad(); return d.c; }
    if (isObj(t)) { if (!same(e.t, t) || (t.k === 'lib' && e.lv)) bad(); return e.lv ? `$cl(${e.c})` : e.c; }
    if (t.k === 'fn') { if (e.t.k !== 'fn') { if (e.t.k === 'null') return 'null'; bad(); } if (e.fd) setGen(e.fd); return e.c; }
    if (t.k === 'void') return e.c;
    return bad();
  }
  const inRange = (v, t) => t.signed ? v >= -(2 ** (t.bits - 1)) && v < 2 ** (t.bits - 1) : v >= 0 && v < 2 ** t.bits;
  const cond = e => e.t.k === 'serial' ? '1' : e.raw || (isNum(e.t) || e.t.k === 'ptr' || e.t.k === 'fn' ? e.c : fail(`ใช้ ${e.t.name} เป็นเงื่อนไขไม่ได้`, e.line));
  const bool = raw => R(BOOL, `(${raw}?1:0)`, { raw: `(${raw})` });
  const LV = (t, obj, key, o) => R(t, obj == null ? key : /^\.\w+$/.test(key) ? obj + key : `${obj}[${key}]`, { lv: true, obj, key: /^\./.test(key) ? JSON.stringify(key.slice(1)) : key, ...o });
  const varE = d => d.ref && !isObj(d.t) ? LV(d.t, `${d.js}.a`, `${d.js}.i`, { pure: true, con: d.con, d }) : d.field ? LV(d.t, '$this', '.' + d.name, { pure: true, con: d.con }) : d.boxed ? LV(d.t, d.js, '0', { pure: true, con: d.con, d }) : LV(d.t, null, d.js, { pure: true, con: d.con, d });
  const pin = e => { if (e.pure) return e; const v = tmp(); return { ...e, pre: `${v}=${e.c}`, c: v, pure: true }; };
  const seq = (pre, c) => pre.filter(Boolean).length ? `(${pre.filter(Boolean).join(',')},${c})` : c;
  const addr = (e, line) => { if (!e.lv) fail('ใช้ & ได้กับตัวแปรเท่านั้น', line); if (isObj(e.t)) return `{a:[${e.c}],i:0}`; if (e.obj == null) { if (!e.d.boxed) { e.d.boxed = true; changed = true; } return `{a:${e.d.js},i:0}`; } if (e.d?.ref) return e.d.js; return `{a:${e.obj},i:${e.key}}`; };
  const deref = (e, line) => { const p0 = pin(decay(e)); if (p0.t.k !== 'ptr') fail(`ใช้ * หรือ -> กับ ${e.t.name} ไม่ได้`, line); const g = `$nn(${p0.c})`; return LV(p0.t.of, p0.pre ? `(${p0.pre},${g}).a` : `${g}.a`, `$ix(${p0.c}.a,${p0.c}.i)`, { pure: !p0.pre }); };
  const index = (a, i, line) => {
    if (a.t.k === 'str') return R(CHAR, `$ca(${a.c},${conv(i, I32, line, 'ลำดับใน [ ]')})`, { strOf: a, strI: i });
    if (!isInt(i.t)) fail('ลำดับใน [ ] ต้องเป็นจำนวนเต็ม', line);
    if (a.t.k === 'ptr') return deref(R(a.t, `$pa(${a.c},${i.c})`), line);
    if (a.t.k !== 'arr') fail(`${a.t.name} ไม่ใช่อาร์เรย์ ใช้ [ ] ไม่ได้`, line);
    const q = pin(a); return LV(a.t.of, q.pre ? `(${q.pre},${q.c})` : q.c, `$ix(${q.c},${i.c})`, { pure: !q.pre && i.pure, con: a.con });
  };
  const sizeOf = t => t.k === 'arr' ? t.len * sizeOf(t.of) : t.k === 'ptr' || t.k === 'fn' ? (board.id === 'esp32' ? 4 : 2) : t.k === 'str' ? (board.id === 'esp32' ? 16 : 6) : t.k === 'enum' ? INT.bits / 8 : t.k === 'cls' ? t.fields.reduce((s, f) => s + sizeOf(f.t), 0) : (t.bits || 8) / 8;
  const arith = (op, a, b, line) => {
    if (!isNum(a.t) || !isNum(b.t)) fail(`ใช้ ${op} กับ ${a.t.name} และ ${b.t.name} ไม่ได้`, line);
    const t = op === '<<' || op === '>>' ? prom(a.t) : common(a.t, b.t); let num;
    if (t.k === 'flt') { if (!'+-*/'.includes(op)) fail(`${op} ใช้ได้กับจำนวนเต็มเท่านั้น`, line); const c = `(${conv(a, t, line)}${op} ${conv(b, t, line)})`; return R(t, t.bits === 32 ? `Math.fround${c}` : c, { pure: a.pure && b.pure }); }
    const x = op === '<<' || op === '>>' ? wrapIf(a, t) : wrapIf(a, t), y = op === '<<' || op === '>>' ? b.c : wrapIf(b, t); let c;
    if (op === '/' || op === '%') { if (b.num === 0) fail('หารด้วย 0', line); c = b.num ? `(${x}${op}${y})` : `$${op === '/' ? 'dv' : 'md'}(${x},${y})`; }
    else if (op === '*') c = t.bits === 32 ? `Math.imul(${x},${y})` : `(${x}*${y})`;
    else if (op === '>>') c = `(${x}${t.signed ? '>>' : '>>>'}${y})`; else c = `(${x}${op} ${y})`;
    if (a.num != null && b.num != null) { const A = a.num, B = b.num, v = { '+': A + B, '-': A - B, '*': A * B, '/': Math.trunc(A / B), '%': A % B, '<<': A * 2 ** B, '>>': Math.floor(A / 2 ** B), '&': A & B, '|': A | B, '^': A ^ B }[op]; if (inRange(v, t)) return R(t, `${v < 0 ? `(${v})` : v}`, { num: v, pure: true }); warn(line, `${a.num} ${op} ${b.num} เกินช่วงของ ${t.name} บนบอร์ดนี้ ผลลัพธ์จะเพี้ยน${INT.bits === 16 ? ' ให้เติม L หรือ UL ท้ายตัวเลข' : ''}`); }
    return R(t, wrap(t, c), { num, pure: a.pure && b.pure });
  };
  const wrapIf = (e, t) => e.num != null && inRange(e.num, t) ? e.c : fits(e.t, t) ? e.c : wrap(t, e.c);
  const warns = new Map(), warn = (line, m) => warns.set(line + m, { line, msg: m });

  function args(sig, list, name, line) {
    const [min, opt = ''] = sig.split('?'), all = min + opt;
    if (list.length < min.length || list.length > all.length) fail(`${name}(...) ต้องใส่ ${min.length}${opt ? '-' + all.length : ''} ค่า แต่ใส่มา ${list.length}`, line);
    return list.map((a, i) => { const e = ex(a), w = `ค่าที่ ${i + 1} ของ ${name}`; switch (all[i]) { case 'i': return e.t.k === 'flt' ? `Math.trunc(${e.c})` : isNum(e.t) ? e.c : conv(e, I32, line, w); case 'f': return conv(e, F64, line, w); case 'p': return isCharP(e.t) ? decay(e).c : fail(`${w} ต้องเป็นข้อความแบบ char*${e.t.k === 'str' ? ' (ใช้ .c_str())' : ''}`, line); case 'A': if (decay(e).t.k !== 'ptr') fail(`${w} ต้องเป็นอาร์เรย์`, line); return decay(e).c; case 'F': return conv(e, { k: 'fn', name: 'ฟังก์ชัน' }, line, w); default: return toStr(e) ?? fail(`${w} ต้องเป็นข้อความ`, line); } });
  }
  const lib = (sig, pre, name, list, line) => { const [r, a, g] = sig.split(':'); const c = `${pre}(${args(a, list, name, line).join(',')})`; if (g) setGen(fn); return R(TY[r], g ? `(yield* ${c})` : r === 'P' && name === 'c_str' ? c : c); };
  const printArg = (a, f, line) => { const e = ex(a); if (f) { const b = ex(f); if (e.t.k === 'flt') return `$fs(${e.c},${b.c})`; if (!isInt(e.t)) fail('กำหนดรูปแบบ (เช่น HEX) ได้กับตัวเลขเท่านั้น', line); return `$bs(${e.c},${b.c})`; } if (e.t.k === 'void') fail('ฟังก์ชันนี้ไม่คืนค่า จึงพิมพ์ออกมาไม่ได้', line); return toStr(e) ?? fail(`พิมพ์ ${e.t.name} ไม่ได้`, line); };
  const fmtArgs = (list, line) => list.map(a => { const e = ex(a); if (e.t.k === 'str') fail('ส่ง String ให้ %s ไม่ได้ ให้ใช้ .c_str()', line); if (e.t.k === 'cls') fail('ส่ง struct ไปพิมพ์ไม่ได้', line); return decay(e).c; });

  function pick(list, as, name, line) {
    const ok = list.filter(f => as.length <= f.ps.length && f.ps.slice(as.length).every(p => p.def));
    if (!ok.length) { const f = list[0]; fail(`${name}(...) ต้องใส่ ${f ? f.ps.length : 0} ค่า แต่ใส่มา ${as.length}`, line); }
    if (ok.length === 1) return ok[0];
    const sc = f => as.reduce((s, a, i) => { const t = f.ps[i].t; return s + (same(a.t, t) ? 3 : isNum(a.t) && isNum(t) ? ((a.t.k === 'flt') === (t.k === 'flt') ? 2 : 1) : (t.k === 'str' && isCharP(a.t)) || (t.k === 'ptr' && a.t.k === 'arr') ? 2 : -99); }, 0);
    return ok.sort((a, b) => sc(b) - sc(a))[0];
  }
  function callFn(f, list, line, self) {
    const c = f.ps.map((p, i) => {
      const a = list[i]; const w = `ค่าที่ ${i + 1} ของ ${f.name}`;
      if (!a) return scoped(() => conv(ex(p.def), p.t, line, w));
      if (p.ref) { if (isObj(p.t)) { if (!same(a.t, p.t)) conv(a, p.t, line, w); return a.c; } if (a.lv && same(a.t, p.t)) return addr(a, line); if (!p.con) fail(`${w} ต้องเป็นตัวแปรชนิด ${p.t.name} เพราะเป็น &`, line); return `{a:[${conv(a, p.t, line, w)}],i:0}`; }
      return conv(a, p.t, line, w);
    });
    if (self) c.unshift(self); if (isGen(f)) setGen(fn); f.used = true;
    const call = `${f.js}(${c.join(',')})`; return R(f.ret, isGen(f) ? `(yield* ${call})` : call, f.ret.k === 'cls' ? {} : {});
  }
  const construct = (t, list, line) => { if (t.k === 'lib') return `R.mk_${t.name}(${args(t.ctor ?? '', list, t.name, line)})`; if (!t.ctors.length) { if (list.length) return aggregate(t, list, line); return `$new_${t.name}()`; } const as = list.map(ex); if (as.length === 1 && same(as[0].t, t)) return conv(as[0], t, line); return callFn(pick(t.ctors, as, t.name, line), as, line, `$new_${t.name}()`).c; };
  const aggregate = (t, l, line) => { if (l.length > t.fields.length) fail(`${t.name} มี ${t.fields.length} ช่อง แต่ใส่มา ${l.length} ค่า`, line); return `Object.assign($new_${t.name}(),{${l.map((v, i) => `${t.fields[i].name}:${initVal(t.fields[i].t, v, line)}`).join(',')}})`; };

  const TA = t => t.k === 'bool' ? 'Uint8Array' : t.k === 'flt' ? `Float${t.bits}Array` : t.k === 'int' && t.bits < 64 ? `${t.signed ? 'Int' : 'Uint'}${t.bits}Array` : null;
  const zero = t => { if (t.k === 'arr') { const n = t.lenC || t.len; return TA(t.of) ? `new ${TA(t.of)}(${n})` : t.of.k === 'arr' || isObj(t.of) ? `Array.from({length:${n}},()=>${zeroPlain(t.of)})` : `new Array(${n}).fill(${zero(t.of)})`; } return t.k === 'str' ? '""' : t.k === 'ptr' || t.k === 'fn' ? 'null' : isObj(t) ? construct(t, [], t.line) : '0'; };
  const zeroPlain = t => { const c = zero(t); if (/yield\*/.test(c)) fail(`อาร์เรย์ของ ${t.name} ที่ constructor มีลูปหรือ delay ยังไม่รองรับ`, t.line); return c; };
  function dims(t, ini, line, local) { // หาขนาดอาร์เรย์
    if (t.k !== 'arr') return; t.lenC = null;
    if (t.n) { const e = ex(t.n); if (e.num != null) t.len = e.num; else if (local && isInt(e.t)) t.lenC = e.c; else fail('ขนาดอาร์เรย์ต้องเป็นค่าคงที่ (const หรือ #define)', line); if (t.len <= 0) fail('ขนาดอาร์เรย์ต้องมากกว่า 0', line); }
    else if (ini?.n === 'list') t.len = ini.l.length; else if (ini?.n === 'str') t.len = ini.v.length + 1; else fail('ต้องบอกขนาดอาร์เรย์ใน [ ] หรือใส่ค่าเริ่มต้น', line);
    dims(t.of, ini?.n === 'list' ? ini.l[0] : null, line, local);
  }
  function initVal(t, i, line) {
    if (!i) return zero(t);
    if (t.k === 'arr') {
      if (i.n === 'par') i = i.a;
      if (i.n === 'str' && t.of.ch) { if (i.v.length + 1 > t.len) fail(`ข้อความยาว ${i.v.length} ตัว ต้องใช้อาร์เรย์ขนาดอย่างน้อย ${i.v.length + 1}`, line); return `$ci(${JSON.stringify(i.v)},${t.len})`; }
      if (i.n !== 'list') fail('ค่าเริ่มต้นของอาร์เรย์ต้องอยู่ใน { }', line);
      if (i.l.length > t.len) fail(`อาร์เรย์มี ${t.len} ช่อง แต่ใส่ค่ามา ${i.l.length} ค่า`, line);
      const v = i.l.map(x => initVal(t.of, x, line)); return !v.length ? zero(t) : TA(t.of) ? `$ai(${zero(t)},[${v}])` : `[${[...v, ...Array.from({ length: t.len - v.length }, () => zero(t.of))]}]`;
    }
    if (i.n === 'list') { if (t.k === 'cls') return t.ctors.length ? construct(t, i.l, line) : aggregate(t, i.l, line); if (i.l.length > 1) fail('ตัวแปรธรรมดารับค่าได้ค่าเดียว ถ้าจะเก็บหลายค่าให้ใส่ [ ] หลังชื่อ', line); return i.l.length ? initVal(t, i.l[0], line) : zero(t); }
    const e = ex(i);
    if (t.k === 'int' && e.num != null && isInt(e.t) && !inRange(e.num, t) && !(t.bits === 8 && e.num >= -128 && e.num < 256)) warn(line, `ค่า ${e.num} ใหญ่เกินชนิด ${t.name} บนบอร์ดนี้ ค่าที่เก็บได้จริงจะเป็น ${conv1(e.num, t)}`);
    return conv(e, t, line);
  }
  const conv1 = (v, t) => { if (Number.isInteger(v) && inRange(v, t)) return v; const m = 2 ** t.bits; v = ((v % m) + m) % m; return t.signed && v >= m / 2 ? v - m : v; };

  function strBin(op, a, b, line) {
    if (op === '+') { if (a.t.k !== 'str' && b.t.k !== 'str') fail('ต่อข้อความ "..." ด้วย + ตรง ๆ ไม่ได้ ให้ใช้ String("...") + ...', line); return R(STR, `(${toStr(a) ?? fail('ต่อข้อความกับค่านี้ไม่ได้', line)}+${toStr(b) ?? fail('ต่อข้อความกับค่านี้ไม่ได้', line)})`); }
    if (!/^([<>]=?|[!=]=)$/.test(op)) fail(`ใช้ ${op} กับข้อความไม่ได้`, line);
    if (isNum(a.t) || isNum(b.t)) fail(`เทียบข้อความกับตัวเลขไม่ได้${(a.t.ch || b.t.ch) ? ` ให้ใช้ "..." แทน '...'` : ''}`, line);
    return bool(`${toStr(a)}${op === '==' ? '===' : op === '!=' ? '!==' : op}${toStr(b)}`);
  }
  const suggest = n => { const l = n.toLowerCase(), all = [...Object.keys(LIB), ...Object.keys(consts), 'Serial', 'String', 'constrain', ...scopes.flatMap(s => [...s.keys()]), ...prog.funcs.map(f => f.name)]; const near = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let d = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) { const t = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = t; } } return r[b.length]; }; const hit = all.find(x => x.toLowerCase() === l) || (l.length > 3 && all.map(x => [near(l, x.toLowerCase()), x]).sort((a, b) => a[0] - b[0]).filter(x => x[0] <= 2)[0]?.[1]); return hit && hit !== n ? ` หมายถึง ${hit} หรือเปล่า? (ตัวเล็กตัวใหญ่ต้องตรงกัน)` : ''; };
  const enumV = it => it.val ??= it.v ? (ex(it.v).num ?? fail('ค่าใน enum ต้องเป็นค่าคงที่', it.line)) : it.prev ? enumV(it.prev) + 1 : 0;

  function ex(e) { nodes++; const r = ex0(e); r.line = e.line; return r; }
  function ex0(e) {
    const L = e.line;
    switch (e.n) {
      case 'par': return ex(e.a);
      case 'num': if (e.flt) return R(e.suf.includes('f') ? F32 : DBL, e.suf.includes('f') || DBL.bits === 32 ? String(Math.fround(e.v)) : String(e.v), { pure: true, fnum: e.v }); { const u = e.suf.includes('u'), l = e.suf.includes('l'); let t = l ? (u ? U32 : I32) : u ? UINT : INT; if (!inRange(e.v, t)) t = [u || !e.hex ? null : UINT, u ? null : I32, u || e.hex ? U32 : null, I64, U64].find(x => x && inRange(e.v, x)) || fail('ตัวเลขใหญ่เกินไป', L); return R(t, String(e.v), { num: e.v, pure: true }); }
      case 'chr': return R(CHAR, e.v < 0 ? `(${e.v})` : String(e.v), { num: e.v, pure: true });
      case 'str': return R({ ...arr(CHAR), len: e.v.length + 1, name: 'ข้อความ' }, lit(e.v), { lit: e.v, pure: true, con: true });
      case 'id': {
        if (e.scope) { const it = prog.enums.get(e.scope + '::' + e.v) || fail(`ไม่พบ ${e.v} ใน ${e.scope}`, L); return R(it.t, String(enumV(it)), { num: enumV(it), pure: true }); }
        const d = find(e.v); if (d) { const v = varE(d); if (d.num != null) return { ...v, num: d.num }; return v; }
        const it = prog.enums.get(e.v); if (it) { if (it.t.scoped) fail(`ต้องเขียน ${it.t.name}::${e.v}`, L); const v = enumV(it); return R(it.t, v < 0 ? `(${v})` : String(v), { num: v, pure: true }); }
        const f = prog.funcs.filter(f => f.name === e.v); if (f.length) { f[0].used = true; return R({ k: 'fn', ret: f[0].ret, ps: f[0].ps, name: 'ฟังก์ชัน' }, f[0].js, { fd: f[0], pure: true }); }
        if (e.v === 'true' || e.v === 'false') return R(BOOL, e.v === 'true' ? '1' : '0', { num: e.v === 'true' ? 1 : 0, pure: true });
        if (e.v === 'NULL' || e.v === 'nullptr') return R(NULLT, 'null', { pure: true });
        if (e.v === 'this' && fn?.cls) return R(ptr(fn.cls), '{a:[$this],i:0}');
        if (e.v === 'Wire' && inc.has('Wire')) return R(WIRE, 'R.wire', { pure: true });
        if (e.v === 'Serial') return R(SERIAL, 'R', { pure: true });
        if (Object.hasOwn(consts, e.v)) return R(INT, String(consts[e.v]), { num: consts[e.v], pure: true });
        if (Object.hasOwn(FCONST, e.v)) return R(DBL, `${FCONST[e.v]}`, { pure: true });
        if (Object.hasOwn(LIB, e.v)) fail(`${e.v} เป็นคำสั่ง ต้องมีวงเล็บ (...) ตามหลัง`, L);
        if (/^GPIO_NUM_|^[AD]\d+$|^LED_BUILTIN$|^DAC\d$/.test(e.v)) fail(`บอร์ด ${board.name} ไม่มีขา ${e.v}`, L);
        fail(`ไม่รู้จัก "${e.v}" ยังไม่ได้ประกาศหรือสะกดผิด${libHint(e.v) || suggest(e.v)}`, L);
      }
      case 'comma': { const a = ex(e.a), b = ex(e.b); return R(b.t, `(${a.c},${b.c})`); }
      case 'cast': case 'make': {
        if (e.n === 'make') {
          if (isObj(e.t)) return R(e.t, construct(e.t, e.args, L));
          if (e.t.k === 'str') { if (!e.args.length) return R(STR, '""'); return R(STR, printArg(e.args[0], e.args[1], L)); }
          if (!e.args.length) return R(e.t, zero(e.t)); if (e.args.length > 1) fail(`${e.t.name}(...) ใส่ได้ค่าเดียว`, L);
        }
        const a = ex(e.n === 'make' ? e.args[0] : e.a); if (e.t.k === 'int' && a.t.k === 'ptr') fail('แปลงตัวชี้เป็นตัวเลขยังไม่รองรับ', L);
        const c = conv(a, e.t, L, '', true), num = a.num != null && e.t.k === 'int' ? conv1(a.num, e.t) : null; return R(e.t, num != null ? (num < 0 ? `(${num})` : String(num)) : c, { pure: a.pure, num: num ?? undefined });
      }
      case 'sizeof': { let t = e.t; if (!t) { const n0 = nodes; t = ex(e.a).t; nodes = n0; } else if (t.k === 'arr') dims(t, null, L); if (t.lenC) return R(UINT, `(${t.lenC}*${sizeOf(t.of)})`); const v = sizeOf(t); return R(UINT, String(v), { num: v, pure: true }); }
      case 'cond': { const c = ex(e.c), a = ex(e.a), b = ex(e.b); let t; if (isNum(a.t) && isNum(b.t)) t = same(a.t, b.t) ? a.t : common(a.t, b.t); else if (a.t.k === 'str' || b.t.k === 'str') t = STR; else if (a.t.k === 'void') t = VOID; else t = decay(a).t; return R(t, `(${cond(c)}?${t.k === 'void' ? a.c : conv(a, t, L)}:${t.k === 'void' ? b.c : conv(b, t, L)})`, { pure: a.pure && b.pure && c.pure }); }
      case 'un': {
        const a = ex(e.a);
        if (e.op === '!') return bool(`!${cond(a)}`);
        if (e.op === '*') return deref(a, L);
        if (e.op === '&') { if (a.t.k === 'fn') return a; if (a.t.k === 'arr') return R(ptr(a.t.of), `{a:${a.c},i:0}`); return R(ptr(a.t), addr(a, L)); }
        if (!isNum(a.t)) fail(`ใช้ ${e.op} กับ ${a.t.name} ไม่ได้`, L);
        const t = prom(a.t); if (e.op === '+') return R(t, a.c, { num: a.num, pure: a.pure });
        if (e.op === '~') { if (t.k === 'flt') fail('~ ใช้กับทศนิยมไม่ได้', L); return R(t, wrap(t, `(~${a.c})`), { pure: a.pure }); }
        if (a.num != null && t.signed) return R(t, `(${-a.num})`, { num: -a.num, pure: true }); return R(t, t.k === 'flt' ? `(-${a.c})` : wrap(t, `(-${a.c})`), { pure: a.pure });
      }
      case 'bin': {
        const op = e.op;
        if (op === '&&' || op === '||') { const a = ex(e.a), b = ex(e.b); return bool(`${cond(a)}${op}${cond(b)}`); }
        const a = ex(e.a), b = ex(e.b);
        if (op === '<' && e.a.n === 'bin' && /^[<>]=?$/.test(e.a.op)) warn(L, 'เขียนแบบ a < b < c ไม่ได้ผลตามที่คิด ให้ใช้ a < b && b < c');
        if (a.t.k === 'str' || b.t.k === 'str') return strBin(op, a, b, L);
        const cmp = /^([<>]=?|[!=]=)$/.test(op), js = op === '==' ? '===' : op === '!=' ? '!==' : op;
        if (isNum(a.t) && isNum(b.t)) { if (!cmp) return arith(op, a, b, L); const t = common(a.t, b.t); return bool(t.k === 'flt' ? `${conv(a, t, L)}${js} ${conv(b, t, L)}` : `${wrapIf(a, t)}${js} ${wrapIf(b, t)}`); }
        const pa = decay(a), pb = decay(b);
        if (pa.t.k === 'ptr' && isInt(pb.t) && (op === '+' || op === '-')) { if (a.lit != null) fail('ต่อข้อความ "..." กับตัวเลขด้วย + ไม่ได้ ให้ใช้ String("...") + ค่า หรือแยก Serial.print', L); return R(pa.t, `$pa(${pa.c},${op === '-' ? '-' : ''}${pb.c})`); }
        if (op === '+' && isInt(pa.t) && pb.t.k === 'ptr') return R(pb.t, `$pa(${pb.c},${pa.c})`);
        if (op === '+' && isCharP(pa.t) && isCharP(pb.t)) return strBin('+', a, b, L);
        if (pa.t.k === 'ptr' && pb.t.k === 'ptr' && op === '-') return R(INT, `(${pa.c}.i-${pb.c}.i)`);
        if (cmp && (pa.t.k === 'ptr' || pb.t.k === 'ptr' || pa.t.k === 'fn')) { if (isCharP(pa.t) && isCharP(pb.t)) warn(L, 'เทียบ char* ด้วย == จะเทียบตำแหน่ง ไม่ใช่ข้อความ ให้ใช้ strcmp หรือ String'); const nul = x => x.t.k === 'null' || x.num === 0 ? 'null' : x.c; return bool(op === '==' || op === '!=' ? `${op === '!=' ? '!' : ''}$pe(${nul(pa)},${nul(pb)})` : `${pa.c}.i${op}${pb.c}.i`); }
        fail(`ใช้ ${op} กับ ${a.t.name} และ ${b.t.name} ไม่ได้`, L);
      }
      case 'inc': { const one = { t: INT, c: '1', num: 1, pure: true }, a = ex(e.a); if (!isNum(a.t) && a.t.k !== 'ptr') fail(`ใช้ ${e.op}${e.op} กับ ${a.t.name} ไม่ได้`, L); return update(a, e.op, one, L, !e.pre); }
      case 'assign': {
        if (!e.op && e.a.n === 'idx') { const s = ex(e.a.a); if (s.t.k === 'str') { const v = ex(e.b); return R(CHAR, store(s, `$sc(${s.c},${ex(e.a.i).c},${conv(v, CHAR, L)})`, L)); } }
        const a = ex(e.a);
        if (e.op) return update(a, e.op, ex(e.b), L);
        if (a.t.k === 'arr') fail('เอาค่าไปใส่ทั้งอาร์เรย์ด้วย = ไม่ได้ ต้องใส่ทีละช่อง หรือใช้ strcpy กับข้อความ', L);
        if (a.t.k === 'cls') { chk(a, L); return R(a.t, `$cp(${a.c},${initVal(a.t, e.b, L)})`, { lv: false }); }
        return R(a.t, store(a, initVal(a.t, e.b, L), L));
      }
      case 'idx': { const a = ex(e.a), i = ex(e.i); if (a.t.k === 'arr' && a.t.len && i.num != null && (i.num < 0 || i.num >= a.t.len)) fail(`อาร์เรย์มี ${a.t.len} ช่อง ลำดับที่ใช้ได้คือ 0 ถึง ${a.t.len - 1} แต่ใช้ [${i.num}]`, L); return index(a, i, L); }
      case 'mem': { const a = ex(e.a); if (a.t.k === 'cls') { const f = a.t.fields.find(f => f.name === e.m); if (!f) fail(a.t.methods.some(m => m.name === e.m) ? `${e.m} เป็นฟังก์ชัน ต้องมี ()` : `${a.t.name} ไม่มี ${e.m}`, L); return LV(f.t, a.c, '.' + e.m, { pure: a.pure, con: a.con || f.con }); } if (a.t.k === 'serial' || a.t.k === 'str') fail(`${a.t.name}.${e.m} ต้องมีวงเล็บ (...) ตามหลัง`, L); fail(`ใช้จุดกับ ${a.t.name} ไม่ได้`, L); }
      case 'call': return call(e, L);
      case 'list': fail('ใช้ { } ตรงนี้ไม่ได้', L);
    }
    fail('ยังไม่รองรับคำสั่งนี้', L);
  }
  const chk = (a, L) => { if (a.num != null && !a.lv) fail('ด้านซ้ายของ = ต้องเป็นตัวแปร', L); if (!a.lv) fail('ด้านซ้ายของ = ต้องเป็นตัวแปร', L); if (a.con) fail(`แก้ค่า ${a.d?.name || 'นี้'} ไม่ได้ เพราะประกาศเป็น const`, L); };
  const store = (a, v, L) => { chk(a, L); return `(${a.c}=${v})`; };
  function update(a, op, b, L, post) {
    chk(a, L); let pre = [], tgt = a;
    if (!a.pure) { const o = tmp(), k = tmp(); pre = [`${o}=${a.obj}`, `${k}=${a.key}`]; tgt = { ...a, c: `${o}[${k}]`, obj: o, key: k }; }
    let v; if (a.t.k === 'str') { if (op !== '+') fail(`ใช้ ${op}= กับ String ไม่ได้`, L); v = `${tgt.c}+${toStr(b) ?? fail('ต่อข้อความกับค่านี้ไม่ได้', L)}`; }
    else if (a.t.k === 'ptr') v = `$pa(${tgt.c},${op === '-' ? '-' : ''}${b.c})`;
    else v = conv(arith(op, { ...tgt, num: undefined }, b, L), a.t, L, '', true);
    if (post) { const o = tmp(); return R(a.t, seq([...pre, `${o}=${tgt.c}`, `${tgt.c}=${v}`], o)); }
    return R(a.t, seq(pre, `(${tgt.c}=${v})`));
  }
  function call(e, L) {
    const f = e.f, as = e.args;
    if (f.n === 'mem') {
      const o = ex(f.a), m = f.m;
      if (o.t.k === 'serial') {
        if (m === 'print' || m === 'println') { if (as.length > 2 || (m === 'print' && !as.length)) fail(`Serial.${m} ใส่ได้ครั้งละ 1 ค่า ถ้ามีหลายค่าให้เรียกหลายครั้ง`, L); return R(UINT, `R.tx(${as.length ? printArg(as[0], as[1], L) : '""'}${m === 'println' ? '+"\\r\\n"' : ''})`); }
        if (m === 'write') { const v = ex(as[0] || fail('Serial.write ต้องใส่ค่า', L)); return R(UINT, `R.tx(${isNum(v.t) ? `String.fromCharCode(${v.c}&255)` : toStr(v)})`); }
        if (m === 'printf') { if (board.id !== 'esp32') fail('Arduino Uno ไม่มี Serial.printf (มีเฉพาะ ESP32)', L); return R(INT, `R.tx($pf(${args('s', as.slice(0, 1), 'printf', L)},[${fmtArgs(as.slice(1), L)}],true))`); }
        return lib(SER[m] || fail(`Serial ไม่มีคำสั่ง ${m}${Object.keys(SER).concat('print', 'println').find(x => x.toLowerCase() === m.toLowerCase()) ? ' ตรวจตัวเล็กตัวใหญ่' : ''}`, L), 'R.ser_' + m, 'Serial.' + m, as, L);
      }
      if (o.t.k === 'str') {
        if (Object.hasOwn(STRM, m)) { const [r, a] = STRM[m].split(':'); return R(TY[r], `$str.${m}(${[o.c, ...args(a, as, m, L)].join(',')})`); }
        if (Object.hasOwn(STRMUT, m)) { const a = args(STRMUT[m], as, m, L); return R(m === 'concat' || m === 'reserve' ? BOOL : VOID, store(o, `$str.${m}(${[o.c, ...a].join(',')})`, L)); }
        if (m === 'toCharArray') { const b = decay(ex(as[0])), n = ex(as[1]); return R(VOID, `$cpy(${b.c},${o.c}.slice(0,${n.c}-1))`); }
        fail(`String ไม่มีคำสั่ง ${m}`, L);
      }
      if (o.t.k === 'lib') {
        if (o.t.print && (m === 'print' || m === 'write')) { if (as.length < 1 || as.length > 2) fail(`${m} ใส่ได้ครั้งละ 1 ค่า`, L); const v = m === 'write' ? ex(as[0]) : null; return R(UINT, `${o.c}.print(${v && isNum(v.t) ? `String.fromCharCode(${v.c}&255)` : printArg(as[0], as[1], L)})`); }
        if (o.t.print && m === 'println') fail('จอ LCD ไม่มี println ให้ใช้ print และ setCursor', L);
        if (!Object.hasOwn(o.t.m, m)) fail(`${o.t.name} ไม่มีคำสั่ง ${m}${Object.keys(o.t.m).filter(x => x.toLowerCase() === m.toLowerCase()).map(x => ` หมายถึง ${x} หรือเปล่า?`)}`, L);
        return lib(o.t.m[m], `${o.c}.${m}`, m, as, L);
      }
      if (o.t.k === 'cls') { const ms = o.t.methods.filter(x => x.name === m); if (!ms.length) fail(`${o.t.name} ไม่มีฟังก์ชัน ${m}`, L); const a = as.map(ex); return callFn(pick(ms, a, m, L), a, L, o.c); }
      fail(`ใช้จุดกับ ${o.t.name} ไม่ได้`, L);
    }
    if (f.n === 'id' && !f.scope && !find(f.v)) {
      const n = f.v, own = fn?.cls?.methods.filter(m => m.name === n) || [];
      if (own.length) { const a = as.map(ex); return callFn(pick(own, a, n, L), a, L, '$this'); }
      const fs = prog.funcs.filter(x => x.name === n); if (fs.length) { const a = as.map(ex); return callFn(pick(fs, a, n, L), a, L); }
      const num = k => { if (as.length !== k) fail(`${n}(...) ต้องใส่ ${k} ค่า แต่ใส่มา ${as.length}`, L); return as.map(a => { const v = ex(a); if (!isNum(v.t)) fail(`${n} ใช้กับตัวเลขเท่านั้น`, L); return v; }); };
      if (n === 'F' || n === 'PSTR') return ex(as[0]);
      if (n === 'min' || n === 'max') { const [a, b] = num(2), t = common(a.t, b.t); return R(t, `Math.${n}(${conv(a, t, L)},${conv(b, t, L)})`); }
      if (n === 'abs') { const [a] = num(1), t = prom(a.t); return R(t, `Math.abs(${a.c})`); }
      if (n === 'constrain') { const [a, b, c] = num(3), t = common(a.t, common(b.t, c.t)); return R(t, `$cn(${a.c},${b.c},${c.c})`); }
      if (n === 'sq') { const [a] = num(1), v = pin(a), r = arith('*', v, v, L); return R(r.t, seq([v.pre], r.c)); }
      if (n === 'bitRead') { const [a, b] = num(2); return R(INT, `(${a.c}>>>${b.c}&1)`); }
      if (n === 'bit') { const [a] = num(1); return R(U32, `(1<<${a.c}>>>0)`); }
      if (n === 'lowByte') { const [a] = num(1); return R(U8, `(${a.c}&255)`); } if (n === 'highByte') { const [a] = num(1); return R(U8, `(${a.c}>>8&255)`); }
      if (n === 'bitSet' || n === 'bitClear' || n === 'bitWrite') { const [a, b, c] = num(n === 'bitWrite' ? 3 : 2); const v = n === 'bitSet' ? '1' : n === 'bitClear' ? '0' : c.c; return R(VOID, store(a, wrap(eff(a.t), `$bw(${a.c},${b.c},${v})`), L)); }
      if (n === 'sprintf' || n === 'snprintf') { const k = n === 'sprintf' ? 1 : 2; if (as.length < k + 1) fail(`${n} ใส่ค่าไม่ครบ`, L); const b = decay(ex(as[0])); return R(INT, `$cpy(${b.c},$pf(${args('s', [as[k]], n, L)},[${fmtArgs(as.slice(k + 1), L)}],${board.id === 'esp32'})${k === 2 ? `.slice(0,${ex(as[1]).c}-1)` : ''})`); }
      if (Object.hasOwn(LIB, n)) {
        if (/^ledc|analogReadResolution|analogWriteResolution/.test(n) && board.id !== 'esp32') fail(`${n} มีเฉพาะบน ESP32`, L);
        const r = lib(LIB[n], PURE.has(n) || !/^(pin|digital|analog|delay|milli|micro|pulse|yield|tone|noT|random|attach|detach|inter|noI|shift|ledc)/.test(n) ? '$lib.' + n : 'R.' + n, n, as, L);
        if (n === 'delay' && as[0].n === 'num' && as[0].flt) warn(L, 'delay รับจำนวนเต็มเท่านั้น เศษทศนิยมจะถูกตัดทิ้ง'); return r;
      }
      fail(`ไม่รู้จักคำสั่ง ${n}(...)${suggest(n)}`, L);
    }
    const g = ex(f); if (g.t.k !== 'fn') fail(`${g.d?.name || f.v || 'ค่านี้'} เป็นตัวแปร ไม่ใช่ฟังก์ชัน จึงใส่วงเล็บเรียกไม่ได้`, L);
    setGen(fn); return R(g.t.ret, `(yield* $nn(${g.c})(${as.map((a, i) => conv(ex(a), g.t.ps[i]?.t || fail('ใส่ค่าเกิน', L), L))}))`);
  }

  const tick = c => `R.t+=${(Math.max(c, 4) * usCost).toFixed(2)};if(R.t>R.lim)yield;`;
  const loop = (head, body, tail = '') => { setGen(fn); const n0 = nodes, h = head(), b = body(); return [h, `{${tick(nodes - n0)}${b}}`, tail]; };
  function declS(l) {
    return l.map(v => {
      if (v.t.k === 'void') fail(`ตัวแปร ${v.name} เป็น void ไม่ได้`, v.line);
      dims(v.t, v.init, v.line, !!fn && !v.stat);
      let i;
      if (v.ref) { const e = ex(v.init || fail('ตัวแปรแบบ & ต้องมีค่าเริ่มต้น', v.line)); i = isObj(v.t) ? e.c : addr(e, v.line); }
      else { if (v.t.k === 'auto') { v.t = decay(ex(v.init || fail('auto ต้องมีค่าเริ่มต้น', v.line))).t; } i = isObj(v.t) && (v.ctor || !v.init) ? construct(v.t, v.ctor || [], v.line) : v.ctor ? initVal(v.t, v.ctor[0], v.line) : initVal(v.t, v.init, v.line); if (v.con && isInt(v.t) && (v.init || v.ctor)) { const s = v.init || v.ctor[0], n = s.n !== 'list' ? ex(s).num : null; v.num = n == null ? undefined : v.t.k === 'int' ? conv1(n, v.t) : n; } else v.num = undefined; }
      declare(v, v.name); if (v.boxed && !v.ref) i = `[${i}]`;
      if (v.stat && fn) { statics.push(v.js); return `if(${v.js}===undefined)${v.js}=${i};`; }
      return `${fn ? 'let ' : ''}${v.js}=${i};`;
    }).join('');
  }
  function st(s) {
    const at = `R.l=${s.line};`;
    switch (s.n) {
      case 'block': return '{' + scoped(() => s.l.map(st).join('\n')) + '}';
      case 'empty': return ';';
      case 'expr': { const e = ex(s.e); if (s.e.n === 'bin' && s.e.op === '==') warn(s.line, '== คือการเปรียบเทียบ ถ้าจะใส่ค่าให้ใช้ ='); if (s.e.n === 'id' && e.t.k === 'fn') warn(s.line, `เรียกฟังก์ชันต้องมีวงเล็บ เช่น ${s.e.v}();`); return at + e.c + ';'; }
      case 'decl': return at + declS(s.l);
      case 'if': { if (s.c.n === 'assign' && !s.c.op) warn(s.line, 'ใน if ใช้ = (ใส่ค่า) อยู่ ถ้าจะเปรียบเทียบให้ใช้ =='); return `${at}if(${cond(ex(s.c))}){${scoped(() => st(s.a))}}${s.b ? `else{${scoped(() => st(s.b))}}` : ''}`; }
      case 'while': { const [h, b] = loop(() => cond(ex(s.c)), () => scoped(() => st(s.a))); return `${at}while(${h})${b}`; }
      case 'do': { const [, b] = loop(() => '', () => scoped(() => st(s.a))); return `${at}do${b}while(${cond(ex(s.c))});`; }
      case 'for': return scoped(() => { const i = s.i ? st(s.i) : ''; const [h, b] = loop(() => [s.c ? cond(ex(s.c)) : '', s.s ? ex(s.s).c : ''], () => scoped(() => st(s.a))); return `{${i}for(;${h[0]};${h[1]})${b}}`; }); // ตัวแปรร่วมทั้งลูปตาม C++
      case 'foreach': return scoped(() => { const o = pin(ex(s.over)); if (o.t.k !== 'arr') fail('for (x : ...) ใช้ได้กับอาร์เรย์', s.line); const i = '$i' + uid++, v = { ...s.v, t: s.v.t.k === 'auto' ? o.t.of : s.v.t }; const el = LV(o.t.of, o.c, i, { pure: true }); declare(v, v.name); s.v.boxed && (v.boxed = true); const [, b] = loop(() => '', () => `let ${v.js}=${v.ref ? (isObj(v.t) ? el.c : `{a:${o.c},i:${i}}`) : v.boxed ? `[${conv(el, v.t, s.line)}]` : conv(el, v.t, s.line)};` + st(s.a)); if (v.boxed) s.v.boxed = true; return `${at}${o.pre ? o.pre + ';' : ''}for(let ${i}=0;${i}<${o.c}.length;${i}++)${b}`; });
      case 'switch': return scoped(() => { const e = ex(s.e); if (!isInt(e.t)) fail('switch ใช้ได้กับจำนวนเต็มหรือตัวอักษรเท่านั้น', s.line); return `${at}switch(${e.c}){${s.l.map(x => x.n === 'case' ? (x.v ? `case ${ex(x.v).num ?? fail('หลัง case ต้องเป็นค่าคงที่', x.v.line)}:` : 'default:') : st(x)).join('\n')}}`; });
      case 'return': if (!s.e) { if (fn.ret.k !== 'void' && !fn.ctor) fail(`${fn.name} ต้องคืนค่า ${fn.ret.name}`, s.line); return fn.ctor ? 'return $this;' : 'return;'; } if (fn.ret.k === 'void') { const e = ex(s.e); if (e.t.k !== 'void') fail(`${fn.name} เป็น void จึง return ค่าไม่ได้`, s.line); return `${at}${e.c};return;`; } return `${at}return ${s.e.n === 'list' ? initVal(fn.ret, s.e, s.line) : conv(ex(s.e), fn.ret, s.line, 'return')};`;
      case 'break': case 'continue': return s.n + ';';
    }
  }
  function fnCode(f, pre) {
    fn = f; tmps = []; nodes = 0; let b;
    scopes.push(new Map()); if (f.cls) for (const x of f.cls.fields) scopes[scopes.length - 1].set(x.name, { ...x, field: true });
    scopes.push(new Map()); const names = f.ps.map(p => { p.stat = false; return declare(p, p.name).js; });
    const boxes = () => f.ps.filter(p => p.boxed && !p.ref).map(p => `${p.js}=[${p.js}];`).join('');
    const ini = (f.inits || []).map(i => { const x = f.cls.fields.find(y => y.name === i.n) || fail(`${f.cls.name} ไม่มี ${i.n}`, i.line); return `$this.${i.n}=${x.t.k === 'cls' ? construct(x.t, i.args, i.line) : initVal(x.t, i.args[0], i.line)};`; }).join('');
    b = scoped(() => f.body.l.map(st).join('\n')); scopes.pop(); scopes.pop();
    if (f.cls) names.unshift('$this'); const g = f.gen, c = (Math.max(nodes, 2) * usCost).toFixed(2); fn = null;
    return `function${g ? '*' : ''} ${f.js}(${names}){${tmps.length ? `let ${tmps};` : ''}${boxes()}R.t+=${c};${ini}\n${b}${f.ctor ? '\nreturn $this;' : ''}}`;
  }

  for (const f of prog.funcs) if (Object.hasOwn(LIB, f.name) && f.body) warn(f.line, `ชื่อ ${f.name} ซ้ำกับคำสั่งของ Arduino อาจทำให้สับสน`);
  let code = '';
  while (changed) {
    if (++pass > 60) fail('โปรแกรมซับซ้อนเกินไปสำหรับตัวจำลอง', 1);
    changed = false; uid = 0; scopes = [new Map()]; statics = []; lits = []; warns.clear();
    const all = [...prog.funcs, ...prog.classes.flatMap(c => [...c.methods, ...c.ctors])];
    for (const f of all) f.js = `f_${f.cls ? f.cls.name + '_' : ''}${f.name}$${uid++}`;
    const main = { name: 'main', gen: true, ret: VOID, ps: [] };
    fn = null; tmps = []; nodes = 0;
    const news = prog.classes.map(c => { for (const x of c.fields) dims(x.t, x.init, x.line); fn = null; const r = `{${c.fields.map(x => `${x.name}:${isObj(x.t) && !x.init ? construct(x.t, x.ctor || [], x.line) : initVal(x.t, x.init, x.line)}`)}}`; return `function ${/yield\*/.test(r) ? fail('ค่าเริ่มต้นของ struct เรียกฟังก์ชันที่มีลูปไม่ได้', c.line) : ''}$new_${c.name}(){return ${r}}`; });
    const gi = declS(prog.globals.filter(g => !g.ext)), gt = [...tmps];
    const bodies = all.filter(f => f.body).map(f => fnCode(f));
    const miss = all.find(f => !f.body && f.used); if (miss) fail(`ประกาศ ${miss.name}(...) ไว้แต่ไม่มีเนื้อฟังก์ชัน`, miss.line);
    const S = prog.funcs.find(f => f.name === 'setup'), P = prog.funcs.find(f => f.name === 'loop'), evt = prog.funcs.find(f => f.name === 'serialEvent' && f.body), run = f => `${f.gen ? 'yield* ' : ''}${f.js}();`;
    const vars = [...prog.globals.filter(g => !g.ext).map(g => g.js), ...gt, ...statics];
    code = `"use strict";const $S=${JSON.stringify(lits)}.map(s=>$ci(s,s.length+1));${vars.length ? `let ${vars};` : ''}\n${news.join('\n')}\n${bodies.join('\n')}\nreturn function*(){${gi}\n${run(S)}\nfor(;;){${run(P)}${evt ? `if(R.rx)${run(evt)}` : ''}R.t+=${board.id === 'esp32' ? 0.3 : 1};if(R.t>R.lim)yield;}}`;
  }
  return { code, warnings: [...warns.values()].sort((a, b) => a.line - b.line) };
}
