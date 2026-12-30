// ปุ่มลัดครูมีผลเฉพาะตอนเปิดอยู่: ปิดโหมดหรือเปิดแอปใหม่แล้วบทต้องกลับไปล็อก ส่วนบทที่พิมพ์ครบเองต้องจำไว้
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'url'; import fs from 'node:fs'; import os from 'node:os';
import { LESSONS } from '../src/lessons.js'; import { Typing } from '../src/typing.js';
const url = pathToFileURL(process.argv[2] || 'dist/index.html').href, dir = fs.mkdtempSync(os.tmpdir() + '/bt-'); let ok = 0, bad = 0, pg, cx; const chk = (n, v, i = '') => { v ? ok++ : (bad++, console.log('✗', n, i)); };
const open = async () => { cx = await chromium.launchPersistentContext(dir, { executablePath: process.env.CHROME || '/usr/bin/google-chrome', viewport: { width: 1366, height: 680 } }); pg = await cx.newPage(); pg.setDefaultTimeout(5000); pg.on('pageerror', e => chk('error', false, e.message)); await pg.goto(url); await pg.waitForFunction(() => window.__ready); }, reopen = async () => { await pg.waitForTimeout(100); await cx.close(); await open(); };
const key = () => pg.keyboard.press('Control+Alt+k'), go = async id => { await pg.click('#lessons'); await pg.click(`#dlgl [data-id=${id}]`); }, locked = () => pg.isDisabled('#run'), pc = async () => parseInt(await pg.textContent('#typc')), doc = () => pg.textContent('.cm-content'), edit = async s => { await pg.click('.cm-content'); await pg.keyboard.press('Control+End'); await pg.keyboard.type(s); };
const typeAll = async (id, b) => { const c = LESSONS.find(l => l.id === id).make(b).code, t = new Typing(c); let s = ''; while (!t.done) { s += c[t.pos]; t.feed(c[t.pos]); } await pg.click('.cm-content'); for (const l of s.split(/(\n)/)) if (l === '\n') await pg.keyboard.press('Enter'); else if (l) await pg.keyboard.insertText(l); };
await open();
for (const b of ['uno', 'esp32']) {
  await pg.click(`[data-board=${b}]`); await go('parking'); chk(b + ' เริ่มล็อก', await locked()); await key(); chk(b + ' ครูข้ามได้', !await locked() && await pg.isVisible('#teach')); await edit('// teacher');
  await go('gate'); await go('parking'); chk(b + ' โค้ดที่ครูแก้ยังอยู่ระหว่างเปิดโหมด', (await doc()).endsWith('// teacher')); await pg.click('#run'); await pg.waitForTimeout(200);
  await reopen(); chk(b + ' เปิดแอปใหม่แล้วล็อก', await locked() && await pc() === 0 && !(await doc()).includes('// teacher') && !await pg.isVisible('#teach')); chk(b + ' วงจรยังอยู่', await pg.locator('.wire').count() > 5);
  // พิมพ์ไปบางส่วน ครูเข้ามาข้าม แล้วปิดโหมด
  await pg.click('.cm-content'); await pg.keyboard.insertText(b === 'uno' ? 'const int TRIG = 12;' : 'const int TRIG = 25;'); const n = await pc(); chk(b + ' พิมพ์ได้', n > 0, n);
  await key(); await edit('// x'); await pg.click('#run'); await pg.waitForTimeout(200); await key(); chk(b + ' ปิดโหมดแล้วล็อกที่เดิม', await locked() && await pc() === n && await pg.isDisabled('#stop') && !(await doc()).includes('// x'), await pc());
  await key(); await go('gate'); await key(); chk(b + ' บทที่เปิดตอนอยู่ในโหมดก็ล็อก', await locked()); await go('parking'); chk(b + ' กลับไปบทเดิมยังล็อกที่เดิม', await locked() && await pc() === n);
  await key(); await pg.click(`[data-board=${b === 'uno' ? 'esp32' : 'uno'}]`); await pg.click(`[data-board=${b}]`); await reopen(); chk(b + ' สลับบอร์ดแล้วเปิดใหม่ยังล็อก', await locked() && await pc() === n);
  // นักเรียนพิมพ์ครบเอง
  await go('blink'); await typeAll('blink', b); chk(b + ' พิมพ์ครบแล้วเปิด', !await locked()); await edit('// mine'); await key(); await key(); chk(b + ' เข้าออกโหมดครูไม่กระทบบทที่พิมพ์ครบ', !await locked() && (await doc()).endsWith('// mine'));
  await reopen(); chk(b + ' เปิดใหม่ยังจำว่าพิมพ์ครบ', !await locked() && (await doc()).endsWith('// mine'));
}
await go('traffic'); await key(); await edit('// file'); const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#save')]); const f = JSON.parse(fs.readFileSync(await d.path())); chk('ไฟล์ที่ครูบันทึกเปิดได้ไม่ล็อก', !('typed' in f) && f.code.endsWith('// file'));
await cx.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(`โหมดครู ผ่าน ${ok} ไม่ผ่าน ${bad}`); if (bad) process.exitCode = 1;
