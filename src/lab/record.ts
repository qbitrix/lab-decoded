import { useLab, sim } from './store';
import { leads, partLabel, LEAD_NAMES } from './parts';
import { nodeLabel, TDIV, VDIV, IC_NAME, FG_RANGE_LABEL } from './layout';
import { buildNets } from './sim/netlist';
import { AnalogModel, fgFreq, fgVpp, mag, arg } from './sim/analog';
import { DONT_CARE, expectedOf, inputVectors, nextKey, prevKey, rowMatches, simulateVec, varsOf, vecKey } from './sim/digital';
import { eng, rcCutoff, pctErr } from './sim/calcs';

type State = ReturnType<typeof useLab.getState>;
export type Record_ = { title: string; sections: { h: string; body: string; table?: { head: string[]; rows: (string | number)[][]; note?: string } }[] };

const f2 = (x: number, d = 2) => (isFinite(x) ? x.toFixed(d) : '—');

/** −3 dB crossing by log-interpolation over (f, gainDb) points */
export function findFc(pts: { f: number; g: number }[]) {
  const ref = pts.length ? Math.max(...pts.slice(0, 2).map((p) => p.g)) : 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (a.g - ref > -3 && b.g - ref <= -3) {
      const t = (-3 - (a.g - ref)) / (b.g - a.g);
      return Math.exp(Math.log(a.f) + t * (Math.log(b.f) - Math.log(a.f)));
    }
  }
  return NaN;
}

export function generateRecord(s: State): Record_ {
  const e = s.exp;
  const sec: Record_['sections'] = [];
  sec.push({ h: 'Aim', body: e.aim });
  const comp = s.comps.map((c) => (c.kind !== 'R' && c.kind !== 'C' && c.kind !== 'L' ? `${partLabel(c)} (${c.id})` : `${c.kind === 'R' ? 'Resistor' : c.kind === 'C' ? 'Capacitor' : 'Inductor'} ${c.id} = ${eng(c.value, c.kind === 'R' ? 'Ω' : c.kind === 'C' ? 'F' : 'H')}`));
  sec.push({ h: 'Apparatus', body: [...e.apparatus.filter((a) => !/^(Resistor|Capacitor|IC )/.test(a)), ...comp].map((x) => `- ${x}`).join('\n') });
  const conn = [
    ...s.comps.map((c) => (c.kind === 'IC' ? (c.socket ? `- ${c.id} (${c.part}) inserted in IC socket ${c.socket} of the trainer (notch up, pin 1 top-left)` : `- ${c.id} (${c.part}) placed across the centre channel, pin 1 at hole ${c.pin1!.split(':').slice(1).join('')}`) : `- ${c.id} (${partLabel(c)}): ${leads(c).map((n, i) => `${LEAD_NAMES[c.kind]?.[i] ?? (i ? 'b' : 'a')} → ${nodeLabel(n)}`).join(', ')}`)),
    ...s.wires.map((w) => `- ${nodeLabel(w.a)} → ${nodeLabel(w.b)}`),
  ];
  sec.push({ h: 'Circuit / Connections', body: conn.length ? conn.join('\n') : '- (no wiring yet)' });
  sec.push({ h: 'Theory & Procedure', body: `${e.theory}\n\n**Procedure**\n${e.steps.map((st, i) => `${i + 1}. ${st.instruction}`).join('\n')}` });

  if (e.category === 'Analog') {
    const R = s.comps.find((c) => c.id === 'R1'), C = s.comps.find((c) => c.id === 'C1');
    let rows = s.observations.filter((o) => o.kind === 'analog').map((o) => o.data as Record<string, number>);
    let note = 'Readings recorded on the simulated bench.';
    if (rows.length < 3) {
      // fall back to a simulated sweep using the student's circuit
      const nets = buildNets(s.wires, s.comps);
      const fgs = { ...s.fg, waveform: 'sine' as const };
      const m = new AnalogModel(nets, s.comps, fgs);
      const vin = e.analysis?.vin ?? 'scope.ch1', vout = e.analysis?.vout ?? 'scope.ch2';
      const solved = [100, 200, 500, 1e3, 2e3, 5e3, 10e3, 20e3].map((f) => {
        const a = m.volt(nets.of(vin), f), b = m.volt(nets.of(vout), f);
        const ok = mag(a) > 1e-9;
        const A = fgVpp(fgs) || 4;
        return { f, vin: ok ? A * mag(a) : NaN, vout: ok ? A * mag(b) : NaN, gainDb: ok ? 20 * Math.log10(mag(b) / mag(a)) : NaN, phase: ok ? ((arg(b) - arg(a)) * 180) / Math.PI : NaN };
      });
      if (solved.every((r) => isFinite(r.gainDb))) {
        rows = solved;
        note = 'Fewer than 3 readings were recorded, so this table is a simulated sweep of the wired circuit. Record your own readings for submission.';
      }
    }
    sec.push({
      h: 'Observations',
      body: `Input: sine wave, ${fgVpp(s.fg).toFixed(2)} Vpp. CRO: CH1 ${VDIV[s.scope.ch1.vdivIdx]} V/div, CH2 ${VDIV[s.scope.ch2.vdivIdx]} V/div.`,
      table: { head: ['Sl. No.', 'f (Hz)', 'Vin (Vpp)', 'Vout (Vpp)', 'Av = Vout/Vin', 'Gain (dB)', 'Phase (°)'], rows: rows.map((r, i) => [i + 1, f2(r.f, r.f < 100 ? 1 : 0), f2(r.vin), f2(r.vout), f2(r.vout / r.vin, 3), f2(r.gainDb), f2(r.phase, 1)]), note },
    });
    const calc: string[] = [];
    let result = '';
    if (R && C && R.kind === 'R' && C.kind === 'C') {
      const fcT = rcCutoff(R.value, C.value);
      const fcM = findFc(rows.map((r) => ({ f: r.f, g: r.gainDb })).filter((p) => isFinite(p.g)));
      calc.push(`Theoretical cutoff: fc = 1 / (2π·R·C) = 1 / (2π × ${eng(R.value, 'Ω')} × ${eng(C.value, 'F')}) = **${eng(fcT, 'Hz')}**`);
      if (rows[0]) calc.push(`Sample gain at f = ${f2(rows[0].f, 0)} Hz: Av = ${f2(rows[0].vout)} / ${f2(rows[0].vin)} = ${f2(rows[0].vout / rows[0].vin, 3)} → 20·log₁₀(Av) = ${f2(rows[0].gainDb)} dB`);
      if (isFinite(fcM)) {
        calc.push(`Practical cutoff (−3 dB point, interpolated from the table): fc ≈ **${eng(fcM, 'Hz')}**`);
        calc.push(`% error = (fc,prac − fc,theo) / fc,theo × 100 = ${f2(pctErr(fcM, fcT))} %`);
      } else calc.push('Practical cutoff: the −3 dB point lies outside the recorded range — take readings on both sides of fc.');
      const target = e.design?.params?.fc;
      if (target) calc.push(`Design target was ${eng(target, 'Hz')}; chosen R1 gives ${f2(pctErr(fcT, target))} % deviation.`);
      result = `The RC low-pass filter was built with R = ${eng(R.value, 'Ω')} and C = ${eng(C.value, 'F')}. The theoretical cutoff is ${eng(fcT, 'Hz')}${isFinite(fcM) ? ` and the measured −3 dB frequency is ${eng(fcM, 'Hz')} (${f2(pctErr(fcM, fcT))} % error)` : ''}. Above fc the gain falls at about −20 dB/decade and the output lags the input, approaching −90°.`;
    }
    sec.push({ h: 'Calculations', body: calc.map((c) => `- ${c}`).join('\n') });
    sec.push({ h: 'Result', body: result || 'Frequency response plotted and verified.' });
    sec.push({ h: 'Bench settings at the time of writing', body: `Function generator: ${s.fg.waveform}, ${eng(fgFreq(s.fg), 'Hz')} (range ${FG_RANGE_LABEL[s.fg.rangeIdx]}), atten ${s.fg.atten} dB. CRO time base ${eng(TDIV[s.scope.timeIdx], 's')}/div.` });
  } else if (e.digital) {
    const d = e.digital;
    const sd = sim(s).digital;
    const unpowered = sd && Object.values(sd.powered).some((v) => !v);
    if (d.sequential) {
      const head = [...d.inputs.map((x) => x.label), ...d.outputs.map((o) => prevKey(o.label)), ...d.outputs.map((o) => nextKey(o.label))];
      let ok = s.observations.length > 0;
      const rows = s.observations.map((o, i) => {
        const m = rowMatches(d, o.data);
        if (m === false) ok = false;
        return [i + 1, ...head.map((h) => o.data[h] ?? '—'), m === null ? '—' : m ? '✓' : '✗'];
      });
      sec.push({ h: 'Observations', body: 'One row per clock pulse from the trainer’s pulser: state before (n) and after (n+1). 1 = HIGH / LED on.', table: { head: ['Pulse', ...head, 'Check'], rows } });
      sec.push({ h: 'Next-state equations', body: d.outputs.filter((o) => o.next).map((o) => `- ${o.label}(n+1) = ${o.show ?? o.next}`).join('\n') });
      sec.push({ h: 'Result', body: !s.observations.length ? 'No clock pulses recorded yet.' : ok ? `${e.title}: every recorded transition agrees with the expected behaviour — verified.` : `Rows marked ✗ do not follow the expected behaviour.${unpowered ? ' At least one IC is not powered.' : ''} Check the wiring and repeat.` });
    } else {
      const nets = buildNets(s.wires, s.comps);
      const rows: (string | number)[][] = [];
      let ok = true;
      for (const vec of inputVectors(d)) {
        const rec = s.observations.find((o) => o.id === vecKey(vec));
        const got = simulateVec(nets, s.comps, d, vec);
        const obs = d.outputs.map((o, i) => (rec ? Number(rec.data[o.label]) : got[i]));
        const exp = expectedOf(d, varsOf(d, vec));
        const match = exp.every((v, i) => v === DONT_CARE || v === obs[i]);
        if (!match) ok = false;
        rows.push([...vec, ...exp.map((v) => (v === DONT_CARE ? 'X' : v)), ...obs, match ? '✓' : '✗']);
      }
      sec.push({
        h: 'Observations',
        body: 'Truth table (1 = switch up / LED on).',
        table: { head: [...d.inputs.map((i) => i.label), ...d.outputs.map((o) => `${o.label} (expected)`), ...d.outputs.map((o) => `${o.label} (observed)`), 'Match'], rows, note: 'Observed columns use your recorded readings where you recorded that row, otherwise the LEDs on your current wiring.' },
      });
      sec.push({ h: 'Expressions', body: d.outputs.filter((o) => o.expr).map((o) => `- ${o.label} = ${o.expr}`).join('\n') });
      sec.push({ h: 'Result', body: ok ? `${e.title}: the truth table was verified.` : `The outputs do not match the expected truth table in the rows marked ✗.${unpowered ? ' At least one IC is not powered (check its VCC and GND pins).' : ''} Check the wiring and repeat.` });
    }
  }
  return { title: e.title, sections: sec };
}

export function toMarkdown(r: Record_) {
  const out = [`# ${r.title}`, ''];
  for (const s of r.sections) {
    out.push(`## ${s.h}`, '', s.body, '');
    if (s.table) {
      out.push(`| ${s.table.head.join(' | ')} |`, `| ${s.table.head.map(() => '---').join(' | ')} |`);
      for (const row of s.table.rows) out.push(`| ${row.join(' | ')} |`);
      if (s.table.note) out.push('', `_${s.table.note}_`);
      out.push('');
    }
  }
  return out.join('\n');
}
