# BoyTUCircuit

เครื่องจำลองวงจร Arduino Uno และ ESP32 ในเบราว์เซอร์ มี 25 บทเรียน นักเรียนต่อวงจร พิมพ์โค้ดตามอักษรจาง แล้วรันดูผลได้ทันที ใช้ได้ทั้งออนไลน์และออฟไลน์

- เปิดใช้: https://booooy13-hub.github.io/BoyTUCircuit/
- ไม่ล็อกอินก็ใช้ได้ครบทุกบท ล็อกอินด้วย Google เพื่อให้ครูเห็นว่าทำบทไหนแล้ว
- ใช้บัญชี ห้องเรียน และฐานข้อมูลเดียวกับ [BoyTUGrader](https://github.com/booooy13-hub/BoyTUGrader) ตารางหลักอยู่ใน repo นั้น ส่วนที่เพิ่มสำหรับเว็บนี้อยู่ที่ `supabase/migrations/` ที่อยู่โครงการอยู่ใน `src/config.json` (publishable key เปิดเผยได้ ห้ามใส่ secret key)
- `docs/` คือเว็บที่ GitHub Pages แสดง สร้างจาก `src/` อย่าแก้ตรง ๆ
- การพิมพ์และการรันตรวจในเครื่องของนักเรียน ความก้าวหน้าจึงใช้ติดตามการฝึก ไม่เหมาะใช้เป็นคะแนนสอบ

## สร้างใหม่หลังแก้

    npm install
    node build.mjs

ได้เว็บใน `docs/` และไฟล์ออฟไลน์ไฟล์เดียวที่ `dist/index.html` (ไม่มีล็อกอิน) ถ้าเปลี่ยนโครงสร้างฐานข้อมูล ให้ใส่ migration ก่อนขึ้นหน้าเว็บ

## ขึ้นเว็บ

Push `docs/` ขึ้น `main` แล้ว GitHub Pages จะสร้างเว็บเอง ดูผลได้ที่แท็บ Actions งานชื่อ "pages build and deployment" ถ้าค้างที่ Queued นาน ให้ดู [สถานะของ GitHub](https://www.githubstatus.com/) ก่อน หน้าเว็บเดิมยังใช้ได้ระหว่างรอ

## โครงสร้าง

`lang.js` แปล C++ แบบ Arduino เป็น JavaScript, `runtime.js` เวลาจำลองและคำสั่งของบอร์ด, `circuit.js` คำนวณแรงดันและกระแส, `boards.js` ขาบอร์ด, `draw.js` ภาพ SVG, `bb.js` เบรดบอร์ด, `typing.js` พิมพ์ตามอักษรจาง, `lessons.js` บทเรียน, `app.js` หน้าจอ, `db.js` บัญชีและฐานข้อมูล, `account.js` หน้าบัญชีและหน้าครู, `sw.js` ใช้งานตอนไม่มีเน็ต

## ทดสอบ (ต้องมี Chrome)

    node tests/lang.mjs; node tests/fuzz.mjs; node tests/sketches.mjs; node tests/dev.mjs; node tests/lessons.mjs
    node tests/ui.mjs; node tests/teacher.mjs
    bash tests/supabase-up.sh <โฟลเดอร์ BoyTUGrader> && node tests/online.mjs <โฟลเดอร์ BoyTUGrader>   # ต้องมี Docker

## ซอฟต์แวร์ที่ใช้

[CodeMirror](https://codemirror.net) (MIT), [supabase-js](https://github.com/supabase/supabase-js) (MIT), ฟอนต์ Anuphan (OFL-1.1)
