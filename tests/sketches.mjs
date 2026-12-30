// สเก็ตช์แนวที่พบในตำราและตัวอย่าง Arduino ต้องแปลผ่านและรันได้โดยไม่ล้ม ทั้งสองบอร์ดเมื่อขาใช้ได้
import { run } from './lang.mjs';
const K = {
BlinkWithoutDelay: `const int ledPin = LED_BUILTIN;
int ledState = LOW; unsigned long previousMillis = 0; const long interval = 1000;
void setup() { pinMode(ledPin, OUTPUT); }
void loop() { unsigned long currentMillis = millis(); if (currentMillis - previousMillis >= interval) { previousMillis = currentMillis; if (ledState == LOW) { ledState = HIGH; } else { ledState = LOW; } digitalWrite(ledPin, ledState); } }`,
Debounce: `const int buttonPin = 2; const int ledPin = 13; int ledState = HIGH; int buttonState; int lastButtonState = LOW; unsigned long lastDebounceTime = 0; unsigned long debounceDelay = 50;
void setup() { pinMode(buttonPin, INPUT); pinMode(ledPin, OUTPUT); digitalWrite(ledPin, ledState); }
void loop() { int reading = digitalRead(buttonPin); if (reading != lastButtonState) { lastDebounceTime = millis(); } if ((millis() - lastDebounceTime) > debounceDelay) { if (reading != buttonState) { buttonState = reading; if (buttonState == HIGH) { ledState = !ledState; } } } digitalWrite(ledPin, ledState); lastButtonState = reading; }`,
Fade: `int led = 9; int brightness = 0; int fadeAmount = 5;
void setup() { pinMode(led, OUTPUT); } void loop() { analogWrite(led, brightness); brightness = brightness + fadeAmount; if (brightness <= 0 || brightness >= 255) { fadeAmount = -fadeAmount; } delay(30); }`,
Smoothing: `const int numReadings = 10; int readings[numReadings]; int readIndex = 0; int total = 0; int average = 0; int inputPin = A0;
void setup() { Serial.begin(9600); for (int thisReading = 0; thisReading < numReadings; thisReading++) { readings[thisReading] = 0; } }
void loop() { total = total - readings[readIndex]; readings[readIndex] = analogRead(inputPin); total = total + readings[readIndex]; readIndex = readIndex + 1; if (readIndex >= numReadings) { readIndex = 0; } average = total / numReadings; Serial.println(average); delay(1); }`,
Calibration: `const int sensorPin = A0; int sensorValue = 0; int sensorMin = 1023; int sensorMax = 0;
void setup() { pinMode(13, OUTPUT); digitalWrite(13, HIGH); while (millis() < 5000) { sensorValue = analogRead(sensorPin); if (sensorValue > sensorMax) { sensorMax = sensorValue; } if (sensorValue < sensorMin) { sensorMin = sensorValue; } } digitalWrite(13, LOW); }
void loop() { sensorValue = analogRead(sensorPin); sensorValue = constrain(sensorValue, sensorMin, sensorMax); sensorValue = map(sensorValue, sensorMin, sensorMax, 0, 255); analogWrite(9, sensorValue); }`,
ArrayLoop: `int timer = 100; int ledPins[] = { 2, 7, 4, 6, 5, 3 }; int pinCount = 6;
void setup() { for (int thisPin = 0; thisPin < pinCount; thisPin++) { pinMode(ledPins[thisPin], OUTPUT); } }
void loop() { for (int thisPin = 0; thisPin < pinCount; thisPin++) { digitalWrite(ledPins[thisPin], HIGH); delay(timer); digitalWrite(ledPins[thisPin], LOW); } for (int thisPin = pinCount - 1; thisPin >= 0; thisPin--) { digitalWrite(ledPins[thisPin], HIGH); delay(timer); digitalWrite(ledPins[thisPin], LOW); } }`,
SwitchCase2: `void setup() { Serial.begin(9600); for (int thisPin = 2; thisPin < 7; thisPin++) { pinMode(thisPin, OUTPUT); } }
void loop() { if (Serial.available() > 0) { int inByte = Serial.read(); switch (inByte) { case 'a': digitalWrite(2, HIGH); break; case 'b': digitalWrite(3, HIGH); break; default: for (int thisPin = 2; thisPin < 7; thisPin++) { digitalWrite(thisPin, LOW); } } } }`,
ASCIITable: `void setup() { Serial.begin(9600); while (!Serial) { ; } Serial.println("ASCII Table ~ Character Map"); } int thisByte = 33;
void loop() { Serial.write(thisByte); Serial.print(", dec: "); Serial.print(thisByte); Serial.print(", hex: "); Serial.print(thisByte, HEX); Serial.print(", bin: "); Serial.println(thisByte, BIN); if (thisByte == 126) { while (true) { continue; } } thisByte++; }`,
StringToIntRGB: `String inString = ""; int currentColor = 0; int red, green, blue = 0;
void setup() { Serial.begin(9600); } void loop() { int inChar; if (Serial.available() > 0) { inChar = Serial.read(); } if (isDigit(inChar)) { inString += (char)inChar; } if (inChar == ',') { switch (currentColor) { case 0: red = inString.toInt(); inString = ""; break; case 1: green = inString.toInt(); inString = ""; break; } currentColor++; } if (inChar == '\\n') { blue = inString.toInt(); Serial.print("Red: "); Serial.print(red); Serial.print(", Green: "); Serial.println(green); inString = ""; currentColor = 0; } inChar = 0; }`,
SerialEvent: `String inputString = ""; bool stringComplete = false;
void setup() { Serial.begin(9600); inputString.reserve(200); } void serialEvent() { while (Serial.available()) { char inChar = (char)Serial.read(); inputString += inChar; if (inChar == '\\n') { stringComplete = true; } } } void loop() { serialEvent(); if (stringComplete) { Serial.println(inputString); inputString = ""; stringComplete = false; } }`,
Traffic: `#define RED 10
#define YELLOW 9
#define GREEN 8
void light(int r, int y, int g, int ms) { digitalWrite(RED, r); digitalWrite(YELLOW, y); digitalWrite(GREEN, g); delay(ms); }
void setup() { pinMode(RED, OUTPUT); pinMode(YELLOW, OUTPUT); pinMode(GREEN, OUTPUT); } void loop() { light(1,0,0,3000); light(0,0,1,3000); light(0,1,0,1000); }`,
Voltage: `void setup() { Serial.begin(9600); } void loop() { int sensorValue = analogRead(A0); float voltage = sensorValue * (5.0 / 1023.0); Serial.print("V = "); Serial.println(voltage, 3); delay(200); }`,
Interrupt: `const byte ledPin = 13; const byte interruptPin = 2; volatile byte state = LOW;
void setup() { pinMode(ledPin, OUTPUT); pinMode(interruptPin, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(interruptPin), blink, CHANGE); } void loop() { digitalWrite(ledPin, state); } void blink() { state = !state; }`,
SevenSeg: `const byte digits[10][7] = { {1,1,1,1,1,1,0},{0,1,1,0,0,0,0},{1,1,0,1,1,0,1},{1,1,1,1,0,0,1},{0,1,1,0,0,1,1},{1,0,1,1,0,1,1},{1,0,1,1,1,1,1},{1,1,1,0,0,0,0},{1,1,1,1,1,1,1},{1,1,1,1,0,1,1} };
int seg[7] = {2,3,4,5,6,7,8}; void show(int n) { for (int i = 0; i < 7; i++) digitalWrite(seg[i], digits[n][i]); } void setup() { for (int i = 0; i < 7; i++) pinMode(seg[i], OUTPUT); } void loop() { for (int n = 0; n < 10; n++) { show(n); delay(50); } }`,
Tasks: `struct Task { int pin; unsigned long every; unsigned long last; bool on; }; Task tasks[] = { {8, 100, 0, false}, {9, 250, 0, false} };
void setup() { for (auto &t : tasks) pinMode(t.pin, OUTPUT); } void loop() { unsigned long now = millis(); for (int i = 0; i < 2; i++) { Task &t = tasks[i]; if (now - t.last >= t.every) { t.last = now; t.on = !t.on; digitalWrite(t.pin, t.on ? HIGH : LOW); } } }`,
Morse: `const char* letters[] = { ".-", "-...", "-.-.", "-..", "." }; char ch; void setup() { pinMode(13, OUTPUT); Serial.begin(9600); } void flash(const char* seq) { int i = 0; while (seq[i] != '\\0') { digitalWrite(13, HIGH); if (seq[i] == '.') delay(20); else delay(60); digitalWrite(13, LOW); delay(20); i++; } } void loop() { ch = 'c'; if (ch >= 'a' && ch <= 'z') { flash(letters[ch - 'a']); } delay(100); }`,
};
const E = {
Ledc3: `const int ch = 0; void setup() { ledcSetup(ch, 5000, 8); ledcAttachPin(16, ch); } void loop() { for (int d = 0; d <= 255; d++) { ledcWrite(ch, d); delay(5); } }`,
Bubble: `int a[] = {5,3,9,1}; void sort(int *v, int n) { for (int i = 0; i < n - 1; i++) for (int j = 0; j < n - i - 1; j++) if (v[j] > v[j+1]) { int t = v[j]; v[j] = v[j+1]; v[j+1] = t; } } void setup() { Serial.begin(115200); sort(a, 4); for (int x : a) Serial.printf("%d ", x); } void loop() { delay(10); }`,
Button: `const int btn = GPIO_NUM_4; const int led = GPIO_NUM_5; void IRAM_ATTR onPress() {} void setup() { Serial.begin(115200); pinMode(btn, INPUT_PULLUP); pinMode(led, OUTPUT); attachInterrupt(btn, onPress, FALLING); } void loop() { digitalWrite(led, !digitalRead(btn)); vTask(); delay(10); } void vTask() { static uint32_t n = 0; n++; }`,
};
let bad = 0, n = 0; const go = (name, src, board) => { n++; const t = performance.now(), r = run(src, { board, ms: 6000, at: (t, m) => t % 1000 === 0 && m.send('a12,3,4\n') }); if (r.err) { bad++; console.log('✗', board, name, r.line, r.err); } else console.log(`${board} ${name}: 6 วินาทีจำลอง ใช้ ${Math.round(performance.now() - t)} ms${r.warns.length ? ' | ' + r.warns[0] : ''}`); };
for (const k in K) { go(k, K[k], 'uno'); if (!/9|10|\b8\b|\b7\b/.test(k + K[k].match(/pinMode.*|ledPins.*|led = \d+/g))) go(k, K[k], 'esp32'); } for (const k in E) go(k, E[k], 'esp32');
console.log(`สเก็ตช์ ${n} รัน ผิดพลาด ${bad}`); if (bad) process.exitCode = 1;
