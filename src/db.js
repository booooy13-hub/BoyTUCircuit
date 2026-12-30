// บัญชีและความก้าวหน้าใน Supabase เก็บสำเนาไว้ในเครื่อง จึงใช้ต่อได้ตอนไม่มีเน็ตแล้วส่งทีหลัง
import { createClient } from '@supabase/supabase-js'; import cfg from './config.json';
const conf = globalThis.CIRCUIT_CONFIG || cfg, enabled = location.protocol.startsWith('http');
// อยู่เว็บเดียวกับ BoyTUGrader (booooy13-hub.github.io) จึงใช้การล็อกอินร่วมกัน เข้าหรือออกที่ไหนก็มีผลทั้งสองแอป
const AUTH = 'boytugrader:auth', GRADER_USER = 'boytugrader:user', ROOT = 'circuitlab:v1:';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const client = enabled ? createClient(conf.supabaseUrl, conf.supabaseKey, { auth: { flowType: 'pkce', storageKey: AUTH } }) : null;
let user = enabled ? read(ROOT + 'user', null) : null, ready = false, loaded = null, syncing = null, error = ''; const listeners = [];
if (user && read(AUTH, null)?.user?.id !== user.id) user = null; // มีคนอื่นล็อกอินหรือออกจากระบบไปแล้ว
const mine = k => `${ROOT}u:${user.id}:${k}`, changed = () => listeners.forEach(f => f()), must = r => { if (r.error) throw r.error; return r.data; };
const setUser = u => { user = u; write(ROOT + 'user', u); const g = read(GRADER_USER, null); if (u && g) write(GRADER_USER, g.id === u.id ? { ...g, ...u } : null); };
async function all(make) { const out = []; for (let i = 0; ; i += 1000) { const d = must(await make().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } } // Supabase ส่งได้ครั้งละ 1000 แถว
const merge = (a, b) => { if (!a) return b; const n = b.last_at >= a.last_at ? b : a, o = n === b ? a : b, first = k => a[k] && b[k] ? (a[k] < b[k] ? a[k] : b[k]) : a[k] || b[k] || null; return { typed_at: first('typed_at'), ran_at: first('ran_at'), last_at: n.last_at, code: n.code ?? o.code ?? null }; };
const utc = t => t && new Date(t).toISOString();

async function refresh() {
  const { data: { session } } = await client.auth.getSession();
  if (!session) { if (user && !read(AUTH, null)) { setUser(null); changed(); } return; }
  const id = session.user.id;
  try {
    const p = must(await client.from('profiles').select('id, full_name, email, role, room:rooms(id, name)').eq('id', id).maybeSingle());
    if (!p) return logout(); // ครูลบบัญชีนี้แล้ว
    setUser({ id, name: p.full_name, email: p.email, role: p.role, room: p.room });
    const got = { ...read(mine('done'), {}) }; for (const r of await all(() => client.from('circuit_progress').select('lesson, board, typed_at, ran_at, last_at, code').eq('user_id', id).order('lesson').order('board'))) { const k = r.board + ':' + r.lesson; got[k] = merge(got[k], { typed_at: utc(r.typed_at), ran_at: utc(r.ran_at), last_at: utc(r.last_at), code: r.code }); }
    if (user?.id !== id) return; write(mine('done'), got); error = ''; loaded = id;
  } catch (e) { console.warn(e); error = navigator.onLine ? 'ติดต่อฐานข้อมูลไม่ได้ งานเก็บไว้ในเครื่องก่อน' : ''; }
  changed(); await sync();
}
function sync() {
  if (!client || !user || !Object.keys(read(mine('queue'), {})).length) return Promise.resolve();
  return syncing ??= (async () => {
    const qk = mine('queue'), uid = user.id, { data: { session } } = await client.auth.getSession(); if (session?.user.id !== uid) return;
    for (const [k, r] of Object.entries(read(qk, {}))) {
      const [board, lesson] = k.split(':'), { error: e } = await client.rpc('save_circuit', { p_lesson: lesson, p_board: board, p_typed_at: r.typed_at, p_ran_at: r.ran_at, p_last_at: r.last_at, p_code: r.code });
      if (e && !/^(22|23)/.test(e.code || '')) break; // เน็ตหลุด หรือยังไม่มีห้อง เก็บไว้ส่งใหม่
      if (e) console.warn('บันทึกไม่ได้', k, e.message);
      const q = read(qk, {}); if (q[k]?.last_at === r.last_at) { delete q[k]; write(qk, q); } changed();
    }
  })().catch(() => { }).finally(() => { syncing = null; });
}
async function logout() { await client.auth.signOut({ scope: 'local' }).catch(() => { }); setUser(null); write(GRADER_USER, null); changed(); }

export const DB = {
  enabled, client, refresh, sync, logout, onChange: f => listeners.push(f),
  get user() { return user; }, get teacher() { return user?.role === 'teacher'; }, get needsRoom() { return !!user && user.role !== 'teacher' && !user.room; }, get canLogin() { return ready; }, get error() { return error; }, get loaded() { return !!user && loaded === user.id; }, // โหลดความก้าวหน้าของบัญชีนี้มาแล้ว
  get waiting() { return user ? Object.keys(read(mine('queue'), {})).length : 0; },
  prefix: () => user ? `u:${user.id}:` : '',
  get: (board, lesson) => user ? read(mine('done'), {})[board + ':' + lesson] || null : null,
  // typed = พิมพ์ครบด้วยตัวเอง, ran = รันผ่าน, code = โค้ดที่แก้ต่อจากบทเรียน
  record(board, lesson, { typed, ran, code }) {
    if (!user) return; const k = board + ':' + lesson, now = new Date().toISOString(), old = read(mine('done'), {})[k]; if (!old && !typed) return;
    const r = merge(old, { typed_at: old?.typed_at || now, ran_at: ran ? old?.ran_at || now : null, last_at: now, code: code != null && code.length <= 20000 ? code : null });
    if (old && r.ran_at === old.ran_at && r.code === old.code) return; // ไม่มีอะไรใหม่
    write(mine('done'), { ...read(mine('done'), {}), [k]: r }); write(mine('queue'), { ...read(mine('queue'), {}), [k]: r }); changed(); sync();
  },
  async start() {
    if (!client) return;
    client.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN' && s.user.id !== user?.id) setTimeout(refresh, 0); if (ev === 'SIGNED_OUT' && user && !read(AUTH, null)) { setUser(null); changed(); } });
    // แท็บอื่นหรือ BoyTUGrader ออกจากระบบหรือเปลี่ยนคน
    addEventListener('storage', e => { if (e.key !== AUTH && e.key !== null) return; const id = read(AUTH, null)?.user?.id; if (!id && user) { setUser(null); changed(); } else if (id && id !== user?.id) refresh(); });
    const check = () => ready || fetch(conf.supabaseUrl + '/auth/v1/settings', { headers: { apikey: conf.supabaseKey } }).then(r => r.json()).then(s => { ready = !!s.external?.google; changed(); }).catch(() => { });
    check(); addEventListener('online', () => { check(); refresh(); }); setInterval(sync, 60000);
    await refresh();
  },
  login: async () => must(await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })),
  async rename(name) { must(await client.from('profiles').update({ full_name: name }).eq('id', user.id)); setUser({ ...user, name }); changed(); },
  async joinRoom(code) { must(await client.rpc('join_room', { room_code: code })); await refresh(); },
  // ส่วนของครู
  async overview() {
    const [students, rows, rooms] = await Promise.all([all(() => client.from('profiles').select('id, full_name, email, room_id').eq('role', 'student').order('full_name').order('id')), all(() => client.from('circuit_progress').select('user_id, lesson, board, typed_at, ran_at, last_at, edited').order('user_id').order('lesson').order('board')), all(() => client.from('rooms').select('id, name, code').order('name').order('id'))]);
    return { students, rows, rooms };
  },
  async saveRoom({ id, name, newCode }) { // รหัสไม่มีตัวที่อ่านสับสน เช่น 0 กับ O
    for (let i = 0; ; i++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join(''), v = { ...(name != null && { name }), ...(newCode && { code }) };
      const r = await (id ? client.from('rooms').update(v).eq('id', id) : client.from('rooms').insert(v)); if (r.error?.code === '23505' && i < 5) continue; return must(r);
    }
  },
  deleteRoom: async id => must(await client.from('rooms').delete().eq('id', id)),
  moveStudent: async (id, room) => must(await client.rpc('move_student', { student: id, room })),
  work: async (uid, lesson) => must(await client.from('circuit_progress').select('board, typed_at, ran_at, last_at, code').eq('user_id', uid).eq('lesson', lesson).order('board')),
};
