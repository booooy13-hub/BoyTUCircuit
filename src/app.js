import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, Decoration, WidgetType } from '@codemirror/view';
import { EditorState, StateEffect, StateField, Annotation, Prec } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, indentUnit } from '@codemirror/language';
import { tags as T } from '@lezer/highlight';
import { BOARDS } from './boards.js'; import { Circuit } from './circuit.js'; import { Machine } from './runtime.js'; import { LESSONS, LEVELS, EMPTY, canBB, makeLesson } from './lessons.js'; import { rotv, partPins, plugs, snap as snapIn, strip } from './bb.js'; import { Typing } from './typing.js'; import { DB } from './db.js'; import { startAccount } from './account.js';
import { drawBoard, drawPart, PARTS, WIRE_COLORS, el } from './draw.js';

const $ = id => document.getElementById(id), svg = $('svg');
const KEY = 'circuitlab:v1:'; const store = { get: k => { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { } } };
let bid = store.get('board') === 'esp32' ? 'esp32' : 'uno', board, parts = [], wires = [], sel = null, undo = [], view = { x: 0, y: 0, k: 1 }, lesson = null, bbMode = false, typing = null, skipped = null, teacher = false, m = null, raf = 0, origin, loading = false;

/* ---------- ตัวแก้โค้ด ---------- */
const setBad = StateEffect.define(), badF = StateField.define({ create: () => Decoration.none, update(v, tr) { if (tr.docChanged) v = Decoration.none; for (const e of tr.effects) if (e.is(setBad)) v = e.value ? Decoration.set([Decoration.line({ class: 'bad' }).range(tr.state.doc.line(Math.min(Math.max(1, e.value), tr.state.doc.lines)).from)]) : Decoration.none; return v; }, provide: f => EditorView.decorations.from(f) });
// พิมพ์ตามอักษรจาง
const setT = StateEffect.define(), okT = Annotation.define(); class Ret extends WidgetType { toDOM() { const s = document.createElement('span'); s.className = 'ret'; s.textContent = '↵'; return s; } }
const tDeco = t => { if (!t) return Decoration.none; const n = t.code.length, r = [], nx = t.code[t.pos], c = t.miss ? 'nx miss' : 'nx'; if (nx === '\n') r.push(Decoration.widget({ widget: new Ret(), side: 1 }).range(t.pos)); else if (t.pos < n) r.push(Decoration.mark({ class: c }).range(t.pos, t.pos + 1)); if (t.pos < n) r.push(Decoration.mark({ class: 'faint' }).range(t.pos, n)); return Decoration.set(r, true); };
const tF = StateField.define({ create: () => Decoration.none, update: (v, tr) => { for (const e of tr.effects) if (e.is(setT)) return tDeco(e.value); return v; }, provide: f => EditorView.decorations.from(f) });
const tShow = () => { ed.dispatch({ effects: [setT.of(typing), ...(typing ? [EditorView.scrollIntoView(typing.pos, { y: 'nearest', yMargin: 50, x: 'nearest', xMargin: 60 })] : [])], selection: typing ? { anchor: typing.pos } : undefined, annotations: okT.of(true) }); gate(); };
const feed = s => { for (const c of s) { typing.feed(c); if (typing.miss) break; } if (typing.done) { typing = null; DB.record(bid, lesson, { typed: true }); tShow(); showLesson(); $('run').focus(); } else tShow(); save(); };
const tKeys = [EditorState.transactionFilter.of(tr => typing && !tr.annotation(okT) && (tr.docChanged || tr.selection) ? [] : tr), EditorView.domEventHandlers({ beforeinput(e) { if (!typing) return false; e.preventDefault(); if (e.inputType === 'insertText' && e.data) feed(e.data); else if (/insert(Line|Para)/.test(e.inputType)) feed('\n'); else if (/^delete/.test(e.inputType)) { typing.back(); tShow(); save(); } return true; }, paste(e) { if (!typing) return false; e.preventDefault(); return true; }, drop(e) { if (!typing) return false; e.preventDefault(); return true; } }), EditorView.inputHandler.of((v, a, b, t) => { if (!typing) return false; feed(t); return true; }), Prec.highest(keymap.of([{ key: 'Enter', run: () => typing ? (feed('\n'), true) : false }, { key: 'Backspace', run: () => typing ? (typing.back(), tShow(), save(), true) : false }, { key: 'Tab', run: () => !!typing }]))];
const hl = HighlightStyle.define([{ tag: [T.keyword, T.typeName, T.standard(T.name), T.modifier], color: '#a3195b' }, { tag: [T.string, T.character], color: '#0b6b3c' }, { tag: [T.number, T.bool], color: '#a63d00' }, { tag: T.comment, color: '#75686f' }, { tag: [T.processingInstruction, T.meta], color: '#6b4aa8' }, { tag: T.function(T.variableName), color: '#1f4fbf' }]);
const mkState = doc => EditorState.create({ doc, extensions: [tF, tKeys, lineNumbers(), highlightActiveLineGutter(), history(), drawSelection(), indentOnInput(), indentUnit.of('  '), bracketMatching(), highlightActiveLine(), cpp(), syntaxHighlighting(hl), badF, EditorView.contentAttributes.of({ 'aria-label': 'โค้ด Arduino', spellcheck: 'false' }), keymap.of([{ key: 'Mod-Enter', run: () => (run(), true) }, indentWithTab, ...defaultKeymap, ...historyKeymap]), EditorView.updateListener.of(u => { if (u.docChanged && !loading) save(); })] });
const ed = new EditorView({ parent: $('ed'), state: mkState('') });

/* ---------- พิกัดและการวาด ---------- */
const G = el('g'), gB = el('g'), gP = el('g'), gW = el('g'), gT = el('g'); G.append(gB, gP, gW, gT);
const dots = el('pattern', { id: 'dots', width: 16, height: 16, patternUnits: 'userSpaceOnUse' }); dots.append(el('circle', { cx: 8, cy: 8, r: 1, fill: '#e2d3da' }));
const defs = el('defs'); defs.append(dots); const back = el('rect', { x: -4000, y: -4000, width: 9000, height: 9000, fill: 'url(#dots)' }); G.prepend(back); svg.append(defs, G);
let full = new Set(); const mkCkt = () => new Circuit(board, parts, [...wires, ...plugs(parts)]);
let pinIx = new Map(), drawn = new Map();
const indexPins = () => { pinIx = new Map(); for (const q of board.pins) pinIx.set('board:' + q.id, { key: 'board:' + q.id, x: origin.x + q.x, y: origin.y + q.y, dx: q.side === 'l' ? -1 : q.side === 'r' ? 1 : 0, dy: q.side === 't' ? -1 : q.side === 'b' ? 1 : 0, bp: q }); for (const p of parts) for (const q of partPins(p)) pinIx.set(q.key, q); full = new Set(); for (const g of plugs(parts)) { pinIx.delete(g.a); full.add(g.b); const h = pinIx.get(g.b); if (h) h.plug = g.a; } for (const w of wires) for (const k of [w.a, w.b]) if (/breadboard\d+:/.test(k)) full.add(k); };
const curve = (a, b) => { const d = Math.hypot(a.x - b.x, a.y - b.y), k = Math.min(80, Math.max(10, d * 0.38)); return `M${a.x} ${a.y}C${a.x + a.dx * k} ${a.y + a.dy * k} ${b.x + b.dx * k} ${b.y + b.dy * k} ${b.x} ${b.y}`; };
let earth = new Set(); const findEarth = () => { const all = [...wires, ...plugs(parts)]; earth = new Set(board.pins.filter(p => p.id.startsWith('GND')).map(p => 'board:' + p.id)); for (let n = -1; n !== earth.size;) { n = earth.size; for (const w of all) { const a = strip(w.a), b = strip(w.b); if (earth.has(a) || earth.has(b)) earth.add(a).add(b); } } };
const wcolor = w => { if (w.color) return w.color; const e = [w.a, w.b].join() + (/:[tb]p\d/.test(w.a + ' ' + w.b) ? 'board:5V' : ''); return earth.has(strip(w.a)) ? WIRE_COLORS[0] : /board:(5V|3V3|VIN|IOREF)/.test(e) ? WIRE_COLORS[1] : WIRE_COLORS[2 + w.n % (WIRE_COLORS.length - 2)]; };
function drawWires() { indexPins(); findEarth(); const ends = new Map(parts.flatMap(p => p.type === 'breadboard' ? [] : partPins(p).map(q => [q.key, q]))); gW.replaceChildren(...wires.map((w, i) => { w.n ??= i; const a = pinIx.get(w.a) || ends.get(w.a), b = pinIx.get(w.b) || ends.get(w.b), d = curve(a, b), g = el('g', { class: 'wire' + (sel === w ? ' sel' : '') }); g.append(el('path', { class: 'ed', d }), el('path', { class: 'ln', d, stroke: wcolor(w) }), el('circle', { cx: a.x, cy: a.y, r: 3.4, fill: wcolor(w), stroke: '#fff' }), el('circle', { cx: b.x, cy: b.y, r: 3.4, fill: wcolor(w), stroke: '#fff' }), el('path', { class: 'hit', d })); g.__w = w; return g; })); }
function draw() {
  gP.replaceChildren(); drawn = new Map();
  parts.sort((a, b) => (b.type === 'breadboard') - (a.type === 'breadboard')); for (const p of parts) { const d = drawPart(p); d.g.__p = p; d.g.classList.toggle('sel', sel === p); gP.append(d.g); drawn.set(p.id, d); place(p); }
  drawWires(); inspect(); muteBtn();
}
const place = p => { drawn.get(p.id).turn?.(p.rot || 0); drawn.get(p.id).g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(p.rot || 0) * 90})`); };
// พื้นที่ทำงานเริ่มต้น เผื่อที่ว่างไว้วางอุปกรณ์นอกบอร์ด
const AREA = { uno: [22, 30, 450, 445], esp32: [130, 36, 500, 340] }, SLOT = { uno: Array.from({ length: 8 }, (_, i) => [170 + i % 4 * 96, 70 + (i >> 2) * 86]), esp32: Array.from({ length: 8 }, (_, i) => [450 + (i % 2) * 120, 80 + (i >> 1) * 84]) };
const applyView = () => G.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`);
const half = p => { const h = PARTS[p.type].half || [50, 44]; return p.rot % 2 ? [h[1], h[0]] : h; };
function fit() {
  const r = svg.getBoundingClientRect(); if (!r.width) return; const [ax, ay, aw, ah] = AREA[bid]; let x0 = ax, y0 = ay, x1 = ax + aw, y1 = ay + ah; for (const p of parts) { const [hx, hy] = half(p); x0 = Math.min(x0, p.x - hx); y0 = Math.min(y0, p.y - hy); x1 = Math.max(x1, p.x + hx); y1 = Math.max(y1, p.y + hy); }
  const wide = r.width > 560, L = wide ? 172 : 16, Tt = wide ? 56 : 90, Bm = 84, k = Math.min(1.7, (r.width - L - 24) / (x1 - x0), (r.height - Tt - Bm) / (y1 - y0)); view = { k, x: L + (r.width - L - 24 - (x1 - x0) * k) / 2 - x0 * k, y: Tt + (r.height - Tt - Bm - (y1 - y0) * k) / 2 - y0 * k }; applyView();
}
const world = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k }; };
const nearPin = (q, d = 9) => { let best = null; d = Math.max(d, 9 / view.k); for (const p of pinIx.values()) { const n = Math.hypot(p.x - q.x, p.y - q.y); if (n < d) { d = n; best = p; } } return best; };
const zoom = (f, cx, cy) => { const r = svg.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2; const k = Math.min(4, Math.max(0.3, view.k * f)); view.x = cx - (cx - view.x) * k / view.k; view.y = cy - (cy - view.y) * k / view.k; view.k = k; applyView(); };

/* ---------- บันทึก ---------- */
const clean = p => { const { down, ...r } = p; return r; }, snap = () => JSON.stringify({ parts: parts.map(clean), wires });
const pack = () => ({ code: ed.state.doc.toString(), parts: parts.map(clean), wires, lesson, bb: bbMode, typed: typing ? typing.pos : skipped ?? undefined }); // skipped = พิมพ์ถึงไหนก่อนที่ครูข้าม จำไว้เพื่อล็อกคืน
const slot = b => DB.prefix() + b; // งานของแต่ละบัญชีแยกกัน
const save = () => store.set(slot(bid), pack());
const mark = () => { undo.push(snap()); if (undo.length > 60) undo.shift(); };
const changed = () => { save(); if (m) m.setCircuit(mkCkt()); };
const newId = t => { let i = 1; while (parts.some(p => p.id === t + i)) i++; return t + i; };
function valid(d) { // ไฟล์มาจากภายนอก จึงรับเฉพาะรูปแบบที่รู้จัก
  const num = (v, a, b, z) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : z, B = BOARDS[bid], ids = new Set();
  const ps = (Array.isArray(d?.parts) ? d.parts : []).slice(0, 200).filter(p => p && Object.hasOwn(PARTS, p.type) && /^\w{1,20}$/.test(p.id) && p.id !== 'board' && !ids.has(p.id) && ids.add(p.id)).map(p => ({ id: p.id, type: p.type, x: num(p.x, -3000, 4000, 100), y: num(p.y, -3000, 4000, 100), rot: num(p.rot, 0, 3, 0) | 0, ...(p.type === 'led' ? { color: Object.hasOwn(PARTS.led.colors, p.color) ? p.color : 'red' } : {}), ...(p.type === 'resistor' || p.type === 'pot' ? { ohm: num(p.ohm, 1, 1e7, 220) } : {}), ...Object.fromEntries((PARTS[p.type].ctl || []).map(c => [c.k, num(p[c.k], c.min / c.div, c.max / c.div, PARTS[p.type].def[c.k])])), ...(p.type === 'pot' ? { pos: num(p.pos, 0, 1, 0.5) } : {}) }));
  const ok = new Set([...B.pins.map(p => 'board:' + p.id), ...ps.flatMap(p => PARTS[p.type].pins.map(q => p.id + ':' + q.id))]);
  const ws = (Array.isArray(d?.wires) ? d.wires : []).slice(0, 500).filter(w => w && ok.has(w.a) && ok.has(w.b) && w.a !== w.b).map((w, i) => ({ a: w.a, b: w.b, n: num(w.n, 0, 1e6, i) | 0, ...(WIRE_COLORS.includes(w.color) ? { color: w.color } : {}) }));
  const L = LESSONS.find(l => l.id === d?.lesson), typed = L && Number.isInteger(d.typed) && d.typed >= 0 ? d.typed : null;
  return { lesson: L ? L.id : null, bb: !!d?.bb, typed, code: typed != null && !teacher ? L.make(bid).code : String(d?.code ?? '').slice(0, 200000), parts: ps, wires: ws };
}
function load(d, keepUndo) { stop(); const v = valid(d); parts = v.parts; wires = v.wires; lesson = v.lesson; bbMode = v.bb; sel = null; typing = skipped = null; if (!keepUndo) undo = []; loading = true; ed.setState(mkState(v.code)); loading = false; if (v.typed != null) { const t = new Typing(LESSONS.find(l => l.id === lesson).make(bid).code, v.typed); if (!t.done) teacher ? skipped = t.pos : typing = t; } tShow(); msgs([]); $('out').textContent = ''; buf = ''; $('clock').textContent = ''; showLesson(); draw(); fit(); save(); }
function setBoard(b, d) { stop(); bid = b; board = BOARDS[b]; store.set('board', b); origin = b === 'uno' ? { x: 40, y: 240 } : { x: 180, y: 40 }; gB.replaceChildren(drawBoard(board, origin)); document.querySelectorAll('[data-board]').forEach(x => x.setAttribute('aria-pressed', x.dataset.board === b)); load(d || store.get(slot(b)) || { ...LESSONS[0].make(b), lesson: LESSONS[0].id, typed: 0 }); }

/* ---------- แถบคุณสมบัติ ---------- */
const h = (t, a = {}, ...c) => { const e = document.createElement(t); for (const k in a) k.startsWith('on') ? e.addEventListener(k.slice(2), a[k]) : k in e && k !== 'list' ? e[k] = a[k] : e.setAttribute(k, a[k]); e.append(...c); return e; };
const opts = (v, list, f) => { const s = h('select', { onchange: e => { mark(); f(e.target.value); draw(); changed(); } }, ...list.map(([k, n]) => h('option', { value: k }, n))); s.value = v; return s; };
const ohmN = o => o >= 1000 ? o / 1000 + ' kΩ' : o + ' Ω';
function inspect() {
  const I = $('insp'); if (!sel) { I.replaceChildren(wireFrom ? h('span', {}, 'คลิกขาปลายทางเพื่อต่อสาย หรือกด Esc เพื่อยกเลิก') : h('span', {}, 'ต่อสาย: คลิกขาหนึ่งแล้วคลิกอีกขา · คลิกอุปกรณ์หรือสายเพื่อแก้ไขหรือลบ')); return; }
  const isW = !sel.type, end = h('div', { className: 'end' }); if (!isW && sel.type !== 'breadboard') end.append(h('button', { onclick: () => rotate() }, 'หันทิศ')); end.append(h('button', { onclick: () => remove() }, 'ลบ')); const c = [];
  if (isW) c.push(h('b', {}, 'สายไฟ'), h('div', { className: 'sw', role: 'group', 'aria-label': 'สีสาย' }, ...WIRE_COLORS.map((x, i) => { const b = h('button', { 'aria-label': ['ดำ', 'แดง', 'ส้ม', 'เขียว', 'น้ำเงิน', 'ม่วง', 'น้ำตาล'][i], 'aria-pressed': wcolor(sel) === x, onclick: () => { mark(); sel.color = x; draw(); save(); } }); b.style.background = x; return b; })));
  else {
    c.push(h('b', {}, PARTS[sel.type].name)); const s = sel;
    if (s.type === 'led') c.push(h('label', {}, 'สี', opts(s.color, Object.entries(PARTS.led.colors).map(([k, v]) => [k, v.th]), v => s.color = v)), h('span', {}, 'ขายาว + คือด้านรับไฟ'));
    if (s.type === 'resistor') { const l = [100, 220, 330, 470, 1000, 2000, 2200, 4700, 10000, 100000]; if (!l.includes(s.ohm)) l.push(s.ohm); c.push(h('label', {}, 'ค่า', opts(s.ohm, l.map(o => [o, ohmN(o)]), v => s.ohm = +v))); }
    if (s.type === 'button') c.push(h('span', {}, 'ตอนรัน กดที่ปุ่มสีชมพู หรือกด Spacebar ค้างไว้'));
    if (s.type === 'breadboard') c.push(h('span', {}, 'ชี้ที่รูเพื่อดูว่าต่อถึงรูไหนบ้าง · ช่องกลางคั่นบนกับล่างออกจากกัน'));
    for (const q of PARTS[s.type].ctl || []) { const o = h('output', {}, Math.round(s[q.k] * q.div) + q.u); c.push(h('label', {}, q.th, h('input', { type: 'range', min: q.min, max: q.max, value: s[q.k] * q.div, oninput: e => { const f = () => { s[q.k] = e.target.value / q.div; }; m ? m.change(f) : f(); drawn.get(s.id).update(s); o.textContent = e.target.value + q.u; save(); } }), o)); }
    if (s.type === 'rgb') c.push(h('span', {}, 'ต้องมีตัวต้านทานคั่นทุกสี')); if (s.type === 'buzzer') c.push(h('span', {}, 'แบบ passive ใช้คำสั่ง tone ให้มีเสียง')); if (s.type === 'servo') c.push(h('span', {}, 'น้ำตาล GND · แดง 5 V · ส้ม สัญญาณ')); if (s.type === 'lcd') c.push(h('span', {}, bid === 'uno' ? 'SDA ต่อ A4 · SCL ต่อ A5' : 'SDA ต่อ 21 · SCL ต่อ 22'));
    if (s.type === 'pot') { const o = h('output', {}, Math.round(s.pos * 100) + '%'); c.push(h('label', {}, 'ปรับค่า', h('input', { type: 'range', min: 0, max: 100, value: s.pos * 100, oninput: e => { turn(s, e.target.value / 100); } }), o)); }
  }
  I.replaceChildren(...c, end);
}
const turn = (p, v) => { const f = () => { p.pos = Math.min(1, Math.max(0, v)); }; m ? m.change(f) : f(); drawn.get(p.id).update(p); const r = $('insp').querySelector('input[type=range]'); if (sel === p && r) { r.value = p.pos * 100; $('insp').querySelector('output').textContent = Math.round(p.pos * 100) + '%'; } save(); };
const press = (p, v) => { if (!!p.down === v) return; const f = () => { p.down = v; }; m ? m.change(f) : f(); drawn.get(p.id)?.update(p); };
const pick = s => { sel = s; gP.childNodes.forEach(g => g.classList.toggle('sel', g.__p === s)); gW.childNodes.forEach(g => g.classList.toggle('sel', g.__w === s)); inspect(); };
function remove() { if (!sel) return; mark(); if (sel.type) { const k = sel.id + ':'; parts = parts.filter(p => p !== sel); wires = wires.filter(w => !w.a.startsWith(k) && !w.b.startsWith(k)); } else wires = wires.filter(w => w !== sel); sel = null; draw(); changed(); }
function rotate() { if (!sel?.type || sel.type === 'breadboard') return; mark(); sel.rot = ((sel.rot || 0) + 1) % 4; snapIn(sel, parts); place(sel); drawWires(); changed(); }
function add(type) { mark(); const [hw, hh] = half({ type, rot: 0 }).map(v => v - 8), free = ([x, y]) => !parts.some(p => Math.abs(p.x - x) < half(p)[0] + hw && Math.abs(p.y - y) < half(p)[1] + hh - 22), [x, y] = type === 'breadboard' ? (parts.length ? (bid === 'uno' ? [262, 640] : [640, 560]) : bid === 'uno' ? [262, 86] : [650, 172]) : SLOT[bid].find(free) || Array.from({ length: 60 }, (_, i) => [150 + (i % 6) * 96, 540 + (i / 6 | 0) * 90]).find(free) || [200, 100]; const p = { id: newId(type), type, x, y, rot: 0, ...PARTS[type].def }; parts.push(p); sel = p; draw(); changed(); const r = svg.getBoundingClientRect(), a = p.x * view.k + view.x, b = p.y * view.k + view.y; if (a < 180 || b < 40 || a > r.width - 50 || b > r.height - 110) fit(); }
function doUndo() { const s = undo.pop(); if (!s) return; const d = JSON.parse(s); parts = d.parts; wires = d.wires; sel = null; draw(); changed(); }

/* ---------- เมาส์และคีย์บอร์ด ---------- */
let wireFrom = null, act = null; const ghost = el('path', { fill: 'none', stroke: '#c2256a', 'stroke-width': 3.4, 'stroke-dasharray': '7 5', 'pointer-events': 'none' }), near = el('circle', { class: 'near', r: 8 });
const riders = b => [...new Set(plugs(parts).filter(g => g.b.startsWith(b.id + ':')).map(g => parts.find(p => g.a.startsWith(p.id + ':'))))];
const isFull = (p, say) => { const y = full.has(p.key); if (y && say) { sel = null; $('insp').replaceChildren(h('span', {}, 'รูนี้มีขาหรือสายเสียบอยู่แล้ว ใช้รูอื่นที่ต่อถึงกัน (รูที่สว่างขึ้น)')); } return y; };
const glowS = el('path', { class: 'strip' }); let lastS = ''; const lightStrip = p => { const s = p && /^breadboard\d+:/.test(p.key) ? strip(p.key) : ''; if (s === lastS) return; lastS = s; if (!s) return glowS.remove(); glowS.setAttribute('d', [...pinIx.values()].filter(q => q.key.startsWith('breadboard') && strip(q.key) === s).map(q => `M${q.x - 6} ${q.y - 6}h12v12h-12z`).join('')); G.insertBefore(glowS, gW); };
const cancelWire = () => { wireFrom = null; ghost.remove(); near.remove(); };
const connect = q => { const a = wireFrom.key, b = q.key; cancelWire(); if (a !== b && !wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) { mark(); const w = { a, b, n: wires.reduce((s, x) => Math.max(s, x.n + 1), 0) }; wires.push(w); drawWires(); changed(); } inspect(); };
svg.addEventListener('pointerdown', e => {
  if (e.button > 1) return; svg.focus({ preventScroll: true }); const q = world(e), pn = nearPin(q), P = e.target.closest('.part')?.__p, W = e.target.closest('.wire')?.__w; act = null; svg.setPointerCapture(e.pointerId);
  if (pn && isFull(pn, true)) { cancelWire(); return; }
  if (wireFrom) { if (pn && pn !== wireFrom) connect(pn); else { cancelWire(); inspect(); } return; }
  if (pn) { tip(pn, e); wireFrom = pn; pick(null); act = { t: 'wire', sx: e.clientX, sy: e.clientY }; near.setAttribute('cx', pn.x); near.setAttribute('cy', pn.y); gT.append(ghost, near); ghost.setAttribute('d', ''); inspect(); return; }
  if (P && m && e.target.closest('.cap')) { pick(P); press(P, true); act = { t: 'press', p: P }; return; }
  if (P && e.target.closest('.knob')) { pick(P); act = { t: 'knob', p: P }; return; }
  if (P) { pick(P); act = { t: 'move', p: P, dx: P.x - q.x, dy: P.y - q.y, ride: P.type === 'breadboard' ? riders(P) : [], s: snap(), sx: e.clientX, sy: e.clientY }; return; }
  if (W) { pick(W); return; }
  pick(null); act = { t: 'pan', x: e.clientX - view.x, y: e.clientY - view.y };
});
svg.addEventListener('pointermove', e => {
  const q = world(e);
  if (act?.t === 'move') { if (!act.on && Math.hypot(e.clientX - act.sx, e.clientY - act.sy) < 4) return; if (!act.on) { act.on = true; undo.push(act.s); } const ox = act.p.x, oy = act.p.y; act.p.x = Math.round((q.x + act.dx) / 4) * 4; act.p.y = Math.round((q.y + act.dy) / 4) * 4; for (const r of act.ride) { r.x += act.p.x - ox; r.y += act.p.y - oy; place(r); } snapIn(act.p, parts); place(act.p); drawWires(); return; }
  if (act?.t === 'pan') { view.x = e.clientX - act.x; view.y = e.clientY - act.y; applyView(); return; }
  if (act?.t === 'knob') { const [x, y] = rotv(q.x - act.p.x, q.y - act.p.y, (4 - (act.p.rot || 0)) % 4); let a = Math.atan2(x, -y) * 180 / Math.PI; const v = (a + 135) / 270; if (Math.abs(v - act.p.pos) < 0.6) turn(act.p, v); return; }
  if (act?.t === 'press') return;
  const pn = nearPin(q); tip(pn, e);
  if (wireFrom) { const t = pn && pn !== wireFrom ? pn : null; near.setAttribute('cx', (t || wireFrom).x); near.setAttribute('cy', (t || wireFrom).y); ghost.setAttribute('d', curve(wireFrom, t || { ...q, dx: 0, dy: 0 })); }
});
const up = e => { if (act?.t === 'press') press(act.p, false); if (act?.t === 'move' && act.on) changed(); if (act?.t === 'wire' && wireFrom && Math.hypot(e.clientX - act.sx, e.clientY - act.sy) > 8) { const pn = nearPin(world(e), 14); if (pn && isFull(pn, true)) cancelWire(); else if (pn && pn !== wireFrom) connect(pn); else { cancelWire(); inspect(); } } act = null; };
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', e => { up(e); cancelWire(); inspect(); }); svg.addEventListener('pointerleave', () => { $('tip').hidden = true; lightStrip(null); });
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.0012), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
const partName = k => { const p = parts.find(x => k.startsWith(x.id + ':')); return PARTS[p.type].name + ' ' + PARTS[p.type].pins.find(q => k.endsWith(':' + q.id)).name; };
function tip(p, e) {
  lightStrip(p); const t = $('tip'); svg.style.cursor = p ? 'crosshair' : ''; if (!p) { t.hidden = true; return; } let s = p.name ? p.name + (p.plug ? ` · เสียบ${partName(p.plug)}` : '') : (p.bp.id.startsWith('GND') ? 'GND กราวด์' : board.supply[p.bp.id] ? `${p.bp.label} จ่ายไฟ ${board.supply[p.bp.id]} V` : p.bp.gpio == null ? p.bp.label + ' (ไม่ใช้ในตัวจำลอง)' : `ขา ${p.bp.label}${board.adc(p.bp.gpio) ? ' · อ่านแอนะล็อกได้' : ''}${board.id === 'uno' && board.pwm(p.bp.gpio) ? ' · PWM' : ''}${!board.outOk(p.bp.gpio) ? ' · รับเข้าอย่างเดียว' : ''}`);
  if (m) { const n = m.ckt.node(p.key), r = m.now(); if (r.driven.has(n)) s += ` · ${Math.abs(r.v[n]).toFixed(2)} V`; else if (p.bp?.gpio != null || !p.bp) s += ' · ลอย'; }
  t.textContent = s; t.hidden = false; const r = $('bench').getBoundingClientRect(); t.style.left = Math.max(4, Math.min(e.clientX - r.left + 14, r.width - t.offsetWidth - 4)) + 'px'; t.style.top = Math.max(4, e.clientY - r.top - 38) + 'px';
}
svg.addEventListener('keydown', e => { if (e.key === 'Delete' || e.key === 'Backspace') { remove(); e.preventDefault(); } if (e.key === 'Escape') { cancelWire(); pick(null); } if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) rotate(); if (e.key === ' ' && m) { const b = sel?.type === 'button' ? sel : parts.filter(p => p.type === 'button').length === 1 ? parts.find(p => p.type === 'button') : null; if (b) { press(b, true); e.preventDefault(); } } if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { doUndo(); e.preventDefault(); } });
const releaseAll = () => parts.forEach(p => p.down && press(p, false)); svg.addEventListener('keyup', e => { if (e.key === ' ') releaseAll(); }); svg.addEventListener('blur', releaseAll);
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.defaultPrevented) { e.preventDefault(); run(); } });

/* ---------- รัน ---------- */
let buf = '', dirty = false, last = 0, slow = 0; const list = [];
function msgs(l) { list.splice(0, list.length, ...l); showMsgs(); }
function showMsgs() { $('msgs').replaceChildren(...list.map(x => h('button', { className: x.err ? 'err' : '', onclick: () => { if (!x.line) return; const p = ed.state.doc.line(Math.min(x.line, ed.state.doc.lines)); ed.dispatch({ selection: { anchor: p.to }, scrollIntoView: true }); ed.focus(); } }, (x.line ? `บรรทัด ${x.line}: ` : '') + x.msg))); }
function fault(e) { stop(); if (e.line == null) { console.error(e); msgs([...list, { err: true, msg: 'ตัวจำลองขัดข้อง: ' + e.message }]); return; } msgs([{ err: true, line: e.line, msg: e.message }, ...list]); ed.dispatch({ effects: setBad.of(e.line) }); const p = ed.state.doc.line(Math.min(Math.max(1, e.line), ed.state.doc.lines)); ed.dispatch({ effects: EditorView.scrollIntoView(p.from, { y: 'nearest', yMargin: 40 }) }); }
function run() {
  if (typing) { $('lesson').classList.remove('nudge'); void $('lesson').offsetWidth; $('lesson').classList.add('nudge'); ed.focus(); return; }
  const t0 = performance.now(); stop(); audio(); msgs([]); ed.dispatch({ effects: setBad.of(0) }); buf = ''; dirty = true;
  const n = new Machine(board, mkCkt(), { onSerial: s => { buf += s; if (buf.length > 40000) buf = buf.slice(-30000); dirty = true; }, onWarn: (msg, line) => { list.push({ msg, line }); showMsgs(); } });
  try { const w = n.load(ed.state.doc.toString()); m = n; if (w.length) msgs([...w, ...list]); } catch (e) { m = null; fault(e); paint(); return; }
  if (lesson && skipped == null && !teacher) { const c = ed.state.doc.toString(); DB.record(bid, lesson, { ran: true, code: c === LESSONS.find(l => l.id === lesson).make(bid).code ? null : c }); }
  document.body.classList.add('running'); $('stop').disabled = false; $('run').textContent = 'รันใหม่'; last = performance.now(); slow = 0; frame(last); window.__startMs = performance.now() - t0;
}
function frame(now) {
  const dt = Math.min(100, Math.max(1, now - last)); last = now; let r; try { r = m.step(dt * 1000, 12); } catch (e) { paint(); fault(e); return; }
  slow = slow * 0.95 + (r.done / (dt * 1000)) * 0.05 * 1; lights(r.led); devs(r.dev); paint(); const s = m.t0 / 1e6; $('clock').textContent = `เวลา ${s.toFixed(1)} วินาที${s > 3 && slow < 0.85 ? ` · เครื่องช้า รันที่ ${Math.round(slow * 100)}%` : ''}`; raf = requestAnimationFrame(frame);
}
function paint() { if (!dirty) return; dirty = false; const o = $('out'), stick = o.scrollHeight - o.scrollTop - o.clientHeight < 30; o.textContent = buf.replace(/\r/g, ''); if (stick) o.scrollTop = o.scrollHeight; }
let ac = null, osc = null, gain = null, mute = !!store.get('mute');
const beep = hz => { if (!osc) return; if (hz && !mute) osc.frequency.setValueAtTime(hz, ac.currentTime); gain.gain.setTargetAtTime(hz && !mute ? 0.04 : 0, ac.currentTime, 0.004); };
const audio = () => { if (!parts.some(p => p.type === 'buzzer')) return; try { if (!ac) { ac = new AudioContext(); osc = ac.createOscillator(); osc.type = 'square'; gain = ac.createGain(); gain.gain.value = 0; osc.connect(gain).connect(ac.destination); osc.start(); } ac.resume(); } catch { osc = null; } };
function devs(dev) { let hz = 0; for (const p of parts) { const d = drawn.get(p.id), v = dev[p.id]; if (v == null) continue; if (p.type === 'servo') d.angle(v); if (p.type === 'lcd') d.lcd(v); if (p.type === 'buzzer') { d.sound(v); hz ||= v; } } beep(hz); }
const muteBtn = () => { $('mute').hidden = !parts.some(p => p.type === 'buzzer'); $('mute').textContent = mute ? 'เสียง: ปิด' : 'เสียง: เปิด'; $('mute').setAttribute('aria-pressed', !mute); };
function lights(led) { const q = i => Math.min(1, (led[i] || 0) / 0.012); for (const p of parts) if (p.type === 'rgb') { const g = drawn.get(p.id); g.rgb(...['R', 'G', 'B'].map(c => q(p.id + '.' + c) ** 0.6)); } for (const p of parts) if (p.type === 'led') drawn.get(p.id).light(Math.min(1, ((led[p.id] || 0) / 0.013)) ** 0.5); gB.firstChild.light?.((led['*'] || 0) ** 0.5); }
function stop() { cancelAnimationFrame(raf); m = null; document.body.classList.remove('running'); $('stop').disabled = true; $('run').textContent = 'รัน'; for (const p of parts) if (p.down) { p.down = false; drawn.get(p.id)?.update(p); } if (drawn.size || gB.firstChild) { beep(0); for (const p of parts) { drawn.get(p.id)?.light(0); drawn.get(p.id)?.sound?.(0); } gB.firstChild?.light?.(0); } }

/* ---------- ปุ่มต่าง ๆ ---------- */
$('run').addEventListener('click', run); $('stop').addEventListener('click', stop); $('undo').addEventListener('click', doUndo); $('fit').addEventListener('click', fit); $('zi').addEventListener('click', () => zoom(1.2)); $('zo').addEventListener('click', () => zoom(1 / 1.2)); $('clear').addEventListener('click', () => { buf = ''; dirty = true; paint(); });
document.querySelectorAll('[data-board]').forEach(b => b.addEventListener('click', () => b.dataset.board !== bid && (keep(), setBoard(b.dataset.board))));
$('parts').append(...Object.entries(PARTS).map(([k, v]) => { const s = el('svg', { viewBox: v.box, 'aria-hidden': 'true' }), d = drawPart({ id: 'x', type: k, x: 0, y: 0, ...v.def }); s.append(d.g); return h('button', { onclick: () => add(k), title: 'เพิ่ม' + v.name }, s, h('span', {}, v.short || v.name)); }));
const works = new Map(); let prevWork = null;
const keep = () => { if (lesson) works.set(bid + lesson, pack()); };
function openWork(d) { keep(); prevWork = { bid, d: pack() }; load(d); if (typing) ed.focus(); if (!prevWork.d.lesson) $('msgs').replaceChildren(h('button', { onclick: () => { if (prevWork.bid === bid) load(prevWork.d); } }, 'เปิดงานใหม่แล้ว คลิกที่นี่เพื่อกลับไปงานเดิม')); }
const fresh = (l, bb) => ({ ...makeLesson(l, bid, bb), lesson: l.id, bb: !!bb, typed: 0 });
const openLesson = id => { const l = LESSONS.find(x => x.id === id); $('dlg').close(); if (lesson !== id) { const k = works.get(bid + id); openWork(k && k.typed !== 0 ? k : again(l) || fresh(l, bbMode)); } };
const again = l => { const d = DB.get(bid, l.id); return d && { ...fresh(l, bbMode), typed: undefined, code: d.code ?? l.make(bid).code }; }; // บทที่ทำเสร็จแล้วเปิดได้เลย ไม่ต้องพิมพ์ใหม่
const circuitOf = bb => { mark(); stop(); bbMode = bb; const d = valid(makeLesson(LESSONS.find(l => l.id === lesson), bid, bb)); parts = d.parts; wires = d.wires; sel = null; draw(); fit(); changed(); showLesson(); };
function gate() { // ล็อกปุ่มรันจนกว่าจะพิมพ์ครบ
  $('run').disabled = !!typing; document.body.classList.toggle('typing', !!typing); const b = $('tybar'); if (!typing || !b) return; b.value = typing.percent; $('typc').textContent = typing.percent + '%'; $('tyh').textContent = typing.hint || 'พิมพ์ทับอักษรจางให้ครบ แล้วปุ่มรันจะเปิด'; $('tyh').classList.toggle('bad', typing.miss);
}
function showLesson() {
  const B = $('lesson'), i = LESSONS.findIndex(l => l.id === lesson); B.hidden = i < 0; if (i < 0) { gate(); return; } const l = LESSONS[i], link = (t, f, a = {}) => h('button', { className: 'link', onclick: f, ...a }, t), row = h('div', { className: 'lr' });
  if (canBB(l)) row.append(h('div', { className: 'seg2', role: 'group', 'aria-label': 'วิธีต่อวงจร' }, link('ต่อตรง', () => bbMode && circuitOf(false), { 'aria-pressed': String(!bbMode) }), link('เบรดบอร์ด', () => !bbMode && circuitOf(true), { 'aria-pressed': String(bbMode) })));
  if (l.id !== 'serial') row.append(link('ถอดสาย ต่อเอง', () => { mark(); stop(); wires = []; sel = null; draw(); changed(); }), link('เฉลยวงจร', () => circuitOf(bbMode)));
  row.append(link('เริ่มบทใหม่', () => { load(fresh(l, bbMode)); if (typing) ed.focus(); }));
  B.replaceChildren(h('div', { className: 'lh' }, h('h2', {}, `บทที่ ${i + 1} ${l.name}`), h('button', { disabled: !i, onclick: () => openLesson(LESSONS[i - 1].id) }, 'ก่อนหน้า'), h('button', { disabled: i === LESSONS.length - 1, onclick: () => openLesson(LESSONS[i + 1].id) }, 'ถัดไป')), h('p', {}, h('b', {}, 'เรียนรู้: '), l.learn),
    typing ? h('div', { className: 'ty' }, h('progress', { id: 'tybar', max: 100, value: 0, 'aria-label': 'พิมพ์ไปแล้ว' }), h('b', { id: 'typc' }), h('span', { id: 'tyh', 'aria-live': 'polite' })) : h('p', {}, h('b', {}, 'ลองทำ: '), l.task), row); gate();
}
document.addEventListener('keydown', e => { if (e.ctrlKey && e.altKey && e.code === 'KeyK') { e.preventDefault(); teacher = !teacher; $('teach').hidden = !teacher; if (teacher && typing) { skipped = typing.pos; typing = null; tShow(); showLesson(); save(); } else if (!teacher && skipped != null) load(pack()); } }); // ปิดโหมดครูแล้วกลับไปพิมพ์ต่อจากเดิม
$('lessons').addEventListener('click', () => { $('dlgl').replaceChildren(...LEVELS.map((n, v) => h('section', {}, h('h3', {}, `ขั้นที่ ${v + 1} ${n}`), ...LESSONS.map((l, i) => l.lv === v ? h('button', { 'data-id': l.id, 'aria-current': String(l.id === lesson), onclick: () => openLesson(l.id) }, h('b', {}, String(i + 1)), h('b', {}, l.name, DB.get(bid, l.id)?.ran_at ? h('em', {}, 'เสร็จแล้ว') : ''), h('span', {}, l.learn)) : '').filter(Boolean)))); $('dlg').showModal(); });
$('dlgx').addEventListener('click', () => $('dlg').close()); $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
$('new').addEventListener('click', () => openWork(EMPTY)); $('mute').addEventListener('click', () => { mute = !mute; store.set('mute', mute); muteBtn(); });
$('tx').addEventListener('submit', e => { e.preventDefault(); if (!m) { msgs([...list.filter(x => x.k !== 'tx'), { k: 'tx', msg: 'กดรันก่อน แล้วจึงส่งข้อความ' }]); return; } m.send($('inp').value + '\n'); $('inp').value = ''; });
$('save').addEventListener('click', () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'circuitlab', v: 1, board: bid, ...pack(), typed: typing ? typing.pos : undefined }, null, 1)], { type: 'application/json' })), download: `BoyTUCircuit-${bid}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
$('open').addEventListener('click', () => $('file').click()); $('file').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const d = JSON.parse(await f.text()); if (d.app !== 'circuitlab' || !Object.hasOwn(BOARDS, d.board)) throw 0; setBoard(d.board, d); } catch { msgs([{ err: true, msg: 'เปิดไฟล์นี้ไม่ได้ ต้องเป็นไฟล์ที่บันทึกจากเว็บนี้' }]); } });
new ResizeObserver(() => { if (!act) fit(); }).observe($('bench'));
setBoard(bid); if (DB.enabled) startAccount(h, () => { works.clear(); prevWork = null; teacher = false; $('teach').hidden = true; setBoard(bid); }, () => { const l = LESSONS.find(x => x.id === lesson); if (l && typing && !typing.count && again(l)) load(again(l)); }); if (typeof SW !== 'undefined' && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e)); window.__ready = performance.now(); document.fonts?.ready.then(fit);
