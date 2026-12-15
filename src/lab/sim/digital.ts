// Stateless digital evaluation (truth tables, lab-record checks) — the live, clocked
// simulation of the trainer is in logic.ts.
import type { ComponentDef } from '../types';
import { Nets } from './netlist';
import { LogicRuntime, type DigitalResult } from './logic';
export type { Logic, DigitalResult } from './logic';

export function evalDigital(nets: Nets, comps: ComponentDef[], switches: boolean[]): DigitalResult {
  const r = new LogicRuntime();
  r.configure(nets, comps, [], switches);
  return r.result;
}

/** expression like "A^B" or "A&B" over A,B,C,D → 0/1. Only whitelisted characters are allowed. */
export function evalExpr(expr: string, vars: Record<string, number>): number {
  if (!/^[ABCD01&|^!() ]+$/.test(expr)) throw new Error('bad expression');
  const js = expr.replace(/!([ABCD01])/g, '(1^$1)').replace(/!/g, '1^').replace(/[ABCD]/g, (m) => String(vars[m] ?? 0));
  return Number(new Function(`return (${js})&1`)());
}
