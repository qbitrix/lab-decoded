import type { ComponentDef, IC } from '../types';
import { IC_GATES, icPin } from '../layout';
import { Nets } from './netlist';

export type Logic = 0 | 1 | undefined;
export type DigitalResult = {
  net: Map<string, Logic>;
  led: boolean[];
  /** BCD value on the 7-segment inputs (floating = HIGH), null if no input is wired */
  bcd: number | null;
  powered: Record<string, boolean>;
  floatingInputs: { ic: string; pin: number }[];
  contention: string[];
};

const FN = {
  AND: (a: number[]) => +a.every(Boolean),
  OR: (a: number[]) => +a.some(Boolean),
  XOR: (a: number[]) => a.reduce((x, y) => x ^ y, 0),
  NAND: (a: number[]) => +!a.every(Boolean),
  NOR: (a: number[]) => +!a.some(Boolean),
  NOT: (a: number[]) => +!a[0],
} as const;

export function evalDigital(nets: Nets, comps: ComponentDef[], switches: boolean[]): DigitalResult {
  const drivers = new Map<string, Set<number>>();
  const drive = (net: string, v: number) => {
    if (!drivers.has(net)) drivers.set(net, new Set());
    drivers.get(net)!.add(v);
  };
  const fixed = () => {
    drivers.clear();
    drive(nets.of('tr.5v'), 1);
    drive(nets.of('tr.gnd'), 0);
    switches.forEach((s, i) => drive(nets.of(`tr.sw${i + 1}`), s ? 1 : 0));
  };
  const ics = comps.filter((c): c is IC => c.kind === 'IC');
  const powered: Record<string, boolean> = {};
  for (const ic of ics) powered[ic.id] = nets.same(icPin(ic, 14), 'tr.5v') && nets.same(icPin(ic, 7), 'tr.gnd');

  const value = (net: string): Logic => {
    const d = drivers.get(net);
    if (!d || d.size === 0) return undefined;
    return d.size > 1 ? 0 : (([...d][0]) as 0 | 1); // contention pulls low
  };
  let floating: { ic: string; pin: number }[] = [];
  let outs = new Map<string, number>();
  for (let pass = 0; pass < 8; pass++) {
    fixed();
    for (const [n, v] of outs) drive(n, v);
    const next = new Map<string, number>();
    floating = [];
    for (const ic of ics) {
      if (!powered[ic.id]) continue;
      const g = IC_GATES[ic.part];
      for (const gate of g.gates) {
        const ins = gate.slice(0, -1), out = gate[gate.length - 1];
        const vals = ins.map((p) => {
          const v = value(nets.of(icPin(ic, p)));
          if (v === undefined) floating.push({ ic: ic.id, pin: p });
          return v === undefined ? 1 : v; // TTL: floating input reads HIGH
        });
        next.set(nets.of(icPin(ic, out)), FN[g.fn](vals));
      }
    }
    const same = next.size === outs.size && [...next].every(([k, v]) => outs.get(k) === v);
    outs = next;
    if (same) break;
  }
  fixed();
  for (const [n, v] of outs) drive(n, v);
  const net = new Map<string, Logic>();
  const contention: string[] = [];
  for (const [k, s] of drivers) {
    net.set(k, value(k));
    if (s.size > 1) contention.push(k);
  }
  const led = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => value(nets.of(`tr.led${i}`)) === 1);
  const bcdIn = [1, 2, 3, 4].map((i) => value(nets.of(`tr.bcd${i}`)));
  const bcd = bcdIn.every((v) => v === undefined) ? null : bcdIn.reduce<number>((a, v, i) => a + ((v ?? 1) << i), 0);
  return { net, led, bcd, powered, floatingInputs: floating, contention };
}

/** expression like "A^B" or "A&B" over A,B,C,D → 0/1. Only whitelisted characters are allowed. */
export function evalExpr(expr: string, vars: Record<string, number>): number {
  if (!/^[ABCD01&|^!() ]+$/.test(expr)) throw new Error('bad expression');
  const js = expr.replace(/!([ABCD01])/g, '(1^$1)').replace(/!/g, '1^').replace(/[ABCD]/g, (m) => String(vars[m] ?? 0));
  return Number(new Function(`return (${js})&1`)());
}
