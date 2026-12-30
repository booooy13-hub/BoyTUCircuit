// ปุ่มล็อกอิน บัญชี รหัสห้อง และหน้าครูดูความก้าวหน้า
import { DB } from './db.js'; import { LESSONS } from './lessons.js';
export function startAccount(h, onUser, onLoaded) {
  const $ = id => document.getElementById(id), btn = (t, f, c = 'btn') => h('button', { type: 'button', className: c, onclick: f }, t), name = s => s.full_name || s.email, NAMES = { uno: 'Arduino Uno', esp32: 'ESP32' };
  const when = t => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }), why = e => e.message === 'bad_code' ? 'ไม่พบห้องนี้ ตรวจรหัสอีกครั้ง' : e.message === 'has_room' ? 'มีห้องอยู่แล้ว ถ้าต้องการย้ายให้แจ้งครู' : navigator.onLine ? 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' : 'ตอนนี้ไม่มีเน็ต ต่อเน็ตแล้วลองใหม่';
  let uid = DB.user?.id, asked = null, seen = null;
  const D = $('acc'), closer = d => btn('ปิด', () => d.close(), 'ghost');
  function account(note = '') {
    const u = DB.user; if (!u) return D.close(); const msg = h('p', { className: 'note', role: 'alert' }, note), act = async (b, f, ok) => { b.disabled = true; msg.textContent = ''; try { await f(); account(ok); } catch (e) { msg.textContent = why(e); b.disabled = false; } };
    const nm = h('input', { id: 'accn', maxLength: 100, value: u.name, autocomplete: 'off' }), code = h('input', { id: 'accr', maxLength: 14, autocomplete: 'off', spellcheck: false, autocapitalize: 'characters' });
    D.replaceChildren(h('div', { className: 'dh' }, h('h2', {}, DB.needsRoom ? 'ใส่รหัสห้อง' : 'บัญชีของฉัน'), closer(D)), h('div', { className: 'db' },
      DB.needsRoom ? h('form', { onsubmit: e => { e.preventDefault(); act(e.submitter, () => DB.joinRoom(code.value), 'เข้าห้องแล้ว งานจะบันทึกให้ครูเห็นเอง'); } }, h('p', {}, 'ใช้รหัสห้องที่ครูให้ เป็นห้องเดียวกับ BoyTUGrader ใส่ครั้งเดียว'), h('label', { htmlFor: 'accr' }, 'รหัสห้อง'), h('div', { className: 'row' }, code, h('button', { className: 'btn go' }, 'เข้าห้อง'))) : h('p', {}, u.role === 'teacher' ? 'บัญชีครู' : 'ห้อง ' + u.room.name),
      h('form', { onsubmit: e => { e.preventDefault(); const v = nm.value.trim(); if (v) act(e.submitter, () => DB.rename(v), 'บันทึกชื่อแล้ว'); } }, h('label', { htmlFor: 'accn' }, 'ชื่อที่ครูเห็น'), h('div', { className: 'row' }, nm, h('button', { className: 'btn' }, 'บันทึกชื่อ'))), msg,
      h('p', { className: 'dim' }, u.email), h('div', { className: 'row' }, btn('ออกจากระบบ', async () => { if (DB.waiting && !confirmed) { confirmed = true; msg.textContent = `ยังมีงาน ${DB.waiting} บทที่ยังไม่ได้ส่งให้ครู ถ้าออกตอนนี้จะส่งให้เมื่อบัญชีนี้ล็อกอินในเครื่องนี้อีกครั้ง กดออกจากระบบอีกครั้งเพื่อยืนยัน`; return; } await DB.logout(); D.close(); }), h('a', { href: 'privacy.html', target: '_blank' }, 'นโยบายความเป็นส่วนตัว')))); let confirmed = false;
    if (!D.open) D.showModal(); if (DB.needsRoom) code.focus();
  }
  function draw() {
    const u = DB.user; if (u?.id !== uid) { uid = u?.id; if (D.open) D.close(); if (T.open && !DB.teacher) T.close(); onUser(); }
    if (DB.loaded && seen !== uid) { seen = uid; onLoaded(); }
    $('login').hidden = !!u || !DB.canLogin; $('me').hidden = !u; $('watch').hidden = !DB.teacher;
    if (u) { const w = DB.waiting; $('men').textContent = u.name || u.email; $('mes').textContent = DB.needsRoom ? 'ยังไม่ได้ใส่รหัสห้อง' : w ? `รอส่ง ${w} บท` : u.role === 'teacher' ? 'ครู' : u.room.name; $('mes').classList.toggle('wait', DB.needsRoom || !!w); $('me').title = DB.error || 'บัญชีของฉัน'; }
    if (DB.needsRoom && asked !== uid) { asked = uid; if (!document.querySelector('dialog[open]')) account(); }
  }
  $('login').addEventListener('click', async e => { e.target.disabled = true; try { await DB.login(); } catch (x) { console.warn(x); e.target.disabled = false; e.target.textContent = 'เข้าสู่ระบบไม่สำเร็จ ลองใหม่'; } }); addEventListener('pageshow', () => { $('login').disabled = false; });
  $('me').addEventListener('click', () => account());

  /* ---------- หน้าครู ---------- */
  const T = $('prog'), ORDER = LESSONS.map(l => l.id); let room = 'all', data = null, timer = 0;
  const load = async auto => { try { data = await DB.overview(); $('pmsg').textContent = ''; if (!T.contains(document.activeElement) || !/SELECT|INPUT/.test(document.activeElement.tagName) || !auto) { table(); rooms(); } } catch (e) { console.warn(e); $('pmsg').textContent = 'โหลดข้อมูลไม่สำเร็จ ' + why(e); } };
  const shown = () => data.students.filter(s => room === 'all' || (room === 'none' ? !s.room_id : s.room_id === room)), roomName = id => data.rooms.find(r => r.id === id)?.name || 'ยังไม่มีห้อง';
  const byUser = () => { const m = {}; for (const r of data.rows) ((m[r.user_id] ??= {})[r.lesson] ??= []).push(r); return m; }, state = l => !l ? 0 : l.some(r => r.ran_at) ? (l.some(r => r.edited) ? 3 : 2) : 1, WORD = ['ยังไม่ได้ทำ', 'พิมพ์ครบ ยังไม่ได้รัน', 'ทำเสร็จ', 'ทำเสร็จ และแก้โค้ดต่อ'];
  const count = m => ORDER.filter(id => state(m?.[id]) > 1).length;
  function table() {
    const m = byUser(), list = shown(); if (room !== 'all' && room !== 'none' && !data.rooms.some(r => r.id === room)) { room = 'all'; return table(); }
    $('proom').replaceChildren(...[['all', 'ทุกห้อง'], ...data.rooms.map(r => [r.id, r.name]), ['none', 'ยังไม่มีห้อง']].map(([v, t]) => h('option', { value: v, selected: v === room }, t)));
    $('ptab').replaceChildren(list.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'นักเรียน'), h('th', { scope: 'col' }, 'เสร็จ'), ...LESSONS.map((l, i) => h('th', { scope: 'col', title: l.name }, String(i + 1))))),
      h('tbody', {}, ...list.map(s => h('tr', {}, h('th', { scope: 'row' }, name(s), h('select', { 'aria-label': `ห้องของ ${name(s)}`, onchange: async e => { try { await DB.moveStudent(s.id, e.target.value || null); await load(); } catch (x) { $('pmsg').textContent = why(x); table(); } } }, ...[['', 'ยังไม่มีห้อง'], ...data.rooms.map(r => [r.id, r.name])].map(([v, t]) => h('option', { value: v, selected: v === (s.room_id || '') }, t)))), h('td', { className: 'sum' }, `${count(m[s.id])}/${LESSONS.length}`), ...LESSONS.map((l, i) => { const r = m[s.id]?.[l.id], k = state(r); return h('td', {}, k ? h('button', { className: 'c' + k, title: `บทที่ ${i + 1} ${l.name}: ${WORD[k]}`, 'aria-label': `${name(s)} บทที่ ${i + 1} ${WORD[k]}`, onclick: () => detail(s, l, i) }, k === 1 ? '…' : '✓') : '–'); })))),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'ทำเสร็จแล้ว (คน)'), h('td', {}), ...LESSONS.map(l => h('td', {}, String(list.filter(s => state(m[s.id]?.[l.id]) > 1).length)))))) : h('p', {}, room === 'all' ? 'ยังไม่มีนักเรียนล็อกอิน' : 'ไม่มีนักเรียนในกลุ่มนี้'));
  }
  async function detail(s, l, i) {
    const o = $('pdet'); let rows; try { rows = await DB.work(s.id, l.id); } catch (e) { $('pmsg').textContent = why(e); return; }
    o.replaceChildren(h('h3', {}, `${name(s)}: บทที่ ${i + 1} ${l.name}`), h('p', {}, h('b', {}, 'ลองทำ: '), l.task), ...rows.flatMap(r => [h('p', {}, h('b', {}, NAMES[r.board]), ` พิมพ์ครบ ${when(r.typed_at)}` + (r.ran_at ? ` · รันครั้งแรก ${when(r.ran_at)}` : ' · ยังไม่ได้รัน') + (r.code == null ? ' · ยังไม่ได้แก้โค้ดต่อ' : ` · โค้ดที่แก้และรันล่าสุด (${when(r.last_at)})`)), r.code == null ? '' : h('pre', {}, r.code)].filter(Boolean))); o.scrollIntoView({ block: 'nearest' });
  }
  function rooms() {
    const act = async (f, ok = '') => { try { await f(); await load(); $('pmsg').textContent = ok; } catch (e) { console.warn(e); $('pmsg').textContent = why(e); } }, field = h('input', { id: 'rnew', maxLength: 60, autocomplete: 'off', placeholder: 'เช่น ม.4/1' });
    $('prooms').replaceChildren(h('p', {}, 'ห้องชุดเดียวกับ BoyTUGrader ให้นักเรียนล็อกอินแล้วใส่รหัสห้องครั้งเดียว ถ้าเข้าผิดห้อง ครูย้ายได้ที่ช่องห้องใต้ชื่อนักเรียนในหน้าความก้าวหน้า'),
      h('form', { onsubmit: e => { e.preventDefault(); const v = field.value.trim(); if (v) act(() => DB.saveRoom({ name: v, newCode: true }), `สร้างห้อง ${v} แล้ว`); } }, h('label', { htmlFor: 'rnew' }, 'ชื่อห้องใหม่'), h('div', { className: 'row' }, field, h('button', { className: 'btn go' }, 'สร้างห้อง'))),
      data.rooms.length ? h('ul', {}, ...data.rooms.map(r => { const li = h('li', {}), n = data.students.filter(s => s.room_id === r.id).length;
        const plain = () => li.replaceChildren(h('div', {}, h('b', {}, r.name), h('small', {}, `นักเรียน ${n} คน`)), h('code', {}, r.code), h('div', { className: 'row' }, btn('คัดลอกรหัส', async e => { const b = e.target; try { await navigator.clipboard.writeText(r.code); b.textContent = 'คัดลอกแล้ว'; } catch { b.textContent = 'คัดลอกไม่สำเร็จ'; } }), btn('แก้ชื่อ', () => { const i = h('input', { value: r.name, maxLength: 60, 'aria-label': 'ชื่อห้อง' }); li.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); const v = i.value.trim(); if (v) act(() => DB.saveRoom({ id: r.id, name: v })); } }, h('div', { className: 'row' }, i, h('button', { className: 'btn go' }, 'บันทึก'), btn('ยกเลิก', plain)))); i.focus(); }),
          btn('เปลี่ยนรหัส', () => sure('รหัสเดิมจะใช้เข้าห้องไม่ได้อีก คนที่อยู่ในห้องแล้วไม่กระทบ', 'เปลี่ยนรหัส', () => DB.saveRoom({ id: r.id, newCode: true }))), btn('ลบห้อง', () => sure(`นักเรียน ${n} คนจะกลายเป็นยังไม่มีห้อง ทั้งที่นี่และใน BoyTUGrader บัญชีและงานไม่ถูกลบ`, 'ลบห้อง', () => DB.deleteRoom(r.id)))));
        const sure = (t, ok, f) => li.replaceChildren(h('div', {}, h('b', {}, r.name), h('p', {}, t)), h('div', { className: 'row' }, btn(ok, () => act(f), 'btn go'), btn('ยกเลิก', plain))); plain(); return li; })) : h('p', {}, 'ยังไม่มีห้อง'));
  }
  const tab = v => { for (const b of T.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === v); $('pprog').hidden = v !== 'prog'; $('prooms').hidden = v !== 'rooms'; $('pmsg').textContent = ''; };
  function csv() {
    const cell = v => { const s = String(v ?? ''); return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; }, m = byUser(); // กันสูตรใน Excel
    const lines = [['ห้อง', 'ชื่อ', 'อีเมล', ...LESSONS.map((l, i) => `${i + 1}. ${l.name}`), 'ทำเสร็จ'], ...shown().map(s => [roomName(s.room_id), name(s), s.email, ...ORDER.map(id => ['', 'พิมพ์ครบ', 'เสร็จ', 'เสร็จ+แก้โค้ด'][state(m[s.id]?.[id])]), count(m[s.id])])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); h('a', { href: url, download: `ความก้าวหน้า BoyTUCircuit ${room === 'all' ? 'ทุกห้อง' : room === 'none' ? 'ยังไม่มีห้อง' : roomName(room)}.csv`.replace(/[\\/:*?"<>|]/g, '-') }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  T.append(h('div', { className: 'dh' }, h('h2', {}, 'หน้าครู'), h('div', { className: 'seg2' }, ...[['prog', 'ความก้าวหน้า'], ['rooms', 'ห้องเรียน']].map(([v, t]) => h('button', { className: 'link', 'data-tab': v, onclick: () => tab(v) }, t))), closer(T)), h('div', { className: 'db' }, h('p', { id: 'pmsg', className: 'note', role: 'alert' }), h('div', { id: 'prooms', hidden: true }), h('div', { id: 'pprog' },
    h('div', { className: 'row' }, h('label', {}, 'ห้อง ', h('select', { id: 'proom', onchange: e => { room = e.target.value; table(); } })), btn('โหลดใหม่', () => load()), btn('ดาวน์โหลดเป็น CSV', () => data && csv())),
    h('p', { className: 'key' }, h('i', { className: 'c2' }, '✓'), ' พิมพ์ครบและรันแล้ว ', h('i', { className: 'c3' }, '✓'), ' แก้โค้ดต่อแล้ว กดเพื่อดูโค้ด ', h('i', { className: 'c1' }, '…'), ' พิมพ์ครบ ยังไม่ได้รัน'), h('div', { id: 'ptab' }, h('p', {}, 'กำลังโหลด')), h('div', { id: 'pdet' })))); tab('prog');
  $('watch').addEventListener('click', () => { T.showModal(); load(); timer = setInterval(() => document.hidden || load(true), 30000); }); T.addEventListener('close', () => clearInterval(timer));
  for (const d of [D, T]) d.addEventListener('click', e => { if (e.target === d) d.close(); });
  DB.onChange(draw); draw(); DB.start();
}
