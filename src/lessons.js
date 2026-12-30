import { toBreadboard } from './bb.js';
// บทเรียนเรียงจากง่ายไปยาก ตามลำดับที่ชุดเริ่มต้นและคอร์สทั่วไปใช้กัน ตำแหน่งและขาแยกตามบอร์ด
const U = b => b === 'uno';
const L = (id, color, x, y, rot = 0) => ({ id, type: 'led', color, x, y, rot }), R = (id, x, y, rot = 0, ohm = 220) => ({ id, type: 'resistor', ohm, x, y, rot }), P = (id, type, x, y, rot = 0, o = {}) => ({ id, type, x, y, rot, ...o });
const w = (...l) => l.join(' ').split(/\s+/).filter(Boolean).map(s => { const [a, b] = s.split('>'), f = k => k.includes(':') ? k : 'board:' + k; return { a: f(a), b: f(b) }; });
const lamp = (b, i, n, color) => U(b) ? [L('led' + n, color, 250 + i * 74, 50), R('r' + n, 258 + i * 74, 156, 1)] : [L('led' + n, color, 580, 100 + i * 76, 1), R('r' + n, 465, 108 + i * 76)];
const lampW = (b, n, pin) => U(b) ? `${pin}>r${n}:2 r${n}:1>led${n}:A` : `${pin}>r${n}:1 r${n}:2>led${n}:A`;
const gnd = b => U(b) ? 'GND1' : 'GND2', v5 = b => U(b) ? '5V' : 'VIN', baud = b => U(b) ? 9600 : 115200;
const chain = (b, n) => { const s = []; for (let i = n; i > 1; i--) s.push(`led${i}:K>led${i - 1}:K`); return U(b) ? s.join(' ') + ` led1:K>GND1` : s.join(' ') + ` led${n}:K>GND2`; };
const btn = b => U(b) ? P('btn1', 'button', 440, 150) : P('btn1', 'button', 470, 290), btnW = (b, k) => U(b) ? `${k}>btn1:2a btn1:1a>led1:K` : `${k}>btn1:1a btn1:2a>GND2`;
const btnAt = (b, i, x, y) => P('btn' + i, 'button', x, y);
const pot = b => U(b) ? P('pot1', 'pot', 350, 545, 2, { ohm: 10000, pos: 0.5 }) : P('pot1', 'pot', 80, 160, 3, { ohm: 10000, pos: 0.5 }), potW = b => U(b) ? 'A0>pot1:S 5V>pot1:2 GND2>pot1:1' : '34>pot1:S 3V3>pot1:2 GND1>pot1:1';
const sonar = b => U(b) ? [P('sonar1', 'sonar', 170, 90, 0, { cm: 60 })] : [P('sonar1', 'sonar', 76, 90, 0, { cm: 60 }), R('d1', 76, 210, 0, 1000), R('d2', 76, 270, 0, 2000)];
const sonarW = b => U(b) ? '5V>sonar1:VCC 12>sonar1:TRIG 11>sonar1:ECHO GND1>sonar1:GND' : 'VIN>sonar1:VCC 25>sonar1:TRIG sonar1:ECHO>d1:1 d1:2>26 d1:2>d2:2 d2:1>GND1 sonar1:GND>GND1';
const read = `// ส่งคลื่นเสียงแล้วจับเวลาที่สะท้อนกลับ คืนระยะเป็นเซนติเมตร
float readDistance() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long time = pulseIn(ECHO, HIGH);
  return time * 0.0343 / 2;
}
`;
const servoInc = b => U(b) ? '#include <Servo.h>' : '#include <ESP32Servo.h>';
export const LEVELS = ['เริ่มสั่งไฟ', 'รับค่าจากปุ่มและตัวปรับ', 'เสียง การเคลื่อนไหว และเซนเซอร์', 'รวมหลายอย่างเป็นชิ้นงาน'];
export const LESSONS = [
  { id: 'blink', lv: 0, name: 'ไฟกะพริบ', learn: 'pinMode, digitalWrite, delay', task: 'เปลี่ยนให้กะพริบเร็วขึ้นเป็นวินาทีละ 5 ครั้ง', make: b => { const p = U(b) ? 8 : 18; return { parts: lamp(b, 0, 1, 'red'), wires: w(lampW(b, 1, p), chain(b, 1)), code: `// ไฟ LED กะพริบทุก 1 วินาที
const int LED = ${p};

void setup() {
  pinMode(LED, OUTPUT);     // ขานี้ใช้จ่ายไฟออก
}

void loop() {
  digitalWrite(LED, HIGH);  // ไฟติด
  delay(1000);              // รอ 1000 มิลลิวินาที
  digitalWrite(LED, LOW);   // ไฟดับ
  delay(1000);
}
` }; } },
  { id: 'traffic', lv: 0, name: 'ไฟจราจร', learn: 'ใช้ LED หลายดวง และสร้างฟังก์ชันเอง', task: 'เพิ่มไฟเขียวกะพริบ 3 ครั้งก่อนเปลี่ยนเป็นไฟเหลือง', make: b => { const p = U(b) ? [10, 9, 8] : [21, 19, 18]; return { parts: ['red', 'yellow', 'green'].flatMap((c, k) => lamp(b, k, k + 1, c)), wires: w(...p.map((x, k) => lampW(b, k + 1, x)), chain(b, 3)), code: `// ไฟจราจร: แดง 3 วินาที เขียว 3 วินาที เหลือง 1 วินาที
const int RED = ${p[0]};
const int YELLOW = ${p[1]};
const int GREEN = ${p[2]};

void light(int r, int y, int g, int ms) {
  digitalWrite(RED, r);
  digitalWrite(YELLOW, y);
  digitalWrite(GREEN, g);
  delay(ms);
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  light(HIGH, LOW, LOW, 3000);
  light(LOW, LOW, HIGH, 3000);
  light(LOW, HIGH, LOW, 1000);
}
` }; } },
  { id: 'chase', lv: 0, name: 'ไฟวิ่ง', learn: 'อาร์เรย์ และลูป for', task: 'ทำให้ไฟวิ่งไปแล้ววิ่งกลับ', make: b => { const p = U(b) ? [11, 10, 9, 8] : [21, 19, 18, 5]; return { parts: ['red', 'yellow', 'green', 'blue'].flatMap((c, k) => lamp(b, k, k + 1, c)), wires: w(...p.map((x, k) => lampW(b, k + 1, x)), chain(b, 4)), code: `// ไฟวิ่งทีละดวง
int leds[] = {${p.join(', ')}};
const int COUNT = 4;

void setup() {
  for (int i = 0; i < COUNT; i++) {
    pinMode(leds[i], OUTPUT);
  }
}

void loop() {
  for (int i = 0; i < COUNT; i++) {
    digitalWrite(leds[i], HIGH);
    delay(150);
    digitalWrite(leds[i], LOW);
  }
}
` }; } },
  { id: 'binary', lv: 0, name: 'นับเลขฐานสองด้วยไฟ', learn: 'เลขฐานสอง หารเอาเศษด้วย % และหารด้วย /', task: 'ให้นับถอยหลังจาก 15 ถึง 0', make: b => { const p = U(b) ? [11, 10, 9, 8] : [21, 19, 18, 5]; return { parts: ['red', 'red', 'red', 'red'].flatMap((c, k) => lamp(b, k, k + 1, c)), wires: w(...p.map((x, k) => lampW(b, k + 1, x)), chain(b, 4)), code: `// นับ 0 ถึง 15 แสดงเป็นเลขฐานสอง 4 หลัก
int leds[] = {${[...p].reverse().join(', ')}};  // หลักที่ 1, 2, 4, 8

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(leds[i], OUTPUT);
  }
}

void loop() {
  for (int n = 0; n < 16; n++) {
    int x = n;
    for (int i = 0; i < 4; i++) {
      digitalWrite(leds[i], x % 2);  // เศษ 1 = ติด
      x = x / 2;
    }
    delay(500);
  }
}
` }; } },
  { id: 'fade', lv: 0, name: 'ไฟค่อย ๆ สว่าง', learn: 'PWM ด้วย analogWrite ค่า 0 ถึง 255', task: 'ทำให้ค่อย ๆ สว่างช้า ๆ แต่ดับเร็ว', make: b => { const p = U(b) ? 9 : 18; return { parts: lamp(b, 0, 1, 'yellow'), wires: w(lampW(b, 1, p), chain(b, 1)), code: `// ไฟค่อย ๆ สว่าง แล้วค่อย ๆ หรี่${U(b) ? '\n// ใช้ขาที่มีเครื่องหมาย ~ เท่านั้น' : ''}
const int LED = ${p};

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  for (int v = 0; v <= 255; v += 5) {
    analogWrite(LED, v);
    delay(20);
  }
  for (int v = 255; v >= 0; v -= 5) {
    analogWrite(LED, v);
    delay(20);
  }
}
` }; } },
  { id: 'rgb', lv: 0, name: 'ผสมสีด้วยไฟ RGB', learn: 'ผสมแม่สีแสง แดง เขียว น้ำเงิน', task: 'ผสมสีส้มและสีชมพูให้ได้', make: b => { const p = U(b) ? [11, 10, 9] : [21, 19, 18]; return { parts: U(b) ? [P('rgb1', 'rgb', 300, 46), R('r1', 230, 150, 1), R('r2', 308, 150, 1), R('r3', 386, 150, 1)] : [P('rgb1', 'rgb', 600, 180, 1), R('r1', 465, 100), R('r2', 465, 188), R('r3', 465, 270)], wires: w(...p.map((x, k) => `${x}>r${k + 1}:${U(b) ? 2 : 1} r${k + 1}:${U(b) ? 1 : 2}>rgb1:${'RGB'[k]}`), `rgb1:K>${gnd(b)}`), code: `// เปลี่ยนสีไฟ RGB
const int R_PIN = ${p[0]};
const int G_PIN = ${p[1]};
const int B_PIN = ${p[2]};

void color(int r, int g, int b) {
  analogWrite(R_PIN, r);
  analogWrite(G_PIN, g);
  analogWrite(B_PIN, b);
}

void setup() {
  pinMode(R_PIN, OUTPUT);
  pinMode(G_PIN, OUTPUT);
  pinMode(B_PIN, OUTPUT);
}

void loop() {
  color(255, 0, 0);      // แดง
  delay(1000);
  color(0, 255, 0);      // เขียว
  delay(1000);
  color(0, 0, 255);      // น้ำเงิน
  delay(1000);
  color(255, 255, 0);    // แดง + เขียว = เหลือง
  delay(1000);
  color(255, 0, 255);    // แดง + น้ำเงิน = ม่วงแดง
  delay(1000);
}
` }; } },
  { id: 'breadboard', lv: 0, bb: true, name: 'รู้จักเบรดบอร์ด', learn: 'ชี้ที่รู รูที่ต่อถึงกันจะสว่างขึ้น แล้วต่อไฟกะพริบบนเบรดบอร์ด', task: 'เพิ่ม LED อีกดวงบนเบรดบอร์ด ให้กะพริบสลับกัน', make: b => toBreadboard(LESSONS[0].make(b), b) },
  { id: 'button', lv: 1, name: 'กดปุ่มแล้วไฟติด', learn: 'digitalRead, INPUT_PULLUP, if และ else', task: 'กลับกัน ให้ไฟติดตลอด แต่ดับตอนกดปุ่ม', make: b => { const p = U(b) ? 8 : 18, k = U(b) ? 2 : 4; return { parts: [...lamp(b, 0, 1, 'green'), btn(b)], wires: w(lampW(b, 1, p), chain(b, 1), btnW(b, k)), code: `// กดปุ่มค้างไว้ ไฟติด ปล่อยแล้วไฟดับ
const int LED = ${p};
const int BUTTON = ${k};

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);  // ไม่กด = HIGH, กด = LOW
}

void loop() {
  if (digitalRead(BUTTON) == LOW) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
}
` }; } },
  { id: 'toggle', lv: 1, name: 'กดหนึ่งครั้งเปิด กดอีกครั้งปิด', learn: 'จำสถานะด้วยตัวแปร และตรวจจังหวะที่เพิ่งกด', task: 'นับจำนวนครั้งที่กด แล้วพิมพ์ออกทาง Serial Monitor', make: b => { const p = U(b) ? 8 : 18, k = U(b) ? 2 : 4; return { parts: [...lamp(b, 0, 1, 'blue'), btn(b)], wires: w(lampW(b, 1, p), chain(b, 1), btnW(b, k)), code: `// กดหนึ่งครั้งไฟติด กดอีกครั้งไฟดับ
const int LED = ${p};
const int BUTTON = ${k};

bool on = false;       // ตอนนี้ไฟติดอยู่หรือไม่
int lastState = HIGH;  // สถานะปุ่มรอบที่แล้ว

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  int state = digitalRead(BUTTON);
  if (lastState == HIGH && state == LOW) {  // เพิ่งกดลงไป
    on = !on;
    digitalWrite(LED, on);
  }
  lastState = state;
  delay(20);  // ปุ่มจริงมีสัญญาณเด้ง จึงต้องรอเล็กน้อย
}
` }; } },
  { id: 'logic', lv: 1, name: 'ปุ่มสองตัวกับตรรกะ', learn: 'เงื่อนไขหลายข้อด้วย && (และ) กับ || (หรือ)', task: 'เปลี่ยนให้กดปุ่มใดปุ่มหนึ่งไฟก็ติด', make: b => { const p = U(b) ? 8 : 18, [k, j] = U(b) ? [2, 3] : [4, 16]; return { parts: [...lamp(b, 0, 1, 'red'), ...(U(b) ? [btnAt(b, 1, 460, 160), btnAt(b, 2, 370, 160)] : [btnAt(b, 1, 470, 300), btnAt(b, 2, 470, 220)])], wires: w(lampW(b, 1, p), chain(b, 1), U(b) ? `${k}>btn1:2a ${j}>btn2:2a btn2:1a>led1:K btn1:1a>btn2:1b` : `${k}>btn1:1a ${j}>btn2:1a btn1:2a>GND2 btn2:2a>GND2`), code: `// ต้องกดสองปุ่มพร้อมกัน ไฟจึงติด
const int LED = ${p};
const int BUTTON_A = ${k};
const int BUTTON_B = ${j};

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON_A, INPUT_PULLUP);
  pinMode(BUTTON_B, INPUT_PULLUP);
}

void loop() {
  bool a = digitalRead(BUTTON_A) == LOW;
  bool b = digitalRead(BUTTON_B) == LOW;
  if (a && b) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
}
` }; } },
  { id: 'serial', lv: 1, name: 'คุยกับบอร์ดผ่าน Serial', learn: 'Serial.begin, println, available และ String', task: 'เพิ่มคำสั่ง blink ให้ไฟกะพริบ 5 ครั้ง', make: b => ({ parts: [], wires: [], code: `// พิมพ์ on หรือ off ในช่อง Serial Monitor แล้วกดส่ง
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);  // ไฟดวงเล็กบนบอร์ด
  Serial.begin(${baud(b)});
  Serial.println("พิมพ์ on หรือ off");
}

void loop() {
  if (Serial.available() > 0) {
    String cmd = Serial.readStringUntil('\\n');
    cmd.trim();
    if (cmd == "on") {
      digitalWrite(LED_BUILTIN, HIGH);
      Serial.println("เปิดไฟแล้ว");
    } else if (cmd == "off") {
      digitalWrite(LED_BUILTIN, LOW);
      Serial.println("ปิดไฟแล้ว");
    } else {
      Serial.println("ไม่รู้จักคำสั่ง " + cmd);
    }
  }
}
` }) },
  { id: 'pot', lv: 1, name: 'หมุนปรับความสว่าง', learn: 'analogRead และแปลงช่วงค่าด้วย map', task: 'ให้ไฟดับสนิทเมื่อหมุนต่ำกว่าครึ่ง', make: b => { const p = U(b) ? 9 : 18, a = U(b) ? 'A0' : '34', mx = U(b) ? 1023 : 4095; return { parts: [...lamp(b, 0, 1, 'yellow'), pot(b)], wires: w(lampW(b, 1, p), chain(b, 1), potW(b)), code: `// หมุนตัวต้านทานปรับค่าได้ แล้วไฟสว่างตาม
const int LED = ${p};
const int POT = ${a};

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(${baud(b)});
}

void loop() {
  int value = analogRead(POT);  // 0 ถึง ${mx}
  int bright = map(value, 0, ${mx}, 0, 255);
  analogWrite(LED, bright);

  Serial.print("ค่าที่อ่านได้ ");
  Serial.print(value);
  Serial.print("  ความสว่าง ");
  Serial.println(bright);
  delay(200);
}
` }; } },
  { id: 'ldr', lv: 1, name: 'ไฟกลางคืนอัตโนมัติ', learn: 'เซนเซอร์แสง LDR และวงจรแบ่งแรงดัน', task: 'ให้ไฟสว่างมากขึ้นเมื่อห้องมืดลง โดยใช้ analogWrite', make: b => { const p = U(b) ? 9 : 18, a = U(b) ? 'A0' : '34', lim = U(b) ? 500 : 2000; return { parts: [...lamp(b, 0, 1, 'white'), ...(U(b) ? [P('ldr1', 'ldr', 300, 560, 2, { pos: 0.8 }), R('r2', 430, 545, 0, 10000)] : [P('ldr1', 'ldr', 80, 130, 3, { pos: 0.8 }), R('r2', 76, 230, 0, 10000)])], wires: w(lampW(b, 1, p), chain(b, 1), U(b) ? '5V>ldr1:2 A0>ldr1:1 ldr1:1>r2:1 r2:2>GND3' : '3V3>ldr1:2 34>ldr1:1 ldr1:1>r2:2 r2:1>GND1'), code: `// มืดแล้วไฟติดเอง คลิกที่เซนเซอร์แสงเพื่อปรับความสว่างของห้อง
const int LED = ${p};
const int LDR = ${a};
const int DARK = ${lim};  // ต่ำกว่านี้ถือว่ามืด

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(${baud(b)});
}

void loop() {
  int light = analogRead(LDR);  // สว่างมาก ค่ามาก
  Serial.println(light);
  if (light < DARK) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(200);
}
` }; } },
  { id: 'buzzer', lv: 2, name: 'เล่นเพลงด้วยบัซเซอร์', learn: 'tone, noTone และใช้อาร์เรย์เก็บโน้ต', task: 'แต่งทำนองเพลงของตัวเอง', make: b => { const p = U(b) ? 8 : 18; return { parts: [U(b) ? P('buz1', 'buzzer', 330, 130) : P('buz1', 'buzzer', 500, 190, 1)], wires: w(`${p}>buz1:P buz1:N>${gnd(b)}`), code: `// เล่นโน้ต โด เร มี ฟา ซอล ลา ที โด
const int BUZZER = ${p};
int notes[] = {262, 294, 330, 349, 392, 440, 494, 523};  // ความถี่ (Hz)

void setup() {
  pinMode(BUZZER, OUTPUT);
}

void loop() {
  for (int i = 0; i < 8; i++) {
    tone(BUZZER, notes[i]);
    delay(300);
    noTone(BUZZER);
    delay(50);
  }
  delay(1500);
}
` }; } },
  { id: 'piano', lv: 2, name: 'เปียโนสามปุ่ม', learn: 'ใช้หลายปุ่มร่วมกับเสียง และ else if', task: 'เพิ่มเสียงสูงเมื่อกดสองปุ่มพร้อมกัน', make: b => { const z = U(b) ? 8 : 18, k = U(b) ? [4, 3, 2] : [17, 16, 4]; return { parts: U(b) ? [P('buz1', 'buzzer', 260, 110), ...[0, 1, 2].map(i => btnAt(b, i + 1, 350 + i * 76, 140))] : [P('buz1', 'buzzer', 500, 110, 1), ...[0, 1, 2].map(i => btnAt(b, i + 1, 480, 190 + i * 66))], wires: w(`${z}>buz1:P buz1:N>${gnd(b)}`, U(b) ? `btn1:1a>buz1:N btn2:1a>btn1:1b btn3:1a>btn2:1b` : 'btn1:2a>GND2 btn2:2a>GND2 btn3:2a>GND2', ...k.map((x, i) => `${x}>btn${i + 1}:${U(b) ? '2a' : '1a'}`)), code: `// กดแต่ละปุ่มได้เสียง โด เร มี
const int BUZZER = ${z};
const int KEY_C = ${k[0]};
const int KEY_D = ${k[1]};
const int KEY_E = ${k[2]};

void setup() {
  pinMode(BUZZER, OUTPUT);
  pinMode(KEY_C, INPUT_PULLUP);
  pinMode(KEY_D, INPUT_PULLUP);
  pinMode(KEY_E, INPUT_PULLUP);
}

void loop() {
  if (digitalRead(KEY_C) == LOW) {
    tone(BUZZER, 262);
  } else if (digitalRead(KEY_D) == LOW) {
    tone(BUZZER, 294);
  } else if (digitalRead(KEY_E) == LOW) {
    tone(BUZZER, 330);
  } else {
    noTone(BUZZER);
  }
  delay(10);
}
` }; } },
  { id: 'servo', lv: 2, name: 'หมุนเซอร์โวตามมือ', learn: '#include ไลบรารี, attach และ write มุม 0 ถึง 180', task: 'ให้เซอร์โวกวาดไปกลับเองโดยไม่ใช้ตัวปรับ', make: b => { const p = U(b) ? 9 : 18, a = U(b) ? 'A0' : '34', mx = U(b) ? 1023 : 4095; return { parts: [U(b) ? P('servo1', 'servo', 390, 110) : P('servo1', 'servo', 530, 190), pot(b)], wires: w(`${p}>servo1:S ${v5(b)}>servo1:V servo1:GND>${gnd(b)}`, potW(b)), code: `// หมุนตัวปรับค่าได้ แล้วแขนเซอร์โวหมุนตาม
${servoInc(b)}

const int POT = ${a};
Servo myServo;

void setup() {
  myServo.attach(${p});  // สายสัญญาณ (ส้ม) อยู่ที่ขา ${p}
}

void loop() {
  int value = analogRead(POT);
  int angle = map(value, 0, ${mx}, 0, 180);
  myServo.write(angle);
  delay(20);
}
` }; } },
  { id: 'sonar', lv: 2, name: 'วัดระยะด้วยคลื่นเสียง', learn: 'HC-SR04, pulseIn และฟังก์ชันที่คืนค่า', task: 'พิมพ์คำว่า "ใกล้" เมื่อระยะน้อยกว่า 20 เซนติเมตร', make: b => { const [t, e] = U(b) ? [12, 11] : [25, 26]; return { parts: sonar(b), wires: w(sonarW(b)), code: `// วัดระยะทาง คลิกที่เซนเซอร์เพื่อเลื่อนวัตถุเข้าออก${U(b) ? '' : '\n// ECHO ส่ง 5 V แต่ ESP32 รับได้ 3.3 V จึงใช้ตัวต้านทาน 2 ตัวแบ่งแรงดัน'}
const int TRIG = ${t};
const int ECHO = ${e};

${read}
void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.begin(${baud(b)});
}

void loop() {
  float cm = readDistance();
  Serial.print("ระยะ ");
  Serial.print(cm, 1);
  Serial.println(" ซม.");
  delay(300);
}
` }; } },
  { id: 'dht', lv: 2, name: 'วัดอุณหภูมิและความชื้น', learn: 'ไลบรารี DHT และตรวจค่าที่อ่านไม่ได้ด้วย isnan', task: 'เตือนว่า "ร้อนมาก" เมื่ออุณหภูมิเกิน 35 องศา', make: b => { const p = U(b) ? 7 : 4; return { parts: [U(b) ? P('dht1', 'dht', 330, 110, 0, { temp: 30, hum: 65 }) : P('dht1', 'dht', 520, 200, 1, { temp: 30, hum: 65 })], wires: w(`${v5(b) === 'VIN' ? '3V3' : '5V'}>dht1:VCC ${p}>dht1:DATA dht1:GND>${gnd(b)}`), code: `// อ่านอุณหภูมิและความชื้น คลิกที่เซนเซอร์เพื่อเปลี่ยนอากาศ
#include <DHT.h>

DHT dht(${p}, DHT11);

void setup() {
  Serial.begin(${baud(b)});
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("อ่านเซนเซอร์ไม่ได้");
  } else {
    Serial.print("อุณหภูมิ ");
    Serial.print(t);
    Serial.print(" C  ความชื้น ");
    Serial.print(h);
    Serial.println(" %");
  }
  delay(2000);  // DHT11 ต้องเว้นช่วงระหว่างอ่าน
}
` }; } },
  { id: 'lcd', lv: 2, name: 'แสดงข้อความบนจอ LCD', learn: 'จอ LCD แบบ I2C, setCursor และ print', task: 'ให้บรรทัดล่างนับถอยหลังจาก 10', make: b => ({ parts: [U(b) ? P('lcd1', 'lcd', 340, 110) : P('lcd1', 'lcd', 590, 170)], wires: w(U(b) ? 'SDA>lcd1:SDA SCL>lcd1:SCL' : '21>lcd1:SDA 22>lcd1:SCL', `${v5(b)}>lcd1:VCC lcd1:GND>${gnd(b)}`), code: `// จอ LCD 16 ตัวอักษร 2 บรรทัด ใช้ภาษาอังกฤษและตัวเลขเท่านั้น
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);      // ตัวที่ 0 บรรทัดที่ 0
  lcd.print("Hello, Arduino!");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Time: ");
  lcd.print(millis() / 1000);
  lcd.print(" s");
  delay(200);
}
` }) },
  { id: 'millis', lv: 3, name: 'ทำสองงานพร้อมกัน', learn: 'จับเวลาด้วย millis แทน delay', task: 'เพิ่ม LED ดวงที่สาม กะพริบทุก 2 วินาที', make: b => { const p = U(b) ? [9, 8] : [21, 18]; return { parts: ['red', 'blue'].flatMap((c, k) => lamp(b, k, k + 1, c)), wires: w(...p.map((x, k) => lampW(b, k + 1, x)), chain(b, 2)), code: `// ไฟสองดวงกะพริบคนละจังหวะ โดยไม่ใช้ delay
const int LED_A = ${p[0]};
const int LED_B = ${p[1]};

unsigned long lastA = 0;
unsigned long lastB = 0;
bool onA = false;
bool onB = false;

void setup() {
  pinMode(LED_A, OUTPUT);
  pinMode(LED_B, OUTPUT);
}

void loop() {
  unsigned long now = millis();
  if (now - lastA >= 1000) {  // ครบ 1 วินาที
    lastA = now;
    onA = !onA;
    digitalWrite(LED_A, onA);
  }
  if (now - lastB >= 300) {   // ครบ 0.3 วินาที
    lastB = now;
    onB = !onB;
    digitalWrite(LED_B, onB);
  }
}
` }; } },
  { id: 'reaction', lv: 3, name: 'เกมวัดความไว', learn: 'สุ่มด้วย random และจับเวลาเป็นมิลลิวินาที', task: 'บอกว่า "โกง" ถ้ากดค้างไว้ก่อนไฟติด', make: b => { const p = U(b) ? 8 : 18, k = U(b) ? 2 : 4; return { parts: [...lamp(b, 0, 1, 'green'), btn(b)], wires: w(lampW(b, 1, p), chain(b, 1), btnW(b, k)), code: `// ไฟติดเมื่อไร ให้รีบกดปุ่ม
const int LED = ${p};
const int BUTTON = ${k};

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(${baud(b)});
}

void loop() {
  Serial.println("เตรียมตัว...");
  delay(random(1000, 4000));  // รอแบบเดาไม่ได้
  digitalWrite(LED, HIGH);
  unsigned long start = millis();
  while (digitalRead(BUTTON) == HIGH) {
    // รอจนกว่าจะกด
  }
  unsigned long used = millis() - start;
  digitalWrite(LED, LOW);
  Serial.print("ใช้เวลา ");
  Serial.print(used);
  Serial.println(" ms");
  delay(1500);
}
` }; } },
  { id: 'parking', lv: 3, name: 'เซนเซอร์ถอยรถ', learn: 'รวมเซนเซอร์วัดระยะ บัซเซอร์ และ LED', task: 'เพิ่ม LED สีเขียวที่ติดเมื่อยังไกลพอ', make: b => { const [t, e] = U(b) ? [12, 11] : [25, 26], z = U(b) ? 7 : 19, p = U(b) ? 8 : 18; return { parts: [...sonar(b), ...(U(b) ? [L('led1', 'red', 314, 50), R('r1', 322, 156, 1), P('buz1', 'buzzer', 430, 130)] : [...lamp(b, 0, 1, 'red'), P('buz1', 'buzzer', 500, 250, 1)])], wires: w(sonarW(b), lampW(b, 1, p), U(b) ? 'led1:K>sonar1:GND' : 'led1:K>GND2', `${z}>buz1:P buz1:N>${U(b) ? 'led1:K' : 'GND2'}`), code: `// ยิ่งใกล้ยิ่งร้องถี่ คลิกที่เซนเซอร์แล้วเลื่อนวัตถุเข้ามา
const int TRIG = ${t};
const int ECHO = ${e};
const int BUZZER = ${z};
const int LED = ${p};

${read}
void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(LED, OUTPUT);
}

void loop() {
  float cm = readDistance();
  if (cm < 100) {
    digitalWrite(LED, HIGH);
    tone(BUZZER, 1000);
    delay(60);
    digitalWrite(LED, LOW);
    noTone(BUZZER);
    delay(cm * 6);  // ใกล้ = เว้นสั้น
  } else {
    delay(100);
  }
}
` }; } },
  { id: 'gate', lv: 3, name: 'ประตูอัตโนมัติ', learn: 'รวมเซนเซอร์วัดระยะกับเซอร์โว', task: 'ให้ประตูเปิดค้างไว้ 3 วินาทีก่อนปิด', make: b => { const [t, e] = U(b) ? [12, 11] : [25, 26], p = U(b) ? 9 : 18; return { parts: [...sonar(b), U(b) ? P('servo1', 'servo', 400, 110) : P('servo1', 'servo', 530, 190)], wires: w(sonarW(b), `${p}>servo1:S ${v5(b)}>servo1:V servo1:GND>${U(b) ? 'sonar1:GND' : 'GND2'}`), code: `// มีคนเข้าใกล้ ประตูเปิดเอง คลิกที่เซนเซอร์แล้วเลื่อนระยะ
${servoInc(b)}

const int TRIG = ${t};
const int ECHO = ${e};
Servo gate;

${read}
void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  gate.attach(${p});
}

void loop() {
  if (readDistance() < 30) {
    gate.write(90);  // เปิด
  } else {
    gate.write(0);   // ปิด
  }
  delay(100);
}
` }; } },
  { id: 'stopwatch', lv: 3, name: 'นาฬิกาจับเวลา', learn: 'รวมปุ่ม จอ LCD และ millis', task: 'เพิ่มปุ่มที่สองสำหรับตั้งเวลากลับเป็นศูนย์', make: b => { const k = U(b) ? 2 : 4; return { parts: U(b) ? [P('lcd1', 'lcd', 330, 100), btnAt(b, 1, 530, 230)] : [P('lcd1', 'lcd', 590, 130), btnAt(b, 1, 500, 280)], wires: w(U(b) ? 'SDA>lcd1:SDA SCL>lcd1:SCL' : '21>lcd1:SDA 22>lcd1:SCL', `${v5(b)}>lcd1:VCC lcd1:GND>${gnd(b)}`, U(b) ? `${k}>btn1:1a btn1:2a>GND2` : `${k}>btn1:1a btn1:2a>GND2`), code: `// กดเริ่ม กดอีกครั้งหยุด
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
const int BUTTON = ${k};

bool counting = false;
int lastState = HIGH;
unsigned long start = 0;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  lcd.init();
  lcd.backlight();
  lcd.print("Press to start");
}

void loop() {
  int state = digitalRead(BUTTON);
  if (lastState == HIGH && state == LOW) {
    counting = !counting;
    if (counting) {
      start = millis();
      lcd.clear();
      lcd.print("Counting");
    } else {
      lcd.setCursor(0, 0);
      lcd.print("Stopped ");
    }
  }
  lastState = state;
  if (counting) {
    lcd.setCursor(0, 1);
    lcd.print((millis() - start) / 1000.0, 1);
    lcd.print(" s");
  }
  delay(50);
}
` }; } },
  { id: 'weather', lv: 3, name: 'สถานีวัดอากาศ', learn: 'รวมเซนเซอร์ DHT11 กับจอ LCD', task: 'เพิ่มคำว่า HOT บนจอเมื่ออุณหภูมิเกิน 35 องศา', make: b => { const p = U(b) ? 2 : 4; return { parts: U(b) ? [P('lcd1', 'lcd', 330, 100), P('dht1', 'dht', 540, 250, 1, { temp: 30, hum: 65 })] : [P('lcd1', 'lcd', 590, 130), P('dht1', 'dht', 520, 270, 1, { temp: 30, hum: 65 })], wires: w(U(b) ? 'SDA>lcd1:SDA SCL>lcd1:SCL' : '21>lcd1:SDA 22>lcd1:SCL', `${v5(b)}>lcd1:VCC lcd1:GND>${gnd(b)} ${U(b) ? '5V' : '3V3'}>dht1:VCC ${p}>dht1:DATA dht1:GND>${U(b) ? 'GND2' : 'GND2'}`), code: `// แสดงอุณหภูมิและความชื้นบนจอ
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(${p}, DHT11);

void setup() {
  lcd.init();
  lcd.backlight();
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  lcd.clear();
  if (isnan(t) || isnan(h)) {
    lcd.print("Sensor error");
  } else {
    lcd.print("Temp: ");
    lcd.print(t, 1);
    lcd.write(223);  // เครื่องหมายองศาของจอ LCD
    lcd.print("C");
    lcd.setCursor(0, 1);
    lcd.print("Humidity: ");
    lcd.print(h, 0);
    lcd.print("%");
  }
  delay(2000);
}
` }; } },
];
// วงจรของบท แบบต่อตรงหรือบนเบรดบอร์ด (เลือกได้หลังบทเบรดบอร์ด)
export const canBB = l => LESSONS.indexOf(l) > LESSONS.findIndex(x => x.bb) && !l.bb && l.id !== 'serial';
export const makeLesson = (l, b, bb) => bb && canBB(l) ? toBreadboard(l.make(b), b) : l.make(b);
export const EMPTY = { parts: [], wires: [], code: 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n' };
