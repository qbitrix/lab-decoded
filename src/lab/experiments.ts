import type { ExperimentDef } from './types';
import { AEC_EXPERIMENTS } from './aec';
import { DSD_EXPERIMENTS } from './dsd';

export const RC_LOWPASS: ExperimentDef = {
  schema: 1,
  id: 'aec-rc-lowpass',
  title: 'RC Low-Pass Filter — Frequency Response',
  category: 'Analog',
  author: 'Lab Decoded',
  summary: 'Drive a first-order RC low-pass filter from the function generator, view Vin and Vout on the CRO, sweep frequency and find the −3 dB cutoff.',
  aim: 'To design a first-order RC low-pass filter for a cutoff frequency of 1 kHz, plot its frequency response and verify the cutoff frequency.',
  apparatus: ['Scientech 801C 30 MHz dual-channel oscilloscope', 'Scientech 4061 3 MHz function generator', 'Digital multimeter', 'Solderless breadboard', 'Resistor R1 (E12/E24)', 'Capacitor C1 = 0.1 µF', 'Probes, BNC-to-crocodile leads, jumper wires'],
  theory:
    'A series resistor followed by a shunt capacitor forms a first-order low-pass filter. The transfer function is H(jω) = 1 / (1 + jωRC). The magnitude |H| = 1/√(1 + (ωRC)²) is flat at low frequency and falls at −20 dB/decade above the cutoff fc = 1/(2πRC). At fc the output is 0.707·Vin (−3 dB) and lags the input by 45°. The phase lag approaches 90° at high frequency.',
  components: [
    { id: 'R1', kind: 'R', value: 1500, a: 'bb:10:c', b: 'bb:17:c', adjustable: true },
    { id: 'C1', kind: 'C', value: 100e-9, a: 'bb:17:a', b: 'rail:T-:14', adjustable: true },
  ],
  analysis: { vin: 'bb:10:a', vout: 'bb:17:a', gnd: 'rail:T-:1', theory: 'rc-lowpass' },
  design: { calc: 'rc-cutoff', params: { fc: 1000 } },
  initial: { fg: { waveform: 'square', rangeIdx: 4, vernier: 0.2, amp: 0.25, atten: 0 }, scope: { autoLevel: false, timeIdx: 13 } },
  steps: [
    { id: 's1', title: 'Inspect the circuit', explain: 'A low-pass filter lets low frequencies through and blocks high ones. R1 and C1 form a voltage divider whose ratio changes with frequency, because the capacitor\'s reactance Xc = 1/(2πfC) falls as f rises.', instruction: 'R1 runs from column 10 (input) to column 17 (output). C1 runs from column 17 to the blue (−) ground rail. Click the parts to see their values.', targets: ['comp:R1', 'comp:C1'], view: 'breadboard', done: { manual: true }, hint: 'Columns 1–30: the five holes a–e in a column are joined together inside the breadboard.' },
    { id: 's1b', title: 'Check R1 with the multimeter', explain: 'Real resistors are within ±5 % or ±10 % of the printed value. Measuring first means your fc calculation uses the actual R, so your % error is honest.', instruction: 'Turn the multimeter dial to Ω. Connect the red lead to column 10 and the black lead to column 17 (the two ends of R1). It should read close to 1.5 kΩ. Always measure resistance with the generator disconnected.', targets: ['dmm.dial', 'dmm.v', 'dmm.com', 'bb:10:e', 'bb:17:e'], view: 'bench', done: { all: [{ setting: 'dmm.mode', eq: 'OHM' }, { connect: ['dmm.v', 'bb:10:a'] }, { connect: ['dmm.com', 'bb:17:a'] }] } },
    { id: 's2', title: 'Generator output → input', explain: 'The generator is your signal source. Its red clip carries the signal into the filter\'s input node (column 10). Everything in a breadboard column is one electrical node.', instruction: 'Connect the generator’s red clip (Output 50Ω) to column 10, e.g. hole 10a. Click the red clip, then the hole.', targets: ['fg.bnc.out', 'fg.out', 'bb:10:a'], view: 'bench', done: { connect: ['fg.out', 'bb:10:a'] } },
    { id: 's3', title: 'Generator ground → ground rail', explain: 'Current has to return to the generator. Without the black clip on ground, the circuit has no reference, and you\'d measure noise instead of your signal.', instruction: 'Connect the black clip to any hole on the top blue (−) rail.', targets: ['fg.gnd', 'rail:T-:3'], view: 'bench', done: { connect: ['fg.gnd', 'rail:T-:1'] } },
    { id: 's4', title: 'Select a sine wave', explain: 'Frequency response is defined with sine waves: a sine goes through a linear circuit unchanged in shape, only scaled and shifted, so the gain and phase are easy to read.', instruction: 'Press the yellow FUNCTION button until the LCD reads “Sine”.', targets: ['fg.btn.function'], view: 'fg', done: { setting: 'fg.waveform', eq: 'sine' } },
    { id: 's5', title: 'Set 1 kHz', explain: '1 kHz is near the design cutoff. Starting close to fc lets you see the effect of the filter straight away.', instruction: 'Press FREQUENCY RANGE until the LCD shows “3K”, then turn FREQUENCY VARIABLE until the LCD reads about 1.00 kHz. Scroll on a knob (or click / right-click) to turn it.', targets: ['fg.btn.range', 'fg.knob.freq'], view: 'fg', done: { setting: 'fg.freq', min: 950, max: 1050 } },
    { id: 's6', title: 'Set 4 Vpp, 0 dB', explain: '4 Vpp gives a big, easy-to-read trace. ATTEN would divide that by 10 or 100, which is handy for millivolt signals but confusing here.', instruction: 'Turn AMPLITUDE VARIABLE to about 4 Vpp. The red ATTEN button must read 0dB, otherwise the output is divided by 10 or 100.', targets: ['fg.knob.amp', 'fg.btn.atten'], view: 'fg', done: { all: [{ setting: 'fg.vpp', min: 3.6, max: 4.4 }, { setting: 'fg.atten', eq: 0 }] } },
    { id: 's7', title: 'CH1 probe on Vin', explain: 'CH1 watches the input, so you always know what you\'re feeding the filter. Vin can sag slightly because the generator has a 50 Ω output resistance.', instruction: 'Clip the CH1 probe tip to column 10 (e.g. 10b) and its ground clip to the blue rail.', targets: ['scope.bnc.ch1', 'scope.ch1', 'scope.ch1.gnd', 'bb:10:b'], view: 'bench', done: { all: [{ connect: ['scope.ch1', 'bb:10:a'] }, { connect: ['scope.ch1.gnd', 'rail:T-:1'] }] } },
    { id: 's8', title: 'CH2 probe on Vout', explain: 'CH2 watches the output. Comparing CH2 with CH1 gives the gain Vout/Vin and the phase shift.', instruction: 'Clip the CH2 probe tip to column 17 (e.g. 17d) and its ground clip to the blue rail.', targets: ['scope.bnc.ch2', 'scope.ch2', 'scope.ch2.gnd', 'bb:17:d'], view: 'bench', done: { all: [{ connect: ['scope.ch2', 'bb:17:a'] }, { connect: ['scope.ch2.gnd', 'rail:T-:1'] }] } },
    { id: 's9', title: 'Get a stable trace', explain: 'Auto Level makes every sweep start at the same point of the wave, so the trace stands still. DC coupling shows the true signal, and 0.2 ms/div puts about 2 cycles of 1 kHz on screen.', instruction: 'Set Dual mode (Mono/Dual), both channels to DC, CH1 and CH2 to 1 V/div, Time/Div to 0.2 ms, and press AUTO LEVEL so the trace stops rolling.', targets: ['scope.btn.mono', 'scope.btn.ch1acdc', 'scope.btn.ch2acdc', 'scope.knob.ch1', 'scope.knob.ch2', 'scope.knob.timediv', 'scope.btn.autolevel'], view: 'scope', done: { all: [{ setting: 'scope.dual', eq: true }, { setting: 'scope.autoLevel', eq: true }, { setting: 'scope.ch1.coupling', eq: 'DC' }, { setting: 'scope.ch2.coupling', eq: 'DC' }, { setting: 'scope.timeDiv', min: 1e-4, max: 5e-4 }, { setting: 'scope.ch1.vdiv', eq: 1 }] }, hint: 'Count divisions for one cycle: T = divisions × Time/Div, f = 1/T.' },
    { id: 's10', title: 'Take the first reading', explain: 'Vpp = divisions × Volts/Div. Record both channels at the same frequency so the gain at that frequency is just their ratio.', instruction: 'Read Vin(p-p) and Vout(p-p) from the graticule (divisions × Volts/Div), then press “Record reading”.', targets: ['scope.screen'], view: 'scope', done: { recorded: 1 } },
    { id: 's11', title: 'Sweep the frequency', explain: 'Spreading readings on a log scale (100, 300, 1k, 3k, 10k…) traces out the response curve: flat at first, then falling at −20 dB per decade.', instruction: 'Record readings at 100 Hz, 300 Hz, 500 Hz, 1 kHz, 2 kHz, 5 kHz and 10 kHz. Use RANGE to change decades. Re-adjust Time/Div so you can see 1–3 cycles each time.', targets: ['fg.knob.freq', 'fg.btn.range', 'scope.knob.timediv'], view: 'bench', done: { recorded: 6 } },
    { id: 's12', title: 'Find fc and write the record', explain: 'fc is where Vout = 0.707·Vin (−3 dB) and the phase is −45°. Comparing it with 1/(2πRC) shows how close the real circuit is to theory.', instruction: 'Tune the frequency until Vout = 0.707 × Vin — that is fc. Compare it with 1/(2πRC) in the Analysis drawer, then press “Generate lab record”.', targets: ['fg.knob.freq'], view: 'bench', done: { manual: true } },
  ],
  quiz: {
    pre: [
      { q: 'What is the cutoff frequency of an RC low-pass filter?', options: ['fc = 1/(2πRC)', 'fc = 2πRC', 'fc = R/C', 'fc = 1/(RC)'], answer: 0, why: 'At ω = 1/RC the capacitor reactance equals R, so f = 1/(2πRC).' },
      { q: 'At the cutoff frequency, Vout/Vin of a first-order low-pass filter is…', options: ['0.707 (−3 dB)', '0.5 (−6 dB)', '1 (0 dB)', '0.1 (−20 dB)'], answer: 0, why: 'Half the power gets through, so the voltage ratio is 1/√2 ≈ 0.707, which is −3 dB.' },
      { q: 'Why do we use DC coupling on the CRO for this experiment?', options: ['To see the true signal, including any DC level', 'To block the signal', 'To increase the bandwidth to 30 MHz', 'It doesn’t matter at all'], answer: 0, why: 'DC coupling shows everything. AC coupling would hide any DC offset and slightly distort very low frequencies.' },
      { q: 'One cycle spans 5 divisions at 0.2 ms/div. What is the frequency?', options: ['1 kHz', '5 kHz', '200 Hz', '10 kHz'], answer: 0, why: 'T = 5 × 0.2 ms = 1 ms, so f = 1/T = 1 kHz.' },
      { q: 'What does the red ATTEN button at −20 dB do to the output?', options: ['Divides it by 10', 'Divides it by 20', 'Doubles it', 'Changes the frequency'], answer: 0, why: '−20 dB is a factor of 10 in voltage (10^(−20/20) = 0.1).' },
    ],
    post: [
      { q: 'Above fc, how fast does the gain of a first-order filter fall?', options: ['−20 dB per decade', '−40 dB per decade', '−3 dB per decade', 'It stays flat'], answer: 0, why: 'A single pole gives −20 dB/decade (−6 dB/octave).' },
      { q: 'What is the phase of Vout relative to Vin at fc?', options: ['−45° (lags)', '+45° (leads)', '−90°', '0°'], answer: 0, why: 'φ = −tan⁻¹(ωRC) = −tan⁻¹(1) = −45°.' },
      { q: 'Your measured fc is 6 % off the theoretical value. The most likely reason is…', options: ['Component tolerance and reading error on the CRO', 'The CRO is broken', 'Ohm’s law does not apply', 'The generator frequency is random'], answer: 0, why: 'E12 parts are ±10 % and divisions are read to about ±0.1 div, which easily adds up to a few percent.' },
      { q: 'How would you double the cutoff frequency?', options: ['Halve R (or halve C)', 'Double R', 'Double C', 'Increase the amplitude'], answer: 0, why: 'fc ∝ 1/(RC), so halving either R or C doubles fc.' },
      { q: 'Where would you put the capacitor to make a high-pass filter instead?', options: ['In series, with R to ground', 'In parallel with the generator', 'Remove it', 'Across the CRO probe'], answer: 0, why: 'Swapping R and C gives a series C followed by a shunt R, which is the high-pass form.' },
    ],
  },
  solution: [
    { a: 'fg.out', b: 'bb:10:a', color: '#c62828' },
    { a: 'fg.gnd', b: 'rail:T-:3', color: '#222' },
    { a: 'scope.ch1', b: 'bb:10:b', color: '#2f86c9' },
    { a: 'scope.ch1.gnd', b: 'rail:T-:6', color: '#222' },
    { a: 'scope.ch2', b: 'bb:17:d', color: '#2f9a4e' },
    { a: 'scope.ch2.gnd', b: 'rail:T-:16', color: '#222' },
  ],
};

export const HALF_ADDER: ExperimentDef = {
  schema: 1,
  id: 'dsd-half-adder',
  title: 'Half Adder using 7486 (XOR) and 7408 (AND)',
  category: 'Digital',
  lab: 'dsd',
  group: 'DSD Lab — digital IC trainer',
  author: 'Lab Decoded',
  summary: 'Build a half adder on the ML-5551 digital IC trainer: 7486 XOR and 7408 AND in the IC sockets, patch cords to the logic switches and indicators, then verify the truth table.',
  aim: 'To realise a half adder using IC 7486 (quad XOR) and IC 7408 (quad AND) and verify its truth table.',
  apparatus: ['Digital IC trainer kit, Micro Logic ML-5551 (+5 V supply, logic switches, logic indicators, IC sockets)', 'IC 7486 — quad 2-input XOR', 'IC 7408 — quad 2-input AND', 'Patch cords (4 mm banana)'],
  theory:
    'A half adder adds two 1-bit numbers A and B. The SUM is 1 when exactly one input is 1, so S = A ⊕ B (an XOR gate). The CARRY is 1 only when both inputs are 1, so C = A·B (an AND gate). Both 74-series ICs are 14-pin DIPs: pin 14 is VCC (+5 V) and pin 7 is GND. The trainer’s ZIF sockets are 16-pin; a 14-pin IC sits at the pin-1 (lever) end, so its pins 8–14 land on socket pins 10–16. In the 7486 and 7408 gate 1 uses pins 1 and 2 as inputs and pin 3 as output. An unconnected TTL input floats HIGH.',
  components: [
    { id: 'U1', kind: 'IC', part: '7486', socket: 1 },
    { id: 'U2', kind: 'IC', part: '7408', socket: 2 },
  ],
  digital: {
    inputs: [{ node: 'tr.sw1', label: 'A' }, { node: 'tr.sw2', label: 'B' }],
    outputs: [{ node: 'tr.led1', label: 'S', expr: 'A^B' }, { node: 'tr.led2', label: 'C', expr: 'A&B' }],
  },
  design: { calc: 'led-resistor', params: { vcc: 5, vf: 2, iled: 0.01 } },
  steps: [
    { id: 'd1', title: 'Identify the ICs', explain: 'Every 74-series gate IC needs power on pin 14 and ground on pin 7. Get the orientation wrong and nothing works, or the IC heats up.', instruction: 'U1 (7486, XOR) sits in IC socket 1 and U2 (7408, AND) in IC socket 2, pin 1 at the lever end. The sockets are 16-pin: a 14-pin IC uses socket pins 1–7 down the left and 10–16 up the right, so IC pin 14 (VCC) is on socket pin 16. The pin names are printed beside each socket.', targets: ['comp:U1', 'comp:U2'], view: 'trainer', done: { manual: true } },
    { id: 'd2', title: 'Power U1 (7486)', explain: 'Without VCC and GND the gates inside the 7486 can\'t switch: its outputs float and the LEDs stay dark.', instruction: 'Patch the red +5V socket (DC POWER) to pin 14 of IC 1 and the black GND socket to pin 7. A 14-pin IC sits at the lever end of the 16-pin socket, so its pin 14 is the banana socket marked 16 — the label beside it reads VCC.', targets: ['tr.5v', 'zif:1:16', 'tr.gnd', 'zif:1:7'], view: 'trainer', done: { all: [{ connect: ['tr.5v', 'zif:1:16'] }, { connect: ['tr.gnd', 'zif:1:7'] }] } },
    { id: 'd3', title: 'Power U2 (7408)', explain: 'Each IC needs its own power connection. Banana plugs stack, so one +5 V socket can feed several cords.', instruction: 'Patch +5V to pin 14 of IC 2 (socket pin 16, labelled VCC) and GND to pin 7. There are two +5V and two GND sockets, and banana plugs stack too.', targets: ['tr.5v', 'zif:2:16', 'tr.gnd', 'zif:2:7'], view: 'trainer', done: { all: [{ connect: ['tr.5v', 'zif:2:16'] }, { connect: ['tr.gnd', 'zif:2:7'] }] } },
    { id: 'd4', title: 'Input A (switch S1)', explain: 'A is shared: the XOR gate (SUM) and the AND gate (CARRY) both look at the same input bit.', instruction: 'Patch logic switch S1 to pin 1 of socket 1 (XOR input) and to pin 1 of socket 2 (AND input).', targets: ['tr.sw1', 'zif:1:1', 'zif:2:1'], view: 'trainer', done: { all: [{ connect: ['tr.sw1', 'zif:1:1'] }, { connect: ['tr.sw1', 'zif:2:1'] }] } },
    { id: 'd5', title: 'Input B (switch S2)', explain: 'B is the second bit being added. It also goes to both gates.', instruction: 'Patch logic switch S2 to pin 2 of socket 1 and to pin 2 of socket 2.', targets: ['tr.sw2', 'zif:1:2', 'zif:2:2'], view: 'trainer', done: { all: [{ connect: ['tr.sw2', 'zif:1:2'] }, { connect: ['tr.sw2', 'zif:2:2'] }] } },
    { id: 'd6', title: 'Outputs to LEDs', explain: 'SUM = A ⊕ B comes from the XOR. CARRY = A·B comes from the AND. The LEDs show logic 1 as ON.', instruction: 'Patch socket 1 pin 3 (XOR output) to logic indicator L1 (SUM), and socket 2 pin 3 (AND output) to L2 (CARRY).', targets: ['zif:1:3', 'tr.led1', 'zif:2:3', 'tr.led2'], view: 'trainer', done: { all: [{ connect: ['zif:1:3', 'tr.led1'] }, { connect: ['zif:2:3', 'tr.led2'] }] } },
    { id: 'd6b', title: 'Read a logic level', explain: 'TTL outputs don\'t swing rail to rail: a 74LS HIGH is typically about 3.4 V and a LOW about 0.2 V. Anything above 2.0 V counts as a valid 1, below 0.8 V as a 0.', instruction: 'Set S1 = 1 and S2 = 0, then hover over IC 1 pin 3 (SUM): the readout at the bottom shows HIGH (1). L1 lights.', targets: ['tr.swbtn1', 'zif:1:3', 'tr.led1'], view: 'trainer', done: { all: [{ setting: 'sw1', eq: true }, { setting: 'sw2', eq: false }] } },
    { id: 'd7', title: 'Verify the truth table', explain: 'Checking all 2² = 4 input combinations proves the circuit is a half adder. 1 + 1 = 10 in binary, so S = 0 and C = 1.', instruction: 'Flip switches S1 and S2 to apply AB = 00, 01, 10, 11. Press “Record reading” for each combination and check L1 (S) and L2 (C).', targets: ['tr.swbtn1', 'tr.swbtn2', 'tr.led1', 'tr.led2'], view: 'trainer', done: { recorded: 4 } },
    { id: 'd8', title: 'Write the record', explain: 'Your record pairs the observed truth table with the expected one, which proves the design works.', instruction: 'Check the truth table in the Analysis drawer, then press “Generate lab record”.', targets: [], view: 'trainer', done: { manual: true } },
  ],
  quiz: {
    pre: [
      { q: 'Which pins power a 7486 or 7408?', options: ['Pin 14 = VCC, pin 7 = GND', 'Pin 1 = VCC, pin 8 = GND', 'Pin 7 = VCC, pin 14 = GND', 'Any two pins'], answer: 0, why: 'Standard 14-pin 74-series pinout: VCC on 14, ground on 7.' },
      { q: 'The SUM output of a half adder is…', options: ['A ⊕ B', 'A · B', 'A + B', '(A · B)′'], answer: 0, why: 'SUM is 1 when exactly one input is 1, which is XOR.' },
      { q: 'The CARRY output of a half adder is…', options: ['A · B', 'A ⊕ B', 'A + B', 'A′'], answer: 0, why: 'A carry happens only when both bits are 1, which is AND.' },
      { q: 'How do you find pin 1 of a DIP IC?', options: ['Just left of the notch / next to the dot', 'Always the top-right pin', 'The middle pin', 'Any pin can be pin 1'], answer: 0, why: 'With the notch on top (or left), pin 1 is at the notch corner and numbering runs anticlockwise.' },
      { q: 'An unconnected TTL input usually behaves like…', options: ['Logic 1 (HIGH)', 'Logic 0 (LOW)', 'A short to ground', 'It is ignored'], answer: 0, why: 'A floating 74LS input floats HIGH, which is why unused inputs should be tied.' },
    ],
    post: [
      { q: 'A = 1, B = 1. What are S and C?', options: ['S = 0, C = 1', 'S = 1, C = 1', 'S = 1, C = 0', 'S = 0, C = 0'], answer: 0, why: '1 + 1 = 10 in binary: sum bit 0, carry 1.' },
      { q: 'You measure 3.4 V on a HIGH output. Is that OK?', options: ['Yes, a 74LS HIGH is typically 2.7 to 3.4 V', 'No, it must be exactly 5 V', 'No, the IC is damaged', 'Only if the LED is off'], answer: 0, why: 'TTL outputs do not reach the rail. Anything above VIH = 2.0 V reads as a 1.' },
      { q: 'Why can’t a half adder be used alone for multi-bit addition?', options: ['It has no carry input', 'It has no XOR gate', 'It needs 12 V', 'It only works for A = B'], answer: 0, why: 'Higher bits need a carry-in, which takes a full adder (two half adders plus an OR gate).' },
      { q: 'All LEDs stay off whatever the switches do. The first thing to check is…', options: ['IC power: pin 14 to +5 V and pin 7 to GND', 'The LED colour', 'Swap the switches', 'Replace the trainer'], answer: 0, why: 'An unpowered IC has floating outputs, so the LEDs never light.' },
      { q: 'How many rows does the truth table of a 2-input circuit have?', options: ['4', '2', '8', '3'], answer: 0, why: '2ⁿ = 2² = 4 input combinations.' },
    ],
  },
  solution: [
    { a: 'tr.5v', b: 'zif:1:16', color: '#c62828' },
    { a: 'tr.gnd', b: 'zif:1:7', color: '#222' },
    { a: 'tr.5v', b: 'zif:2:16', color: '#c62828' },
    { a: 'tr.gnd', b: 'zif:2:7', color: '#222' },
    { a: 'tr.sw1', b: 'zif:1:1', color: '#e0a100' },
    { a: 'tr.sw1', b: 'zif:2:1', color: '#e0a100' },
    { a: 'tr.sw2', b: 'zif:1:2', color: '#2f86c9' },
    { a: 'tr.sw2', b: 'zif:2:2', color: '#2f86c9' },
    { a: 'zif:1:3', b: 'tr.led1', color: '#2f9a4e' },
    { a: 'zif:2:3', b: 'tr.led2', color: '#7b3fa0' },
  ],
};

export const SANDBOX: ExperimentDef = {
  schema: 1,
  id: 'sandbox-free-build',
  title: 'Free build — sandbox bench',
  category: 'Analog',
  author: 'Lab Decoded',
  summary: 'An empty bench. Pick parts from the Components panel, wire anything, and test it with the CRO, generator, power supply or multimeter.',
  aim: 'To build and test a circuit of my own design.',
  apparatus: ['Scientech 801C CRO', 'Scientech 4061 function generator', 'DC regulated power supply', 'Digital multimeter', 'Breadboard'],
  theory: 'Free build: no fixed procedure.',
  components: [],
  analysis: { vin: 'scope.ch1', vout: 'scope.ch2', theory: 'none' },
  steps: [{ id: 'f1', title: 'Build and test anything', instruction: 'Drop parts from the Parts bin, wire them up, and probe with any instrument. CH1 = input and CH2 = output feed the analysis graphs.', targets: [], view: 'bench', done: { manual: true } }],
};

export const DSD_SANDBOX: ExperimentDef = {
  schema: 1,
  id: 'dsd-sandbox-trainer',
  title: 'Free build — digital IC trainer',
  category: 'Digital',
  lab: 'dsd',
  group: 'DSD Lab — digital IC trainer',
  author: 'Lab Decoded',
  summary: 'An empty ML-5551 trainer: drop any 74LS IC into the 16-pin sockets and patch switches, clocks, the pulser and indicators.',
  aim: 'To build and test a digital circuit of my own design.',
  apparatus: ['Digital IC trainer (ML-5551): +5 V, 12 logic switches, 16 logic indicators, BCD 7-segment display, clocks 1 Hz–1 kHz, pulser', '74LS-series ICs', 'Patch cords'],
  theory: 'Every IC needs VCC (+5 V) and GND before it works — check the pin labels beside the socket. Unconnected TTL inputs float HIGH. Use the 1 Hz clock or the pulser to step counters and flip-flops slowly enough to watch.',
  components: [],
  steps: [{ id: 's1', title: 'Build and test anything', instruction: 'Drag ICs from the Components panel into the sockets, power them, then patch the logic switches, clocks or pulser to the inputs and the outputs to the indicators.', targets: [], view: 'trainer', done: { manual: true } }],
};

export const BUILTIN: ExperimentDef[] = [RC_LOWPASS, SANDBOX, ...AEC_EXPERIMENTS, ...DSD_EXPERIMENTS, HALF_ADDER, DSD_SANDBOX];

/** light validation for uploaded / shared experiments */
export function validateExperiment(x: any): string | null {
  if (!x || typeof x !== 'object') return 'Not a JSON object';
  if (x.schema !== 1) return 'Missing "schema": 1';
  for (const k of ['id', 'title', 'category', 'aim']) if (typeof x[k] !== 'string') return `Missing "${k}"`;
  if (!['Analog', 'Digital'].includes(x.category)) return '"category" must be Analog or Digital';
  if (!Array.isArray(x.components) || !Array.isArray(x.steps)) return '"components" and "steps" must be arrays';
  for (const s of x.steps) if (!s.id || !s.title || !s.done || !Array.isArray(s.targets)) return `Step ${s?.id ?? '?'} needs id, title, targets[] and done`;
  return null;
}
