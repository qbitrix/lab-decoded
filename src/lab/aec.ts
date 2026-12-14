// BMSCE Analog Electronic Circuits lab (26EC3IPAEC) — the experiments of the lab manual,
// laid out on the bench breadboard with the instruments wired exactly as in the lab.
import type { Condition, ExperimentDef, Step, ViewName, NodeId } from './types';

const GROUP = 'AEC Lab — BMSCE 26EC3IPAEC';

// rail hole that sits next to a breadboard column (rails have gaps after every 5 holes)
function ri(col: number) {
  const g = Math.floor((col - 2) / 6), k = (col - 2) % 6;
  if (col < 2 || k > 4 || g > 4) throw new Error(`no rail hole at column ${col}`);
  return g * 5 + k + 1;
}
const GND = (c: number) => `rail:T-:${ri(c)}`; // top blue rail = ground
const VCC = (c: number) => `rail:T+:${ri(c)}`; // top red rail = +supply
const BGND = (c: number) => `rail:B-:${ri(c)}`; // bottom blue rail (ground, or −VEE in the class B amplifier)
const bb = (c: number, r: string) => `bb:${c}:${r}`;

const C = (a: NodeId, b: NodeId): Condition => ({ connect: [a, b] });
const set = (setting: string, min?: number, max?: number): Condition => ({ setting, min, max });
const eq = (setting: string, v: string | number | boolean): Condition => ({ setting, eq: v });
const all = (...c: Condition[]): Condition => ({ all: c });
const rec = (n: number): Condition => ({ recorded: n });
const manual: Condition = { manual: true };
function S(id: string, title: string, explain: string, instruction: string, targets: string[], view: ViewName, done: Condition, hint?: string): Step {
  return { id, title, explain, instruction, targets, view, done, hint };
}

const BLACK = '#222', RED = '#c62828', BLUE = '#2f86c9', GREEN = '#2f9a4e', YEL = '#e0a100';
const JOIN_GROUNDS = { a: 'rail:T-:25', b: 'rail:B-:25', color: BLACK };

// ── shared steps ─────────────────────────────────────────────
const supplyA = (id: string, plus: NodeId, volts: number, what: string): Step =>
  S(
    id,
    `Power supply A → ${what}`,
    'The DC regulated power supply has two floating outputs, A and B. “Floating” means neither terminal is earthed — you decide which point is 0 V by where you clip the black (−) lead.',
    `Clip supply A’s red (+) lead to ${plus.startsWith('rail:T+') ? 'the top red (+) rail' : `column ${plus.split(':')[1]}`} and its black (−) lead to the top blue (−) ground rail. Then turn the VOLTAGE A knob to ${volts} V (scroll on the knob).`,
    ['rps.jack.a+', 'rps.a+', plus, 'rps.jack.a-', 'rps.a-', 'rps.knob.a'],
    'bench',
    all(C('rps.a+', plus), C('rps.a-', 'rail:T-:1'), set('rps.a', volts - 0.1, volts + 0.1)),
    'Clip leads lie in front of the supply: red = +, black = −. Click a clip, then a hole.',
  );
const fgTo = (id: string, node: NodeId, explain = 'The generator’s red clip carries the signal into the circuit; the black clip is the generator’s earth and must go to circuit ground.'): Step =>
  S(id, 'Generator → input', explain, `Connect the generator’s red clip to column ${node.split(':')[1]} and its black clip to the top blue (−) ground rail.`, ['fg.bnc.out', 'fg.out', node, 'fg.gnd'], 'bench', all(C('fg.out', node), C('fg.gnd', 'rail:T-:1')));
const probes = (id: string, ch1: NodeId, ch2: NodeId, l1: string, l2: string, explain: string): Step =>
  S(
    id,
    'Connect the CRO probes',
    explain,
    `CH1 probe tip → ${l1} (column ${ch1.split(':')[1]}); CH2 probe tip → ${l2} (column ${ch2.split(':')[1]}). Both probe ground clips go to the blue ground rail.`,
    ['scope.ch1', 'scope.ch2', 'scope.ch1.gnd', 'scope.ch2.gnd', ch1, ch2],
    'bench',
    all(C('scope.ch1', ch1), C('scope.ch2', ch2), C('scope.ch1.gnd', 'rail:T-:1'), C('scope.ch2.gnd', 'rail:T-:1')),
  );
const scopeDC = (id: string, extra = ''): Step =>
  S(
    id,
    'Set up the CRO',
    'DC coupling shows the true voltage including any DC level — essential when the whole point is a DC shift or a clipping level. Dual mode shows both channels; Auto Level freezes the trace.',
    `Press Mono/Dual for Dual, set CH1 and CH2 to DC coupling, and press AUTO LEVEL. ${extra}Pick Volts/Div so the waveform fills most of the screen.`,
    ['scope.btn.mono', 'scope.btn.ch1acdc', 'scope.btn.ch2acdc', 'scope.btn.autolevel', 'scope.knob.ch1', 'scope.knob.ch2', 'scope.knob.timediv'],
    'scope',
    all(eq('scope.dual', true), eq('scope.ch1.coupling', 'DC'), eq('scope.ch2.coupling', 'DC'), eq('scope.autoLevel', true)),
  );
const finish = (id: string, explain: string): Step => S(id, 'Results and lab record', explain, 'Open Analysis to compare your readings with the simulated curves, then press “Generate lab record”.', [], 'bench', manual);

// ═══════════════════════════════════════════════════════════
// 1A  Diode as a switch
// ═══════════════════════════════════════════════════════════
export const AEC_1A: ExperimentDef = {
  schema: 1,
  id: 'aec-1a-diode-switch',
  group: GROUP,
  title: '1A · Diode as a switch (red, white and blue LEDs)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'Raise a DC supply from 0 V and watch a diode and LED switch ON. Measure VD1, VLED and VR1, check KVL, swap LED colours and reverse the diode.',
  aim: 'To understand the working of a diode as a switch.',
  apparatus: ['Silicon diode 1N4007 (or BY127)', 'LEDs: red, white, blue', 'Resistor 1 kΩ', 'Variable DC regulated power supply 0–10 V', 'Digital multimeter', 'Breadboard and wires'],
  theory:
    'A diode conducts (switch ON) only when forward biased by more than its cut-in voltage Vγ (≈0.6–0.7 V for silicon). Reverse biased, it blocks (switch OFF). An LED is a diode too, but its forward voltage depends on the colour, because the photon energy depends on the band gap: red ≈ 1.8 V, white/blue ≈ 2.6–3.2 V. With D1, the LED and R1 in series, the same current flows through all three and KVL gives V1 = VD1 + VLED + VR1, so I = VR1 / R1.',
  components: [
    { id: 'D1', kind: 'D', part: '1N4007', a: bb(4, 'c'), b: bb(8, 'c') },
    { id: 'LED1', kind: 'D', part: 'LED-red', a: bb(8, 'e'), b: bb(12, 'e') },
    { id: 'R1', kind: 'R', value: 1000, a: bb(12, 'a'), b: GND(12) },
  ],
  initial: { rps: { a: 0, b: 0 } },
  record: [
    { key: 'part:LED1', label: 'LED' },
    { key: 'rpsA', label: 'V1 (V)' },
    { key: 'v:D1', label: 'VD1 (V)' },
    { key: 'v:LED1', label: 'VLED (V)' },
    { key: 'v:R1', label: 'VR1 (V)' },
    { key: 'ir:R1', label: 'I (mA)' },
  ],
  analysis: {
    tabs: ['iv'],
    iv: [
      { title: 'Current vs supply voltage', sweep: { key: 'rpsA', from: 0, to: 10, points: 51 }, x: { key: 'rpsA', label: 'V1 (V)' }, y: { key: 'ir:R1', label: 'I (mA)' } },
      { title: 'LED forward characteristic', sweep: { key: 'rpsA', from: 0, to: 10, points: 51 }, x: { key: 'v:LED1', label: 'VLED (V)' }, y: { key: 'ir:R1', label: 'I (mA)' } },
      { title: 'Diode D1 forward characteristic', sweep: { key: 'rpsA', from: 0, to: 10, points: 51 }, x: { key: 'v:D1', label: 'VD1 (V)' }, y: { key: 'ir:R1', label: 'I (mA)' } },
    ],
    expect: [{ label: 'VD1 when ON', value: '≈ 0.6–0.7 V' }, { label: 'Red LED', value: '≈ 1.8 V' }, { label: 'White / blue LED', value: '≈ 2.6–3 V' }],
  },
  steps: [
    S('a1', 'Know the circuit', 'Think of D1 as a one-way valve. Current can only flow anode → cathode (towards the silver band), and only once the forward voltage passes about 0.6 V.', 'D1 (1N4007) runs from column 4 to column 8, band at column 8. The red LED runs from column 8 to column 12. R1 = 1 kΩ goes from column 12 down to the blue ground rail. Click the parts to see them.', ['comp:D1', 'comp:LED1', 'comp:R1'], 'breadboard', manual),
    supplyA('a2', bb(4, 'a'), 0, 'diode anode'),
    S('a3', 'Raise V1 slowly', 'Nothing lights at first: the diode and LED together need about 0.6 + 1.8 ≈ 2.4 V before current flows. Below that both are OFF switches.', 'Turn VOLTAGE A up in small steps. Watch for the moment the red LED starts to glow — note V1. Stop at 5 V.', ['rps.knob.a', 'comp:LED1'], 'bench', set('rps.a', 4.9, 5.1)),
    S('a4', 'Measure VD1', 'A multimeter on DC volts reads the voltage between its red and black leads. Across a conducting silicon diode it reads about 0.6–0.7 V, whatever the supply voltage.', 'Set the multimeter to V⎓. Red lead to column 4 (anode), black lead to column 8 (cathode).', ['dmm.dial', 'dmm.v', 'dmm.com', bb(4, 'b'), bb(8, 'b')], 'bench', all(eq('dmm.mode', 'DCV'), C('dmm.v', bb(4, 'a')), C('dmm.com', bb(8, 'a')))),
    S('a5', 'Record V1 from 0 to 10 V', 'Recording at several voltages shows the switching: below ≈2.4 V the current is zero; above it VD1 and VLED barely change while VR1 takes all the extra voltage.', 'Record readings at V1 = 1, 2, 3, 5, 8 and 10 V. Move the multimeter across LED1 and R1 too if you like — the record stores all three voltages each time.', ['rps.knob.a'], 'bench', rec(6), 'Check KVL on every row: V1 = VD1 + VLED + VR1.'),
    S('a6', 'White and blue LEDs', 'Blue and white LEDs need more voltage: higher-energy (shorter wavelength) light needs a wider band gap, so the forward voltage is higher.', 'Click LED1 and change Part to the white LED, set V1 = 5 V and record. Repeat with the blue LED.', ['comp:LED1', 'rps.knob.a'], 'bench', all({ has: { kind: 'D', part: 'LED-blue', leads: [] } }, rec(8))),
    S('a7', 'Reverse the diode (switch OFF)', 'Reverse biased, D1 blocks: no current flows, the LED goes dark and the whole supply voltage appears across D1 (VD1 ≈ −V1). This is the OFF state of the switch.', 'Click D1 and press Flip so the band is at column 4. Record one reading at 5 V.', ['comp:D1'], 'breadboard', all({ has: { kind: 'D', part: '1N4007', leads: [bb(8, 'a'), bb(4, 'a')] } }, rec(9))),
    finish('a8', 'Answer the manual’s questions: the diode is ON when forward biased above ≈0.6 V, OFF when reverse biased or below cut-in. The LED is ON only when current flows through the series path, i.e. when V1 exceeds VD1 + VLED.'),
  ],
  quiz: {
    pre: [
      { q: 'A silicon diode starts to conduct noticeably at about…', options: ['0.6–0.7 V', '0.2 V', '1.8 V', '5 V'], answer: 0, why: 'The cut-in voltage of silicon is ≈0.6–0.7 V; germanium is ≈0.2–0.3 V.' },
      { q: 'Which LED colour has the highest forward voltage?', options: ['Blue', 'Red', 'Infrared', 'All the same'], answer: 0, why: 'Shorter wavelength means higher photon energy, so a wider band gap and higher VF.' },
      { q: 'Why is R1 needed in series with the LED?', options: ['To limit the current', 'To increase the brightness', 'To make it AC', 'It is not needed'], answer: 0, why: 'Without a resistor the exponential diode current would rise until the LED burns out.' },
      { q: 'The diode band marks the…', options: ['Cathode', 'Anode', 'Gate', 'Either end'], answer: 0, why: 'The band is the cathode; conventional current flows towards it.' },
    ],
    post: [
      { q: 'V1 = 5 V, VD1 = 0.65 V, VLED = 1.8 V. What is the current through R1 = 1 kΩ?', options: ['2.55 mA', '5 mA', '1.8 mA', '0.65 mA'], answer: 0, why: 'VR1 = 5 − 0.65 − 1.8 = 2.55 V, so I = 2.55 V / 1 kΩ.' },
      { q: 'With D1 reversed, the voltage across D1 is about…', options: ['The full supply voltage', '0.7 V', '0 V', '1.8 V'], answer: 0, why: 'No current flows, so R1 and the LED drop nothing and D1 takes all of V1.' },
      { q: 'Above the turn-on point, increasing V1 mostly increases…', options: ['VR1', 'VD1', 'VLED', 'Nothing'], answer: 0, why: 'Diode voltages rise only logarithmically with current; the resistor takes the extra voltage.' },
      { q: 'The red LED lights at V1 ≈ 2.4 V. Why not at 1.8 V?', options: ['D1 also needs ≈0.6 V', 'The LED is faulty', 'R1 drops 1.8 V', 'The supply is AC'], answer: 0, why: 'Both junctions are in series, so their turn-on voltages add.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: bb(4, 'a'), color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'dmm.v', b: bb(4, 'b'), color: RED },
    { a: 'dmm.com', b: bb(8, 'b'), color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 1B  Transistor as a switch
// ═══════════════════════════════════════════════════════════
export const AEC_1B: ExperimentDef = {
  schema: 1,
  id: 'aec-1b-transistor-switch',
  group: GROUP,
  title: '1B · Transistor as a switch (BC107 inverter)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'Drive a BC107 from a 20 Vpp square wave: see the inverted output on the CRO at 1 kHz, then slow to 1–2 Hz and watch the LED blink.',
  aim: 'To understand the working of a transistor as a switch.',
  apparatus: ['NPN transistor BC107', 'Resistors 68 kΩ (RB), 1 kΩ (RC), 330 Ω', 'Red LED', 'Square-wave generator', 'Fixed 5 V supply', 'CRO'],
  theory:
    'Design (manual): ICsat = 5 mA, VCC = 5 V, hfe = 125 → IBmax = ICsat/hfe = 40 µA. Choose IB = 65 µA to make sure of saturation: RB = (Vin − VBE)/IB = (5 − 0.7)/65 µA ≈ 66 kΩ → 68 kΩ. RC = VCC/ICsat = 1 kΩ. When the input is HIGH the transistor saturates (VCE ≈ 0.1–0.2 V): the switch is closed and the output is LOW. When the input is LOW (or negative) the transistor is cut off: the switch is open, the collector rises and current flows through RC, the 330 Ω and the LED, which lights. Output = NOT input: an inverter.',
  components: [
    { id: 'Q1', kind: 'Q', part: 'BC107', e: bb(15, 'd'), b: bb(16, 'd'), c: bb(17, 'd') },
    { id: 'RB', kind: 'R', value: 68e3, a: bb(10, 'b'), b: bb(16, 'b') },
    { id: 'RC', kind: 'R', value: 1000, a: VCC(17), b: bb(17, 'a') },
    { id: 'R2', kind: 'R', value: 330, a: bb(17, 'e'), b: bb(17, 'f') },
    { id: 'LED1', kind: 'D', part: 'LED-red', a: bb(17, 'j'), b: BGND(17) },
  ],
  initial: {
    rps: { a: 0, b: 0 },
    fg: { waveform: 'square', rangeIdx: 3, vernier: 0.333, amp: 0.5, atten: 0, offset: 0 },
    wires: [{ a: bb(15, 'a'), b: GND(15), color: BLACK }, JOIN_GROUNDS],
  },
  record: [
    { key: 'f', label: 'f (Hz)' },
    { key: 'ch1max', label: 'Vin high (V)' },
    { key: 'ch1min', label: 'Vin low (V)' },
    { key: 'ch2max', label: 'Vout high (V)' },
    { key: 'ch2min', label: 'Vout low (V)' },
  ],
  analysis: {
    vin: 'scope.ch1',
    vout: 'scope.ch2',
    tabs: ['waves', 'transfer'],
    waves: [{ node: 'scope.ch1', label: 'Vin (square)' }, { node: 'scope.ch2', label: 'Vout (collector)' }],
    expect: [{ label: 'Vout when input HIGH', value: '≈ 0.1 V (saturated)' }, { label: 'Vout when input LOW', value: '≈ 2.5 V (LED path loads the collector)' }],
  },
  steps: [
    S('b1', 'Know the circuit', 'Base current through RB switches a 25× larger collector current. The emitter is already tied to ground and the two ground rails are joined (green/black jumpers).', 'Q1 is a BC107 in columns 15 (E), 16 (B), 17 (C). RB = 68 kΩ feeds the base from the input at column 10. RC = 1 kΩ goes from the + rail to the collector. The 330 Ω and LED go from the collector to the bottom ground rail.', ['comp:Q1', 'comp:RB', 'comp:RC', 'comp:R2', 'comp:LED1'], 'breadboard', manual),
    supplyA('b2', 'rail:T+:1', 5, 'VCC rail'),
    fgTo('b3', bb(10, 'a')),
    S('b4', 'Square wave, 20 Vpp, 1 kHz', 'A big ±10 V square wave drives the transistor hard into saturation on the HIGH half and firmly into cut-off on the LOW half — a clean switch.', 'FUNCTION → Square, RANGE 3K with FREQUENCY ≈ 1 kHz, AMPLITUDE up to about 20 Vpp (ATTEN 0 dB).', ['fg.btn.function', 'fg.btn.range', 'fg.knob.freq', 'fg.knob.amp'], 'fg', all(eq('fg.waveform', 'square'), set('fg.freq', 900, 1100), set('fg.vpp', 16, 20.5), eq('fg.atten', 0))),
    probes('b5', bb(10, 'c'), bb(17, 'c'), 'the input', 'the collector', 'CH1 shows what you apply; CH2 shows the collector — the transistor’s output.'),
    scopeDC('b6', 'Use 5 V/div on CH1 and 2 V/div on CH2, 0.5 ms/div. '),
    S('b7', 'Observe the inverter', 'When Vin is HIGH, IB ≈ (10 − 0.7)/68k ≈ 140 µA, far more than needed: Q1 saturates and the collector sits near 0.1 V. When Vin is LOW, Q1 is OFF and the collector rises. The output is the input upside-down.', 'Compare the two traces, then press “Record reading”.', ['scope.screen'], 'scope', rec(1)),
    S('b8', 'Slow down to 1–2 Hz', 'At 1–2 Hz you can see the switching with your eyes: the LED is ON while the input is LOW (transistor OFF) and OFF while the input is HIGH (transistor ON).', 'Press RANGE until the LCD shows 3, then set FREQUENCY to about 1–2 Hz. Watch the LED blink, then record a reading.', ['fg.btn.range', 'fg.knob.freq', 'comp:LED1'], 'breadboard', all(set('fg.freq', 0.5, 2.5), rec(2))),
    finish('b9', 'Transistor ON (saturated) when the base is driven HIGH: VCE ≈ 0.1 V, LED OFF. Transistor OFF (cut-off) when the input is LOW or negative: no IC, the collector is pulled up and the LED is ON.'),
  ],
  quiz: {
    pre: [
      { q: 'With ICsat = 5 mA and hfe = 125, the minimum base current for saturation is…', options: ['40 µA', '5 mA', '625 mA', '4 µA'], answer: 0, why: 'IBmax = ICsat / hfe = 5 mA / 125 = 40 µA.' },
      { q: 'In saturation, VCE is about…', options: ['0.1–0.2 V', 'VCC', 'VCC/2', '0.7 V'], answer: 0, why: 'Both junctions are forward biased and the transistor behaves like a closed switch.' },
      { q: 'A transistor switch with output at the collector behaves as a…', options: ['NOT gate (inverter)', 'Buffer', 'AND gate', 'Amplifier with gain 1'], answer: 0, why: 'High input → low output and vice versa.' },
      { q: 'Why choose IB larger than IC/hfe?', options: ['To guarantee saturation despite hfe spread', 'To heat the transistor', 'To reduce speed', 'It must be equal'], answer: 0, why: 'Overdriving the base makes sure the switch is fully ON for any transistor of that type.' },
    ],
    post: [
      { q: 'The LED is ON when…', options: ['The input is LOW (transistor OFF)', 'The input is HIGH', 'Always', 'Never'], answer: 0, why: 'With Q1 off, current flows through RC into the LED branch.' },
      { q: 'Why is Vout HIGH only about 2.5 V, not 5 V?', options: ['The LED branch draws current through RC', 'The transistor is broken', 'The supply is 2.5 V', 'The CRO loads it'], answer: 0, why: 'RC, the 330 Ω and the LED form a divider from VCC.' },
      { q: 'What does RB = 68 kΩ do?', options: ['Limits the base current', 'Sets the collector current', 'Sets the frequency', 'Protects the LED'], answer: 0, why: 'IB = (Vin − VBE)/RB.' },
      { q: 'Why slow the input to 1–2 Hz?', options: ['So the eye can see the LED switch', 'Because 1 kHz damages the LED', 'To increase the gain', 'To measure hfe'], answer: 0, why: 'At 1 kHz the LED flickers too fast to see; at 1–2 Hz it visibly blinks.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: 'rail:T+:1', color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'fg.out', b: bb(10, 'a'), color: RED },
    { a: 'fg.gnd', b: 'rail:T-:3', color: BLACK },
    { a: 'scope.ch1', b: bb(10, 'c'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:5', color: BLACK },
    { a: 'scope.ch2', b: bb(17, 'c'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:18', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 2A  Zener reverse characteristics
// ═══════════════════════════════════════════════════════════
export const AEC_2A: ExperimentDef = {
  schema: 1,
  id: 'aec-2a-zener-characteristics',
  group: GROUP,
  title: '2A · Zener diode reverse characteristics',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'Reverse-bias a Zener through 1 kΩ and an ammeter, raise the supply, and plot IZ against VZ to find the breakdown voltage.',
  aim: 'To understand the working of a Zener diode in reverse bias.',
  apparatus: ['Zener diode (4.7 V)', 'Variable power supply 0–30 V', 'Ammeter 0–100 mA', 'Resistor 1 kΩ', 'Multimeter'],
  theory:
    'Reverse biased, a Zener passes almost no current until the voltage reaches its breakdown (Zener) voltage VZ. Past that point the current rises steeply while the voltage across the diode stays nearly constant — the property used for voltage regulation. The 1 kΩ resistor limits the current: IZ = (VS − VZ)/R. The slope of the curve in breakdown gives the dynamic resistance rz = ΔVZ/ΔIZ.',
  components: [
    { id: 'R1', kind: 'R', value: 1000, a: bb(6, 'c'), b: bb(10, 'c') },
    { id: 'Z1', kind: 'D', part: 'Z4.7', a: GND(10), b: bb(10, 'a') },
  ],
  initial: { rps: { a: 0, b: 0 } },
  record: [
    { key: 'rpsA', label: 'VS (V)' },
    { key: 'vr:Z1', label: 'VZ (V)' },
    { key: 'am', label: 'IZ (mA)' },
  ],
  analysis: {
    tabs: ['iv'],
    iv: [{ title: 'Zener reverse characteristic', sweep: { key: 'rpsA', from: 0, to: 15, points: 61 }, x: { key: 'vr:Z1', label: 'VZ (V)' }, y: { key: 'am', label: 'IZ (mA)' } }],
    expect: [{ label: 'Breakdown voltage VZ', value: '≈ 4.7 V' }],
  },
  steps: [
    S('z1', 'Know the circuit', 'The Zener is reversed on purpose: its cathode (band) is at the positive side, so it is reverse biased.', 'R1 = 1 kΩ runs from column 6 to column 10. Z1 stands between column 10 (cathode, band) and the ground rail (anode).', ['comp:R1', 'comp:Z1'], 'breadboard', manual),
    S('z2', 'Supply A → column 3', 'The supply feeds the ammeter, so all the current that reaches the Zener passes through the meter first.', 'Clip supply A’s red lead to column 3 and its black lead to the ground rail.', ['rps.a+', 'rps.a-', bb(3, 'a')], 'bench', all(C('rps.a+', bb(3, 'a')), C('rps.a-', 'rail:T-:1'))),
    S('z3', 'Ammeter in series', 'An ammeter must be in series — the current has to flow through it. Its red (+) terminal goes towards the supply.', 'Clip the ammeter’s red (+) lead to column 3 and its black (−) lead to column 6.', ['am.+', 'am.-', bb(3, 'b'), bb(6, 'a')], 'bench', all(C('am.+', bb(3, 'a')), C('am.-', bb(6, 'a')))),
    S('z4', 'Multimeter across the Zener', 'A voltmeter goes in parallel. With red on the cathode it reads the reverse voltage VZ directly.', 'Multimeter on V⎓: red lead to column 10, black lead to the ground rail.', ['dmm.dial', 'dmm.v', 'dmm.com', bb(10, 'e')], 'bench', all(eq('dmm.mode', 'DCV'), C('dmm.v', bb(10, 'a')), C('dmm.com', 'rail:T-:1'))),
    S('z5', 'Raise VS and record', 'Below VZ almost all of VS appears across the Zener and IZ ≈ 0. Above it VZ hardly moves while IZ climbs — take closer readings around the knee.', 'Record at VS = 1, 2, 3, 4, 4.5, 5, 6, 8, 10 and 12 V (VOLTAGE A knob).', ['rps.knob.a', 'am.lcd'], 'bench', rec(8), 'Watch the ammeter display beside the multimeter.'),
    finish('z6', 'Plot IZ against VZ, mark the knee as VZ and compute rz = ΔVZ/ΔIZ from two points in breakdown.'),
  ],
  quiz: {
    pre: [
      { q: 'A Zener is normally used in…', options: ['Reverse bias, in breakdown', 'Forward bias', 'Cut-off only', 'As a switch only'], answer: 0, why: 'Its useful property is the constant breakdown voltage in reverse bias.' },
      { q: 'How is an ammeter connected?', options: ['In series', 'In parallel', 'Across the supply', 'Either way'], answer: 0, why: 'It must carry the current it measures.' },
      { q: 'Why is the 1 kΩ resistor needed?', options: ['To limit the Zener current', 'To raise VZ', 'To make the circuit AC', 'It is optional'], answer: 0, why: 'In breakdown the Zener current would otherwise rise without limit.' },
      { q: 'Below breakdown, the reverse current is…', options: ['Nearly zero', 'Very large', 'Equal to VS/R', 'Negative'], answer: 0, why: 'Only a tiny leakage current flows.' },
    ],
    post: [
      { q: 'VS = 10 V, VZ = 4.8 V, R = 1 kΩ. IZ is about…', options: ['5.2 mA', '10 mA', '4.8 mA', '1 mA'], answer: 0, why: 'IZ = (10 − 4.8)/1000.' },
      { q: 'Dynamic resistance rz is found from…', options: ['ΔVZ/ΔIZ in breakdown', 'VZ/IZ at any point', 'VS/IZ', 'The forward curve'], answer: 0, why: 'It is the slope of the breakdown region.' },
      { q: 'Beyond breakdown, raising VS mostly increases…', options: ['The voltage across R', 'VZ', 'Nothing', 'The leakage only'], answer: 0, why: 'VZ stays nearly constant, so R takes the extra voltage.' },
      { q: 'What limits how far you may raise IZ?', options: ['The Zener’s power rating PZ = VZ·IZ', 'The ammeter colour', 'The breadboard', 'Nothing'], answer: 0, why: 'Exceeding the power rating overheats the junction.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: bb(3, 'a'), color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'am.+', b: bb(3, 'b'), color: RED },
    { a: 'am.-', b: bb(6, 'a'), color: BLACK },
    { a: 'dmm.v', b: bb(10, 'e'), color: RED },
    { a: 'dmm.com', b: 'rail:T-:10', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 2B  Zener voltage regulator
// ═══════════════════════════════════════════════════════════
export const AEC_2B: ExperimentDef = {
  schema: 1,
  id: 'aec-2b-zener-regulator',
  group: GROUP,
  title: '2B · Zener as a voltage regulator (line and load regulation)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'A 4.7 V Zener with a 100 Ω series resistor holds the load voltage steady while you change the load (250 Ω–2 kΩ) and the input (8–12 V).',
  aim: 'To understand the working of a Zener diode as a voltage regulator.',
  apparatus: ['Zener diode 4.7 V', 'Variable power supply 0–30 V', 'Resistors 100 Ω (R2), 1 kΩ', 'Load RL 250 Ω–2 kΩ (DRB)', 'Multimeter'],
  theory:
    'Design (manual): V₀ = 5 V, IL = 20 mA, IZmin = 5 mA, IZmax = 80 mA. R2min = (Vinmax − VZ)/(IZmax + IL) = (12 − 5)/100 mA = 70 Ω; R2max = (Vinmin − VZ)/(IZmin + IL) = (8 − 5)/25 mA = 120 Ω → R2 = 100 Ω. RL = V₀/IL = 250 Ω, varied 250 Ω–2 kΩ. The Zener absorbs whatever current the load does not take, so VL stays ≈ VZ. Load regulation: Vin fixed, vary RL. Line regulation: RL fixed, vary Vin. %Regulation = (VNL − VFL)/VFL × 100.',
  components: [
    { id: 'R2', kind: 'R', value: 100, a: bb(3, 'c'), b: bb(8, 'c') },
    { id: 'Z1', kind: 'D', part: 'Z4.7', a: GND(8), b: bb(8, 'a') },
    { id: 'RL', kind: 'R', value: 1000, a: bb(12, 'a'), b: GND(12), adjustable: true },
  ],
  initial: { rps: { a: 0, b: 0 } },
  record: [
    { key: 'rpsA', label: 'Vin (V)' },
    { key: 'val:RL', label: 'RL (Ω)' },
    { key: 'v:RL', label: 'VL (V)' },
    { key: 'ir:RL', label: 'IL (mA)' },
  ],
  analysis: {
    tabs: ['iv'],
    iv: [
      { title: 'Load regulation (Vin as set)', sweep: { key: 'val:RL', from: 50, to: 2000, points: 40 }, x: { key: 'val:RL', label: 'RL (Ω)' }, y: { key: 'v:RL', label: 'VL (V)' } },
      { title: 'Line regulation (RL as set)', sweep: { key: 'rpsA', from: 0, to: 14, points: 57 }, x: { key: 'rpsA', label: 'Vin (V)' }, y: { key: 'v:RL', label: 'VL (V)' } },
    ],
    expect: [{ label: 'Regulated output', value: '≈ 4.7–4.9 V' }],
  },
  steps: [
    S('r1', 'Know the circuit', 'R2 drops the difference between Vin and VZ. The Zener and the load are in parallel, so the load sees VZ.', 'R2 = 100 Ω runs from column 3 to column 8. Z1 stands from column 8 (cathode) to ground. The load RL is at column 12 — not connected yet.', ['comp:R2', 'comp:Z1', 'comp:RL'], 'breadboard', manual),
    supplyA('r2', bb(3, 'a'), 10, 'input'),
    S('r3', 'Connect the load', 'A jumper from column 8 to column 12 puts RL in parallel with the Zener.', 'Draw a wire from any hole in column 8 to any hole in column 12.', [bb(8, 'd'), bb(12, 'd')], 'breadboard', C(bb(8, 'a'), bb(12, 'a'))),
    S('r4', 'Multimeter across the load', 'You are measuring the regulated output, VL.', 'Multimeter on V⎓: red to column 12, black to the ground rail.', ['dmm.dial', 'dmm.v', 'dmm.com', bb(12, 'c')], 'bench', all(eq('dmm.mode', 'DCV'), C('dmm.v', bb(12, 'a')), C('dmm.com', 'rail:T-:1'))),
    S('r5', 'Load regulation', 'Lower RL means more load current. The Zener gives up current to the load so VL hardly changes — until IZ would drop below IZmin; then regulation is lost.', 'Keep Vin = 10 V. Click RL and set it to 250 Ω, 500 Ω, 1 kΩ, 1.5 kΩ and 2 kΩ, recording each time.', ['comp:RL'], 'breadboard', rec(5)),
    S('r6', 'Line regulation', 'Raising Vin pushes more current through R2, but the Zener soaks it up, so VL stays put.', 'Set RL back to 1 kΩ. Record at Vin = 8, 9, 10, 11 and 12 V.', ['rps.knob.a', 'comp:RL'], 'bench', all(set('val:RL', 990, 1010), rec(10))),
    finish('r7', 'Plot VL against RL and VL against Vin. Compute % load regulation and the line regulation ΔVL/ΔVin.'),
  ],
  quiz: {
    pre: [
      { q: 'In a Zener shunt regulator, the Zener is connected…', options: ['In parallel with the load', 'In series with the load', 'In series with the supply only', 'Not at all'], answer: 0, why: 'It clamps the load voltage to VZ.' },
      { q: 'R2min is chosen to protect against…', options: ['IZ exceeding IZmax at the highest Vin', 'Low output voltage', 'Oscillation', 'Reverse polarity'], answer: 0, why: 'R2min = (Vinmax − VZ)/(IZmax + IL).' },
      { q: 'Load regulation is measured by…', options: ['Varying RL at fixed Vin', 'Varying Vin at fixed RL', 'Varying temperature', 'Shorting the Zener'], answer: 0, why: 'That is the definition.' },
      { q: 'For IL = 20 mA at 5 V, RL is…', options: ['250 Ω', '100 Ω', '1 kΩ', '20 Ω'], answer: 0, why: 'RL = V₀/IL = 5/0.02.' },
    ],
    post: [
      { q: 'Why does VL collapse for very small RL?', options: ['IZ drops to zero and the Zener stops regulating', 'R2 burns out', 'The Zener breaks down more', 'Vin falls'], answer: 0, why: 'All of the current through R2 goes to the load, so the Zener leaves breakdown.' },
      { q: 'Vin = 10 V, VZ = 4.8 V, R2 = 100 Ω, RL = 1 kΩ. IZ ≈…', options: ['47 mA', '52 mA', '4.8 mA', '100 mA'], answer: 0, why: 'IR2 = 5.2/100 = 52 mA, IL = 4.8 mA, IZ = 52 − 4.8 ≈ 47 mA.' },
      { q: 'A good regulator has line regulation close to…', options: ['0', '1', '100 %', '∞'], answer: 0, why: 'Ideally VL does not change at all with Vin.' },
      { q: 'Which part dissipates the most power at Vin = 12 V with no load?', options: ['The Zener', 'RL', 'The multimeter', 'None'], answer: 0, why: 'All of the current (≈72 mA) goes through the Zener at ≈4.8 V ≈ 0.35 W.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: bb(3, 'a'), color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: bb(8, 'd'), b: bb(12, 'd'), color: GREEN },
    { a: 'dmm.v', b: bb(12, 'c'), color: RED },
    { a: 'dmm.com', b: 'rail:T-:12', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 3  Diode clipping circuits
// ═══════════════════════════════════════════════════════════
export const AEC_3: ExperimentDef = {
  schema: 1,
  id: 'aec-3-clippers',
  group: GROUP,
  title: '3 · Diode clipping circuits (positive, negative, double-ended)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'Clip a 10 V-peak sine with BY127 diodes and DC references from the power supply. See each output on the CRO and its transfer characteristic in X-Y mode.',
  aim: 'To test diode clipping circuits (single and double ended) for peak clipping.',
  apparatus: ['Diodes BY127 × 2', 'Resistor 10 kΩ', 'DC regulated power supply (two outputs)', 'Audio signal generator', 'CRO with probes'],
  theory:
    'Design: R = √(Rr × Rf) = √(1 MΩ × 100 Ω) = 10 kΩ. In a shunt clipper the diode sits across the output in series with a reference VR. Positive peak clipper: diode anode at the output, cathode at +VR → output limited to VR + Vγ (VR = 2.5 V gives ≈3 V). Negative peak clipper: diode reversed with −VR → output limited to −(VR + Vγ). A double-ended clipper uses both: with VR1 = VR2 = 3 V the output stays within ≈ ±3.6 V. With both references positive (VR1 > VR2) the output is held between VR2 − Vγ and VR1 + Vγ. In X-Y mode (input on CH2 = X, output on CH1 = Y) the CRO draws the transfer characteristic directly: slope 1 where the diodes are off, flat where they clip.',
  components: [
    { id: 'R1', kind: 'R', value: 10e3, a: bb(4, 'c'), b: bb(10, 'c') },
    { id: 'D1', kind: 'D', part: 'BY127', a: bb(10, 'd'), b: bb(15, 'd') },
    { id: 'D2', kind: 'D', part: 'BY127', a: bb(10, 'f'), b: bb(10, 'e') },
  ],
  initial: { rps: { a: 0, b: 0 }, fg: { waveform: 'sine', rangeIdx: 3, vernier: 0.333, amp: 0.5, atten: 0, offset: 0 } },
  record: [
    { key: 'rpsA', label: 'VR1 (V)' },
    { key: 'rpsB', label: 'VR2 (V)' },
    { key: 'ch2pp', label: 'Vin (Vpp)' },
    { key: 'ch1max', label: 'Vo max (V)' },
    { key: 'ch1min', label: 'Vo min (V)' },
  ],
  analysis: {
    vin: 'scope.ch2',
    vout: 'scope.ch1',
    tabs: ['waves', 'transfer'],
    waves: [{ node: 'scope.ch2', label: 'Input (CH2 / X)' }, { node: 'scope.ch1', label: 'Output (CH1 / Y)' }],
    expect: [{ label: 'Positive clipper, VR = 2.5 V', value: 'Vo max ≈ 3 V' }, { label: 'Double-ended, ±3 V', value: 'Vo ≈ ±3.5 V' }],
  },
  steps: [
    S('c1', 'Know the circuit', 'R1 = 10 kΩ carries the input to the output node at column 10. D1 (anode at the output) clips positive peaks against supply A; D2 (cathode at the output) clips negative peaks against supply B. A diode whose reference is not connected does nothing.', 'R1 runs from column 4 (input) to column 10 (output). D1 goes from column 10 to column 15, band at 15. D2 bridges the centre gap in column 10, band on the top half.', ['comp:R1', 'comp:D1', 'comp:D2'], 'breadboard', manual),
    fgTo('c2', bb(4, 'a')),
    S('c3', 'Sine, 10 V peak, 1 kHz', 'A large input (20 Vpp) makes the clipping obvious — the output follows the input only until a diode turns on.', 'FUNCTION → Sine, FREQUENCY ≈ 1 kHz, AMPLITUDE ≈ 20 Vpp, ATTEN 0 dB.', ['fg.btn.function', 'fg.knob.freq', 'fg.knob.amp'], 'fg', all(eq('fg.waveform', 'sine'), set('fg.freq', 900, 1100), set('fg.vpp', 17, 20.5), eq('fg.atten', 0))),
    probes('c4', bb(10, 'a'), bb(4, 'e'), 'the output', 'the input', 'On the 801C, CH2 is the X input in X-Y mode, so the input goes on CH2 and the output on CH1 — the X-Y trace is then Vout against Vin.'),
    scopeDC('c5', 'Use 5 V/div on both channels and 0.5 ms/div. '),
    S('c6', 'Positive peak clipper (VR1 = 2.5 V)', 'D1 turns on when Vout exceeds VR1 + Vγ = 2.5 + 0.5 ≈ 3 V. Above that the output is held; the extra voltage drops across R1.', 'Clip supply A red (+) to column 15 and black (−) to the ground rail. Set VOLTAGE A = 2.5 V. Record a reading.', ['rps.a+', 'rps.a-', bb(15, 'a'), 'rps.knob.a'], 'bench', all(C('rps.a+', bb(15, 'a')), C('rps.a-', 'rail:T-:1'), set('rps.a', 2.4, 2.6), rec(1))),
    S('c7', 'Transfer characteristic (X-Y)', 'In X-Y mode the spot moves to (Vin, Vout). A 45° line means Vout = Vin; the flat part is the clipping level, and the corner is where D1 turns on.', 'Press X-Y on the CRO. Compare with the Transfer tab in Analysis.', ['scope.btn.xy'], 'scope', eq('scope.xy', true)),
    S('c8', 'Negative peak clipper (VR2 = 2.5 V)', 'Now only D2 works: its anode sits at −VR2, so it turns on when Vout falls below −(VR2 + Vγ) ≈ −3 V.', 'Unclip supply A from column 15. Clip supply B black (−) to column 10 on the bottom half (e.g. 10h) and red (+) to the ground rail. Set VOLTAGE B = 2.5 V and record.', ['rps.a+', 'rps.b-', 'rps.b+', bb(10, 'h'), 'rps.knob.b'], 'bench', all({ not: C('rps.a+', bb(15, 'a')), text: 'unclip supply A’s red lead from column 15' }, C('rps.b-', bb(10, 'h')), C('rps.b+', 'rail:T-:1'), set('rps.b', 2.4, 2.6), rec(2))),
    S('c9', 'Double-ended, VR1 = VR2 = 3 V', 'With both diodes active the output is trapped between about −3.5 V and +3.5 V: a symmetrical “slicer”.', 'Re-clip supply A (+ to column 15, − to ground). Set A = 3 V and B = 3 V. Record.', ['rps.a+', 'rps.knob.a', 'rps.knob.b'], 'bench', all(C('rps.a+', bb(15, 'a')), C('rps.b-', bb(10, 'h')), set('rps.a', 2.9, 3.1), set('rps.b', 2.9, 3.1), rec(3))),
    S('c10', 'Double-ended, VR1 > VR2, both positive', 'Flip supply B so D2’s anode is at +VR2. The output now sits in a window between VR2 − Vγ ≈ 2.5 V and VR1 + Vγ ≈ 6.5 V.', 'Swap supply B’s leads: red (+) to column 10 bottom half, black (−) to ground. Set A = 6 V, B = 3 V and record.', ['rps.b+', 'rps.b-', 'rps.knob.a', 'rps.knob.b'], 'bench', all(C('rps.b+', bb(10, 'h')), C('rps.b-', 'rail:T-:1'), set('rps.a', 5.9, 6.1), set('rps.b', 2.9, 3.1), rec(4))),
    finish('c11', 'For each circuit sketch input, output and transfer characteristic and compare the clipping levels with VR ± Vγ.'),
  ],
  quiz: {
    pre: [
      { q: 'A positive shunt clipper with VR = 2.5 V clips at about…', options: ['3 V', '2.5 V', '0.5 V', '10 V'], answer: 0, why: 'Clipping level = VR + Vγ ≈ 2.5 + 0.5.' },
      { q: 'Why R = 10 kΩ?', options: ['Geometric mean of diode Rr and Rf', 'Any value works', 'To make it a filter', 'To match the CRO'], answer: 0, why: '√(1 MΩ × 100 Ω) = 10 kΩ balances the on and off states.' },
      { q: 'In X-Y mode, a slope-1 line means…', options: ['Vout = Vin (diodes off)', 'Clipping', 'A phase shift', 'No input'], answer: 0, why: 'The output simply follows the input.' },
      { q: 'A double-ended clipper limits…', options: ['Both peaks', 'Only the positive peak', 'Only the frequency', 'The DC level'], answer: 0, why: 'One diode per polarity.' },
    ],
    post: [
      { q: 'With VR1 = 6 V and VR2 = +3 V the output stays between about…', options: ['2.5 V and 6.5 V', '−3 V and 6 V', '0 and 10 V', '±3.5 V'], answer: 0, why: 'VR2 − Vγ to VR1 + Vγ.' },
      { q: 'Where does the clipped-off voltage go?', options: ['Across R1', 'Into the CRO', 'Into the diode as heat only', 'It disappears'], answer: 0, why: 'The diode holds Vout, so R1 drops Vin − Vout.' },
      { q: 'The corner of the transfer curve tells you…', options: ['The input level at which the diode turns on', 'The frequency', 'R1', 'The CRO gain'], answer: 0, why: 'Below the corner the diode is off, above it on.' },
      { q: 'If the clipping level is 0.5 V higher than VR + 0.5, a likely reason is…', options: ['Higher diode current gives higher Vγ', 'Wrong R1 colour', 'AC coupling', 'Nothing'], answer: 0, why: 'At the peak several mA flow, so the diode drop rises towards 0.7–0.9 V.' },
    ],
  },
  solution: [
    { a: 'fg.out', b: bb(4, 'a'), color: RED },
    { a: 'fg.gnd', b: 'rail:T-:2', color: BLACK },
    { a: 'scope.ch1', b: bb(10, 'a'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:7', color: BLACK },
    { a: 'scope.ch2', b: bb(4, 'e'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:4', color: BLACK },
    { a: 'rps.a+', b: bb(15, 'a'), color: RED },
    { a: 'rps.a-', b: 'rail:T-:15', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 4  Clamping circuits
// ═══════════════════════════════════════════════════════════
export const AEC_4: ExperimentDef = {
  schema: 1,
  id: 'aec-4-clampers',
  group: GROUP,
  title: '4 · Diode clamping circuits (positive and negative, with reference)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'Shift a 4 Vpp square wave up or down with a 1 µF capacitor and a BY127, with and without a 1 V reference. The shape stays the same — only the DC level moves.',
  aim: 'To test positive and negative clamping circuits.',
  apparatus: ['Diode BY127', 'Capacitor 1 µF', 'Resistor 10 kΩ', 'Audio signal generator', 'Regulated power supply 0–30 V', 'CRO with probes'],
  theory:
    'Design: RC ≫ T. With T = 1 ms take RC = 10T = 10 ms; R = 10 kΩ → C = 1 µF. On one half-cycle the diode conducts and charges C to nearly the input peak; on the other half the diode is off and C (which cannot discharge quickly through 10 kΩ) adds its voltage to the input. Positive clamper (diode anode to ground/VR, cathode to the output): the lowest point of the output is held at VR − Vγ, so the wave is pushed up. Negative clamper (diode reversed): the highest point is held at VR + Vγ. The peak-to-peak value and period are unchanged — only a DC shift.',
  components: [
    { id: 'C1', kind: 'C', value: 1e-6, a: bb(4, 'c'), b: bb(9, 'c') },
    { id: 'R1', kind: 'R', value: 10e3, a: bb(9, 'a'), b: GND(9) },
    { id: 'D1', kind: 'D', part: 'BY127', a: bb(14, 'd'), b: bb(9, 'd') },
  ],
  initial: { rps: { a: 0, b: 0 }, fg: { waveform: 'square', rangeIdx: 3, vernier: 0.333, amp: 0.2, atten: 0, offset: 0 } },
  record: [
    { key: 'rpsA', label: 'VR (V)' },
    { key: 'ch1max', label: 'Vin max (V)' },
    { key: 'ch1min', label: 'Vin min (V)' },
    { key: 'ch2max', label: 'Vo max (V)' },
    { key: 'ch2min', label: 'Vo min (V)' },
  ],
  analysis: {
    vin: 'scope.ch1',
    vout: 'scope.ch2',
    tabs: ['waves'],
    waves: [{ node: 'scope.ch1', label: 'Input' }, { node: 'scope.ch2', label: 'Output' }],
    expect: [{ label: 'Positive clamper, no reference', value: 'Vo ≈ −0.6 V to +3.4 V' }, { label: 'Positive, VR = 1 V', value: 'Vo min ≈ +0.4 V' }],
  },
  steps: [
    S('k1', 'Know the circuit', 'The capacitor is in series with the signal; the diode and the 10 kΩ go across the output. Column 14 is the reference node for the diode.', 'C1 = 1 µF runs from column 4 (input) to column 9 (output). R1 = 10 kΩ goes from column 9 to ground. D1 runs from column 14 (anode) to column 9 (cathode, band).', ['comp:C1', 'comp:R1', 'comp:D1'], 'breadboard', manual),
    fgTo('k2', bb(4, 'a')),
    S('k3', 'Square wave, 4 Vpp, 1 kHz', 'A square wave makes the DC shift easy to read: both flat levels move by the same amount.', 'FUNCTION → Square, FREQUENCY ≈ 1 kHz, AMPLITUDE ≈ 4 Vpp, ATTEN 0 dB.', ['fg.btn.function', 'fg.knob.freq', 'fg.knob.amp'], 'fg', all(eq('fg.waveform', 'square'), set('fg.freq', 900, 1100), set('fg.vpp', 3.6, 4.4), eq('fg.atten', 0))),
    probes('k4', bb(4, 'e'), bb(9, 'e'), 'the input', 'the output', 'CH1 = input, CH2 = output, as in the manual.'),
    scopeDC('k5', 'Use 1 V/div on both channels so you can see the shift. '),
    S('k6', 'Positive clamper, no reference', 'With the anode at 0 V the diode conducts whenever the output tries to go below −0.6 V, so the bottom of the output is clamped there and the whole wave moves up by about 1.4 V.', 'Draw a wire from column 14 to the ground rail. Record a reading.', [bb(14, 'a'), 'rail:T-:11'], 'bench', all(C(bb(14, 'a'), 'rail:T-:1'), rec(1))),
    S('k7', 'Positive clamper, VR = 1 V', 'The reference lifts the clamp level: the output minimum is now VR − Vγ ≈ 0.4 V.', 'Remove the column-14 ground wire. Clip supply A red (+) to column 14 and black (−) to ground; set VOLTAGE A = 1 V. Record.', ['rps.a+', 'rps.a-', bb(14, 'b'), 'rps.knob.a'], 'bench', all({ not: C(bb(14, 'a'), 'rail:T-:1'), text: 'remove the wire from column 14 to ground' }, C('rps.a+', bb(14, 'a')), C('rps.a-', 'rail:T-:1'), set('rps.a', 0.9, 1.1), rec(2))),
    S('k8', 'Negative clamper, VR = 1 V', 'Reversed, the diode stops the output going above VR + Vγ ≈ 1.6 V, so the wave is pushed down.', 'Click D1 and press Flip (band now at column 14). Record.', ['comp:D1'], 'breadboard', all({ has: { kind: 'D', leads: [bb(9, 'a'), bb(14, 'a')] } }, rec(3))),
    S('k9', 'Negative clamper, no reference', 'With the reference at 0 V, the top of the output sits at +0.6 V and the bottom at about −3.4 V.', 'Unclip supply A and put the wire from column 14 to ground back. Record.', ['rps.a+', bb(14, 'a')], 'bench', all(C(bb(14, 'a'), 'rail:T-:1'), rec(4))),
    finish('k10', 'For all four circuits the peak-to-peak value and period equal the input’s; only the DC level changes. Compare the clamp levels with VR ± Vγ.'),
  ],
  quiz: {
    pre: [
      { q: 'A clamper changes the signal’s…', options: ['DC level', 'Peak-to-peak value', 'Frequency', 'Shape'], answer: 0, why: 'It only adds a DC shift.' },
      { q: 'Why must RC ≫ T?', options: ['So C barely discharges during one cycle', 'To filter the signal', 'To raise the frequency', 'To protect the CRO'], answer: 0, why: 'Otherwise the flat tops sag and the shift is lost.' },
      { q: 'Which CRO coupling must be used?', options: ['DC', 'AC', 'GND', 'Either'], answer: 0, why: 'AC coupling would remove the very DC shift you want to see.' },
      { q: 'With T = 1 ms, RC = 10T and R = 10 kΩ, C is…', options: ['1 µF', '10 µF', '0.1 µF', '100 µF'], answer: 0, why: 'C = 10 ms / 10 kΩ.' },
    ],
    post: [
      { q: 'A positive clamper with no reference holds the output minimum at about…', options: ['−0.6 V', '0 V', '+0.6 V', '−2 V'], answer: 0, why: 'The diode conducts once the output goes one Vγ below its anode (0 V).' },
      { q: 'Input 4 Vpp. The output of any clamper is…', options: ['4 Vpp', '8 Vpp', '2 Vpp', '0 Vpp'], answer: 0, why: 'Peak-to-peak is unchanged.' },
      { q: 'Negative clamper, VR = 1 V: the output maximum is about…', options: ['1.6 V', '−1.6 V', '1 V', '4 V'], answer: 0, why: 'VR + Vγ.' },
      { q: 'Where is a clamper used?', options: ['Restoring the DC level of a video signal', 'Rectifying mains', 'Filtering audio', 'Biasing an LED'], answer: 0, why: 'DC restoration in TVs is the classic example.' },
    ],
  },
  solution: [
    { a: 'fg.out', b: bb(4, 'a'), color: RED },
    { a: 'fg.gnd', b: 'rail:T-:2', color: BLACK },
    { a: 'scope.ch1', b: bb(4, 'e'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:3', color: BLACK },
    { a: 'scope.ch2', b: bb(9, 'e'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:8', color: BLACK },
    { a: bb(14, 'a'), b: 'rail:T-:11', color: BLACK },
  ],
};

// ── the common-emitter stage shared by experiments 5 and 6 (approach 1) ──
const ceStage = (q: 'SL100' | 'BC107', r1: number, r2: number, rc: number) => [
  { id: 'Q1', kind: 'Q' as const, part: q, e: bb(15, 'd'), b: bb(16, 'd'), c: bb(17, 'd') },
  { id: 'R1', kind: 'R' as const, value: r1, a: VCC(16), b: bb(16, 'a') },
  { id: 'RC', kind: 'R' as const, value: rc, a: VCC(17), b: bb(17, 'a') },
  { id: 'R2', kind: 'R' as const, value: r2, a: bb(16, 'j'), b: BGND(16) },
];
const CE_JUMPERS = [{ a: bb(15, 'e'), b: bb(15, 'f'), color: GREEN }, { a: bb(16, 'e'), b: bb(16, 'f'), color: GREEN }, JOIN_GROUNDS];
const vceCheck = (id: string): Step =>
  S(id, 'Check the DC operating point', 'Before applying any signal the manual asks for VCE ≈ VCC/2 = 5 V. Centring the Q-point lets the output swing equally both ways without clipping.', 'Multimeter on V⎓: red lead to the collector (column 17), black lead to the emitter (column 15). It should read about 5 V.', ['dmm.dial', 'dmm.v', 'dmm.com', bb(17, 'c'), bb(15, 'c')], 'bench', all(eq('dmm.mode', 'DCV'), C('dmm.v', bb(17, 'a')), C('dmm.com', bb(15, 'a'))));

// ═══════════════════════════════════════════════════════════
// 5  RC-coupled amplifier
// ═══════════════════════════════════════════════════════════
export const AEC_5: ExperimentDef = {
  schema: 1,
  id: 'aec-5-rc-coupled-amplifier',
  group: GROUP,
  title: '5 · RC-coupled single-stage BJT amplifier (SL100)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'Voltage-divider biased SL100 amplifier (approach 1). Check VCE ≈ 5 V, apply 20 mVpp, sweep 100 Hz–1 MHz and find mid-band gain, fL, fH and bandwidth.',
  aim: 'To wire an RC-coupled single-stage BJT amplifier and determine its gain, frequency response, bandwidth and input/output impedance.',
  apparatus: ['Transistor SL100', 'Resistors 12 kΩ, 2.2 kΩ ×2, 470 Ω', 'Capacitors 1 µF ×2, 47 µF', '0–30 V DC regulated power supply', 'Audio signal generator', 'CRO with probes', 'Decade resistance box (DRB)', 'Multimeter'],
  theory:
    'Design (approach 1): VCC = 10 V, IC = 2 mA, β = 100, S = 5. VRE = VCC/10 = 1 V → RE = 500 Ω → 470 Ω. VCE = 5 V → VRC = 4 V → RC = 2 kΩ → 2.2 kΩ. From S = 5, RTH = 1.98 kΩ; VB = 1.6 V → R1 = 12 kΩ, R2 = 2.2 kΩ. CE: XCE = 0.1 RE at 100 Hz → 33.9 µF → 47 µF. Mid-band gain AV ≈ −RC/re (re = 26 mV/IE ≈ 13 Ω), reduced by the CRO load and the transistor’s rπ. At low frequency the coupling and bypass capacitors raise the impedance and the gain falls (fL); at high frequency the junction capacitances (Miller effect) make it fall again (fH). Bandwidth = fH − fL; gain-bandwidth product = Amid × BW. Zi: add a DRB in series with the input and increase it until Vo halves — then DRB = Zi. Zo: put the DRB across the output, decrease it until Vo halves — then DRB = Zo.',
  components: [
    ...ceStage('SL100', 12e3, 2.2e3, 2.2e3),
    { id: 'RE', kind: 'R', value: 470, a: bb(15, 'j'), b: BGND(15) },
    { id: 'CE', kind: 'C', value: 47e-6, a: bb(15, 'h'), b: BGND(12) },
    { id: 'Cin', kind: 'C', value: 1e-6, a: bb(11, 'b'), b: bb(16, 'b') },
    { id: 'Cout', kind: 'C', value: 1e-6, a: bb(17, 'b'), b: bb(21, 'b') },
  ],
  initial: { rps: { a: 0, b: 0 }, fg: { waveform: 'sine', rangeIdx: 3, vernier: 0.333, amp: 0.1, atten: 40, offset: 0 }, wires: CE_JUMPERS },
  record: [
    { key: 'f', label: 'f (Hz)' },
    { key: 'vin', label: 'Vin (Vpp)' },
    { key: 'vout', label: 'Vo (Vpp)' },
    { key: 'gainDb', label: 'Gain (dB)' },
  ],
  analysis: {
    vin: 'scope.ch1',
    vout: 'scope.ch2',
    tabs: ['response', 'waves'],
    fMin: 10,
    fMax: 10e6,
    expect: [{ label: 'VCE', value: '≈ 5 V' }, { label: 'Mid-band gain', value: '≈ 40–43 dB (≈ 100–140)' }],
  },
  steps: [
    S('m1', 'Know the circuit', 'This is the voltage-divider bias (approach 1). R1/R2 set VB ≈ 1.6 V; RE fixes IE ≈ 2 mA; RC gives VCE ≈ 5 V. CE bypasses RE for AC so the gain stays high. Green jumpers carry the emitter and base down to the bottom half where RE, CE and R2 sit.', 'Click through Q1, R1, R2, RC, RE, CE, Cin and Cout and compare their values with the design in the theory.', ['comp:Q1', 'comp:R1', 'comp:R2', 'comp:RC', 'comp:RE', 'comp:CE', 'comp:Cin', 'comp:Cout'], 'breadboard', manual),
    supplyA('m2', 'rail:T+:1', 10, 'VCC rail'),
    vceCheck('m3'),
    fgTo('m4', bb(11, 'a')),
    S('m5', 'Input: sine, 1 kHz, 20 mVpp', 'The amplifier has a gain of about 100, so the input must be tiny. ATTEN −40 dB divides the generator output by 100: 2 Vpp on the dial becomes 20 mVpp.', 'FUNCTION → Sine, FREQUENCY ≈ 1 kHz. Set ATTEN to −40 dB and AMPLITUDE to about 2 Vpp, so the output is 20 mVpp.', ['fg.btn.function', 'fg.knob.freq', 'fg.btn.atten', 'fg.knob.amp'], 'fg', all(eq('fg.waveform', 'sine'), set('fg.freq', 900, 1100), eq('fg.atten', 40), set('fg.vpp', 0.015, 0.03))),
    probes('m6', bb(11, 'd'), bb(21, 'a'), 'the input', 'the output (after Cout)', 'CH1 = Vin, CH2 = Vo. The output is inverted (180°) — a common-emitter stage inverts.'),
    S('m7', 'Mid-band reading', 'Gain = Vo/Vin; in dB, 20·log(Vo/Vin). Use 10 mV/div on CH1 and 1 V/div on CH2.', 'Set the CRO volts/div so both traces are readable, then record a reading at 1 kHz.', ['scope.knob.ch1', 'scope.knob.ch2', 'scope.screen'], 'scope', rec(1)),
    S('m8', 'Sweep 100 Hz – 1 MHz', 'Keep Vin constant and change only the frequency. Use a log spread: 100, 200, 500 Hz, 1k, 10k, 100k, 500k, 1 MHz.', 'Record readings at at least six frequencies between 100 Hz and 1 MHz (RANGE + FREQUENCY).', ['fg.btn.range', 'fg.knob.freq'], 'bench', rec(7)),
    S('m9', 'Bandwidth', 'fL and fH are where the gain is 3 dB below mid-band. BW = fH − fL and GBW = Amid × BW. The Analysis drawer shows the full simulated curve with your readings as dots.', 'Open Analysis → Frequency response and read the mid-band gain, fL, fH and the bandwidth.', [], 'bench', manual),
    finish('m10', 'Results: BW, mid-band gain, GBW. For Zi and Zo use a DRB as in the theory (set a resistor’s value from the Components panel to act as the DRB).'),
  ],
  quiz: {
    pre: [
      { q: 'Why set VCE ≈ VCC/2?', options: ['For maximum symmetrical swing', 'To save power', 'To saturate the transistor', 'To raise β'], answer: 0, why: 'A centred Q-point lets the output swing equally up and down.' },
      { q: 'What does CE do?', options: ['Bypasses RE for AC, raising the gain', 'Blocks DC from the load', 'Sets the frequency', 'Nothing at mid-band'], answer: 0, why: 'Without CE, RE gives negative feedback and the gain falls to ≈ RC/RE.' },
      { q: 'ATTEN −40 dB divides the generator output by…', options: ['100', '40', '10', '1000'], answer: 0, why: '10^(40/20) = 100.' },
      { q: 'The output of a CE amplifier is…', options: ['180° out of phase with the input', 'In phase', '90° shifted', 'Not related'], answer: 0, why: 'A rising base voltage increases IC and lowers the collector voltage.' },
    ],
    post: [
      { q: 'Why does the gain fall at low frequency?', options: ['Coupling and bypass capacitor reactances rise', 'Junction capacitances', 'The supply drops', 'β falls'], answer: 0, why: 'XC = 1/(2πfC) grows as f falls.' },
      { q: 'Why does the gain fall at high frequency?', options: ['Internal junction (Miller) capacitances', 'Coupling capacitors', 'RE heats up', 'The CRO saturates'], answer: 0, why: 'Cbc is multiplied by the gain (Miller effect) and shunts the input.' },
      { q: 'Mid-band gain 40 dB, BW 500 kHz. GBW is…', options: ['50 MHz', '20 MHz', '500 kHz', '40 MHz'], answer: 0, why: '40 dB = 100; 100 × 500 kHz.' },
      { q: 'To measure Zi with a DRB you increase it until Vo…', options: ['Halves', 'Doubles', 'Becomes zero', 'Clips'], answer: 0, why: 'Then the DRB and Zi share the input equally, so DRB = Zi.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: 'rail:T+:1', color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'fg.out', b: bb(11, 'a'), color: RED },
    { a: 'fg.gnd', b: 'rail:T-:8', color: BLACK },
    { a: 'scope.ch1', b: bb(11, 'd'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:9', color: BLACK },
    { a: 'scope.ch2', b: bb(21, 'a'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:18', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 6  RC phase-shift oscillator
// ═══════════════════════════════════════════════════════════
export const AEC_6: ExperimentDef = {
  schema: 1,
  id: 'aec-6-rc-phase-shift-oscillator',
  group: GROUP,
  title: '6 · RC phase-shift oscillator (SL100)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'The approach-1 amplifier plus a three-section RC ladder (3 × 0.01 µF, 1 kΩ). Adjust the pot until it oscillates, measure f and see 60°, 120° and 180° at the taps.',
  aim: 'To wire and test a BJT RC phase-shift oscillator.',
  apparatus: ['Transistor SL100', 'Amplifier resistors and capacitors (as experiment 5)', 'Capacitors 0.01 µF × 3', 'Resistors 1 kΩ × 2', '1 kΩ potentiometer', '0–30 V DC regulated power supply', 'CRO with probes', 'Multimeter'],
  theory:
    'An oscillator needs a loop gain of 1 and a total phase shift of 360° (Barkhausen). The CE amplifier gives 180°; three RC sections give the other 180°, about 60° each. f₀ = 1 / (2πRC√(6 + 4K)) with K = RC(collector)/R = 2.2 kΩ/1 kΩ = 2.2: f₀ = 1/(2π × 1 kΩ × 0.01 µF × √14.8) ≈ 4.14 kHz. The ladder attenuates by about 29 (plus loading), so the amplifier must supply that gain. The pot in the last leg trims the loop gain: too much resistance and the oscillation dies, too little and the sine distorts. Phase between two points: θ = sin⁻¹(B/A) from the Lissajous ellipse in X-Y mode.',
  components: [
    ...ceStage('SL100', 12e3, 2.2e3, 2.2e3),
    { id: 'RE', kind: 'R', value: 470, a: bb(15, 'j'), b: BGND(15) },
    { id: 'CE', kind: 'C', value: 47e-6, a: bb(15, 'h'), b: BGND(12) },
    { id: 'C1', kind: 'C', value: 0.01e-6, a: bb(17, 'b'), b: bb(20, 'b') },
    { id: 'Rf1', kind: 'R', value: 1000, a: bb(20, 'a'), b: GND(20) },
    { id: 'C2', kind: 'C', value: 0.01e-6, a: bb(20, 'c'), b: bb(23, 'c') },
    { id: 'Rf2', kind: 'R', value: 1000, a: bb(23, 'a'), b: GND(23) },
    { id: 'C3', kind: 'C', value: 0.01e-6, a: bb(23, 'd'), b: bb(26, 'd') },
    { id: 'POT', kind: 'R', value: 1000, a: bb(26, 'e'), b: bb(26, 'f'), adjustable: true },
  ],
  initial: { rps: { a: 0, b: 0 }, wires: [...CE_JUMPERS, { a: bb(26, 'i'), b: bb(16, 'g'), color: GREEN }] },
  record: [
    { key: 'val:POT', label: 'Pot (Ω)' },
    { key: 'fosc', label: 'f (Hz)' },
    { key: 'ch1pp', label: 'CH1 (Vpp)' },
    { key: 'ch2pp', label: 'CH2 (Vpp)' },
    { key: 'phase', label: 'Phase CH2−CH1 (°)' },
  ],
  analysis: {
    tabs: ['waves'],
    osc: true,
    waves: [
      { node: bb(17, 'a'), label: '(1) collector' },
      { node: bb(20, 'a'), label: '(2) 60° tap' },
      { node: bb(23, 'a'), label: '(3) 120° tap' },
      { node: bb(26, 'a'), label: '(4) 180° tap' },
    ],
    expect: [{ label: 'f theory', value: '1/(2πRC√(6+4K)) ≈ 4.14 kHz' }, { label: 'Phase shift per section', value: '≈ 60°' }],
  },
  steps: [
    S('p1', 'Know the circuit', 'Same amplifier as experiment 5 but without coupling capacitors. The ladder C1–Rf1, C2–Rf2, C3–POT takes the collector signal back to the base (green jumper from column 26 to the base).', 'Point (1) = collector (column 17), (2) = column 20, (3) = column 23, (4) = column 26. Click the parts to check their values.', ['comp:C1', 'comp:C2', 'comp:C3', 'comp:Rf1', 'comp:Rf2', 'comp:POT'], 'breadboard', manual),
    supplyA('p2', 'rail:T+:1', 10, 'VCC rail'),
    vceCheck('p3'),
    probes('p4', bb(17, 'c'), bb(20, 'd'), 'point (1), the collector', 'point (2)', 'CH1 always watches the collector, the reference for every phase measurement. There is no generator: the circuit makes its own signal.'),
    scopeDC('p5', 'Set CH1 to AC coupling if you prefer — the collector sits at about 5 V DC. Use 0.1 ms/div. '),
    S('p6', 'Adjust the pot until it oscillates', 'With POT = 1 kΩ the ladder loses too much and the loop gain is below 1 — no oscillation. Lowering POT raises the loop gain; once it passes 1 a sine wave builds up.', 'Click POT and lower it step by step (e.g. 900, 800, 700, 600 Ω) until a steady sine appears on CH1.', ['comp:POT'], 'breadboard', set('val:POT', 0, 700), 'If the sine looks clipped, the gain is too high — raise POT a little.'),
    S('p7', 'Measure f and the 60° tap', 'T = divisions × Time/Div, f = 1/T. Compare with 4.14 kHz. The phase readout shows the shift between CH1 and CH2.', 'Record a reading with CH2 on point (2).', ['scope.screen'], 'scope', rec(1)),
    S('p8', '120° and 180°', 'Each section adds about 60°; at point (4) the signal is inverted relative to the collector — 180° — exactly what the amplifier needs to close the loop.', 'Move the CH2 probe to column 23 and record, then to column 26 and record.', ['scope.ch2', bb(23, 'e'), bb(26, 'b')], 'bench', rec(3)),
    S('p9', 'Lissajous patterns', 'In X-Y mode two sines of the same frequency draw an ellipse. θ = sin⁻¹(B/A), where B is the height where the ellipse crosses the Y axis and A its maximum height. 180° gives a straight line sloping down.', 'Press X-Y on the CRO and look at the pattern for each tap.', ['scope.btn.xy'], 'scope', eq('scope.xy', true)),
    finish('p10', 'Results: fpract = 1/T, ftheor = 4.14 kHz, Vm, and θ1, θ2, θ3 ≈ 60°, 120°, 180°.'),
  ],
  quiz: {
    pre: [
      { q: 'Barkhausen criterion: loop gain and loop phase must be…', options: ['1 and 360°', '0 and 180°', '100 and 90°', 'Any'], answer: 0, why: 'The signal must come back the same size and in phase.' },
      { q: 'Each RC section ideally contributes about…', options: ['60°', '90°', '180°', '45°'], answer: 0, why: '3 × 60° = 180°.' },
      { q: 'f₀ for R = 1 kΩ, C = 0.01 µF, K = 2.2 is about…', options: ['4.1 kHz', '16 kHz', '1 kHz', '41 kHz'], answer: 0, why: '1/(2π·10⁻⁵·√14.8).' },
      { q: 'Why can’t a single RC section give 180°?', options: ['One section approaches 90° only at infinite frequency', 'It can', 'Resistors have no phase', 'Capacitors invert'], answer: 0, why: 'A first-order section is limited to < 90°.' },
    ],
    post: [
      { q: 'Lowering the pot made the circuit oscillate because…', options: ['It increased the loop gain above 1', 'It changed β', 'It raised VCC', 'It removed the ladder'], answer: 0, why: 'Less loss in the feedback path.' },
      { q: 'The measured f is a little below 4.14 kHz. Likely reason?', options: ['Loading of the ladder by the amplifier input', 'The CRO is wrong', 'β is too high', 'Nothing can cause it'], answer: 0, why: 'The formula assumes ideal loading; the base input resistance changes the last section.' },
      { q: 'From an ellipse, B/A = 0.87. θ is…', options: ['60°', '30°', '90°', '120°'], answer: 0, why: 'sin⁻¹(0.87) ≈ 60°.' },
      { q: 'A clipped, square-looking output means…', options: ['Loop gain is too high', 'Loop gain is too low', 'Frequency is wrong', 'No feedback'], answer: 0, why: 'The amplitude grows until the transistor saturates/cuts off.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: 'rail:T+:1', color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'scope.ch1', b: bb(17, 'c'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:4', color: BLACK },
    { a: 'scope.ch2', b: bb(20, 'd'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:21', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 7  Crystal oscillator
// ═══════════════════════════════════════════════════════════
export const AEC_7: ExperimentDef = {
  schema: 1,
  id: 'aec-7-crystal-oscillator',
  group: GROUP,
  title: '7 · BJT crystal oscillator (1 MHz, BC107)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'A BC107 stage with a 1 MHz quartz crystal in the feedback path. Trim the emitter pot until it starts and measure a rock-steady 1.000 MHz.',
  aim: 'To wire and test a BJT crystal oscillator for f₀ > 100 kHz.',
  apparatus: ['Transistor BC107', 'Resistors 22 kΩ, 6.8 kΩ, 1 kΩ, 470 Ω', '1 kΩ potentiometer', '1 MHz crystal', 'Capacitors 0.1 µF, 1000 pF × 2, 47 µF', '0–30 V DC regulated power supply', 'CRO with probes'],
  theory:
    'A quartz crystal behaves like a series RLC with an enormous Q (thousands), so it only passes signal very near its series-resonant frequency. Used as the frequency-selecting element in the feedback path it sets f with far better stability than RC or LC networks: f depends on the crystal’s cut and thickness, not on resistors that drift with temperature. The amplifier is a voltage-divider-biased BC107 (VCE ≈ VCC/2). The pot in series with the emitter sets the gain: with too much unbypassed emitter resistance the loop gain is below 1 and the circuit will not start. In this bench model the 1000 pF from collector to ground stands in for the stray capacitance of a real board, which provides the extra phase shift the loop needs (a Pierce-type arrangement).',
  components: [
    ...ceStage('BC107', 22e3, 6.8e3, 1000),
    { id: 'POT', kind: 'R', value: 300, a: bb(15, 'j'), b: bb(11, 'j'), adjustable: true },
    { id: 'RE', kind: 'R', value: 470, a: bb(11, 'h'), b: BGND(11) },
    { id: 'CE', kind: 'C', value: 47e-6, a: bb(11, 'g'), b: BGND(9) },
    { id: 'X1', kind: 'X', value: 1e6, a: bb(17, 'b'), b: bb(21, 'b') },
    { id: 'Cc', kind: 'C', value: 0.1e-6, a: bb(21, 'c'), b: bb(24, 'c') },
    { id: 'CB', kind: 'C', value: 1000e-12, a: bb(24, 'a'), b: GND(24) },
    { id: 'CP', kind: 'C', value: 1000e-12, a: bb(17, 'c'), b: GND(18) },
  ],
  initial: { rps: { a: 0, b: 0 }, wires: [...CE_JUMPERS, { a: bb(24, 'e'), b: bb(16, 'b'), color: GREEN }] },
  record: [
    { key: 'val:POT', label: 'Pot (Ω)' },
    { key: 'fosc', label: 'f (Hz)' },
    { key: 'ch1pp', label: 'Vo (Vpp)' },
  ],
  analysis: {
    tabs: ['waves'],
    osc: true,
    waves: [{ node: bb(17, 'a'), label: 'Collector' }, { node: bb(24, 'a'), label: 'Base (feedback)' }],
    expect: [{ label: 'Frequency', value: '1.000 MHz (set by the crystal)' }],
  },
  steps: [
    S('x1', 'Know the circuit', 'R1/R2 bias the base; RC = 1 kΩ is the collector load; POT + RE (with CE across RE) set the emitter. The crystal X1 and 0.1 µF return the collector signal to the base (green jumper from column 24).', 'Click X1, POT and the capacitors to check their values.', ['comp:X1', 'comp:POT', 'comp:Cc', 'comp:CB', 'comp:CP'], 'breadboard', manual),
    supplyA('x2', 'rail:T+:1', 10, 'VCC rail'),
    vceCheck('x3'),
    probes('x4', bb(17, 'e'), bb(24, 'b'), 'the collector', 'the base', 'The output is taken at the collector; CH2 shows the much smaller signal the crystal feeds back.'),
    scopeDC('x5', 'Use 1 µs/div (1 MHz = 1 µs per cycle). '),
    S('x6', 'Trim the pot to start oscillation', 'At 300 Ω of unbypassed emitter resistance the gain is too low. Reduce the pot to raise the gain until the oscillation builds up.', 'Click POT and lower it to about 100 Ω or less. Wait a moment — the simulator lets the oscillation build up.', ['comp:POT'], 'breadboard', set('val:POT', 0, 120), 'The crystal simulation is heavier than the others; give it a second after each change.'),
    S('x7', 'Measure the frequency', 'Count the divisions of one cycle: at 1 µs/div a 1 MHz wave repeats every division. Note how stable it is — change the pot a little and f hardly moves, unlike the RC oscillator.', 'Record a reading.', ['scope.screen'], 'scope', rec(1)),
    finish('x8', 'Record f = 1/T and compare with the crystal’s marked 1 MHz.'),
  ],
  quiz: {
    pre: [
      { q: 'Why use a crystal instead of an RC network?', options: ['Much better frequency stability (very high Q)', 'It is cheaper', 'It gives more power', 'It needs no supply'], answer: 0, why: 'The crystal’s resonance hardly changes with temperature or component drift.' },
      { q: 'The piezoelectric effect means…', options: ['Mechanical strain ↔ voltage', 'Light ↔ current', 'Heat ↔ voltage', 'Magnetism ↔ current'], answer: 0, why: 'Squeezing the crystal produces a voltage and vice versa.' },
      { q: 'The natural frequency of a crystal is f = k/t, where t is…', options: ['Its thickness', 'Time', 'Temperature', 'Tolerance'], answer: 0, why: 'Thinner crystals resonate higher.' },
      { q: 'At 1 µs/div, one cycle of a 1 MHz wave spans…', options: ['1 division', '10 divisions', '0.1 division', '5 divisions'], answer: 0, why: 'T = 1/f = 1 µs.' },
    ],
    post: [
      { q: 'Reducing the emitter pot started the oscillation because…', options: ['Less unbypassed RE raises the gain', 'It changed the crystal', 'It lowered VCC', 'It removed the feedback'], answer: 0, why: 'Gain ≈ RC/(re + Runbypassed).' },
      { q: 'Changing the pot slightly changes f…', options: ['Hardly at all', 'By about 50 %', 'To zero', 'By exactly 2×'], answer: 0, why: 'The crystal’s Q pins the frequency.' },
      { q: 'A typical quartz crystal Q is…', options: ['10⁴ to 10⁶', '1 to 10', '0.5', '100'], answer: 0, why: 'Far above any LC tank.' },
      { q: 'Typical crystal frequencies range from about…', options: ['25 kHz to 5 MHz (fundamental)', '1 Hz to 10 Hz', '1 GHz upward only', 'DC'], answer: 0, why: 'As stated in the manual.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: 'rail:T+:1', color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'scope.ch1', b: bb(17, 'e'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:13', color: BLACK },
    { a: 'scope.ch2', b: bb(24, 'b'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:19', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// 8  Class B push-pull power amplifier
// ═══════════════════════════════════════════════════════════
export const AEC_8: ExperimentDef = {
  schema: 1,
  id: 'aec-8-class-b-push-pull',
  group: GROUP,
  title: '8 · Class B complementary push-pull amplifier (SL100 / SK100)',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'An NPN and PNP emitter-follower pair on ±10 V drives a 1 kΩ load. See the crossover distortion near zero and find the maximum input before the output distorts.',
  aim: 'To find the maximum signal handling capacity of a complementary-symmetry class B push-pull amplifier.',
  apparatus: ['Transistors SL100 (NPN) and SK100 (PNP)', 'Resistor 1 kΩ (load)', 'Capacitor 0.1 µF', 'Dual DC regulated power supply (±10 V)', 'Signal generator', 'CRO with probes'],
  theory:
    'In class B each transistor conducts for half a cycle: the NPN (SL100) pushes current into the load on the positive half, the PNP (SK100) pulls it on the negative half. Both are emitter followers, so the voltage gain is just under 1 but the current gain is high. With no bias, neither transistor conducts while |Vin| < VBE ≈ 0.6 V, giving a dead band around zero — crossover distortion. Efficiency can reach 78.5 % (π/4). At large inputs the output approaches the rails and clips. The supplies: A gives +10 V (− to ground), B gives −10 V (+ to ground).',
  components: [
    { id: 'Q1', kind: 'Q', part: 'SL100', e: bb(14, 'd'), b: bb(15, 'd'), c: bb(16, 'd') },
    { id: 'Q2', kind: 'Q', part: 'SK100', e: bb(14, 'g'), b: bb(15, 'g'), c: bb(16, 'g') },
    { id: 'Cin', kind: 'C', value: 0.1e-6, a: bb(10, 'c'), b: bb(15, 'c') },
    { id: 'RL', kind: 'R', value: 1000, a: bb(14, 'a'), b: GND(14) },
  ],
  initial: {
    rps: { a: 0, b: 0 },
    fg: { waveform: 'sine', rangeIdx: 3, vernier: 0.333, amp: 0.1, atten: 0, offset: 0 },
    wires: [
      { a: bb(14, 'e'), b: bb(14, 'f'), color: GREEN },
      { a: bb(15, 'e'), b: bb(15, 'f'), color: GREEN },
      { a: bb(16, 'a'), b: VCC(16), color: RED },
      { a: bb(16, 'j'), b: BGND(16), color: BLUE },
    ],
  },
  record: [
    { key: 'ch1pp', label: 'Vin (Vpp)' },
    { key: 'ch2pp', label: 'Vo (Vpp)' },
    { key: 'ch2max', label: 'Vo max (V)' },
    { key: 'ch2min', label: 'Vo min (V)' },
  ],
  analysis: {
    vin: 'scope.ch1',
    vout: 'scope.ch2',
    tabs: ['waves', 'transfer'],
    waves: [{ node: 'scope.ch1', label: 'Input' }, { node: 'scope.ch2', label: 'Output across RL' }],
    expect: [{ label: 'Dead band (crossover)', value: '≈ ±0.6 V of input' }],
  },
  steps: [
    S('pp1', 'Know the circuit', 'Q1 (NPN, top half) and Q2 (PNP, bottom half) share base (column 15) and emitter (column 14) through the green jumpers. Q1’s collector goes to the top red rail (+10 V); Q2’s collector goes to the bottom blue rail, which will be −10 V. RL is the load from the emitters to ground.', 'Click Q1, Q2, Cin and RL.', ['comp:Q1', 'comp:Q2', 'comp:Cin', 'comp:RL'], 'breadboard', manual),
    supplyA('pp2', 'rail:T+:1', 10, '+10 V rail'),
    S('pp3', 'Supply B → −10 V rail', 'Clipping B’s red (+) lead to ground makes its black (−) lead 10 V below ground: that is the −VCC rail.', 'Clip supply B red (+) to the top blue ground rail and black (−) to the bottom blue rail. Set VOLTAGE B = 10 V.', ['rps.b+', 'rps.b-', 'rps.knob.b'], 'bench', all(C('rps.b+', 'rail:T-:1'), C('rps.b-', 'rail:B-:1'), set('rps.b', 9.9, 10.1))),
    fgTo('pp4', bb(10, 'a')),
    probes('pp5', bb(10, 'e'), bb(14, 'b'), 'the input', 'the output across RL', 'Compare the two: away from zero the output follows the input; near zero it is flat.'),
    S('pp6', 'Small input: crossover distortion', 'With 2 Vpp in, the output peaks are about 0.6 V smaller and there is a flat step at each zero crossing — neither transistor conducts there.', 'Sine, 1 kHz, about 2 Vpp. Set the CRO to Dual, DC coupling, 0.5 V/div, and record.', ['fg.knob.amp', 'scope.knob.ch1', 'scope.knob.ch2'], 'scope', all(eq('fg.waveform', 'sine'), set('fg.vpp', 1.5, 2.5), rec(1))),
    S('pp7', 'Transfer characteristic', 'In X-Y mode the dead band shows up as a flat section in the middle of the line.', 'Press X-Y, look at the transfer curve, then switch X-Y off again.', ['scope.btn.xy'], 'scope', eq('scope.xy', true)),
    S('pp8', 'Increase the input', 'As the input grows the dead band becomes a smaller fraction of the wave. Near ±9 V the transistors run out of headroom and the peaks flatten: that input is the maximum signal handling capacity.', 'Raise AMPLITUDE in steps (5, 10, 15, 20 Vpp), recording each time. Note the input at which the peaks begin to flatten.', ['fg.knob.amp'], 'bench', rec(5)),
    finish('pp9', 'Result: maximum signal handling capacity = the largest input with an undistorted (apart from crossover) output. Explain crossover distortion and how biasing the bases with two diodes (class AB) removes it.'),
  ],
  quiz: {
    pre: [
      { q: 'In class B each transistor conducts for…', options: ['180° of the cycle', '360°', 'Less than 180°', '90°'], answer: 0, why: 'One half-cycle each.' },
      { q: 'Crossover distortion is caused by…', options: ['The VBE dead band near zero', 'Too much supply voltage', 'The load resistor', 'The coupling capacitor'], answer: 0, why: 'Neither transistor conducts while |Vin| < ≈0.6 V.' },
      { q: 'Maximum theoretical efficiency of class B is…', options: ['78.5 %', '25 %', '50 %', '100 %'], answer: 0, why: 'π/4.' },
      { q: 'The voltage gain of this stage is about…', options: ['1 (emitter followers)', '100', '0', '−10'], answer: 0, why: 'Both transistors are emitter followers.' },
    ],
    post: [
      { q: 'Why is the output peak about 0.6 V below the input peak?', options: ['VBE of the conducting transistor', 'Loss in RL', 'The CRO probe', 'The capacitor'], answer: 0, why: 'Vout = Vin − VBE on each half.' },
      { q: 'How is crossover distortion removed?', options: ['Bias the bases slightly on (class AB) with diodes', 'Increase RL', 'Remove Cin', 'Use AC coupling on the CRO'], answer: 0, why: 'A small standing current eliminates the dead band.' },
      { q: 'What limits the largest output?', options: ['The supply rails minus VCE(sat) and VBE', 'The generator frequency', 'RL colour', 'Nothing'], answer: 0, why: 'The output cannot exceed the rails.' },
      { q: 'Which transistor conducts on the negative half-cycle?', options: ['SK100 (PNP)', 'SL100 (NPN)', 'Both', 'Neither'], answer: 0, why: 'The PNP sinks current from the load.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: 'rail:T+:1', color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'rps.b+', b: 'rail:T-:2', color: RED },
    { a: 'rps.b-', b: 'rail:B-:1', color: BLACK },
    { a: 'fg.out', b: bb(10, 'a'), color: RED },
    { a: 'fg.gnd', b: 'rail:T-:8', color: BLACK },
    { a: 'scope.ch1', b: bb(10, 'e'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:9', color: BLACK },
    { a: 'scope.ch2', b: bb(14, 'b'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:12', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// Part B 1  MOSFET characteristics
// ═══════════════════════════════════════════════════════════
export const AEC_B1: ExperimentDef = {
  schema: 1,
  id: 'aec-b1-mosfet-characteristics',
  group: GROUP,
  title: 'B1 · n-channel enhancement MOSFET characteristics',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'VGG from supply A on the gate, VDD from supply B through the ammeter on the drain. Plot ID–VGS at VDS = 2 V (find Vt) and ID–VDS for VGS = 1–4 V.',
  aim: 'To obtain the transfer and drain characteristics of an n-channel enhancement MOSFET.',
  apparatus: ['n-channel enhancement MOSFET', 'Dual DC supply (VGG 0–10 V, VDD 0–30 V)', 'Ammeter 0–50 mA', 'Multimeter'],
  theory:
    'An enhancement MOSFET conducts only when VGS exceeds the threshold voltage Vt: the gate field forms an n-channel between source and drain. In saturation (VDS ≥ VGS − Vt) the drain current follows the square law ID = (k/2)(VGS − Vt)², almost independent of VDS. Below that (triode region) the channel acts like a voltage-controlled resistor and ID rises with VDS. Transfer characteristic: ID vs VGS at constant VDS (2 V). Drain characteristics: ID vs VDS at constant VGS. The gate draws no DC current.',
  components: [{ id: 'M1', kind: 'M', part: 'NMOS', s: bb(15, 'd'), g: bb(16, 'd'), d: bb(17, 'd') }],
  initial: { rps: { a: 0, b: 0 }, wires: [{ a: bb(15, 'a'), b: GND(15), color: BLACK }] },
  record: [
    { key: 'vgs:M1', label: 'VGS (V)' },
    { key: 'vds:M1', label: 'VDS (V)' },
    { key: 'am', label: 'ID (mA)' },
  ],
  analysis: {
    tabs: ['iv'],
    iv: [
      { title: 'Transfer characteristic (VDS = 2 V)', sweep: { key: 'rpsA', from: 0, to: 5, points: 51 }, family: { key: 'rpsB', values: [2], label: 'VDS' }, x: { key: 'vgs:M1', label: 'VGS (V)' }, y: { key: 'am', label: 'ID (mA)' } },
      { title: 'Drain characteristics', sweep: { key: 'rpsB', from: 0, to: 10, points: 41 }, family: { key: 'rpsA', values: [1, 2, 3, 4], label: 'VGS' }, x: { key: 'vds:M1', label: 'VDS (V)' }, y: { key: 'am', label: 'ID (mA)' } },
    ],
    expect: [{ label: 'Threshold Vt', value: '≈ 1 V' }],
  },
  steps: [
    S('f1', 'Know the circuit', 'Source (column 15) is grounded by the black jumper; gate is column 16; drain is column 17.', 'Click M1 to see its leads.', ['comp:M1'], 'breadboard', manual),
    S('f2', 'VGG on the gate', 'Supply A is the gate supply VGG. Because the gate is insulated, no current flows — it only sets VGS.', 'Clip supply A red (+) to column 16 and black (−) to the ground rail.', ['rps.a+', 'rps.a-', bb(16, 'a')], 'bench', all(C('rps.a+', bb(16, 'a')), C('rps.a-', 'rail:T-:1'))),
    S('f3', 'VDD through the ammeter to the drain', 'Supply B is VDD; the ammeter in series reads the drain current ID.', 'Clip supply B red (+) to column 21, the ammeter red (+) to column 21 and the ammeter black (−) to column 17. Supply B black (−) to ground.', ['rps.b+', 'am.+', 'am.-', 'rps.b-', bb(21, 'a'), bb(17, 'a')], 'bench', all(C('rps.b+', bb(21, 'a')), C('am.+', bb(21, 'a')), C('am.-', bb(17, 'a')), C('rps.b-', 'rail:T-:1'))),
    S('f4', 'Transfer characteristic at VDS = 2 V', 'Below Vt the ammeter reads zero. Just above Vt current starts, then grows as (VGS − Vt)².', 'Set VOLTAGE B = 2 V. Record at VGS = 0, 1, 1.5, 2, 3 and 4 V (VOLTAGE A).', ['rps.knob.a', 'rps.knob.b', 'am.lcd'], 'bench', all(set('rps.b', 1.9, 2.1), rec(6))),
    S('f5', 'Drain characteristics', 'At low VDS the current rises almost linearly (triode); past VDS = VGS − Vt it levels off (saturation).', 'Set VGS = 3 V. Record at VDS = 0.5, 1, 2, 4, 6 and 10 V (VOLTAGE B).', ['rps.knob.a', 'rps.knob.b'], 'bench', all(set('rps.a', 2.9, 3.1), rec(12))),
    finish('f6', 'Mark Vt on the transfer curve (where ID starts rising) and the triode/saturation boundary on the drain curves.'),
  ],
  quiz: {
    pre: [
      { q: 'An enhancement MOSFET conducts when…', options: ['VGS > Vt', 'VGS = 0', 'VGS < 0', 'Always'], answer: 0, why: 'The channel must be induced by the gate field.' },
      { q: 'Gate current of a MOSFET is…', options: ['Practically zero', 'Equal to ID', 'ID/β', 'Large'], answer: 0, why: 'The gate is insulated by oxide.' },
      { q: 'In saturation, ID depends mainly on…', options: ['VGS', 'VDS', 'The ammeter', 'Temperature only'], answer: 0, why: 'ID = (k/2)(VGS − Vt)².' },
      { q: 'Saturation begins when VDS ≥…', options: ['VGS − Vt', 'Vt', '0', 'VDD'], answer: 0, why: 'The channel pinches off at the drain.' },
    ],
    post: [
      { q: 'ID = 0.5 mA at VGS = 2 V and Vt = 1 V. At VGS = 3 V (saturation), ID ≈…', options: ['2 mA', '1 mA', '1.5 mA', '4 mA'], answer: 0, why: 'Square law: (2/1)² = 4 times → 2 mA.' },
      { q: 'In the triode region the MOSFET acts as…', options: ['A voltage-controlled resistor', 'A current source', 'An open circuit', 'A diode'], answer: 0, why: 'ID is roughly proportional to VDS.' },
      { q: 'Why is VDS slightly less than supply B?', options: ['The ammeter drops a little voltage', 'The gate draws current', 'The MOSFET leaks', 'It is not'], answer: 0, why: 'A real ammeter has a small shunt resistance.' },
      { q: 'gm in saturation equals…', options: ['k(VGS − Vt)', 'ID/VDS', 'Vt/ID', 'Zero'], answer: 0, why: 'The derivative of the square law.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: bb(16, 'a'), color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'rps.b+', b: bb(21, 'a'), color: RED },
    { a: 'am.+', b: bb(21, 'c'), color: RED },
    { a: 'am.-', b: bb(17, 'a'), color: BLACK },
    { a: 'rps.b-', b: 'rail:T-:2', color: BLACK },
  ],
};

// ═══════════════════════════════════════════════════════════
// Part B 2  MOSFET common-source amplifier
// ═══════════════════════════════════════════════════════════
export const AEC_B2: ExperimentDef = {
  schema: 1,
  id: 'aec-b2-mosfet-cs-amplifier',
  group: GROUP,
  title: 'B2 · MOSFET common-source amplifier — frequency response',
  category: 'Analog',
  author: 'BMSCE AEC lab manual',
  summary: 'A 3.3 V common-source stage (RG 2 MΩ / 1.3 MΩ, RD 4.2 kΩ, RS 630 Ω, RL 50 kΩ). Compare gain and bandwidth with CS = 10 µF and CS = 0.',
  aim: 'To find the voltage gain and frequency response of a common-source MOSFET amplifier.',
  apparatus: ['n-channel MOSFET (CD4007-type)', 'Resistors 10 kΩ, 2 MΩ, 1.3 MΩ, 4.2 kΩ, 630 Ω, 50 kΩ', 'Capacitors 10 µF × 3', 'DC supply 3.3 V', 'Signal generator', 'CRO'],
  theory:
    'RG1/RG2 set the gate voltage, RS sets the drain current (ID ≈ 0.31 mA) and RD gives VDS ≈ 1.8 V, keeping the MOSFET in saturation. Mid-band gain AV ≈ −gm (RD ∥ RL) when RS is bypassed by CS. Without CS, RS gives series feedback and the gain drops to ≈ −gm(RD ∥ RL)/(1 + gm RS), but the bandwidth increases. The low cut-off is set by the coupling and bypass capacitors; the high cut-off by Cgs, Cgd (Miller) and Rsig = 10 kΩ.',
  components: [
    { id: 'M1', kind: 'M', part: 'NMOS-IC', s: bb(15, 'd'), g: bb(16, 'd'), d: bb(17, 'd') },
    { id: 'RG1', kind: 'R', value: 2e6, a: VCC(16), b: bb(16, 'a') },
    { id: 'RD', kind: 'R', value: 4.2e3, a: VCC(17), b: bb(17, 'a') },
    { id: 'RG2', kind: 'R', value: 1.3e6, a: bb(16, 'j'), b: BGND(16) },
    { id: 'RS', kind: 'R', value: 630, a: bb(15, 'j'), b: BGND(15) },
    { id: 'CS', kind: 'C', value: 10e-6, a: bb(15, 'h'), b: BGND(12), adjustable: true },
    { id: 'Rsig', kind: 'R', value: 10e3, a: bb(8, 'b'), b: bb(11, 'b') },
    { id: 'Cin', kind: 'C', value: 10e-6, a: bb(11, 'c'), b: bb(16, 'c') },
    { id: 'Cout', kind: 'C', value: 10e-6, a: bb(17, 'b'), b: bb(21, 'b') },
    { id: 'RL', kind: 'R', value: 50e3, a: bb(21, 'a'), b: GND(21) },
  ],
  initial: { rps: { a: 0, b: 0 }, fg: { waveform: 'sine', rangeIdx: 3, vernier: 0.333, amp: 0.1, atten: 20, offset: 0 }, wires: CE_JUMPERS },
  record: [
    { key: 'val:CS', label: 'CS (F)' },
    { key: 'f', label: 'f (Hz)' },
    { key: 'vin', label: 'Vi (Vpp)' },
    { key: 'vout', label: 'Vo (Vpp)' },
    { key: 'gainDb', label: 'Gain (dB)' },
  ],
  analysis: {
    vin: 'scope.ch1',
    vout: 'scope.ch2',
    tabs: ['response', 'waves'],
    fMin: 1,
    fMax: 1e9,
    expect: [{ label: 'Mid-band gain, CS = 10 µF', value: '≈ 19.6 dB' }, { label: 'Mid-band gain, CS = 0', value: '≈ 11.3 dB' }],
  },
  steps: [
    S('g1', 'Know the circuit', 'Gate bias from RG1/RG2, source resistor RS with bypass CS, drain load RD, output through Cout into RL. Rsig = 10 kΩ models the source resistance.', 'Click the parts and compare with the theory values.', ['comp:M1', 'comp:RG1', 'comp:RG2', 'comp:RD', 'comp:RS', 'comp:CS', 'comp:Rsig', 'comp:RL'], 'breadboard', manual),
    supplyA('g2', 'rail:T+:1', 3.3, 'VDD rail'),
    S('g3', 'Check VDS', 'VDS ≈ 1.8 V keeps the MOSFET in saturation (VDS > VGS − Vt), where it amplifies.', 'Multimeter on V⎓: red to the drain (column 17), black to the source (column 15).', ['dmm.dial', 'dmm.v', 'dmm.com', bb(17, 'c'), bb(15, 'c')], 'bench', all(eq('dmm.mode', 'DCV'), C('dmm.v', bb(17, 'a')), C('dmm.com', bb(15, 'a')))),
    fgTo('g4', bb(8, 'a')),
    probes('g5', bb(8, 'd'), bb(21, 'c'), 'Vi (before Rsig)', 'Vo (across RL)', 'Gain is measured from the source voltage Vi to the load voltage Vo, as in the simulation.'),
    S('g6', 'Gain with CS = 10 µF', 'Use a small sine (≈200 mVpp at 1 kHz) so the stage stays linear on a 3.3 V supply. The Frequency response tab shows the full small-signal sweep up to 1 GHz.', 'Sine, 1 kHz, ATTEN −20 dB, about 200 mVpp. Record readings at 100 Hz, 1 kHz, 10 kHz and 100 kHz.', ['fg.knob.freq', 'fg.btn.range'], 'bench', rec(4)),
    S('g7', 'Remove the bypass (CS = 0)', 'Without CS the source resistor gives negative feedback: lower gain (≈11 dB) but a wider bandwidth.', 'Click CS and set it to 1 pF (effectively removed). Record at the same frequencies.', ['comp:CS'], 'breadboard', all(set('val:CS', 0, 1e-9), rec(8))),
    finish('g8', 'Note the mid-band gain and bandwidth for both cases from the Frequency response tab and explain the trade-off.'),
  ],
  quiz: {
    pre: [
      { q: 'A common-source amplifier is the MOSFET equivalent of…', options: ['Common emitter', 'Common collector', 'Common base', 'A diode'], answer: 0, why: 'Input at gate, output at drain, source common.' },
      { q: 'Mid-band gain (CS bypassed) ≈…', options: ['−gm(RD ∥ RL)', 'gm RS', '1', 'RD/RS'], answer: 0, why: 'The drain current change gm·vgs flows into RD ∥ RL.' },
      { q: 'Why are RG1 and RG2 so large (MΩ)?', options: ['To keep the input resistance high', 'To set the gain', 'To limit drain current', 'No reason'], answer: 0, why: 'The gate draws no current, so large resistors cost nothing and raise Zin.' },
      { q: 'The MOSFET must be biased in…', options: ['Saturation', 'Triode', 'Cut-off', 'Breakdown'], answer: 0, why: 'That is where it acts as a voltage-controlled current source.' },
    ],
    post: [
      { q: 'Removing CS…', options: ['Lowers gain and widens bandwidth', 'Raises gain', 'Stops the amplifier', 'Changes only the DC'], answer: 0, why: 'Series feedback trades gain for bandwidth.' },
      { q: 'The high cut-off is set mainly by…', options: ['Cgs, Cgd (Miller) with Rsig', 'Cin', 'CS', 'RL'], answer: 0, why: 'Internal capacitances shunt the signal at high f.' },
      { q: '19.6 dB is a voltage gain of about…', options: ['9.5', '19.6', '96', '2'], answer: 0, why: '10^(19.6/20).' },
      { q: 'With CS removed, gain ≈ gm(RD∥RL)/(1 + gm RS). With gm RS ≈ 1.3 the gain falls by…', options: ['≈ 2.3×', '≈ 10×', 'Nothing', '≈ 1.1×'], answer: 0, why: '1 + 1.3 = 2.3, about −7 dB — matching 19.6 → 11.3 dB within rounding.' },
    ],
  },
  solution: [
    { a: 'rps.a+', b: 'rail:T+:1', color: RED },
    { a: 'rps.a-', b: 'rail:T-:1', color: BLACK },
    { a: 'fg.out', b: bb(8, 'a'), color: RED },
    { a: 'fg.gnd', b: 'rail:T-:6', color: BLACK },
    { a: 'scope.ch1', b: bb(8, 'd'), color: YEL },
    { a: 'scope.ch1.gnd', b: 'rail:T-:7', color: BLACK },
    { a: 'scope.ch2', b: bb(21, 'c'), color: BLUE },
    { a: 'scope.ch2.gnd', b: 'rail:T-:18', color: BLACK },
  ],
};

export const AEC_EXPERIMENTS: ExperimentDef[] = [AEC_1A, AEC_1B, AEC_2A, AEC_2B, AEC_3, AEC_4, AEC_5, AEC_6, AEC_7, AEC_8, AEC_B1, AEC_B2];
