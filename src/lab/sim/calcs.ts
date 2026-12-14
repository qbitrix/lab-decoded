// Standard values, engineering formatting, design calculators and theory models.

export const E6 = [1.0, 1.5, 2.2, 3.3, 4.7, 6.8];
export const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
export const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
export const SERIES: Record<string, number[]> = { E6, E12, E24 };

/** all values of a series between lo and hi */
export function seriesValues(series: number[], lo: number, hi: number) {
  const out: number[] = [];
  for (let d = Math.floor(Math.log10(lo)) - 1; d <= Math.ceil(Math.log10(hi)); d++)
    for (const m of series) {
      const v = +(m * 10 ** d).toPrecision(3);
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
    }
  return out;
}
export function nearest(series: number[], target: number, n = 2) {
  const vals = seriesValues(series, target / 12, target * 12);
  return vals.sort((a, b) => Math.abs(Math.log(a / target)) - Math.abs(Math.log(b / target))).slice(0, n).sort((a, b) => a - b);
}
export const RES_CHOICES = seriesValues(E12, 10, 1e6);
export const CAP_CHOICES = seriesValues(E6, 1e-9, 100e-6);

const PFX: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
export function eng(v: number, unit = '', digits = 3) {
  if (!isFinite(v)) return '—';
  if (v === 0) return `0 ${unit}`.trim();
  const a = Math.abs(v);
  for (const [k, p] of PFX) if (a >= k * 0.9995) return `${+(v / k).toPrecision(digits)} ${p}${unit}`;
  return `${+(v / 1e-12).toPrecision(digits)} p${unit}`;
}
export const pctErr = (actual: number, target: number) => ((actual - target) / target) * 100;

// ── theory models for the analysis drawer ────────────────────
export function theoryH(model: string | undefined, R: number, C: number, f: number) {
  const x = 2 * Math.PI * f * R * C;
  if (model === 'rc-lowpass') return { mag: 1 / Math.sqrt(1 + x * x), ph: -Math.atan(x) };
  if (model === 'rc-highpass') return { mag: x / Math.sqrt(1 + x * x), ph: Math.PI / 2 - Math.atan(x) };
  return null;
}
export const rcCutoff = (R: number, C: number) => 1 / (2 * Math.PI * R * C);

// ── design calculators (referenced by name from experiment JSON) ──
export type DesignRow = { label: string; series: string; value: number; unit: string; errPct: number; resultLabel: string; result: string; resultErrPct: number; apply?: { comp: string; value: number } };
export type DesignOut = { title: string; target: string; ideal: string; rows: DesignRow[]; note: string };

export const DESIGN_CALCS: Record<string, (p: Record<string, number>, vals: Record<string, number>) => DesignOut[]> = {
  'rc-cutoff': (p, v) => {
    const fc = p.fc, C = v.C1, R = v.R1;
    const Ri = 1 / (2 * Math.PI * fc * C);
    const Ci = 1 / (2 * Math.PI * fc * R);
    const rRows = (['E12', 'E24'] as const).flatMap((s) =>
      nearest(SERIES[s], Ri).map((x) => ({ label: 'R1', series: s, value: x, unit: 'Ω', errPct: pctErr(x, Ri), resultLabel: 'fc', result: eng(rcCutoff(x, C), 'Hz'), resultErrPct: pctErr(rcCutoff(x, C), fc), apply: { comp: 'R1', value: x } })),
    );
    const cRows = (['E6', 'E12'] as const).flatMap((s) =>
      nearest(SERIES[s], Ci).map((x) => ({ label: 'C1', series: s, value: x, unit: 'F', errPct: pctErr(x, Ci), resultLabel: 'fc', result: eng(rcCutoff(R, x), 'Hz'), resultErrPct: pctErr(rcCutoff(R, x), fc), apply: { comp: 'C1', value: x } })),
    );
    return [
      { title: `Pick R1 for fc = ${eng(fc, 'Hz')} with C1 = ${eng(C, 'F')}`, target: `R = 1 / (2π·fc·C)`, ideal: eng(Ri, 'Ω', 4), rows: rRows, note: 'E12 parts are ±10 %, E24 parts ±5 %: the closest E24 value is usually the better pick.' },
      { title: `…or pick C1 for fc = ${eng(fc, 'Hz')} with R1 = ${eng(R, 'Ω')}`, target: `C = 1 / (2π·fc·R)`, ideal: eng(Ci, 'F', 4), rows: cRows, note: 'Capacitors are usually stocked only in E6 / E12 values, so it is easier to fix C and tune R.' },
    ];
  },
  'led-resistor': (p) => {
    const Ri = (p.vcc - p.vf) / p.iled;
    const rows = (['E12', 'E24'] as const).flatMap((s) =>
      nearest(SERIES[s], Ri).map((x) => ({ label: 'R', series: s, value: x, unit: 'Ω', errPct: pctErr(x, Ri), resultLabel: 'I_LED', result: eng((p.vcc - p.vf) / x, 'A'), resultErrPct: pctErr((p.vcc - p.vf) / x, p.iled) })),
    );
    return [{ title: `LED series resistor for ${eng(p.iled, 'A')} from ${p.vcc} V (Vf = ${p.vf} V)`, target: 'R = (Vcc − Vf) / I_LED', ideal: eng(Ri, 'Ω', 4), rows, note: 'The trainer LEDs already have resistors. Use this if you drive an external LED from a gate output (74LS outputs source only ~0.4 mA HIGH, so sink the LED from the output to +5 V).' }];
  },
};

/** 74LS-family voltage transfer characteristic (typical) — used for the digital "transfer" graph */
export function ttlVTC(vin: number, invert = false) {
  let v: number;
  if (vin < 0.7) v = 3.4;
  else if (vin < 1.3) v = 3.4 - ((vin - 0.7) / 0.6) * 0.9;
  else if (vin < 1.5) v = 2.5 - ((vin - 1.3) / 0.2) * 2.3;
  else v = 0.2;
  return invert ? v : 3.6 - v;
}
