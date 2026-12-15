// TTL IC library: pinouts and behaviour of the 74LS-series chips used in a DSD lab.
// Each model maps pin numbers (1-based, as printed in the data sheet) to logic.
import type { ICPart } from '../types';

export type Bit = 0 | 1;
export type Read = (pin: number) => Bit;
export interface ICModel {
  name: string;
  family: 'Gates' | 'Combinational' | 'Sequential';
  pins: 14 | 16;
  vcc: number;
  gnd: number;
  /** pin labels, index 0 = pin 1 */
  pinNames: string[];
  ins: number[];
  outs: number[];
  /** gate packages: each gate settles on its own, so latches built from gates behave like real ones */
  units?: { ins: number[]; out: number; fn: (a: Bit[]) => Bit }[];
  /** clocked pins and the edge that acts on them */
  edges?: { pin: number; edge: 'rise' | 'fall' }[];
  init?: () => any;
  /** outputs from the current inputs and stored state; may apply asynchronous set/clear to the state */
  comb: (v: Read, st: any) => Record<number, Bit>;
  /** an active clock edge arrived on `pin` */
  clock?: (pin: number, v: Read, st: any) => void;
}

const b = (x: unknown): Bit => (x ? 1 : 0);
const num = (v: Read, pins: number[]) => pins.reduce((a, p, i) => a + (v(p) << i), 0);
const bitsOut = (pins: number[], n: number): Record<number, Bit> => Object.fromEntries(pins.map((p, i) => [p, b((n >> i) & 1)]));

// ── simple gate packages ─────────────────────────────────────
type GateFn = (a: Bit[]) => Bit;
const AND: GateFn = (a) => b(a.every(Boolean));
const OR: GateFn = (a) => b(a.some(Boolean));
const NAND: GateFn = (a) => b(!a.every(Boolean));
const NOR: GateFn = (a) => b(!a.some(Boolean));
const XOR: GateFn = (a) => a.reduce<Bit>((x, y) => (x ^ y) as Bit, 0);
const NOT: GateFn = (a) => b(!a[0]);
function gates(name: string, fn: GateFn, list: number[][], pinNames: string[]): ICModel {
  return {
    name,
    family: 'Gates',
    pins: 14,
    vcc: 14,
    gnd: 7,
    pinNames,
    ins: list.flatMap((g) => g.slice(0, -1)),
    outs: list.map((g) => g[g.length - 1]),
    units: list.map((g) => ({ ins: g.slice(0, -1), out: g[g.length - 1], fn })),
    comb: (v) => Object.fromEntries(list.map((g) => [g[g.length - 1], fn(g.slice(0, -1).map(v))])),
  };
}
const QUAD = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
const QUAD_NAMES = ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
const TRI = [[1, 2, 13, 12], [3, 4, 5, 6], [9, 10, 11, 8]];
const TRI_NAMES = ['1A', '1B', '2A', '2B', '2C', '2Y', 'GND', '3Y', '3A', '3B', '3C', '1Y', '1C', 'VCC'];

// ── flip-flops, counters, registers ─────────────────────────
const D74: ICModel = {
  name: 'Dual D flip-flop (+edge, preset/clear)',
  family: 'Sequential',
  pins: 14,
  vcc: 14,
  gnd: 7,
  pinNames: ['1CLR̅', '1D', '1CLK', '1PR̅', '1Q', '1Q̅', 'GND', '2Q̅', '2Q', '2PR̅', '2CLK', '2D', '2CLR̅', 'VCC'],
  ins: [1, 2, 3, 4, 10, 11, 12, 13],
  outs: [5, 6, 8, 9],
  edges: [{ pin: 3, edge: 'rise' }, { pin: 11, edge: 'rise' }],
  init: () => ({ q: [0, 0] }),
  comb: (v, st) => {
    const o: Record<number, Bit> = {};
    const ff = (i: number, clr: number, pr: number, q: number, qn: number) => {
      const c = v(clr), p = v(pr);
      if (!c && !p) {
        o[q] = 1;
        o[qn] = 1;
        return;
      }
      if (!p) st.q[i] = 1;
      else if (!c) st.q[i] = 0;
      o[q] = st.q[i];
      o[qn] = b(!st.q[i]);
    };
    ff(0, 1, 4, 5, 6);
    ff(1, 13, 10, 9, 8);
    return o;
  },
  clock: (pin, v, st) => {
    if (pin === 3 && v(1) && v(4)) st.q[0] = v(2);
    if (pin === 11 && v(13) && v(10)) st.q[1] = v(12);
  },
};

const JK76: ICModel = {
  name: 'Dual JK flip-flop (−edge, preset/clear)',
  family: 'Sequential',
  pins: 16,
  vcc: 5,
  gnd: 13,
  pinNames: ['1CLK', '1PR̅', '1CLR̅', '1J', 'VCC', '2CLK', '2PR̅', '2CLR̅', '2J', '2Q̅', '2Q', '2K', 'GND', '1Q̅', '1Q', '1K'],
  ins: [1, 2, 3, 4, 6, 7, 8, 9, 12, 16],
  outs: [10, 11, 14, 15],
  edges: [{ pin: 1, edge: 'fall' }, { pin: 6, edge: 'fall' }],
  init: () => ({ q: [0, 0] }),
  comb: (v, st) => {
    const o: Record<number, Bit> = {};
    const ff = (i: number, pr: number, clr: number, q: number, qn: number) => {
      const p = v(pr), c = v(clr);
      if (!c && !p) {
        o[q] = 1;
        o[qn] = 1;
        return;
      }
      if (!p) st.q[i] = 1;
      else if (!c) st.q[i] = 0;
      o[q] = st.q[i];
      o[qn] = b(!st.q[i]);
    };
    ff(0, 2, 3, 15, 14);
    ff(1, 7, 8, 11, 10);
    return o;
  },
  clock: (pin, v, st) => {
    const jk = (i: number, j: Bit, k: Bit) => {
      if (j && k) st.q[i] ^= 1;
      else if (j) st.q[i] = 1;
      else if (k) st.q[i] = 0;
    };
    if (pin === 1 && v(2) && v(3)) jk(0, v(4), v(16));
    if (pin === 6 && v(7) && v(8)) jk(1, v(9), v(12));
  },
};

const C90: ICModel = {
  name: 'Decade counter (÷2 and ÷5)',
  family: 'Sequential',
  pins: 14,
  vcc: 5,
  gnd: 10,
  pinNames: ['CKB', 'R0(1)', 'R0(2)', 'NC', 'VCC', 'R9(1)', 'R9(2)', 'QC', 'QB', 'GND', 'QD', 'QA', 'NC', 'CKA'],
  ins: [1, 2, 3, 6, 7, 14],
  outs: [8, 9, 11, 12],
  edges: [{ pin: 14, edge: 'fall' }, { pin: 1, edge: 'fall' }],
  init: () => ({ a: 0, n5: 0 }),
  comb: (v, st) => {
    const r9 = v(6) && v(7), r0 = v(2) && v(3);
    if (r9) {
      st.a = 1;
      st.n5 = 4;
    } else if (r0) {
      st.a = 0;
      st.n5 = 0;
    }
    return { 12: st.a, 9: b(st.n5 & 1), 8: b(st.n5 & 2), 11: b(st.n5 & 4) };
  },
  clock: (pin, v, st) => {
    if ((v(6) && v(7)) || (v(2) && v(3))) return;
    if (pin === 14) st.a ^= 1;
    if (pin === 1) st.n5 = (st.n5 + 1) % 5;
  },
};

const C93: ICModel = {
  name: '4-bit binary counter (÷2 and ÷8)',
  family: 'Sequential',
  pins: 14,
  vcc: 5,
  gnd: 10,
  pinNames: ['CKB', 'R0(1)', 'R0(2)', 'NC', 'VCC', 'NC', 'NC', 'QC', 'QB', 'GND', 'QD', 'QA', 'NC', 'CKA'],
  ins: [1, 2, 3, 14],
  outs: [8, 9, 11, 12],
  edges: [{ pin: 14, edge: 'fall' }, { pin: 1, edge: 'fall' }],
  init: () => ({ a: 0, n8: 0 }),
  comb: (v, st) => {
    if (v(2) && v(3)) {
      st.a = 0;
      st.n8 = 0;
    }
    return { 12: st.a, 9: b(st.n8 & 1), 8: b(st.n8 & 2), 11: b(st.n8 & 4) };
  },
  clock: (pin, v, st) => {
    if (v(2) && v(3)) return;
    if (pin === 14) st.a ^= 1;
    if (pin === 1) st.n8 = (st.n8 + 1) % 8;
  },
};

const SR95: ICModel = {
  name: '4-bit shift register (right shift / parallel load)',
  family: 'Sequential',
  pins: 14,
  vcc: 14,
  gnd: 7,
  pinNames: ['SER', 'A', 'B', 'C', 'D', 'MODE', 'GND', 'CLK2 (load)', 'CLK1 (shift)', 'QD', 'QC', 'QB', 'QA', 'VCC'],
  ins: [1, 2, 3, 4, 5, 6, 8, 9],
  outs: [10, 11, 12, 13],
  edges: [{ pin: 9, edge: 'fall' }, { pin: 8, edge: 'fall' }],
  init: () => ({ q: [0, 0, 0, 0] }), // QA..QD
  comb: (_v, st) => ({ 13: st.q[0], 12: st.q[1], 11: st.q[2], 10: st.q[3] }),
  clock: (pin, v, st) => {
    const mode = v(6);
    if (pin === 9 && !mode) st.q = [v(1), st.q[0], st.q[1], st.q[2]];
    if (pin === 8 && mode) st.q = [v(2), v(3), v(4), v(5)];
  },
};

const SR194: ICModel = {
  name: '4-bit universal shift register',
  family: 'Sequential',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['CLR̅', 'SR', 'A', 'B', 'C', 'D', 'SL', 'GND', 'S0', 'S1', 'CLK', 'QD', 'QC', 'QB', 'QA', 'VCC'],
  ins: [1, 2, 3, 4, 5, 6, 7, 9, 10, 11],
  outs: [12, 13, 14, 15],
  edges: [{ pin: 11, edge: 'rise' }],
  init: () => ({ q: [0, 0, 0, 0] }),
  comb: (v, st) => {
    if (!v(1)) st.q = [0, 0, 0, 0];
    return { 15: st.q[0], 14: st.q[1], 13: st.q[2], 12: st.q[3] };
  },
  clock: (_pin, v, st) => {
    if (!v(1)) return;
    const s0 = v(9), s1 = v(10), q = st.q;
    if (s0 && !s1) st.q = [v(2), q[0], q[1], q[2]];
    else if (!s0 && s1) st.q = [q[1], q[2], q[3], v(7)];
    else if (s0 && s1) st.q = [v(3), v(4), v(5), v(6)];
  },
};

function upDown(name: string, mod: number): ICModel {
  return {
    name,
    family: 'Sequential',
    pins: 16,
    vcc: 16,
    gnd: 8,
    pinNames: ['B', 'QB', 'QA', 'DOWN', 'UP', 'QC', 'QD', 'GND', 'D', 'C', 'LOAD̅', 'CO̅', 'BO̅', 'CLR', 'A', 'VCC'],
    ins: [1, 4, 5, 9, 10, 11, 14, 15],
    outs: [2, 3, 6, 7, 12, 13],
    edges: [{ pin: 5, edge: 'rise' }, { pin: 4, edge: 'rise' }],
    init: () => ({ n: 0 }),
    comb: (v, st) => {
      if (v(14)) st.n = 0;
      else if (!v(11)) st.n = num(v, [15, 1, 10, 9]);
      return { ...bitsOut([3, 2, 6, 7], st.n), 12: b(!(st.n === mod - 1 && !v(5))), 13: b(!(st.n === 0 && !v(4))) };
    },
    clock: (pin, v, st) => {
      if (v(14) || !v(11)) return;
      if (pin === 5 && v(4)) st.n = (st.n + 1) % mod;
      if (pin === 4 && v(5)) st.n = (st.n + mod - 1) % mod;
    },
  };
}

// ── combinational MSI ────────────────────────────────────────
const ADD83: ICModel = {
  name: '4-bit binary full adder',
  family: 'Combinational',
  pins: 16,
  vcc: 5,
  gnd: 12,
  pinNames: ['A4', 'Σ3', 'A3', 'B3', 'VCC', 'Σ2', 'B2', 'A2', 'Σ1', 'A1', 'B1', 'GND', 'C0', 'C4', 'Σ4', 'B4'],
  ins: [1, 3, 4, 7, 8, 10, 11, 13, 16],
  outs: [2, 6, 9, 14, 15],
  comb: (v) => {
    const s = num(v, [10, 8, 3, 1]) + num(v, [11, 7, 4, 16]) + v(13);
    return { ...bitsOut([9, 6, 2, 15], s), 14: b(s & 16) };
  },
};

const CMP85: ICModel = {
  name: '4-bit magnitude comparator',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['B3', 'IA<B', 'IA=B', 'IA>B', 'OA>B', 'OA=B', 'OA<B', 'GND', 'B0', 'A0', 'B1', 'A1', 'A2', 'B2', 'A3', 'VCC'],
  ins: [1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 15],
  outs: [5, 6, 7],
  comb: (v) => {
    const A = num(v, [10, 12, 13, 15]), B = num(v, [9, 11, 14, 1]);
    const out = (gt: number, eq: number, lt: number) => ({ 5: b(gt), 6: b(eq), 7: b(lt) });
    if (A > B) return out(1, 0, 0);
    if (A < B) return out(0, 0, 1);
    const ilt = v(2), ieq = v(3), igt = v(4);
    if (ieq) return out(0, 1, 0);
    if (igt && !ilt) return out(1, 0, 0);
    if (ilt && !igt) return out(0, 0, 1);
    if (igt && ilt) return out(0, 0, 0);
    return out(1, 0, 1);
  },
};

const DEC138: ICModel = {
  name: '3-to-8 line decoder (active-low outputs)',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['A', 'B', 'C', 'G2A̅', 'G2B̅', 'G1', 'Y7', 'GND', 'Y6', 'Y5', 'Y4', 'Y3', 'Y2', 'Y1', 'Y0', 'VCC'],
  ins: [1, 2, 3, 4, 5, 6],
  outs: [15, 14, 13, 12, 11, 10, 9, 7],
  comb: (v) => {
    const en = v(6) && !v(4) && !v(5);
    const n = num(v, [1, 2, 3]);
    return Object.fromEntries([15, 14, 13, 12, 11, 10, 9, 7].map((p, i) => [p, b(!(en && i === n))]));
  },
};

const DEC139: ICModel = {
  name: 'Dual 2-to-4 line decoder (active-low)',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['1G̅', '1A', '1B', '1Y0', '1Y1', '1Y2', '1Y3', 'GND', '2Y3', '2Y2', '2Y1', '2Y0', '2B', '2A', '2G̅', 'VCC'],
  ins: [1, 2, 3, 13, 14, 15],
  outs: [4, 5, 6, 7, 9, 10, 11, 12],
  comb: (v) => {
    const o: Record<number, Bit> = {};
    const half = (g: number, a: number, bb: number, ys: number[]) => {
      const n = num(v, [a, bb]);
      ys.forEach((p, i) => (o[p] = b(!(!v(g) && i === n))));
    };
    half(1, 2, 3, [4, 5, 6, 7]);
    half(15, 14, 13, [12, 11, 10, 9]);
    return o;
  },
};

const ENC147: ICModel = {
  name: '10-to-4 priority encoder (decimal → BCD, active-low)',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['4̅', '5̅', '6̅', '7̅', '8̅', 'C̅', 'B̅', 'GND', 'A̅', '9̅', '1̅', '2̅', '3̅', 'D̅', 'NC', 'VCC'],
  ins: [1, 2, 3, 4, 5, 10, 11, 12, 13],
  outs: [9, 7, 6, 14],
  comb: (v) => {
    const pinOf = [0, 11, 12, 13, 1, 2, 3, 4, 5, 10];
    let n = 0;
    for (let k = 9; k >= 1; k--)
      if (!v(pinOf[k])) {
        n = k;
        break;
      }
    return bitsOut([9, 7, 6, 14], ~n & 15);
  },
};

const ENC148: ICModel = {
  name: '8-to-3 priority encoder (active-low)',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['4̅', '5̅', '6̅', '7̅', 'EI̅', 'A2̅', 'A1̅', 'GND', 'A0̅', '0̅', '1̅', '2̅', '3̅', 'GS̅', 'EO̅', 'VCC'],
  ins: [1, 2, 3, 4, 5, 10, 11, 12, 13],
  outs: [6, 7, 9, 14, 15],
  comb: (v) => {
    if (v(5)) return { 9: 1, 7: 1, 6: 1, 14: 1, 15: 1 } as Record<number, Bit>;
    const pinOf = [10, 11, 12, 13, 1, 2, 3, 4];
    let n = -1;
    for (let k = 7; k >= 0; k--)
      if (!v(pinOf[k])) {
        n = k;
        break;
      }
    if (n < 0) return { 9: 1, 7: 1, 6: 1, 14: 1, 15: 0 } as Record<number, Bit>;
    return { ...bitsOut([9, 7, 6], ~n & 7), 14: 0, 15: 1 } as Record<number, Bit>;
  },
};

const MUX151: ICModel = {
  name: '8-to-1 multiplexer',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['D3', 'D2', 'D1', 'D0', 'Y', 'W (Y̅)', 'G̅', 'GND', 'C', 'B', 'A', 'D7', 'D6', 'D5', 'D4', 'VCC'],
  ins: [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14, 15],
  outs: [5, 6],
  comb: (v) => {
    if (v(7)) return { 5: 0, 6: 1 };
    const d = [4, 3, 2, 1, 15, 14, 13, 12][num(v, [11, 10, 9])];
    return { 5: v(d), 6: b(!v(d)) };
  },
};

const MUX153: ICModel = {
  name: 'Dual 4-to-1 multiplexer',
  family: 'Combinational',
  pins: 16,
  vcc: 16,
  gnd: 8,
  pinNames: ['1G̅', 'B', '1C3', '1C2', '1C1', '1C0', '1Y', 'GND', '2Y', '2C0', '2C1', '2C2', '2C3', 'A', '2G̅', 'VCC'],
  ins: [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15],
  outs: [7, 9],
  comb: (v) => {
    const s = num(v, [14, 2]);
    return { 7: b(!v(1) && v([6, 5, 4, 3][s])), 9: b(!v(15) && v([10, 11, 12, 13][s])) };
  },
};

export const IC_MODELS: Record<ICPart, ICModel> = {
  '7400': gates('Quad 2-input NAND', NAND, QUAD, QUAD_NAMES),
  '7402': gates('Quad 2-input NOR', NOR, [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]], ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND', '3A', '3B', '3Y', '4Y', '4A', '4B', 'VCC']),
  '7404': gates('Hex inverter', NOT, [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]], ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC']),
  '7408': gates('Quad 2-input AND', AND, QUAD, QUAD_NAMES),
  '7410': gates('Triple 3-input NAND', NAND, TRI, TRI_NAMES),
  '7411': gates('Triple 3-input AND', AND, TRI, TRI_NAMES),
  '7420': gates('Dual 4-input NAND', NAND, [[1, 2, 4, 5, 6], [9, 10, 12, 13, 8]], ['1A', '1B', 'NC', '1C', '1D', '1Y', 'GND', '2Y', '2A', '2B', 'NC', '2C', '2D', 'VCC']),
  '7427': gates('Triple 3-input NOR', NOR, TRI, TRI_NAMES),
  '7432': gates('Quad 2-input OR', OR, QUAD, QUAD_NAMES),
  '7486': gates('Quad 2-input XOR', XOR, QUAD, QUAD_NAMES),
  '7474': D74,
  '7476': JK76,
  '7483': ADD83,
  '7485': CMP85,
  '7490': C90,
  '7493': C93,
  '7495': SR95,
  '74138': DEC138,
  '74139': DEC139,
  '74147': ENC147,
  '74148': ENC148,
  '74151': MUX151,
  '74153': MUX153,
  '74192': upDown('Synchronous up/down decade counter', 10),
  '74193': upDown('Synchronous up/down 4-bit binary counter', 16),
  '74194': SR194,
};
export const IC_PARTS = Object.keys(IC_MODELS) as ICPart[];
