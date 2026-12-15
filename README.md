# Lab Decoded — 3D Electronics Lab Simulator (MVP)

**Live:** https://qbitrix.github.io/lab-decoded/

A browser lab bench for Digital System Design and Analog Electronic Circuits practicals. A friendly guide character, Ohmi, explains every step (Duolingo-style), and you build like in Tinkercad Circuits: drag parts from the Components panel, drag them to move, and click to wire. It has a weathered wooden bench (textured from a real lab photo), a **Scientech 801C** CRO, a **Scientech 4061** function generator, a breadboard and a **Micro Logic ML-5551 digital IC trainer**, with:

- **Real circuit simulation.** Analog circuits are solved with complex nodal analysis (R, L, C, 50 Ω source, 1 MΩ‖30 pF probes) and Fourier synthesis for square and triangle waves. Whatever the student wires is what the CRO shows, including mistakes. Digital circuits are evaluated gate by gate (74LS00/02/04/08/32/86), with power checks, floating-HIGH inputs and output contention.
- **A CRO that behaves like one.** Graticule, glowing trace, AC/DC/GND coupling, Volts/Div, Time/Div, Y/X shift, Auto Level / Level / slope triggering (the trace rolls when untriggered), Dual/Mono, XY, X10, Intensity and Focus.
- **A 4061 that behaves like one.** 20×4 LCD, colour buttons (Range, Function, Modulation, red **Atten** 0/−20/−40 dB, Menu), and Frequency/Amplitude/Offset/Duty knobs.
- **Step-by-step experiments** with a 3D highlighter on the exact hole, clip, BNC, knob or button. Steps check themselves, then the lab advances.
- **AI Lab Tutor** that reads the live bench state and runs automatic diagnostics (missing ground, clipped trace, untriggered, ATTEN on, unpowered IC, floating inputs…).
- **Instrument Basics** guide with "show me" highlighting, a live CRO cursor helper (T = div × Time/Div, f = 1/T) and an attenuation demo.
- **Analysis drawer**: frequency response (gain and phase, simulated vs theory vs your readings), the Vout-vs-Vin transfer plot, truth table, timing diagram, 74LS VTC, a component comparison table (E12/E24 vs ideal, % error, one-click "Use"), and recorded readings.
- **Generate Lab Record**: Aim, Apparatus, Circuit/Connections, Theory & Procedure, Observations, Calculations and Result, built from the actual circuit and readings. You can copy it as Markdown, download it, or polish the wording with AI.
- **Digital multimeter**: a dial with V⎓, V~ (RMS), Ω and continuity, plus red/black leads. It reads real resistance from the circuit (R/L network, C open), node voltages, and TTL logic levels (HIGH ≈ 3.4 V, a floating input ≈ 1.4 V).
- **Tinkercad-style editing**: a Components panel (search + categories): resistor, ceramic and electrolytic capacitors, 7400/02/04/08/32/86. Drag a tile onto the breadboard (green snap ghost), or drag a placed part to move it. A live wire follows the mouse while you connect two points. The inspector has name, value with unit (Ω/kΩ/MΩ, pF/nF/µF), IC part swap, wire colour, Rotate, Move and Delete. The toolbar has Rotate, Delete, Undo/Redo (Ctrl+Z / Ctrl+Y), wire colour, Clear, Show solution and Fit view. ICs drop onto the breadboard or into an empty trainer socket.
- **Learn vs Practice**: Learn mode has Ohmi and the tutor walk through each step, highlight the exact target and fly the camera there. Practice mode is connect → test → verify on your own: steps still tick off, but with no hints.
- **Ohmi, the guide character**: an original oscilloscope-headed buddy with a speech bubble. In Learn mode it presents each step, explains *why* (every step carries an `explain` text), points with "Show me", runs "Check my work" diagnostics on your live bench, cheers when a step is done, and can read aloud (browser speech). In Practice mode it stays quiet and only gives hints when asked.
- **ML-5551 trainer**: 4 ZIF IC sockets with every pin brought out to blue banana sockets, 8 logic switches, 8 logic indicators, a BCD → 7-segment display (inputs A–D), a +5 V / GND supply, and patch cords with stacking banana plugs.
- **Experiment library**: 3 built-in labs (RC low-pass on the breadboard; half adder on the trainer; a free-build sandbox), publish the current setup to your library, share links, upload/paste JSON.

## Live demo

The GitHub Pages site serves `docs/index.html`, a single-file build. Rebuild it with `npm run build:single && cp dist-single/index.html docs/index.html`.

## Ideas borrowed from open-source labs (ideas only, no code copied)

- **Fritzing → connected-hole highlighting:** holes in use turn green. Hovering any hole or socket lights every point on the same electrical node in amber, which shows how the breadboard is wired inside.
- **Falstad CircuitJS → voltage colours:** the **Voltages** toggle colours wires green by signal level (and by logic HIGH on the trainer), grey at 0 V/ground, and red for negative DC.
- **India's Virtual Labs → Pretest / Posttest:** **Viva prep** has a "Before the lab" quiz and a "Viva practice" quiz per experiment. Ohmi explains each answer, which helps students do well in the real lab.

## Layout

- **Top bar:** experiment picker, Learn / Practice, then Viva prep, Instruments, Analysis, Ask tutor and Lab record.
- **Left:** the steps rail. It collapses to numbered dots and expands to the step path, readings and quick controls.
- **Right:** the Tinkercad-style **Components** drawer. Push it away with › and pull it back from the side tab.
- **Canvas toolbar:** Rotate, Delete, Undo/Redo, wire colour, camera view, Voltages, and a ⋯ menu (Clear wires, Show solution, Fly to each step).

## Also included

- Hover any knob, hole, socket, wire or part to see its value and what it is linked to. Click a part to change R1/C1 or see an IC's pinout.
- Side panel: quick controls, a live readout (f, CH1/CH2 Vpp, phase), and **Record reading**, which feeds the graphs and the record.
- Camera presets (Bench / Scope / Generator / Multimeter / Breadboard / Trainer) and auto-fly to each step. Steps auto-advance, with a progress path and a "Show solution" answer key.
- Keyboard: Delete removes the selected wire or part, Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y redoes, R rotates, Esc cancels.
- Dark mode and a mobile layout.

## Hosting

**GitHub Pages (set up):** every push to `main` builds the app and deploys it through `.github/workflows/deploy.yml`. One-time setup: in the repo, go to *Settings → Pages → Build and deployment → Source* and choose **GitHub Actions**. The site appears at `https://<owner>.github.io/<repo>/`.


`npm run build:single` produces one self-contained `dist-single/index.html`. You can host it anywhere static: Netlify Drop, GitHub Pages, Vercel or the claude.ai artifact. For a multi-file build, use `npm run build` → `dist/`.

## Run

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # static site in dist/
npm run build:single   # one self-contained HTML file in dist-single/
```

## Controls

- **Orbit**: drag. **Pan**: right-drag. **Zoom**: scroll on empty space.
- **Knobs**: scroll over the knob, or click / right-click (hold Shift to move faster). **Buttons**: click.
- **Wiring**: click a point (clip, trainer terminal or breadboard hole), then a second point. Click a wire and press Delete to remove it. Ctrl/Cmd+Z undoes the last wire, Esc cancels.
- **Trainer switches**: click the toggle levers.

## AI tutor backends

The tutor picks the first backend that is available:

1. **Claude-hosted artifact**: uses `claude.use("sample")` (the viewer is asked to consent on first use).
2. **Your own endpoint**: set `VITE_TUTOR_ENDPOINT=https://…` at build time. The app POSTs `{ messages:[{role,content}], system }` and expects `{ text }` back. Keep API keys on that server, not in the frontend.
3. **Built-in tutor**: if neither is available, a keyword answer is combined with live-bench diagnostics. It works fully offline.

## Adding an experiment

Experiments are plain JSON (`ExperimentDef` in `src/lab/types.ts`). Add one to `src/lab/experiments.ts`, or paste it in Library → Upload.

```ts
{
  schema: 1, id: 'aec-rc-highpass', title: 'RC High-Pass Filter', category: 'Analog',
  summary: '…', aim: '…', apparatus: ['…'], theory: '…',
  components: [
    { id: 'C1', kind: 'C', value: 100e-9, a: 'bb:10:c', b: 'bb:17:c', adjustable: true },
    { id: 'R1', kind: 'R', value: 1500,  a: 'bb:17:a', b: 'rail:T-:14', adjustable: true },
  ],
  analysis: { vin: 'bb:10:a', vout: 'bb:17:a', gnd: 'rail:T-:1', theory: 'rc-highpass' },
  design: { calc: 'rc-cutoff', params: { fc: 1000 } },
  steps: [
    { id: 's1', title: 'Generator → input', instruction: '…', explain: 'Why this step matters…', targets: ['fg.out', 'bb:10:a'], view: 'bench',
      done: { connect: ['fg.out', 'bb:10:a'] } },
    { id: 's2', title: '1 kHz sine', instruction: '…', targets: ['fg.knob.freq'],
      done: { all: [{ setting: 'fg.waveform', eq: 'sine' }, { setting: 'fg.freq', min: 950, max: 1050 }] } },
  ],
}
```

- **Node ids**: `bb:<col 1-30>:<row a-j>`, `rail:<T|B><+|->:<1-25>`, `fg.out`, `fg.gnd`, `scope.ch1`, `scope.ch1.gnd`, `scope.ch2`, `scope.ch2.gnd`, `dmm.v`, `dmm.com`, `tr.5v`, `tr.gnd`, `tr.sw1-8`, `tr.led1-8`, `tr.bcd1-4` (A = LSB), `zif:<socket 1-4>:<pin 1-14>`.
- **Highlight targets**: any node id, `comp:<id>`, `tr.swbtn<n>`, or a control id from `src/lab/layout.ts` (e.g. `scope.knob.timediv`, `fg.btn.atten`).
- **Conditions**: `connect`, `setting` (`fg.waveform`, `fg.freq`, `fg.vpp`, `fg.atten`, `scope.ch1.coupling`, `scope.ch1.vdiv`, `scope.timeDiv`, `scope.autoLevel`, `scope.dual`, `scope.xy`, `dmm.mode` = OFF/DCV/ACV/OHM/CONT), `recorded`, `manual`, `all`, `any`.
- **Digital labs**: put an IC in a trainer socket with `{ id, kind: 'IC', part: '7408', socket: 1 }` (or on the breadboard with `pin1: 'bb:<col>:f'`), and add a `digital` block with inputs, outputs and expected expressions (`A^B`, `A&B`, `!(A|B)` …).
- **Theory models and design calculators**: these are referenced by name. Add new ones in `src/lab/sim/calcs.ts`.

## Project layout

```
src/lab/types.ts          experiment schema
src/lab/experiments.ts    built-in labs + validation
src/lab/layout.ts         3D positions of every control, hole and terminal
src/lab/store.ts          zustand state, instrument actions, step checks
src/lab/sim/              netlist, AC nodal solver, digital evaluator, calculators
src/lab/record.ts         lab-record generator
src/lab/library.ts        local library + share links
src/scene/                React Three Fiber bench, instruments, CRT/LCD painters
src/ui/                   step panel, tutor, guide, analysis drawer, modals
src/ai/tutor.ts           tutor engine and AI backends
```

## Known limits (MVP)

- Only linear analog parts (R, L, C). Diodes, BJTs and op-amps need a nonlinear solver, which is the next step.
- The library and publishing are per browser (localStorage), plus share links and JSON. A class-wide shared library would need a small backend or the artifact `db` capability.
- Modulation, the component tester and TB Var are shown but not simulated.

## AEC Lab — BMSCE 26EC3IPAEC experiments

The library has a group with every experiment from the Analog Electronic Circuits lab manual. Each has guided steps with Ohmi's explanations, checks, a pre/post viva quiz, an answer key ("Load pre-wired") and analysis:

| # | Experiment | What the simulator shows |
|---|---|---|
| 1A | Diode as a switch (red/white/blue LED) | VD1 ≈ 0.6 V, VLED 1.8 V red / ≈2.9 V white-blue, KVL table, I–V curves |
| 1B | Transistor as a switch (BC107) | Inverted output at 1 kHz; LED blinks at 1–2 Hz |
| 2A | Zener reverse characteristics | IZ–VZ curve, breakdown ≈ 4.7 V (ammeter in series) |
| 2B | Zener voltage regulator | Load and line regulation curves |
| 3 | Clippers (positive, negative, double-ended) | Clip levels VR ± Vγ, X-Y transfer characteristic |
| 4 | Clampers (with/without reference) | DC shift with unchanged Vpp |
| 5 | RC-coupled amplifier (SL100) | VCE ≈ 5 V, mid-band ≈ 43 dB, fL, fH, bandwidth |
| 6 | RC phase-shift oscillator | Starts when the pot is lowered, ≈3.9 kHz, 60/120/180° taps |
| 7 | Crystal oscillator (BC107) | 1.000 MHz once the emitter pot is trimmed |
| 8 | Class B push-pull (SL100/SK100) | Crossover distortion, clipping near the rails |
| B1 | MOSFET characteristics | Transfer (Vt ≈ 1 V) and drain curves |
| B2 | MOSFET CS amplifier | 19.6 dB with CS, 11.3 dB without, response to 1 GHz |

The nonlinear engine (`src/lab/sim/spice.ts`) solves diodes (Shockley + Zener breakdown), BJTs (Ebers–Moll), MOSFETs (level 1) and crystals with Newton–Raphson, in DC, transient and small-signal AC.

## Two labs: AEC and DSD

The **AEC Lab / DSD Lab** switch at the top changes the whole bench.

**AEC Lab**: CRO, function generator, dual power supply, ammeter, multimeter and breadboard.
- Drag an instrument's body to slide it around the bench. Its probe and clip leads follow it.
- Click a knob to open its control panel. The panel has a slider, −/+ buttons and a box for typing an exact value (for example a frequency like `2.5k` Hz, an amplitude in Vpp, or supply volts).
- **Lock** (toolbar, or key L) freezes the camera, the instruments and the parts, so wiring isn't disturbed by stray touches. "⋯ → Put instruments back" resets their positions.

**DSD Lab**: only the digital IC trainer (ML-5551 style).
- 8 × 16-pin ZIF sockets with banana-socket pins. A 14-pin IC sits at the pin-1 (lever) end, so IC pins 8–14 land on socket pins 10–16. The pin names are printed beside the socket.
- 16 logic indicators, 12 logic switches, a BCD-to-7-segment display, and two +5 V and two GND sockets.
- Clock outputs at 1 Hz, 10 Hz, 100 Hz and 1 kHz. Fast clocks make an indicator look dim, as on the real kit.
- A pulser push-button with P and P̅ outputs, for clean single clock pulses.
- 26 ICs (74LS series):
  - Gates: 00, 02, 04, 08, 10, 11, 20, 27, 32, 86
  - Combinational: 83 adder, 85 comparator, 138/139 decoders, 147/148 encoders, 151/153 multiplexers
  - Sequential: 74 D flip-flop, 76 JK flip-flop, 90/93 ripple counters, 95/194 shift registers, 192/193 up/down counters
- The clocked logic simulator (`src/lab/sim/logic.ts`) keeps flip-flop and counter state, runs the clocks in real time edge by edge, and cascades ripple counters.

## DSD Lab — BMSCE 26EC3IPDSD experiments

Every aim of the DSD lab manual is in the library under **DSD Lab — BMSCE 26EC3IPDSD**. Each experiment comes with:
- its ICs placed in the trainer sockets
- steps that check each group of patch cords
- an answer key ("Load pre-wired")
- viva questions

| # | Experiment | ICs |
|---|---|---|
| 1A / 1B | Half adder and full adder with NAND gates | 7400 (×2 / ×3) |
| 1C | 4-bit parallel adder, and 2's-complement subtractor | 7483 |
| 2A–2D | 74153 verification; 8:1 MUX from two 4:1 MUXes; full adder and half adder with a MUX | 74153, 7404, 7432 |
| 3A–3C | 74139 verification; full subtractor; binary-to-Gray converter | 74139, 7404, 7420 |
| 4A–4C | 1-bit comparator from gates and from NAND only; 4-bit comparator | 7404/7408/7486, 7400, 7485 |
| 5A / 5B | Clocked SR flip-flop and JK flip-flop from NAND gates (shows race-around) | 7400, 7410 |
| 6A–6D | JK, T and D flip-flops with 7476; master–slave JK from NAND gates | 7476, 7404, 7410, 7400 |
| 7A–7C | Ripple up counter, down counter, Mod-5 counter | 7476 ×2, 7400 |
| 8 | 3-bit synchronous counter (Ja = Ka = Q1·Q0, Jb = Kb = Q0) | 7476 ×2, 7400 |
| 9 | 7495 SIPO, SISO, PIPO and PISO | 7495 |
| 10A / 10B | Ring counter and Johnson counter | 7495, 7404 |

**Combinational experiments** are checked row by row against the expected truth table. The 7483, 7485 and multiplexer experiments use the rows the manual lists.

**Sequential experiments** use the trainer's pulser as the clock. Every press records a row with Qn and Qn+1, and the row is checked against the circuit's next-state equation.

Gate-built latches are simulated with persistent gate outputs and realistic race resolution. So:
- S = R = 1 and the level-triggered JK with J = K = 1 end unpredictably.
- The master–slave flip-flop toggles exactly once per pulse.

All 26 answer keys are verified by `engine tests` (every truth-table row, and 60 random clock pulses per sequential circuit).
