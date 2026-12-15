import { IC_MODELS } from '../lab/sim/ics';
import { useLab, readings, checkCond, unmet, sim } from '../lab/store';
import { nodeLabel, TDIV, VDIV, FG_RANGE_LABEL } from '../lab/layout';
import { fgFreq, fgVpp, fgOffset } from '../lab/sim/analog';
import { eng, rcCutoff } from '../lab/sim/calcs';
import type { Condition } from '../lab/types';
import { dmmRead } from '../lab/sim/dmm';
import { leads, partLabel, LEAD_NAMES } from '../lab/parts';

type State = ReturnType<typeof useLab.getState>;

// ── AI backend discovery ─────────────────────────────────────
// 1) Claude artifact runtime (claude.use("sample"))  2) VITE_TUTOR_ENDPOINT  3) local engine
type Sampler = ((input: any, opts?: any) => Promise<{ text: string }>) & { json?: (input: any, opts?: any) => Promise<any> };
let samplerP: Promise<Sampler | null> | null = null;
export function getSampler(): Promise<Sampler | null> {
  if (samplerP) return samplerP;
  const cl = (window as any).claude;
  samplerP = cl?.use ? Promise.race([cl.use('sample').catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 20000))]) : Promise.resolve(null);
  return samplerP;
}
const ENDPOINT: string | undefined = (import.meta as any).env?.VITE_TUTOR_ENDPOINT;
export const aiMode = () => (ENDPOINT ? 'endpoint' : (window as any).claude?.use ? 'claude' : 'local');

// ── describing the live bench ────────────────────────────────
export function describeState(s: State): string {
  const r = readings(s);
  const step = s.exp.steps[s.stepIdx];
  const lines: string[] = [];
  lines.push(`Experiment: ${s.exp.title} (${s.exp.category}).`);
  lines.push(`Current step ${s.stepIdx + 1}/${s.exp.steps.length}: ${step.title} — ${step.instruction}`);
  lines.push(`Components: ${s.comps.map((c) => (c.kind === 'IC' ? `${c.id}=IC ${c.part} (${c.socket ? `in trainer IC socket ${c.socket}` : `pin1 at ${c.pin1}`})` : `${c.id}=${partLabel(c)} on ${leads(c).join(', ')}`)).join('; ')}.`);
  lines.push(`Wires: ${s.wires.length ? s.wires.map((w) => `${nodeLabel(w.a)} ↔ ${nodeLabel(w.b)}`).join('; ') : 'none'}.`);
  if (s.exp.category === 'Analog') {
    lines.push(`Function generator: ${s.fg.power ? 'on' : 'OFF'}, ${s.fg.waveform}, ${eng(fgFreq(s.fg), 'Hz')} (range ${FG_RANGE_LABEL[s.fg.rangeIdx]}), ${fgVpp(s.fg).toFixed(2)} Vpp after ${s.fg.atten} dB atten, offset ${fgOffset(s.fg).toFixed(2)} V.`);
    const sc = s.scope;
    lines.push(`Oscilloscope: ${sc.power ? 'on' : 'OFF'}, ${sc.xy ? 'X-Y' : sc.dual ? 'dual' : 'mono CH' + sc.chSel}, CH1 ${VDIV[sc.ch1.vdivIdx]} V/div ${sc.ch1.coupling}, CH2 ${VDIV[sc.ch2.vdivIdx]} V/div ${sc.ch2.coupling}, ${eng(TDIV[sc.timeIdx], 's')}/div, trigger ${sc.autoLevel ? 'Auto Level' : 'manual level ' + sc.level.toFixed(2)}.`);
    lines.push(`Measured: CH1 ${r.ch1.pp.toFixed(3)} Vpp, CH2 ${r.ch2.pp.toFixed(3)} Vpp${r.phaseDeg !== null ? `, CH2−CH1 phase ${r.phaseDeg.toFixed(1)}°` : ''}.`);
    const R = s.comps.find((c) => c.id === 'R1'), C = s.comps.find((c) => c.id === 'C1');
    if (R && C && R.kind === 'R' && C.kind === 'C') lines.push(`Theoretical fc = ${eng(rcCutoff(R.value, C.value), 'Hz')}.`);
  } else if (r.digital) {
    lines.push(`Switches: ${s.switches.map((v, i) => `S${i + 1}=${+v}`).join(' ')}. LEDs: ${r.digital.led.map((v, i) => `L${i + 1}=${+v}`).join(' ')}.`);
    lines.push(`IC power: ${Object.entries(r.digital.powered).map(([k, v]) => `${k} ${v ? 'powered' : 'NOT powered'}`).join(', ')}.`);
  }
  if (s.dmmMode !== 'OFF') {
    const d = dmmRead(s, s.dmmMode);
    lines.push(`Multimeter: dial on ${s.dmmMode}, display ${d.value} ${d.unit}.`);
  }
  lines.push(`Mode: ${s.mode === 'learn' ? 'Learn (wants step-by-step teaching)' : 'Practice (wants minimal hints)'}.`);
  lines.push(`Readings recorded: ${s.observations.length}.`);
  return lines.join('\n');
}

function condText(c: Condition, s: State): string {
  if ('connect' in c) return `${nodeLabel(c.connect[0])} is not yet connected to ${nodeLabel(c.connect[1])}`;
  if ('setting' in c) {
    const names: Record<string, string> = { 'fg.waveform': 'generator waveform', 'fg.freq': 'generator frequency', 'fg.vpp': 'output amplitude', 'fg.atten': 'ATTEN', 'scope.ch1.coupling': 'CH1 coupling', 'scope.ch2.coupling': 'CH2 coupling', 'scope.autoLevel': 'Auto Level', 'scope.timeDiv': 'Time/Div', 'scope.ch1.vdiv': 'CH1 Volts/Div', 'scope.dual': 'Dual mode', 'rps.a': 'power supply A', 'rps.b': 'power supply B', 'rps.on': 'power supply', 'dmm.mode': 'multimeter dial', 'scope.xy': 'XY mode' };
    const n = names[c.setting] ?? c.setting;
    if (c.eq !== undefined) return `${n} should be ${c.eq === true ? 'ON' : c.eq === false ? 'OFF' : c.eq}`;
    const fmt = (x: number) => (c.setting.startsWith('rps.') ? `${x} V` : c.setting.includes('freq') ? eng(x, 'Hz') : c.setting.includes('timeDiv') ? eng(x, 's') : x);
    return `${n} should be between ${fmt(c.min ?? -Infinity)} and ${fmt(c.max ?? Infinity)}`;
  }
  if ('not' in c) return c.text ?? 'undo the connection described in this step';
  if ('logic' in c) return `the trainer should show ${c.logic.map(([n, v]) => `${nodeLabel(n)} = ${v}`).join(', ')}`;
  if ('has' in c) {
    const what = c.has.part ? partLabel({ kind: c.has.kind, part: c.has.part } as any) : c.has.kind === 'D' ? 'a diode' : c.has.kind === 'Q' ? 'a transistor' : c.has.kind === 'M' ? 'a MOSFET' : 'the part';
    const names = (LEAD_NAMES as any)[c.has.kind] as string[] | undefined;
    const where = c.has.leads.map((n, i) => `${names?.[i] ?? `lead ${i + 1}`} on ${nodeLabel(n)}`).join(', ');
    return where ? `${what} should sit with ${where}` : `place ${what} on the breadboard`;
  }
  if ('recorded' in c) return `record at least ${c.recorded} reading(s) — you have ${s.observations.length}`;
  if ('manual' in c) return 'press “Mark done” when you have finished this step';
  return '';
}

export function diagnose(s: State): string[] {
  const out: string[] = [];
  const step = s.exp.steps[s.stepIdx];
  if (!checkCond(step.done, s, step.id)) for (const c of unmet(step.done, s, step.id)) out.push(condText(c, s));
  const r = readings(s);
  const { nets } = sim(s);
  if (s.exp.category === 'Analog') {
    const sc = s.scope;
    if (!s.fg.power) out.push('The function generator is switched off (orange Power button).');
    if (s.fg.atten > 0) out.push(`ATTEN is at −${s.fg.atten} dB, so the output is ${s.fg.atten === 20 ? '10×' : '100×'} smaller than the Amplitude knob suggests.`);
    if (!nets.same('fg.gnd', 'scope.ch1.gnd') || s.wires.every((w) => !w.a.endsWith('gnd') && !w.b.endsWith('gnd'))) {
      if (s.wires.some((w) => w.a === 'fg.out' || w.b === 'fg.out') && !s.wires.some((w) => w.a.endsWith('.gnd') || w.b.endsWith('.gnd'))) out.push('No ground clip is connected — the circuit has no return path to the generator.');
    }
    ([1, 2] as const).forEach((ch) => {
      const st = ch === 1 ? r.ch1 : r.ch2, set = ch === 1 ? sc.ch1 : sc.ch2;
      const shown = sc.dual || sc.chSel === ch;
      const vd = VDIV[set.vdivIdx];
      const connected = s.wires.some((w) => w.a === `scope.ch${ch}` || w.b === `scope.ch${ch}`);
      if (!connected) return;
      if (!shown || sc.xy) return;
      if (set.coupling === 'GND') out.push(`CH${ch} is set to GND, so it shows a flat line. Release the Gnd button.`);
      else if (st.pp / vd > 8.2) out.push(`CH${ch} is ${(st.pp / vd).toFixed(1)} divisions tall — larger than the screen. Turn the CH${ch} Volts/Div knob to a bigger value.`);
      else if (st.pp > 0.01 && st.pp / vd < 1) out.push(`CH${ch} is only ${(st.pp / vd).toFixed(2)} div tall — use a smaller Volts/Div for an accurate reading.`);
    });
    const cycles = (10 * TDIV[sc.timeIdx]) / (1 / r.f);
    if (!sc.xy && cycles > 12) out.push(`About ${cycles.toFixed(0)} cycles fit on screen — reduce Time/Div so you see 1–3 cycles.`);
    if (!sc.xy && cycles < 0.6) out.push(`Less than one cycle is on screen — increase Time/Div.`);
    if (!sc.autoLevel) out.push('Auto Level is off: if the trace rolls sideways, press AUTO LEVEL or turn the Level knob until it locks.');
  } else if (r.digital) {
    for (const [k, v] of Object.entries(r.digital.powered)) {
      if (v) continue;
      const ic = s.comps.find((c) => c.id === k);
      const m = ic?.kind === 'IC' ? IC_MODELS[ic.part] : null;
      out.push(m ? `${k} (${ic!.kind === 'IC' ? ic!.part : ''}) is not powered: pin ${m.vcc} (VCC) must reach +5 V and pin ${m.gnd} (GND) must reach GND.` : `${k} is not powered.`);
    }
    const fl = [...new Map(r.digital.floatingInputs.map((f) => [`${f.ic}-${f.pin}`, f])).values()].filter((f) => [1, 2].includes(f.pin));
    if (fl.length) out.push(`Floating input(s): ${fl.map((f) => `${f.ic} pin ${f.pin}`).join(', ')}. An open TTL input reads HIGH, which makes outputs look wrong.`);
    if (r.digital.contention.length) out.push('Two outputs (or an output and a switch) are wired together — remove the extra wire.');
  }
  return [...new Set(out)];
}

// ── offline tutor (keyword + live diagnostics) ───────────────
const KB: { k: RegExp; a: (s: State) => string }[] = [
  { k: /stable|roll|moving|drift|trigger|level/i, a: () => 'A rolling trace means the scope is not triggered. Press AUTO LEVEL (top-right), or turn LEVEL until the trace locks. Make sure the trigger source (CH1/2 · Trig 1/2) is a channel that actually has the signal.' },
  { k: /freq|period|time ?\/ ?div|cycle/i, a: (s) => `Count the horizontal divisions for one full cycle and multiply by Time/Div: T = div × Time/Div, then f = 1/T. Right now Time/Div = ${eng(TDIV[s.scope.timeIdx], 's')}. Example: 5 div × 0.2 ms = 1 ms, so f = 1 kHz. The cursor helper in Instrument Basics does this live.` },
  { k: /volt|amplitude|vpp|peak|div.*height/i, a: (s) => `Vpp = (vertical divisions from top to bottom of the wave) × Volts/Div. CH1 is at ${VDIV[s.scope.ch1.vdivIdx]} V/div, CH2 at ${VDIV[s.scope.ch2.vdivIdx]} V/div. Pick a Volts/Div that makes the wave 4–6 divisions tall.` },
  { k: /atten|\bdb\b|-20|-40/i, a: () => 'The red ATTEN button cycles 0 dB → −20 dB → −40 dB. −20 dB divides the output by 10, −40 dB by 100. Use it for small signals (mV range) — keep it at 0 dB for this lab.' },
  { k: /cut ?off|fc|-3 ?db|corner|0\.707/i, a: (s) => { const R = s.comps.find((c) => c.id === 'R1') as any, C = s.comps.find((c) => c.id === 'C1') as any; return `At the cutoff fc = 1/(2πRC) the output falls to 0.707 × Vin (−3 dB) and lags by 45°.${R && C ? ` With R = ${eng(R.value, 'Ω')} and C = ${eng(C.value, 'F')}, fc = ${eng(rcCutoff(R.value, C.value), 'Hz')}.` : ''} Tune the generator until Vout/Vin = 0.707 to measure it.`; } },
  { k: /phase|lag|lead/i, a: () => 'Measure the time shift Δt between the zero crossings of CH1 and CH2, then phase = 360° × Δt / T. A low-pass output lags; at fc the lag is 45°. X-Y mode shows the same thing as an ellipse.' },
  { k: /coupl|\bac\b|\bdc\b|gnd button/i, a: () => 'DC coupling shows the full signal including any offset. AC coupling removes the DC part (useful for small ripple on a large DC). GND disconnects the input and shows the 0 V reference line — use it to set the trace position with Y Shift.' },
  { k: /float|open input/i, a: () => 'A TTL (74LS) input left unconnected floats HIGH (reads as logic 1). Always tie unused inputs to a defined level.' },
  { k: /\bpins?\b|7486|7408|\bics?\b|notch/i, a: () => 'Click an IC to see its full pinout. For 14-pin gate ICs like 7486/7408, gate 1 uses pins 1 and 2 as inputs and pin 3 as output, pin 7 = GND and pin 14 = VCC. Not every IC follows that: the 7490/7493 have VCC on pin 5 and GND on pin 10, and most 16-pin ICs use pin 16 and pin 8. In the trainer the pin names are printed beside each socket.' },
  { k: /\bsum\b|carry|half adder|\bxor\b|\band gate/i, a: () => 'Half adder: SUM = A ⊕ B (XOR, 7486), CARRY = A·B (AND, 7408). Truth table AB → SC: 00→00, 01→10, 10→10, 11→01.' },
  { k: /multimeter|dmm|ohm|resist.*measure|continuity|meter/i, a: () => 'Multimeter: turn the dial to Ω to check a resistor (with power removed), V⎓ for DC/logic levels, V~ for the RMS of an AC signal, ·))) for continuity. Black lead to COM/ground, red lead to the point you are measuring. A TTL HIGH reads about 3.4 V, not 5 V.' },
  { k: /place|parts? bin|add (a )?(resistor|capacitor|ic)|rotate|move/i, a: () => 'To add a part, pick it from the Parts bin, hover the breadboard to see a green ghost, and click to drop it. R rotates it across the centre gap. Click a placed part to change its value, Move it or Delete it. ICs can also be dropped into an empty trainer IC socket.' },
  { k: /wire|connect|clip|probe|jumper|patch/i, a: () => 'Click one point (a clip, a trainer terminal or a breadboard hole), then click the second point to place a jumper. Click a wire to select it and press Delete to remove it. All five holes a–e (or f–j) of a column are connected inside the breadboard.' },
];

export function localAnswer(q: string, s: State): string {
  const diag = diagnose(s);
  const step = s.exp.steps[s.stepIdx];
  const hit = KB.find((x) => x.k.test(q));
  const parts: string[] = [];
  if (hit) parts.push(hit.a(s));
  if (!hit || /help|stuck|next|check|wrong|why|not working|what do/i.test(q)) {
    parts.push(`You are on step ${s.stepIdx + 1}: **${step.title}**. ${step.instruction}`);
    if (step.hint) parts.push(`Tip: ${step.hint}`);
  }
  if (diag.length) parts.push(`What I can see on your bench:\n${diag.map((d) => `• ${d}`).join('\n')}`);
  else parts.push('Everything I can check on your bench looks right for this step.');
  return parts.join('\n\n');
}

const SYSTEM = `You are "Lab Tutor", a patient teaching assistant in an engineering college electronics lab (Digital System Design and Analog Electronic Circuits). The student works on a simulated bench with a Scientech 801C oscilloscope and a Scientech 4061 function generator, a breadboard and a digital IC trainer.
Rules: answer in under 120 words; in Learn mode teach the next concrete connection or setting step by step, in Practice mode give only a hint unless asked for more; use the exact panel names (e.g. "Time/Div knob", "AUTO LEVEL button", "red ATTEN button", "Frequency Range button"); guide rather than doing the whole lab; when the student is stuck, point at the next concrete action; show formulas with numbers from their bench. Use plain text with short bullet points if helpful. Use only the bench state given; do not invent readings.`;

export async function askTutor(q: string, onText?: (t: string) => void): Promise<string> {
  const s = useLab.getState();
  const ctx = `LIVE BENCH STATE\n${describeState(s)}\nAUTOMATIC CHECKS\n${diagnose(s).join('\n') || 'none'}`;
  const history = s.tutor.filter((m) => !m.kind).filter((m, i, arr) => !(i === arr.length - 1 && m.text === q)).slice(-6).map((m) => `${m.role === 'user' ? 'STUDENT' : 'TUTOR'}: ${m.text}`).join('\n');
  const prompt = `${SYSTEM}\n\n${ctx}\n\n${history ? `EARLIER IN THIS CHAT\n${history}\n\n` : ''}STUDENT: ${q}`;
  const messages = [{ role: 'user' as const, content: prompt }];
  try {
    if (ENDPOINT) {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages, system: SYSTEM }) });
      const j = await res.json();
      if (j?.text) return j.text;
    }
    const sample = await getSampler();
    if (sample) {
      const r = await sample(messages, { modelTier: 'quick', cache: false, onText: ({ text }: { text: string }) => onText?.(text) });
      if (r?.text) return r.text;
    }
  } catch (e: any) {
    if (e?.code === 'rate_limited') return 'The AI tutor is busy — try again in a moment.\n\n' + localAnswer(q, s);
  }
  return localAnswer(q, s);
}

export async function polishRecord(md: string): Promise<string | null> {
  const sample = await getSampler();
  const prompt = `Rewrite this electronics lab record so it reads like a well-written student record for submission. Keep every number, table, formula and section heading exactly as given (Aim, Apparatus, Circuit / Connections, Theory & Procedure, Observations, Calculations, Result). Improve the Theory & Procedure prose and write a 2–3 sentence Result with an inference about any % error and its likely causes (component tolerance, reading error). Return Markdown only.\n\n${md}`;
  try {
    if (ENDPOINT) {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }) });
      const j = await res.json();
      return j?.text ?? null;
    }
    if (!sample) return null;
    const r = await sample(prompt, { modelTier: 'default' });
    return r?.text ?? null;
  } catch {
    return null;
  }
}
