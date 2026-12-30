// ข้อมูลบอร์ด: ขา ตำแหน่ง แรงดัน และความสามารถของแต่ละขา (หน่วยพิกเซลในภาพ ระยะขา 16)
const P = 16;
const uno = (() => {
  const pins = [], add = (id, label, x, y, o) => pins.push({ id, label, x, y, ...o });
  [['SCL', 'SCL', 19], ['SDA', 'SDA', 18], ['AREF', 'AREF'], ['GND1', 'GND'], ['13', '13', 13], ['12', '12', 12], ['11', '~11', 11], ['10', '~10', 10], ['9', '~9', 9], ['8', '8', 8]].forEach(([i, l, g], k) => add(i, l, 118 + k * P, 16, { gpio: g, side: 't' }));
  [['7', '7', 7], ['6', '~6', 6], ['5', '~5', 5], ['4', '4', 4], ['3', '~3', 3], ['2', '2', 2], ['1', 'TX 1', 1], ['0', 'RX 0', 0]].forEach(([i, l, g], k) => add(i, l, 288 + k * P, 16, { gpio: g, side: 't' }));
  [['IOREF', 'IOREF'], ['RESET', 'RESET'], ['3V3', '3.3V'], ['5V', '5V'], ['GND2', 'GND'], ['GND3', 'GND'], ['VIN', 'Vin']].forEach(([i, l], k) => add(i, l, 188 + k * P, 214, { side: 'b' }));
  for (let k = 0; k < 6; k++) add('A' + k, 'A' + k, 320 + k * P, 214, { gpio: 14 + k, side: 'b' });
  return {
    id: 'uno', name: 'Arduino Uno', w: 420, h: 230, vcc: 5, adcMax: 1023, rout: 25, rpull: 35000, led: 13, pins,
    supply: { '5V': 5, '3V3': 3.3, IOREF: 5, VIN: 5 },
    pwm: g => [3, 5, 6, 9, 10, 11].includes(g), pwmHz: g => g === 5 || g === 6 ? 980 : 490,
    adc: g => g >= 14 && g <= 19, valid: g => g >= 0 && g <= 19, outOk: () => true, irq: g => g === 2 || g === 3,
    consts: { LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, SDA: 18, SCL: 19 },
  };
})();
const esp32 = (() => {
  const pins = [], L = ['EN', 'VP 36', 'VN 39', '34', '35', '32', '33', '25', '26', '27', '14', '12', '13', 'GND', 'VIN'], R = ['23', '22', 'TX 1', 'RX 3', '21', '19', '18', '5', '17', '16', '4', '2', '15', 'GND', '3V3'];
  const mk = (l, x, y, side, n) => { const g = /(\d+)$/.exec(l), pw = l === '3V3'; pins.push({ id: g && !pw ? g[1] : l === 'GND' ? 'GND' + n : l, label: l, x, y, side, gpio: g && !pw ? +g[1] : undefined }); };
  L.forEach((l, k) => mk(l, 14, 58 + k * P, 'l', 1)); R.forEach((l, k) => mk(l, 176, 58 + k * P, 'r', 2));
  const gp = pins.filter(p => p.gpio != null).map(p => p.gpio);
  const consts = { LED_BUILTIN: 2, A0: 36, A3: 39, A4: 32, A5: 33, A6: 34, A7: 35, A10: 4, A12: 2, A13: 15, A14: 13, A15: 12, A16: 14, A17: 27, A18: 25, A19: 26, SDA: 21, SCL: 22 };
  for (const g of gp) consts['GPIO_NUM_' + g] = g;
  return {
    id: 'esp32', name: 'ESP32 DevKit', w: 190, h: 330, vcc: 3.3, adcMax: 4095, rout: 40, rpull: 45000, led: 2, pins, supply: { VIN: 5, '3V3': 3.3 },
    pwm: g => g < 34, pwmHz: () => 1000, adc: g => [36, 39, 34, 35, 32, 33, 25, 26, 27, 14, 12, 13, 4, 2, 15, 0].includes(g),
    valid: g => gp.includes(g) || g === 0, outOk: g => g < 34, irq: () => true, consts,
  };
})();
export const BOARDS = { uno, esp32 };
