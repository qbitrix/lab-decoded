// Truth tables and next-state checks for the digital experiments. The live, clocked
// simulation of the trainer is in logic.ts; here each input combination is evaluated afresh.
import type { ComponentDef, ExperimentDef } from '../types';
import { Nets } from './netlist';
import { LogicRuntime, type DigitalResult } from './logic';
export type { Logic, DigitalResult } from './logic';

export type DigitalSpec = NonNullable<ExperimentDef['digital']>;
/** an expected value of 2 means "don't care / not allowed" (e.g. S = R = 1) */
export const DONT_CARE = 2;

export function evalDigital(nets: Nets, comps: ComponentDef[], switches: boolean[]): DigitalResult {
  const r = new LogicRuntime();
  r.configure(nets, comps, [], switches);
  return r.result;
}

/** identifier used for a label inside expressions ("Q2" → Q2, "A>B" → AB) */
export const varName = (label: string) => label.replace(/[^A-Za-z0-9_]/g, '');

/**
 * Evaluates a small boolean/arithmetic expression over the experiment's own variables,
 * e.g. "A^B^C", "(A&B)|(B&C)", "Mode ? A : SI", "((A3*8+A2*4+A1*2+A0)>(B3*8+B2*4+B1*2+B0))".
 * Only numbers, operators and the given variable names are accepted — nothing else can run.
 */
export function evalExpr(expr: string, vars: Record<string, number>): number {
  const toks = expr.match(/[A-Za-z_][A-Za-z0-9_]*|\d+|>>|<<|===|==|!==|!=|<=|>=|&&|\|\||[&|^!~+\-*()<>?:%]|\s+/g);
  if (!toks || toks.join('') !== expr) throw new Error(`bad expression: ${expr}`);
  const js = toks
    .map((t) => {
      if (!/^[A-Za-z_]/.test(t)) return t;
      if (!(t in vars)) throw new Error(`unknown name "${t}" in ${expr}`);
      return `(${Number(vars[t]) | 0})`;
    })
    .join('');
  const r = Number(new Function(`return (${js})`)());
  return r === DONT_CARE ? DONT_CARE : r & 1;
}

export const swIndex = (node: string) => Number(node.slice(5)) - 1; // tr.swN
export const ledIndex = (node: string) => Number(node.slice(6)) - 1; // tr.ledN

/** input combinations to tabulate: the experiment's own list, or every combination for ≤ 6 inputs */
export function inputVectors(d: DigitalSpec): number[][] {
  if (d.rows) return d.rows;
  const n = d.inputs.length;
  if (n > 6) return [];
  return Array.from({ length: 1 << n }, (_, k) => d.inputs.map((_, i) => (k >> (n - 1 - i)) & 1));
}
export const varsOf = (d: DigitalSpec, vec: number[]) => Object.fromEntries(d.inputs.map((x, i) => [varName(x.label), vec[i]]));
export const vecKey = (vec: (number | string)[]) => vec.join('');

/** what the LEDs show for one input combination on the student's wiring */
export function simulateVec(nets: Nets, comps: ComponentDef[], d: DigitalSpec, vec: number[], nSwitches = 12): number[] {
  const sw = Array(nSwitches).fill(false);
  d.inputs.forEach((x, i) => (sw[swIndex(x.node)] = !!vec[i]));
  const res = evalDigital(nets, comps, sw);
  return d.outputs.map((o) => +res.led[ledIndex(o.node)]);
}
export const expectedOf = (d: DigitalSpec, vars: Record<string, number>) => d.outputs.map((o) => (o.expr ? evalExpr(o.expr, vars) : DONT_CARE));

// ── sequential circuits: rows recorded around each clock pulse ──
export const prevKey = (label: string) => `${label}(n)`;
export const nextKey = (label: string) => `${label}(n+1)`;
/** expected next state for a recorded row (inputs + previous outputs), or null if the row has no "before" values */
export function expectedNext(d: DigitalSpec, data: Record<string, number | string>): number[] | null {
  if (!d.outputs.every((o) => prevKey(o.label) in data)) return null;
  const vars: Record<string, number> = {};
  for (const x of d.inputs) vars[varName(x.label)] = Number(data[x.label]);
  for (const o of d.outputs) vars[`${varName(o.label)}n`] = Number(data[prevKey(o.label)]);
  return d.outputs.map((o) => (o.next ? evalExpr(o.next, vars) : DONT_CARE));
}
export function rowMatches(d: DigitalSpec, data: Record<string, number | string>): boolean | null {
  const exp = expectedNext(d, data);
  if (!exp) return null;
  return d.outputs.every((o, i) => exp[i] === DONT_CARE || Number(data[nextKey(o.label)]) === exp[i]);
}
