// พิมพ์ตามอักษรจาง: คอมเมนต์ ย่อหน้า และตัวอักษรไทยเติมให้เอง นักเรียนพิมพ์เฉพาะโค้ด
const TH = /[\u0e00-\u0e7f]/;
export function plan(code) {
  const need = new Array(code.length).fill(false); let i = 0;
  for (const line of code.split('\n')) {
    let q = '', end = line.length; for (let k = 0; k < line.length; k++) { const c = line[k]; if (q) { if (c === '\\') k++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '/' && line[k + 1] === '/') { end = k; break; } }
    const body = line.slice(0, end).trimEnd(), s = body.length - body.trimStart().length;
    for (let k = s; k < body.length; k++) need[i + k] = !TH.test(body[k]) && !(body[k] === ' ' && (TH.test(body[k - 1] || '') || TH.test(body[k + 1] || '')));
    if (body.trim() && i + line.length < code.length) need[i + line.length] = true; i += line.length + 1;
  }
  let last = need.lastIndexOf(true); while (last >= 0 && code[last] === '\n') { need[last] = false; last = need.lastIndexOf(true); } // Enter ท้ายไฟล์ไม่ต้องกด
  return need;
}
export class Typing {
  constructor(code, pos = 0) { this.code = code; this.need = plan(code); this.total = this.need.filter(Boolean).length; this.pos = this.skip(Math.max(0, pos)); this.hint = ''; this.miss = false; }
  skip(p) { while (p < this.code.length && !this.need[p]) p++; return p; }
  get done() { return this.pos >= this.code.length; } get count() { let n = 0; for (let i = 0; i < this.pos; i++) n += this.need[i]; return n; } get percent() { return this.total ? Math.floor(this.count * 100 / this.total) : 100; }
  back() { let p = this.pos - 1; while (p >= 0 && !this.need[p]) p--; if (p >= 0) this.pos = p; this.miss = false; this.hint = ''; }
  feed(ch) {
    if (this.done) return; let p = this.pos; const go = q => { this.pos = this.skip(q + 1); this.miss = false; this.hint = ''; }; if (ch === '\r') ch = '\n';
    if (ch === this.code[p]) return go(p); if (ch === ' ') return;
    if (this.code[p] === ' ') { const q = this.skip(p + 1); if (this.code[q] === ch) return go(q); p = q; }
    const e = this.code[p]; if (this.miss && !TH.test(ch) && ch !== '\n') return; this.miss = true; // พิมพ์รัวต่อจากตัวที่ผิด ให้คงคำเตือนแรก
    this.hint = TH.test(ch) ? 'แป้นพิมพ์เป็นภาษาไทยอยู่ ให้เปลี่ยนเป็นภาษาอังกฤษ' : e === '\n' ? 'จบบรรทัดแล้ว กด Enter' : ch === '\n' ? `บรรทัดนี้ยังไม่จบ ตัวถัดไปคือ ${e}` : ch.toLowerCase() === e.toLowerCase() ? `ตัวเล็กตัวใหญ่ต้องตรงกัน ตรงนี้ใช้ ${e}` : `พิมพ์ ${ch} แต่ตรงนี้ต้องเป็น ${e}`;
  }
}
