// BMSCE Digital System Design lab (26EC3IPDSD) — every aim of the lab manual, wired on the
// ML-5551 trainer. Gate-level circuits are described as netlists and turned into steps,
// answer-key wiring, truth tables and checks by the builder below.
import type { Condition, ExperimentDef, ICPart, NodeId, QuizQ, Step, WireDef } from './types';
import { icPin } from './layout';
import { IC_MODELS } from './sim/ics';

const GROUP = 'DSD Lab — BMSCE 26EC3IPDSD';
const VCC = 'tr.5v', GND = 'tr.gnd', P = 'tr.pls';
const SW = (i: number) => `tr.sw${i}`;
const LED = (i: number) => `tr.led${i}`;
const RED = '#c62828', BLACK = '#222', YEL = '#e0a100', BLUE = '#2f86c9', GREEN = '#2f9a4e', PURPLE = '#7b3fa0';

type U = { id: string; part: ICPart; socket: number };
const U = (id: string, part: ICPart, socket: number): U => ({ id, part, socket });
const pin = (u: U, p: number) => icPin({ socket: u.socket, part: u.part }, p);

// gate g (1-based) of a gate package → its pins [inputs…, output]
const GATE_PINS: Record<string, number[][]> = {
  quad: [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]],
  nor: [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]],
  hex: [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]],
  tri: [[1, 2, 13, 12], [3, 4, 5, 6], [9, 10, 11, 8]],
  dual4: [[1, 2, 4, 5, 6], [9, 10, 12, 13, 8]],
};
const pkg = (p: ICPart) => (p === '7404' ? 'hex' : p === '7402' ? 'nor' : ['7410', '7411', '7427'].includes(p) ? 'tri' : p === '7420' ? 'dual4' : 'quad');

/** a gate in a netlist: `ins` are node ids (switches, pulser, +5V…) or names of other gates */
type G = { name: string; u: U; g: number; ins: string[] };
type Pair = [NodeId, NodeId];

/** short name of a trainer node for instructions */
function nm(n: NodeId, units: U[]): string {
  if (n.startsWith('tr.sw')) return `S${n.slice(5)}`;
  if (n.startsWith('tr.led')) return `L${n.slice(6)}`;
  const fixed: Record<string, string> = { 'tr.5v': '+5V', 'tr.5v.2': '+5V', 'tr.gnd': 'GND', 'tr.gnd.2': 'GND', 'tr.pls': 'pulser P', 'tr.plsn': 'pulser P̅', 'tr.clk1': 'clock 1 Hz' };
  if (fixed[n]) return fixed[n];
  if (n.startsWith('zif:')) {
    const [, s, sp] = n.split(':').map(Number);
    const u = units.find((x) => x.socket === s);
    if (!u) return n;
    const m = IC_MODELS[u.part];
    const p = m.pins === 14 ? (sp <= 7 ? sp : sp - 2) : sp;
    return `${u.id} pin ${p} (${m.pinNames[p - 1]})`;
  }
  return n;
}
const isSource = (n: string) => /^tr\.(sw|pls|5v|gnd|clk)/.test(n);

/** wires for a gate netlist, split into "from the inputs" and "between gates" */
function netlist(gs: G[]) {
  const out = (name: string) => {
    const g = gs.find((x) => x.name === name);
    if (!g) return name;
    const ps = GATE_PINS[pkg(g.u.part)][g.g - 1];
    return pin(g.u, ps[ps.length - 1]);
  };
  const inputs: Pair[] = [], internal: Pair[] = [];
  for (const g of gs) {
    const ps = GATE_PINS[pkg(g.u.part)][g.g - 1];
    g.ins.forEach((src, k) => {
      const pr: Pair = [out(src), pin(g.u, ps[k])];
      (isSource(src) ? inputs : internal).push(pr);
    });
  }
  return { inputs, internal, out };
}

type Group = { title: string; explain: string; pairs: Pair[]; color?: string; view?: 'trainer' | 'kit' };
type Spec = {
  id: string;
  title: string;
  exp: string; // "1", "2"… manual experiment number
  summary: string;
  aim: string;
  apparatus?: string[];
  theory: string;
  units: U[];
  groups: Group[];
  digital: NonNullable<ExperimentDef['digital']>;
  verify: Step[];
  quiz: { pre: QuizQ[]; post: QuizQ[] };
};

function build(s: Spec): ExperimentDef {
  const power: Pair[] = s.units.flatMap((u, i) => {
    const m = IC_MODELS[u.part];
    return [[i % 2 ? 'tr.5v.2' : VCC, pin(u, m.vcc)], [i % 2 ? 'tr.gnd.2' : GND, pin(u, m.gnd)]] as Pair[];
  });
  const list = (prs: Pair[]) => prs.map(([a, b]) => `${nm(a, s.units)} → ${nm(b, s.units)}`).join('; ');
  const icList = s.units.map((u) => `${u.id} = 74LS${u.part.slice(2)} (${IC_MODELS[u.part].name}) in socket IC ${u.socket}`).join('; ');
  const steps: Step[] = [
    {
      id: 'ic',
      title: 'Identify the ICs',
      explain: 'Each IC sits in a 16-pin ZIF socket with pin 1 at the lever end. A 14-pin IC uses socket pins 1–7 and 10–16. The pin names are printed beside the banana sockets, so you never have to count pins.',
      instruction: `${icList}. Click an IC to see its full pinout.`,
      targets: s.units.map((u) => `comp:${u.id}`),
      view: 'kit',
      done: { manual: true },
    },
    {
      id: 'pwr',
      title: 'Power the ICs',
      explain: 'Without VCC and GND nothing inside an IC switches. Note that not every IC uses pins 14 and 7: the 7476 uses 5 and 13, and most 16-pin ICs use 16 and 8.',
      instruction: `Patch ${list(power)}.`,
      targets: power.flat(),
      view: 'kit',
      done: { all: power.map(([a, b]) => ({ connect: [a, b] as [NodeId, NodeId] })) },
    },
    ...s.groups.filter((g) => g.pairs.length).map((g, k): Step => ({
      id: `w${k}`,
      title: g.title,
      explain: g.explain,
      instruction: `Patch ${list(g.pairs)}.`,
      targets: [...new Set(g.pairs.flat())],
      view: g.view ?? 'kit',
      done: { all: g.pairs.map(([a, b]) => ({ connect: [a, b] as [NodeId, NodeId] })) },
    })),
    ...s.verify,
  ];
  const solution: WireDef[] = [
    ...power.map(([a, b]) => ({ a, b, color: a.includes('gnd') ? BLACK : RED })),
    ...s.groups.flatMap((g) => g.pairs.map(([a, b]) => ({ a, b, color: g.color ?? BLUE }))),
  ];
  return {
    schema: 1,
    id: s.id,
    group: GROUP,
    title: `${s.exp} · ${s.title}`,
    category: 'Digital',
    lab: 'dsd',
    author: 'BMSCE DSD lab manual',
    summary: s.summary,
    aim: s.aim,
    apparatus: s.apparatus ?? ['IC trainer kit (ML-5551)', ...[...new Set(s.units.map((u) => `IC 74LS${u.part.slice(2)} — ${IC_MODELS[u.part].name}`))], 'Patch cords'],
    theory: s.theory,
    components: s.units.map((u) => ({ id: u.id, kind: 'IC' as const, part: u.part, socket: u.socket })),
    digital: s.digital,
    steps,
    solution,
    quiz: s.quiz,
  };
}

// ── verification steps ───────────────────────────────────────
const tableStep = (n: number, extra = ''): Step => ({
  id: 'tt',
  title: 'Verify the truth table',
  explain: 'Recording every row is what proves the circuit: the Analysis drawer compares each row with the expected value and marks mismatches.',
  instruction: `Set the logic switches for each row of the truth table and press “Record reading” each time (${n} rows). ${extra}`.trim(),
  targets: [],
  view: 'trainer',
  done: { recorded: n },
});
const resultStep = (text: string): Step => ({ id: 'res', title: 'Results and lab record', explain: text, instruction: 'Open Analysis → Truth table to check every row, then press “Lab record”.', targets: [], view: 'trainer', done: { manual: true } });
const pulseStep = (id: string, title: string, explain: string, instruction: string, done: Condition): Step => ({ id, title, explain, instruction, targets: ['tr.pulsebtn'], view: 'trainer', done });
const Q = (q: string, options: string[], answer: number, why: string): QuizQ => ({ q, options, answer, why });
const sw = (i: number, on: boolean): Condition => ({ setting: `sw${i}`, eq: on });
const lit = (...v: [number, 0 | 1][]): Condition => ({ logic: v.map(([i, b]) => [LED(i), b] as [NodeId, 0 | 1]) });

// ═══════════════════════════════════════════════════════════
// EXPERIMENT 1 — ADDERS
// ═══════════════════════════════════════════════════════════
const ha = (() => {
  const U1 = U('U1', '7400', 1), U2 = U('U2', '7400', 2);
  const A = SW(1), B = SW(2);
  const gs: G[] = [
    { name: 'X1', u: U1, g: 1, ins: [A, B] },
    { name: 'X2', u: U1, g: 2, ins: [A, 'X1'] },
    { name: 'X3', u: U1, g: 3, ins: [B, 'X1'] },
    { name: 'S', u: U1, g: 4, ins: ['X2', 'X3'] },
    { name: 'C', u: U2, g: 1, ins: ['X1', 'X1'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-1a-half-adder-nand',
    exp: '1A',
    title: 'Half adder using NAND gates (7400)',
    summary: 'Five NAND gates: four make SUM = A ⊕ B, the fifth inverts A·B̅ into CARRY = A·B.',
    aim: 'To realize a half adder using NAND gates.',
    theory: 'SUM = A ⊕ B and CARRY = A·B. NAND is universal: X1 = (A·B)̅; then X2 = (A·X1)̅ and X3 = (B·X1)̅, and SUM = (X2·X3)̅ = A ⊕ B. CARRY = (X1·X1)̅ = A·B, a NAND used as an inverter. Five gates → two 7400 ICs (4 gates each).',
    units: [U1, U2],
    groups: [
      { title: 'Inputs A (S1) and B (S2)', explain: 'A feeds X1 and X2, B feeds X1 and X3: the XOR needs each input twice.', pairs: n.inputs, color: YEL },
      { title: 'Wire the NAND gates', explain: 'X1 = (AB)̅ is shared by X2, X3 and the CARRY gate. Banana plugs stack, so one output socket can take several cords.', pairs: n.internal, color: BLUE },
      { title: 'Outputs to the indicators', explain: 'SUM goes to L1 and CARRY to L2. A lit LED means logic 1.', pairs: [[n.out('S'), LED(1)], [n.out('C'), LED(2)]], color: GREEN },
    ],
    digital: { inputs: [{ node: A, label: 'A' }, { node: B, label: 'B' }], outputs: [{ node: LED(1), label: 'Sum', expr: 'A^B' }, { node: LED(2), label: 'Carry', expr: 'A&B' }] },
    verify: [tableStep(4), resultStep('Sum = A ⊕ B and Carry = AB were realized with 5 NAND gates.')],
    quiz: {
      pre: [Q('Why is NAND called a universal gate?', ['Any logic function can be built from NANDs alone', 'It is the fastest gate', 'It has two outputs', 'It needs no power'], 0, 'NOT, AND and OR can all be made from NANDs.'), Q('How many NAND gates make an XOR?', ['4', '2', '3', '5'], 0, 'X1 = (AB)̅, X2, X3 and the output gate.'), Q('A NAND with both inputs tied together acts as…', ['An inverter', 'A buffer', 'An AND', 'An OR'], 0, '(A·A)̅ = A̅.')],
      post: [Q('A = 1, B = 1: Sum and Carry are…', ['0 and 1', '1 and 1', '1 and 0', '0 and 0'], 0, '1 + 1 = 10 in binary.'), Q('Which gate output is shared by three other gates?', ['X1 = (AB)̅', 'Sum', 'X2', 'Carry'], 0, 'X1 feeds X2, X3 and the carry inverter.'), Q('Why does a half adder not suit multi-bit addition?', ['It has no carry input', 'It is too slow', 'It cannot make a carry', 'It needs 7486'], 0, 'Only the full adder accepts a carry from the previous bit.')],
    },
  });
})();

const fa = (() => {
  const U1 = U('U1', '7400', 1), U2 = U('U2', '7400', 2), U3 = U('U3', '7400', 3);
  const A = SW(1), B = SW(2), C = SW(3);
  const gs: G[] = [
    { name: 'N1', u: U1, g: 1, ins: [A, B] },
    { name: 'N2', u: U1, g: 2, ins: [A, 'N1'] },
    { name: 'N3', u: U1, g: 3, ins: [B, 'N1'] },
    { name: 'X', u: U1, g: 4, ins: ['N2', 'N3'] },
    { name: 'N5', u: U2, g: 1, ins: ['X', C] },
    { name: 'N6', u: U2, g: 2, ins: ['X', 'N5'] },
    { name: 'N7', u: U2, g: 3, ins: [C, 'N5'] },
    { name: 'S', u: U2, g: 4, ins: ['N6', 'N7'] },
    { name: 'Co', u: U3, g: 1, ins: ['N1', 'N5'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-1b-full-adder-nand',
    exp: '1B',
    title: 'Full adder using NAND gates (7400)',
    summary: 'Nine NAND gates: two NAND-XORs in cascade give SUM = A ⊕ B ⊕ C, and one more NAND gives CARRY = AB + BC + AC.',
    aim: 'To realize a full adder using NAND gates.',
    theory: 'SUM = A ⊕ B ⊕ C and CARRY = AB + BC + AC. The first four NANDs give X = A ⊕ B. The next four give SUM = X ⊕ C. CARRY = (N1·N5)̅ where N1 = (AB)̅ and N5 = (X·C)̅, so CARRY = AB + C(A ⊕ B), which equals AB + BC + AC. Nine gates → three 7400s.',
    units: [U1, U2, U3],
    groups: [
      { title: 'Inputs A (S1), B (S2), C (S3)', explain: 'A and B go to the first XOR; the carry-in C goes to the second.', pairs: n.inputs, color: YEL },
      { title: 'Wire the nine NAND gates', explain: 'Gates 1–4 (U1) make A ⊕ B. Gates 5–8 (U2) XOR that with C. Gate 9 (U3) combines N1 and N5 into the carry.', pairs: n.internal, color: BLUE },
      { title: 'Outputs to the indicators', explain: 'SUM → L1, CARRY → L2.', pairs: [[n.out('S'), LED(1)], [n.out('Co'), LED(2)]], color: GREEN },
    ],
    digital: { inputs: [{ node: A, label: 'A' }, { node: B, label: 'B' }, { node: C, label: 'C' }], outputs: [{ node: LED(1), label: 'Sum', expr: 'A^B^C' }, { node: LED(2), label: 'Carry', expr: '(A&B)|(B&C)|(A&C)' }] },
    verify: [tableStep(8), resultStep('Sum = A ⊕ B ⊕ C and Carry = AB + BC + AC were realized with 9 NAND gates.')],
    quiz: {
      pre: [Q('A full adder adds…', ['Three bits: A, B and carry-in', 'Two bits only', 'Two 4-bit numbers', 'Four bits'], 0, 'The third input is the carry from the previous column.'), Q('Carry = AB + BC + AC is called the…', ['Majority function', 'Parity function', 'XOR', 'Comparator'], 0, 'Carry is 1 when at least two inputs are 1.'), Q('How many NAND gates are used?', ['9', '5', '8', '12'], 0, 'Two 4-gate XORs plus one carry gate.')],
      post: [Q('A = 1, B = 1, C = 1: Sum and Carry?', ['1 and 1', '0 and 1', '1 and 0', '0 and 0'], 0, '1 + 1 + 1 = 11.'), Q('Sum = 1 exactly when…', ['An odd number of inputs are 1', 'All inputs are 1', 'Two inputs are 1', 'A = B'], 0, 'XOR of three bits is odd parity.'), Q('Which gate output appears in both XOR stages’ carry logic?', ['N1 = (AB)̅ and N5 = ((A⊕B)C)̅ combine into carry', 'Only Sum', 'N2', 'N7'], 0, 'Carry = (N1·N5)̅.')],
    },
  });
})();

const add83 = (() => {
  const U1 = U('U1', '7483', 1);
  const A = [SW(1), SW(2), SW(3), SW(4)], B = [SW(5), SW(6), SW(7), SW(8)], CIN = SW(9);
  // A4..A1 = pins 1,3,8,10 · B4..B1 = 16,4,7,11 · C0 13 · S4..S1 = 15,2,6,9 · C4 14
  const ins: Pair[] = [[A[0], pin(U1, 1)], [A[1], pin(U1, 3)], [A[2], pin(U1, 8)], [A[3], pin(U1, 10)], [B[0], pin(U1, 16)], [B[1], pin(U1, 4)], [B[2], pin(U1, 7)], [B[3], pin(U1, 11)], [CIN, pin(U1, 13)]];
  const outs: Pair[] = [[pin(U1, 14), LED(1)], [pin(U1, 15), LED(2)], [pin(U1, 2), LED(3)], [pin(U1, 6), LED(4)], [pin(U1, 9), LED(5)]];
  const N = '((A4*8+A3*4+A2*2+A1)+(B4*8+B3*4+B2*2+B1)+Cin)';
  return build({
    id: 'dsd-1c-parallel-adder-7483',
    exp: '1C',
    title: '4-bit parallel adder / subtractor using IC 7483',
    summary: 'Add two 4-bit numbers with Cin = 0. Subtract with Cin = 1 by entering the 1’s complement of B (2’s-complement subtraction).',
    aim: 'To realize a 4-bit parallel adder using IC 7483, and subtraction by 2’s complement.',
    theory: 'The 7483 is four full adders with internal carry ripple: A4A3A2A1 + B4B3B2B1 + Cin = Cout S4S3S2S1. Pin map: A1 10, A2 8, A3 3, A4 1, B1 11, B2 7, B3 4, B4 16, Cin 13, S1 9, S2 6, S3 2, S4 15, Cout 14, VCC 5, GND 12 (not 16/8!). Subtraction A − B = A + B̅ + 1: enter the complement of B on the B switches and set Cin = 1. If Cout = 1 the result is positive and S is the answer; if Cout = 0 the result is negative and S is in 2’s-complement form.',
    units: [U1],
    groups: [
      { title: 'Inputs A4–A1 (S1–S4), B4–B1 (S5–S8), Cin (S9)', explain: 'A4 and B4 are the most significant bits, on the leftmost switches, so the switches read like the binary numbers.', pairs: ins, color: YEL },
      { title: 'Outputs Cout S4 S3 S2 S1 → L1–L5', explain: 'Reading L1…L5 left to right gives the 5-bit result Cout S4 S3 S2 S1.', pairs: outs, color: GREEN },
    ],
    digital: {
      inputs: [['A4', 1], ['A3', 2], ['A2', 3], ['A1', 4], ['B4', 5], ['B3', 6], ['B2', 7], ['B1', 8], ['Cin', 9]].map(([l, i]) => ({ node: SW(i as number), label: l as string })),
      outputs: [
        { node: LED(1), label: 'Cout', expr: `(${N}>>4)&1` },
        { node: LED(2), label: 'S4', expr: `(${N}>>3)&1` },
        { node: LED(3), label: 'S3', expr: `(${N}>>2)&1` },
        { node: LED(4), label: 'S2', expr: `(${N}>>1)&1` },
        { node: LED(5), label: 'S1', expr: `${N}&1` },
      ],
      rows: [
        [0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 1, 0],
        [0, 0, 0, 1, 0, 0, 0, 1, 1],
        [0, 1, 0, 1, 0, 0, 1, 1, 0],
        [1, 1, 0, 0, 1, 1, 0, 0, 0],
        [1, 1, 1, 1, 1, 1, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1, 1],
        [0, 1, 1, 1, 1, 1, 0, 0, 1],
        [0, 0, 1, 1, 1, 0, 0, 0, 1],
      ],
    },
    verify: [
      tableStep(9, 'The last two rows are subtractions: 7 − 3 (A = 0111, B̅ = 1100, Cin = 1 → Cout 1, S = 0100 = 4) and 3 − 7 (A = 0011, B̅ = 1000, Cin = 1 → Cout 0, S = 1100 = −4 in 2’s complement).'),
      resultStep('4-bit addition and 2’s-complement subtraction verified with IC 7483.'),
    ],
    quiz: {
      pre: [Q('VCC and GND of the 7483 are pins…', ['5 and 12', '16 and 8', '14 and 7', '1 and 16'], 0, 'An unusual pinout — always check the data sheet.'), Q('A − B in 2’s complement is…', ['A + B̅ + 1', 'A + B + 1', 'A − B̅', 'B̅ − A'], 0, 'The +1 comes from Cin = 1.'), Q('1111 + 1111 + 0 = ?', ['1 1110', '1111', '0 1111', '1 1111'], 0, '15 + 15 = 30 = 11110.')],
      post: [Q('After A − B, Cout = 0 means…', ['The result is negative (2’s complement)', 'The result is positive', 'An error', 'Overflow of A'], 0, 'No end carry means A < B.'), Q('Why is it called a ripple-carry adder?', ['Each stage waits for the carry from the previous stage', 'It uses ripple counters', 'It oscillates', 'It is clocked'], 0, 'The carry propagates bit by bit.'), Q('Which single gate type turns the 7483 into an automatic adder/subtractor?', ['XOR on each B input controlled by M = Cin', 'AND', 'NOR', 'Inverter only'], 0, 'B ⊕ M gives B when M = 0 and B̅ when M = 1.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENT 2 — MULTIPLEXERS (74153 dual 4:1)
// 74153: 1G̅ 1 · B 2 · 1C3 3 · 1C2 4 · 1C1 5 · 1C0 6 · 1Y 7 · 2Y 9 · 2C0 10 … 2C3 13 · A 14 · 2G̅ 15
// ═══════════════════════════════════════════════════════════
const mux153 = (() => {
  const U1 = U('U1', '74153', 1);
  const ins: Pair[] = [[SW(1), pin(U1, 1)], [SW(2), pin(U1, 2)], [SW(3), pin(U1, 14)], [SW(4), pin(U1, 6)], [SW(5), pin(U1, 5)], [SW(6), pin(U1, 4)], [SW(7), pin(U1, 3)], [VCC, pin(U1, 15)]];
  const rows: number[][] = [[1, 0, 0, 1, 1, 1, 1]];
  for (let s = 0; s < 4; s++) {
    rows.push([0, s >> 1, s & 1, ...[0, 1, 2, 3].map((k) => +(k === s))]);
    rows.push([0, s >> 1, s & 1, ...[0, 1, 2, 3].map((k) => +(k !== s))]);
  }
  return build({
    id: 'dsd-2a-mux-74153',
    exp: '2A',
    title: 'Verify the dual 4:1 multiplexer IC 74153',
    summary: 'Select lines B A choose which data input C0–C3 reaches 1Y. The active-low enable 1G̅ forces Y LOW.',
    aim: 'To conduct an experiment and verify the functions of IC 74153.',
    theory: 'The 74153 holds two 4:1 multiplexers sharing the select lines A (pin 14) and B (pin 2). Pin 16 is VCC, pin 8 GND. 1G̅ and 2G̅ are active-low enables: G̅ = 1 forces that Y LOW. With G̅ = 0, Y = C(2B + A): A is the least-significant select bit on the data sheet, so C1 is chosen by B = 0, A = 1. In this setup MUX-1 is tested and 2G̅ is tied HIGH to disable MUX-2.',
    units: [U1],
    groups: [
      { title: 'Enable, selects and data inputs', explain: 'S1 = 1G̅, S2 = B, S3 = A, S4–S7 = C0–C3. 2G̅ goes to +5 V so MUX-2 stays off.', pairs: ins, color: YEL },
      { title: 'Output 1Y → L1', explain: 'The selected data input appears on 1Y.', pairs: [[pin(U1, 7), LED(1)]], color: GREEN },
    ],
    digital: {
      inputs: ['G', 'B', 'A', 'C0', 'C1', 'C2', 'C3'].map((l, i) => ({ node: SW(i + 1), label: l })),
      outputs: [{ node: LED(1), label: 'Y', expr: '(1^G) & ((B*2+A)==0 ? C0 : ((B*2+A)==1 ? C1 : ((B*2+A)==2 ? C2 : C3)))' }],
      rows,
    },
    verify: [tableStep(rows.length, 'For each select code, first only the chosen input HIGH, then only the chosen input LOW: Y must follow it exactly.'), resultStep('IC 74153 verified: Y = C(2B + A) when G̅ = 0, Y = 0 when G̅ = 1.')],
    quiz: {
      pre: [Q('A 4:1 MUX needs how many select lines?', ['2', '4', '1', '3'], 0, '2² = 4 inputs.'), Q('G̅ on the 74153 is…', ['Active-low enable', 'Active-high enable', 'A data input', 'The output'], 0, 'G̅ = 0 enables.'), Q('VCC and GND of the 74153 are…', ['16 and 8', '14 and 7', '5 and 12', '1 and 16'], 0, 'Standard 16-pin pinout.')],
      post: [Q('B = 1, A = 0 selects…', ['C2', 'C1', 'C0', 'C3'], 0, '2B + A = 2.'), Q('With G̅ = 1, Y is…', ['LOW', 'HIGH', 'Equal to C0', 'Floating'], 0, 'The 74153 forces Y LOW when disabled.'), Q('A multiplexer is also called a…', ['Data selector', 'Data distributor', 'Encoder', 'Counter'], 0, 'A demultiplexer is the data distributor.')],
    },
  });
})();

const mux8 = (() => {
  const U1 = U('U1', '74153', 1), U2 = U('U2', '7404', 2), U3 = U('U3', '7432', 3);
  const ins: Pair[] = [
    [SW(1), pin(U1, 1)], [SW(1), pin(U2, 1)], [SW(2), pin(U1, 2)], [SW(3), pin(U1, 14)],
    [SW(4), pin(U1, 6)], [SW(5), pin(U1, 5)], [SW(6), pin(U1, 4)], [SW(7), pin(U1, 3)],
    [SW(8), pin(U1, 10)], [SW(9), pin(U1, 11)], [SW(10), pin(U1, 12)], [SW(11), pin(U1, 13)],
  ];
  const internal: Pair[] = [[pin(U2, 2), pin(U1, 15)], [pin(U1, 7), pin(U3, 1)], [pin(U1, 9), pin(U3, 2)]];
  const nsel = '(A*4+B*2+C)';
  let y = 'I7';
  for (let k = 6; k >= 0; k--) y = `(${nsel}==${k} ? I${k} : ${y})`;
  const rows: number[][] = [];
  for (let s = 0; s < 8; s++) {
    rows.push([s >> 2, (s >> 1) & 1, s & 1, ...Array.from({ length: 8 }, (_, k) => +(k === s))]);
    rows.push([s >> 2, (s >> 1) & 1, s & 1, ...Array.from({ length: 8 }, (_, k) => +(k !== s))]);
  }
  return build({
    id: 'dsd-2b-8to1-mux',
    exp: '2B',
    title: '8:1 multiplexer using two 4:1 multiplexers (74153)',
    summary: 'A (MSB) enables MUX-1 when 0 and MUX-2 (through a 7404) when 1; B and C select inside each; a 7432 ORs the two outputs.',
    aim: 'To construct an 8:1 multiplexer using two 4:1 multiplexers.',
    theory: 'Y = I(4A + 2B + C). The two halves of the 74153 share the selects: C (LSB) goes to select A (pin 14), B to select B (pin 2). A drives 1G̅ directly and 2G̅ through an inverter, so exactly one half is enabled. A disabled half outputs LOW, so Y = 1Y + 2Y (7432).',
    units: [U1, U2, U3],
    groups: [
      { title: 'Select lines and data inputs', explain: 'S1 = A (MSB), S2 = B, S3 = C (LSB), S4–S11 = I0–I7. A also goes into the inverter.', pairs: ins, color: YEL },
      { title: 'Enable logic and OR gate', explain: 'A̅ (7404 pin 2) enables MUX-2. 1Y and 2Y go into OR gate 1 of the 7432.', pairs: internal, color: BLUE },
      { title: 'Output Y → L1', explain: 'The OR output is the 8:1 MUX output.', pairs: [[pin(U3, 3), LED(1)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'A' }, { node: SW(2), label: 'B' }, { node: SW(3), label: 'C' }, ...Array.from({ length: 8 }, (_, k) => ({ node: SW(k + 4), label: `I${k}` }))], outputs: [{ node: LED(1), label: 'Y', expr: y }], rows },
    verify: [tableStep(16, 'For each code ABC, first only the selected input HIGH, then only it LOW.'), resultStep('8:1 MUX built from two 4:1 MUXes: Y = I(4A + 2B + C).')],
    quiz: {
      pre: [Q('How many select lines does an 8:1 MUX need?', ['3', '8', '2', '4'], 0, '2³ = 8.'), Q('Why is A inverted for MUX-2?', ['So exactly one half is enabled at a time', 'To invert the data', 'To clock it', 'For power'], 0, 'G̅ inputs are active low.'), Q('Why can the outputs simply be ORed?', ['The disabled half outputs LOW', 'Both are always equal', 'OR is faster', 'They are open collector'], 0, 'LOW + Y = Y.')],
      post: [Q('ABC = 101 selects…', ['I5', 'I1', 'I3', 'I6'], 0, '4 + 0 + 1 = 5.'), Q('Which half is active when A = 1?', ['MUX-2 (I4–I7)', 'MUX-1', 'Both', 'Neither'], 0, '2G̅ = A̅ = 0.'), Q('Could a 74151 replace this circuit?', ['Yes, it is a single-chip 8:1 MUX', 'No', 'Only for 4 inputs', 'Only with a clock'], 0, 'The 74151 is an 8:1 multiplexer.')],
    },
  });
})();

const muxFA = (() => {
  const U1 = U('U1', '74153', 1), U2 = U('U2', '7404', 2);
  const C = SW(3), Cb = pin(U2, 2);
  const ins: Pair[] = [[SW(1), pin(U1, 2)], [SW(2), pin(U1, 14)], [C, pin(U2, 1)], [C, pin(U1, 6)], [C, pin(U1, 3)], [C, pin(U1, 11)], [C, pin(U1, 12)], [GND, pin(U1, 10)], [VCC, pin(U1, 13)], [GND, pin(U1, 1)], [GND, pin(U1, 15)]];
  const internal: Pair[] = [[Cb, pin(U1, 5)], [Cb, pin(U1, 4)]];
  return build({
    id: 'dsd-2c-full-adder-mux',
    exp: '2C',
    title: 'Full adder using IC 74153',
    summary: 'A and B drive the select lines. The data inputs get C, C̅, 0 or 1, so one half of the 74153 gives SUM and the other gives CARRY.',
    aim: 'To realize a full adder using IC 74153.',
    theory: 'With A, B as select lines (select = 2A + B) each MUX only has to produce a function of C. SUM: AB = 00 → C, 01 → C̅, 10 → C̅, 11 → C. CARRY: 00 → 0, 01 → C, 10 → C, 11 → 1. So 1C0 = C, 1C1 = C̅, 1C2 = C̅, 1C3 = C and 2C0 = 0, 2C1 = C, 2C2 = C, 2C3 = 1. Both enables go to GND.',
    units: [U1, U2],
    groups: [
      { title: 'Selects, C, constants and enables', explain: 'A (S1) → select B (pin 2, MSB), B (S2) → select A (pin 14, LSB). C goes to the data inputs that need C and into the inverter. GND = 0, +5 V = 1, and both G̅ to GND.', pairs: ins, color: YEL },
      { title: 'C̅ to the data inputs', explain: 'The inverted carry-in feeds 1C1 and 1C2.', pairs: internal, color: BLUE },
      { title: 'Outputs: 1Y = Sum → L1, 2Y = Carry → L2', explain: 'One 74153 gives both outputs of the full adder.', pairs: [[pin(U1, 7), LED(1)], [pin(U1, 9), LED(2)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'A' }, { node: SW(2), label: 'B' }, { node: SW(3), label: 'C' }], outputs: [{ node: LED(1), label: 'Sum', expr: 'A^B^C' }, { node: LED(2), label: 'Carry', expr: '(A&B)|(B&C)|(A&C)' }] },
    verify: [tableStep(8), resultStep('Full adder realized with one 74153 and an inverter.')],
    quiz: {
      pre: [Q('Using A, B as selects, each data input must be…', ['0, 1, C or C̅', 'Only C', 'A or B', 'A clock'], 0, 'The remaining variable C is “folded” into the data.'), Q('SUM data inputs C0–C3 are…', ['C, C̅, C̅, C', 'C, C, C̅, C̅', '0, C, C, 1', 'all C'], 0, 'XOR pattern.'), Q('CARRY data inputs C0–C3 are…', ['0, C, C, 1', 'C, C̅, C̅, C', '1, 1, 0, 0', 'C, C, C, C'], 0, 'Majority function.')],
      post: [Q('Why are both G̅ inputs grounded?', ['Both MUXes must always be enabled', 'To save power', 'To disable them', 'For the clock'], 0, 'Active-low enables.'), Q('How many ICs does this full adder need?', ['2 (74153 + 7404)', '3', '1', '9'], 0, 'Far fewer than the 9-NAND version.'), Q('An n-input function needs a MUX with how many select lines using this trick?', ['n − 1', 'n', 'n + 1', '2n'], 0, 'One variable goes into the data inputs.')],
    },
  });
})();

const muxHA = (() => {
  const U1 = U('U1', '74153', 1);
  const ins: Pair[] = [[SW(1), pin(U1, 2)], [SW(2), pin(U1, 14)], [GND, pin(U1, 6)], [VCC, pin(U1, 5)], [VCC, pin(U1, 4)], [GND, pin(U1, 3)], [GND, pin(U1, 10)], [GND, pin(U1, 11)], [GND, pin(U1, 12)], [VCC, pin(U1, 13)], [GND, pin(U1, 1)], [GND, pin(U1, 15)]];
  return build({
    id: 'dsd-2d-half-adder-mux',
    exp: '2D',
    title: 'Half adder using IC 74153',
    summary: 'A and B select; the data inputs hold the truth-table columns of SUM (0 1 1 0) and CARRY (0 0 0 1).',
    aim: 'To realize a half adder using IC 74153.',
    theory: 'A multiplexer can realise any function of its select variables: put the function’s truth table on the data inputs. SUM = A ⊕ B → 1C0..1C3 = 0, 1, 1, 0. CARRY = AB → 2C0..2C3 = 0, 0, 0, 1. A → select B (pin 2, MSB), B → select A (pin 14).',
    units: [U1],
    groups: [
      { title: 'Selects, truth-table constants and enables', explain: 'Logic 0 = GND and logic 1 = +5 V. Both G̅ to GND.', pairs: ins, color: YEL },
      { title: 'Outputs: Sum → L1, Carry → L2', explain: '1Y gives SUM, 2Y gives CARRY.', pairs: [[pin(U1, 7), LED(1)], [pin(U1, 9), LED(2)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'A' }, { node: SW(2), label: 'B' }], outputs: [{ node: LED(1), label: 'Sum', expr: 'A^B' }, { node: LED(2), label: 'Carry', expr: 'A&B' }] },
    verify: [tableStep(4), resultStep('Half adder realized with IC 74153 by placing the truth table on the data inputs.')],
    quiz: {
      pre: [Q('To make SUM = A ⊕ B, C0–C3 are…', ['0 1 1 0', '0 0 0 1', '1 0 0 1', '1 1 1 0'], 0, 'XOR column of the truth table.'), Q('Logic 1 on the trainer is…', ['+5 V', 'GND', 'Floating only', '−5 V'], 0, 'TTL HIGH.'), Q('Why is no inverter needed here?', ['Only constants go on the data inputs', 'The 74153 inverts', 'B is inverted inside', 'It is'], 0, 'Both variables are on the selects.')],
      post: [Q('CARRY data inputs are…', ['0 0 0 1', '0 1 1 0', '1 1 1 1', '0 0 1 1'], 0, 'AND column.'), Q('A = 1, B = 0: which data input is selected?', ['C2', 'C1', 'C3', 'C0'], 0, '2·1 + 0 = 2.'), Q('Any 2-variable function fits in…', ['One 4:1 MUX', 'Two 4:1 MUXes', 'An 8:1 MUX only', 'A decoder only'], 0, 'Four data inputs = four truth-table rows.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENT 3 — DE-MULTIPLEXERS (74139 dual 2:4)
// 74139: 1G̅ 1 · 1A 2 · 1B 3 · 1Y0–1Y3 4–7 · 2Y3 9 · 2Y2 10 · 2Y1 11 · 2Y0 12 · 2B 13 · 2A 14 · 2G̅ 15
// ═══════════════════════════════════════════════════════════
const dmx139 = (() => {
  const U1 = U('U1', '74139', 1);
  return build({
    id: 'dsd-3a-demux-74139',
    exp: '3A',
    title: 'Verify the dual 2:4 decoder / demultiplexer IC 74139',
    summary: 'With E̅ = 0, exactly one active-low output Y̅0–Y̅3 goes LOW, chosen by A1 A0. With E̅ = 1 all outputs stay HIGH.',
    aim: 'To verify the truth table of IC 74139.',
    theory: 'Each half of the 74139 is a 2-to-4 decoder: E̅ (1G̅, pin 1) enables it, A0 (1A, pin 2) and A1 (1B, pin 3) select, and the outputs are active LOW: the selected Y̅n = 0, all others 1. Used as a demultiplexer, E̅ is the data input and A1 A0 route it to one output. Pin 16 VCC, pin 8 GND.',
    units: [U1],
    groups: [
      { title: 'Enable and select inputs', explain: 'S1 = E̅, S2 = A1 (pin 3), S3 = A0 (pin 2).', pairs: [[SW(1), pin(U1, 1)], [SW(2), pin(U1, 3)], [SW(3), pin(U1, 2)]], color: YEL },
      { title: 'Outputs Y̅0–Y̅3 → L1–L4', explain: 'Active-low outputs: the selected LED goes OFF, the rest stay ON.', pairs: [4, 5, 6, 7].map((p, i) => [pin(U1, p), LED(i + 1)] as Pair), color: GREEN },
    ],
    digital: {
      inputs: [{ node: SW(1), label: 'E' }, { node: SW(2), label: 'A1' }, { node: SW(3), label: 'A0' }],
      outputs: [
        { node: LED(1), label: 'Y0', expr: 'E|A1|A0' },
        { node: LED(2), label: 'Y1', expr: 'E|A1|(1^A0)' },
        { node: LED(3), label: 'Y2', expr: 'E|(1^A1)|A0' },
        { node: LED(4), label: 'Y3', expr: 'E|(1^A1)|(1^A0)' },
      ],
    },
    verify: [tableStep(8), resultStep('IC 74139 verified: with E̅ = 0 the output selected by A1 A0 goes LOW.')],
    quiz: {
      pre: [Q('The 74139 outputs are…', ['Active LOW', 'Active HIGH', 'Tri-state', 'Open collector only'], 0, 'Selected output = 0.'), Q('A demultiplexer is a…', ['Data distributor', 'Data selector', 'Counter', 'Adder'], 0, 'One input to one of many outputs.'), Q('E̅ = 1 makes all outputs…', ['HIGH', 'LOW', 'Toggle', 'Equal to A0'], 0, 'Disabled.')],
      post: [Q('A1 A0 = 10, E̅ = 0: which LED is OFF?', ['L3 (Y̅2)', 'L2', 'L1', 'L4'], 0, 'Code 2.'), Q('How do you use it as a DEMUX?', ['Feed the data into E̅', 'Feed data into Y0', 'Clock A0', 'It cannot'], 0, 'The selected output follows E̅.'), Q('Each 2:4 decoder output is a…', ['Minterm (inverted)', 'Maxterm sum', 'Clock', 'Carry'], 0, 'Y̅n = m̅n.')],
    },
  });
})();

/** 3-variable decoder from both halves of a 74139: A → 1G̅ and (via 7404) 2G̅; m0–m3 = 1Y0–1Y3, m4–m7 = 2Y0–2Y3 */
function decoder3(U1: U, INV: U, a: NodeId, b: NodeId, c: NodeId) {
  const ins: Pair[] = [[a, pin(U1, 1)], [a, pin(INV, 1)], [b, pin(U1, 3)], [b, pin(U1, 13)], [c, pin(U1, 2)], [c, pin(U1, 14)]];
  const internal: Pair[] = [[pin(INV, 2), pin(U1, 15)]];
  const m = [4, 5, 6, 7, 12, 11, 10, 9].map((p) => pin(U1, p));
  return { ins, internal, m };
}

const fullSub = (() => {
  const U1 = U('U1', '74139', 1), U2 = U('U2', '7404', 2), U3 = U('U3', '7420', 3);
  const d = decoder3(U1, U2, SW(1), SW(2), SW(3));
  // 7420: gate 1 pins 1,2,4,5 → 6 · gate 2 pins 9,10,12,13 → 8
  const nand: Pair[] = [[d.m[1], pin(U3, 1)], [d.m[2], pin(U3, 2)], [d.m[4], pin(U3, 4)], [d.m[7], pin(U3, 5)], [d.m[1], pin(U3, 9)], [d.m[2], pin(U3, 10)], [d.m[3], pin(U3, 12)], [d.m[7], pin(U3, 13)]];
  return build({
    id: 'dsd-3b-full-subtractor-74139',
    exp: '3B',
    title: 'Full subtractor using IC 74139',
    summary: 'Both halves of the 74139 form a 3-to-8 decoder; two 4-input NANDs (7420) collect the minterms of Difference Σ(1,2,4,7) and Borrow Σ(1,2,3,7).',
    aim: 'To realize a full subtractor using IC 74139 de-multiplexer.',
    theory: 'Difference = A ⊕ B ⊕ C = Σm(1,2,4,7); Borrow = A̅C + A̅B + BC = Σm(1,2,3,7). A 3-to-8 decoder is built from the two 2:4 halves: A (MSB) enables half 1 directly (A = 0 → m0–m3) and half 2 through an inverter (A = 1 → m4–m7); B and C drive both halves’ select lines. The outputs are active LOW, so an OR of minterms becomes a NAND of the Y̅ outputs: D = (Y̅1·Y̅2·Y̅4·Y̅7)̅.',
    units: [U1, U2, U3],
    groups: [
      { title: 'Inputs A (S1), B (S2), C (S3)', explain: 'A goes to 1G̅ and into the inverter; B and C go to both halves’ B and A select pins.', pairs: d.ins, color: YEL },
      { title: 'Enable for the second half', explain: 'A̅ from the 7404 enables half 2 for minterms 4–7.', pairs: d.internal, color: BLUE },
      { title: 'Minterms into the 4-input NANDs', explain: 'Gate 1 of the 7420 collects m1, m2, m4, m7 (Difference); gate 2 collects m1, m2, m3, m7 (Borrow).', pairs: nand, color: BLUE },
      { title: 'Outputs: D → L1, Borrow → L2', explain: 'Each NAND output is HIGH when any of its minterms is selected.', pairs: [[pin(U3, 6), LED(1)], [pin(U3, 8), LED(2)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'A' }, { node: SW(2), label: 'B' }, { node: SW(3), label: 'C' }], outputs: [{ node: LED(1), label: 'Difference', expr: 'A^B^C' }, { node: LED(2), label: 'Borrow', expr: '((1^A)&C)|((1^A)&B)|(B&C)' }] },
    verify: [tableStep(8), resultStep('Full subtractor realized with a 74139, 7404 and 7420: D = Σm(1,2,4,7), Bo = Σm(1,2,3,7).')],
    quiz: {
      pre: [Q('Borrow = 1 for minterms…', ['1, 2, 3, 7', '1, 2, 4, 7', '3, 5, 6, 7', '0, 7'], 0, 'From the truth table.'), Q('Why NAND (7420) and not OR?', ['The decoder outputs are active LOW', 'NAND is faster', 'OR does not exist', 'To invert C'], 0, 'OR of minterms = NAND of their complements.'), Q('How is a 3-to-8 decoder made from a 74139?', ['A enables one half directly and the other through an inverter', 'Cascade the outputs', 'Use only one half', 'Clock it'], 0, 'MSB picks the half.')],
      post: [Q('A = 0, B = 1, C = 1: D and Bo?', ['0 and 1', '1 and 1', '0 and 0', '1 and 0'], 0, '0 − 1 − 1 = −2: D 0, borrow 1.'), Q('Difference uses the same function as…', ['Full adder SUM', 'Full adder CARRY', 'Borrow', 'AND'], 0, 'Both are A ⊕ B ⊕ C.'), Q('Minterm m4 comes from…', ['2Y̅0', '1Y̅0', '1Y̅3', '2Y̅3'], 0, 'Half 2 covers A = 1.')],
    },
  });
})();

const gray = (() => {
  const U1 = U('U1', '74139', 1), U2 = U('U2', '7404', 2), U3 = U('U3', '7420', 3), U4 = U('U4', '7420', 4);
  const d = decoder3(U1, U2, SW(1), SW(2), SW(3));
  const nand: Pair[] = [
    [d.m[4], pin(U3, 1)], [d.m[5], pin(U3, 2)], [d.m[6], pin(U3, 4)], [d.m[7], pin(U3, 5)],
    [d.m[2], pin(U3, 9)], [d.m[3], pin(U3, 10)], [d.m[4], pin(U3, 12)], [d.m[5], pin(U3, 13)],
    [d.m[1], pin(U4, 1)], [d.m[2], pin(U4, 2)], [d.m[5], pin(U4, 4)], [d.m[6], pin(U4, 5)],
  ];
  return build({
    id: 'dsd-3c-binary-to-gray-74139',
    exp: '3C',
    title: 'Binary to Gray code converter using IC 74139',
    summary: 'Decode the 3-bit binary input into minterms, then NAND them: G2 = Σ(4,5,6,7), G1 = Σ(2,3,4,5), G0 = Σ(1,2,5,6).',
    aim: 'To realize binary to Gray code conversion using IC 74139.',
    theory: 'Gray code changes only one bit between successive numbers: G2 = B3, G1 = B3 ⊕ B2, G0 = B2 ⊕ B1. In minterm form G2 = Σ(4,5,6,7), G1 = Σ(2,3,4,5), G0 = Σ(1,2,5,6). The 74139 halves form a 3-to-8 decoder (B3 selects the half), and each Gray bit is a 4-input NAND of the active-low minterm outputs. G2 could also simply be wired from B3.',
    units: [U1, U2, U3, U4],
    groups: [
      { title: 'Inputs B3 (S1), B2 (S2), B1 (S3)', explain: 'B3 is the MSB: it enables one half directly and the other through the inverter.', pairs: d.ins, color: YEL },
      { title: 'Enable for the second half', explain: 'B̅3 from the 7404 enables minterms 4–7.', pairs: d.internal, color: BLUE },
      { title: 'Minterms into three 4-input NANDs', explain: 'U3 gate 1 → G2, U3 gate 2 → G1, U4 gate 1 → G0.', pairs: nand, color: BLUE },
      { title: 'Outputs G2 → L1, G1 → L2, G0 → L3', explain: 'Read L1 L2 L3 as the Gray code.', pairs: [[pin(U3, 6), LED(1)], [pin(U3, 8), LED(2)], [pin(U4, 6), LED(3)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'B3' }, { node: SW(2), label: 'B2' }, { node: SW(3), label: 'B1' }], outputs: [{ node: LED(1), label: 'G2', expr: 'B3' }, { node: LED(2), label: 'G1', expr: 'B3^B2' }, { node: LED(3), label: 'G0', expr: 'B2^B1' }] },
    verify: [tableStep(8), resultStep('3-bit binary to Gray code converter verified.')],
    quiz: {
      pre: [Q('Gray code’s key property is…', ['Only one bit changes between successive values', 'It is weighted', 'It is BCD', 'It has parity'], 0, 'Unit-distance code.'), Q('G1 = ?', ['B3 ⊕ B2', 'B2 ⊕ B1', 'B3', 'B3 · B2'], 0, 'Adjacent bits XORed.'), Q('Binary 110 in Gray is…', ['101', '110', '011', '111'], 0, 'G2 = 1, G1 = 1⊕1 = 0, G0 = 1⊕0 = 1.')],
      post: [Q('Why is Gray code used in shaft encoders?', ['A misread changes at most one bit', 'It is shorter', 'It is faster', 'It needs no power'], 0, 'No large glitches between positions.'), Q('G2 could be obtained without any gate because…', ['G2 = B3', 'G2 is always 0', 'It is unused', 'It needs a clock'], 0, 'The MSB is unchanged.'), Q('Gray 011 converts back to binary…', ['010', '011', '001', '110'], 0, 'B3 = 0, B2 = 0⊕1 = 1, B1 = 1⊕1 = 0.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENT 4 — COMPARATORS
// ═══════════════════════════════════════════════════════════
const cmpOut = (gt: string, eq: string, lt: string) => [{ node: LED(1), label: 'A>B', expr: gt }, { node: LED(2), label: 'A=B', expr: eq }, { node: LED(3), label: 'A<B', expr: lt }];
const cmp1 = (() => {
  const U1 = U('U1', '7404', 1), U2 = U('U2', '7408', 2), U3 = U('U3', '7486', 3);
  const A = SW(1), B = SW(2);
  const gs: G[] = [
    { name: 'nA', u: U1, g: 1, ins: [A] },
    { name: 'nB', u: U1, g: 2, ins: [B] },
    { name: 'GT', u: U2, g: 1, ins: [A, 'nB'] },
    { name: 'LT', u: U2, g: 2, ins: ['nA', B] },
    { name: 'X', u: U3, g: 1, ins: [A, B] },
    { name: 'EQ', u: U1, g: 3, ins: ['X'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-4a-1bit-comparator-gates',
    exp: '4A',
    title: '1-bit comparator using gates (7404, 7408, 7486)',
    summary: 'A > B = A·B̅, A < B = A̅·B, A = B = (A ⊕ B)̅.',
    aim: 'To realize a one-bit comparator using gates.',
    theory: '(A > B) = A·B̅, (A < B) = A̅·B and (A = B) = AB + A̅B̅ = (A ⊕ B)̅, the XNOR. Exactly one output is HIGH for every input combination.',
    units: [U1, U2, U3],
    groups: [
      { title: 'Inputs A (S1), B (S2)', explain: 'A and B go to the inverters, the AND gates and the XOR gate.', pairs: n.inputs, color: YEL },
      { title: 'Wire the gates', explain: 'B̅ feeds the A > B AND, A̅ feeds the A < B AND, and the XOR output is inverted to make A = B.', pairs: n.internal, color: BLUE },
      { title: 'Outputs A>B → L1, A=B → L2, A<B → L3', explain: 'Exactly one LED should be lit at a time.', pairs: [[n.out('GT'), LED(1)], [n.out('EQ'), LED(2)], [n.out('LT'), LED(3)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'A' }, { node: SW(2), label: 'B' }], outputs: cmpOut('A&(1^B)', '1^(A^B)', '(1^A)&B') },
    verify: [tableStep(4), resultStep('1-bit comparator verified: A>B = AB̅, A=B = (A⊕B)̅, A<B = A̅B.')],
    quiz: {
      pre: [Q('A = B is given by…', ['XNOR of A and B', 'XOR', 'AND', 'NOR'], 0, 'AB + A̅B̅.'), Q('A > B for single bits happens only when…', ['A = 1, B = 0', 'A = 0, B = 1', 'A = B', 'Never'], 0, 'A·B̅.'), Q('How many outputs are HIGH at a time?', ['Exactly one', 'Two', 'All', 'None'], 0, 'The three cases are exclusive.')],
      post: [Q('A = 0, B = 1 lights…', ['L3 (A<B)', 'L1', 'L2', 'L1 and L3'], 0, 'A̅B = 1.'), Q('Which IC makes the XNOR here?', ['7486 + 7404', '7408', '7432', '7400 only'], 0, 'XOR then invert.'), Q('A = B could also be built as…', ['NOR of (A>B) and (A<B)', 'AND of A and B', 'OR of A and B', 'XOR'], 0, 'Equal when neither greater nor less.')],
    },
  });
})();

const cmp1n = (() => {
  const U1 = U('U1', '7400', 1), U2 = U('U2', '7400', 2);
  const A = SW(1), B = SW(2);
  const gs: G[] = [
    { name: 'X', u: U1, g: 1, ins: [A, B] },
    { name: 'G', u: U1, g: 2, ins: [A, 'X'] },
    { name: 'L', u: U1, g: 3, ins: [B, 'X'] },
    { name: 'GT', u: U1, g: 4, ins: ['G', 'G'] },
    { name: 'LT', u: U2, g: 1, ins: ['L', 'L'] },
    { name: 'XR', u: U2, g: 2, ins: ['G', 'L'] },
    { name: 'EQ', u: U2, g: 3, ins: ['XR', 'XR'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-4b-1bit-comparator-nand',
    exp: '4B',
    title: '1-bit comparator using NAND gates (7400)',
    summary: 'Seven NAND gates: G = (A·(AB)̅)̅ and L = (B·(AB)̅)̅ give A>B and A<B after inversion, and their NAND is A ⊕ B.',
    aim: 'To realize a one-bit comparator using NAND gates only.',
    theory: 'X = (AB)̅. G = (A·X)̅ = (AB̅)̅, so A > B = G̅ = (G·G)̅. L = (B·X)̅ = (A̅B)̅, so A < B = (L·L)̅. (G·L)̅ = AB̅ + A̅B = A ⊕ B, so A = B = ((G·L)̅·(G·L)̅)̅. Seven gates → two 7400s.',
    units: [U1, U2],
    groups: [
      { title: 'Inputs A (S1), B (S2)', explain: 'A and B each go to gate X and to their own G or L gate.', pairs: n.inputs, color: YEL },
      { title: 'Wire the NAND network', explain: 'Gates used as inverters have both inputs on the same signal.', pairs: n.internal, color: BLUE },
      { title: 'Outputs A>B → L1, A=B → L2, A<B → L3', explain: 'Same outputs as the gate version, built only from NANDs.', pairs: [[n.out('GT'), LED(1)], [n.out('EQ'), LED(2)], [n.out('LT'), LED(3)]], color: GREEN },
    ],
    digital: { inputs: [{ node: SW(1), label: 'A' }, { node: SW(2), label: 'B' }], outputs: cmpOut('A&(1^B)', '1^(A^B)', '(1^A)&B') },
    verify: [tableStep(4), resultStep('1-bit comparator realized with 7 NAND gates.')],
    quiz: {
      pre: [Q('(A·(AB)̅)̅ equals…', ['(AB̅)̅', 'AB', 'A + B', 'A̅B'], 0, 'A·(A̅ + B̅) = AB̅.'), Q('How many 7400 ICs are needed?', ['2', '1', '3', '4'], 0, '7 gates.'), Q('A NAND with tied inputs is a…', ['NOT gate', 'Buffer', 'AND', 'XOR'], 0, '(XX)̅ = X̅.')],
      post: [Q('(G·L)̅ gives…', ['A ⊕ B', 'A = B', 'A > B', 'AB'], 0, 'G̅ + L̅ = AB̅ + A̅B.'), Q('A = B = 1: which LED?', ['L2', 'L1', 'L3', 'None'], 0, 'Equal.'), Q('Why build it from NANDs?', ['One IC type does everything', 'It is faster', 'Fewer wires', 'It has no outputs'], 0, 'Universal gate.')],
    },
  });
})();

const cmp85 = (() => {
  const U1 = U('U1', '7485', 1);
  // A3 15, A2 13, A1 12, A0 10 · B3 1, B2 14, B1 11, B0 9 · IA<B 2, IA=B 3, IA>B 4 · OA>B 5, OA=B 6, OA<B 7
  const ins: Pair[] = [[SW(1), pin(U1, 15)], [SW(2), pin(U1, 13)], [SW(3), pin(U1, 12)], [SW(4), pin(U1, 10)], [SW(5), pin(U1, 1)], [SW(6), pin(U1, 14)], [SW(7), pin(U1, 11)], [SW(8), pin(U1, 9)], [GND, pin(U1, 2)], [VCC, pin(U1, 3)], [GND, pin(U1, 4)]];
  const a = '(A3*8+A2*4+A1*2+A0)', b = '(B3*8+B2*4+B1*2+B0)';
  return build({
    id: 'dsd-4c-4bit-comparator-7485',
    exp: '4C',
    title: '4-bit magnitude comparator using IC 7485',
    summary: 'Compare A3–A0 with B3–B0. The cascade inputs are set to A<B = 0, A=B = 1, A>B = 0 for a single stage.',
    aim: 'To realize a 4-bit magnitude comparator using IC 7485.',
    theory: 'The 7485 compares two 4-bit numbers starting from the MSB: the first unequal bit decides. Outputs A>B (pin 5), A=B (pin 6), A<B (pin 7). The cascade inputs (pins 2, 3, 4) let several 7485s compare longer words; for a single chip set I(A<B) = 0, I(A=B) = 1, I(A>B) = 0, so equal numbers give A=B = 1. VCC pin 16, GND pin 8.',
    units: [U1],
    groups: [
      { title: 'A3–A0 (S1–S4), B3–B0 (S5–S8) and cascade inputs', explain: 'MSBs on the leftmost switches. Cascade: pin 3 (A=B) to +5 V, pins 2 and 4 to GND.', pairs: ins, color: YEL },
      { title: 'Outputs A>B → L1, A=B → L2, A<B → L3', explain: 'Pins 5, 6, 7.', pairs: [[pin(U1, 5), LED(1)], [pin(U1, 6), LED(2)], [pin(U1, 7), LED(3)]], color: GREEN },
    ],
    digital: {
      inputs: ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'].map((l, i) => ({ node: SW(i + 1), label: l })),
      outputs: cmpOut(`(${a}>${b}) ? 1 : 0`, `(${a}==${b}) ? 1 : 0`, `(${a}<${b}) ? 1 : 0`),
      rows: [[0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, 1, 1, 1], [0, 1, 0, 1, 0, 1, 0, 0], [0, 0, 1, 1, 1, 1, 0, 0], [0, 1, 1, 0, 0, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 1, 0, 0, 1]],
    },
    verify: [tableStep(9, 'Try numbers that differ only in the MSB, only in the LSB, and equal numbers.'), resultStep('4-bit magnitude comparison verified with IC 7485.')],
    quiz: {
      pre: [Q('Why is I(A=B) tied HIGH for a single 7485?', ['So equal inputs give A=B = 1', 'To power it', 'To disable it', 'To make A>B'], 0, 'With no lower stage, equality must pass through.'), Q('Which bit is compared first?', ['The MSB', 'The LSB', 'All at once by adding', 'The cascade input'], 0, 'Magnitude comparison goes from the top.'), Q('Outputs of the 7485 are on pins…', ['5, 6, 7', '2, 3, 4', '9, 10, 11', '14, 15, 16'], 0, 'A>B, A=B, A<B.')],
      post: [Q('A = 1000, B = 0111 gives…', ['A > B', 'A < B', 'A = B', 'Undefined'], 0, '8 > 7, decided by the MSB.'), Q('How do you compare two 8-bit numbers?', ['Cascade two 7485s through the cascade inputs', 'Use one 7485 twice', 'Use a 7483', 'Impossible'], 0, 'The lower chip feeds the upper chip’s cascade inputs.'), Q('A = B = 1001: which LED is lit?', ['L2', 'L1', 'L3', 'All'], 0, 'Equal.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENT 5 — FLIP-FLOPS FROM NAND GATES
// ═══════════════════════════════════════════════════════════
const seqOut = (q: string, qb: string, show?: string) => [{ node: LED(1), label: 'Q', next: q, show }, { node: LED(2), label: 'Qbar', next: qb, show: show && 'the complement of Q' }];
const srNand = (() => {
  const U1 = U('U1', '7400', 1);
  const S = SW(1), R = SW(2);
  const gs: G[] = [
    { name: 'N1', u: U1, g: 1, ins: [S, P] },
    { name: 'N2', u: U1, g: 2, ins: [R, P] },
    { name: 'Q', u: U1, g: 3, ins: ['N1', 'Qb'] },
    { name: 'Qb', u: U1, g: 4, ins: ['N2', 'Q'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-5a-sr-flipflop-nand',
    exp: '5A',
    title: 'Clocked S R flip-flop using NAND gates (7400)',
    summary: 'Two input NANDs gated by the clock (pulser) and a cross-coupled NAND latch. Each pulser press records Qn → Qn+1.',
    aim: 'To verify the truth table of an S R flip-flop using NAND gates.',
    theory: 'N1 = (S·CLK)̅ and N2 = (R·CLK)̅ steer a NAND latch: Q = (N1·Q̅)̅, Q̅ = (N2·Q)̅. While CLK = 0 both N1 and N2 are 1 and the latch holds. With CLK = 1: S = 1, R = 0 sets Q = 1; S = 0, R = 1 resets Q = 0; S = R = 0 keeps the state; S = R = 1 makes Q = Q̅ = 1 during the pulse — the forbidden state, after which the result is unpredictable.',
    units: [U1],
    groups: [
      { title: 'Inputs S (S1), R (S2) and the clock', explain: 'S and R come from switches. The clock is the trainer’s debounced PULSER, so each press is exactly one clean pulse.', pairs: n.inputs, color: YEL },
      { title: 'Cross-coupled latch', explain: 'Q feeds back into the Q̅ gate and Q̅ into the Q gate: this feedback is what stores the bit.', pairs: n.internal, color: BLUE },
      { title: 'Outputs Q → L1, Q̅ → L2', explain: 'In normal use L1 and L2 are always opposite.', pairs: [[n.out('Q'), LED(1)], [n.out('Qb'), LED(2)]], color: GREEN },
    ],
    digital: { sequential: true, inputs: [{ node: S, label: 'S' }, { node: R, label: 'R' }], outputs: seqOut('S&R ? 2 : (S ? 1 : (R ? 0 : Qn))', 'S&R ? 2 : (S ? 0 : (R ? 1 : Qbarn))', 'S + R̅·Qn (S = R = 1 not allowed)') },
    verify: [
      pulseStep('set', 'Set: S = 1, R = 0', 'The clock pulse lets S through: N1 goes LOW and forces Q = 1.', 'Set S1 = 1, S2 = 0 and press the PULSER (red button). A row is recorded automatically.', { all: [sw(1, true), sw(2, false), lit([1, 1]), { recorded: 1 }] }),
      pulseStep('reset', 'Reset: S = 0, R = 1', 'Now N2 goes LOW during the pulse and forces Q̅ = 1, Q = 0.', 'Set S1 = 0, S2 = 1 and press the pulser.', { all: [sw(1, false), sw(2, true), lit([1, 0]), { recorded: 2 }] }),
      pulseStep('hold', 'No change: S = R = 0', 'Both gates stay HIGH, so the latch keeps whatever it had. Try it after a set and after a reset.', 'Set both switches to 0 and press the pulser twice — Q must not change.', { recorded: 4 }),
      pulseStep('bad', 'Forbidden: S = R = 1', 'During the pulse both outputs are 1 (Q = Q̅ violates the definition), and when the pulse ends the result depends on which gate is faster. That is why S = R = 1 is not allowed.', 'Set both switches to 1, press and hold the pulser: both L1 and L2 light. Release and note what you get.', { recorded: 5 }),
      resultStep('The S R flip-flop truth table was verified, and S = R = 1 was seen to be indeterminate.'),
    ],
    quiz: {
      pre: [Q('S = R = 0 in a clocked SR flip-flop gives…', ['No change', 'Set', 'Reset', 'Toggle'], 0, 'Hold.'), Q('Why is S = R = 1 forbidden?', ['Q and Q̅ both become 1 and the final state is unpredictable', 'It burns the IC', 'It toggles', 'It resets'], 0, 'Race when the clock ends.'), Q('What does the clock do here?', ['Enables the S and R inputs', 'Stores the bit', 'Inverts Q', 'Nothing'], 0, 'Only during CLK = 1 can S/R act.')],
      post: [Q('What stores the bit?', ['The cross-coupled feedback between the two latch NANDs', 'A capacitor', 'The pulser', 'The LED'], 0, 'Feedback = memory.'), Q('Why use the pulser and not a toggle switch as the clock?', ['Switch contacts bounce and give several pulses', 'The switch is too slow', 'The pulser is AC', 'No reason'], 0, 'The pulser is debounced.'), Q('This circuit is level-triggered because…', ['It responds the whole time CLK is HIGH', 'It responds only at an edge', 'It has no clock', 'It uses a 7476'], 0, 'Gated latch.')],
    },
  });
})();

const jkNand = (() => {
  const U1 = U('U1', '7410', 1), U2 = U('U2', '7400', 2);
  const J = SW(1), K = SW(2);
  const gs: G[] = [
    { name: 'N1', u: U1, g: 1, ins: [J, P, 'Qb'] },
    { name: 'N2', u: U1, g: 2, ins: [K, P, 'Q'] },
    { name: 'Q', u: U2, g: 1, ins: ['N1', 'Qb'] },
    { name: 'Qb', u: U2, g: 2, ins: ['N2', 'Q'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-5b-jk-flipflop-nand',
    exp: '5B',
    title: 'J K flip-flop using NAND gates (7410, 7400)',
    summary: 'An SR flip-flop whose input gates also see Q̅ and Q, so J = K = 1 toggles — and, with a long clock pulse, races around.',
    aim: 'To verify the truth table of a J K flip-flop using NAND gates.',
    theory: 'N1 = (J·CLK·Q̅)̅ and N2 = (K·CLK·Q)̅ (3-input NANDs, 7410) drive a NAND latch (7400). The feedback means J only acts when Q = 0 and K only when Q = 1, so J = K = 1 makes the output toggle, removing the forbidden state of the SR flip-flop. But while CLK stays HIGH the toggled output feeds straight back and it toggles again and again — the race-around condition. A real pulse is far longer than a gate delay, so with J = K = 1 the result after a pulse is unpredictable. The master–slave flip-flop (experiment 6D) fixes this.',
    units: [U1, U2],
    groups: [
      { title: 'Inputs J (S1), K (S2) and the clock', explain: 'Each input NAND gets its input, the pulser clock, and one output fed back.', pairs: n.inputs, color: YEL },
      { title: 'Feedback and latch', explain: 'Q̅ feeds the J gate, Q feeds the K gate, and the two latch NANDs are cross-coupled.', pairs: n.internal, color: BLUE },
      { title: 'Outputs Q → L1, Q̅ → L2', explain: 'Watch both indicators.', pairs: [[n.out('Q'), LED(1)], [n.out('Qb'), LED(2)]], color: GREEN },
    ],
    digital: { sequential: true, inputs: [{ node: J, label: 'J' }, { node: K, label: 'K' }], outputs: seqOut('J&K ? 2 : (J ? 1 : (K ? 0 : Qn))', 'J&K ? 2 : (J ? 0 : (K ? 1 : Qbarn))', 'J·Q̅n + K̅·Qn (J = K = 1: race-around, not checked)') },
    verify: [
      pulseStep('set', 'Set: J = 1, K = 0', 'J acts only when Q = 0 (Q̅ = 1 enables the J gate), so the flip-flop sets.', 'S1 = 1, S2 = 0, press the pulser.', { all: [sw(1, true), sw(2, false), lit([1, 1]), { recorded: 1 }] }),
      pulseStep('reset', 'Reset: J = 0, K = 1', 'K acts only when Q = 1, so the flip-flop resets.', 'S1 = 0, S2 = 1, press the pulser.', { all: [sw(1, false), sw(2, true), lit([1, 0]), { recorded: 2 }] }),
      pulseStep('hold', 'No change: J = K = 0', 'Both input gates are blocked.', 'Both switches 0, press the pulser twice.', { recorded: 4 }),
      pulseStep('race', 'Toggle and race-around: J = K = 1', 'The output should toggle, but it keeps toggling for as long as the clock is HIGH. The state you are left with depends on the pulse length — unpredictable. These rows are not marked wrong.', 'Both switches 1, press the pulser a few times and note how unpredictable the result is.', { recorded: 6 }),
      resultStep('J K flip-flop verified for set, reset and hold; J = K = 1 shows the race-around condition of a level-triggered JK flip-flop.'),
    ],
    quiz: {
      pre: [Q('J = K = 1 ideally makes a JK flip-flop…', ['Toggle', 'Set', 'Reset', 'Hold'], 0, 'Qn+1 = Q̅n.'), Q('Why 3-input NANDs?', ['Each needs the input, the clock and a fed-back output', 'For power', 'To make XOR', 'Spare gates'], 0, 'J·CLK·Q̅ and K·CLK·Q.'), Q('Race-around occurs when…', ['The clock pulse is longer than the propagation delay with J = K = 1', 'J = K = 0', 'The IC is unpowered', 'The clock is too short'], 0, 'It toggles repeatedly.')],
      post: [Q('How is race-around avoided?', ['Master–slave or edge-triggered flip-flops', 'Longer pulses', 'Removing feedback', 'Using 7404'], 0, 'Next experiment.'), Q('Which IC provides 3-input NANDs?', ['7410', '7400', '7420', '7404'], 0, 'Triple 3-input NAND.'), Q('The JK removes which problem of the SR?', ['The forbidden S = R = 1 state', 'The clock', 'Power use', 'Fan-out'], 0, 'J = K = 1 becomes toggle.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENT 6 — FLIP-FLOPS USING IC 7476 AND MASTER-SLAVE FROM NAND
// 7476 FF1: CLK 1 · PR̅ 2 · CLR̅ 3 · J 4 · Q̅ 14 · Q 15 · K 16 — FF2: CLK 6 · PR̅ 7 · CLR̅ 8 · J 9 · Q̅ 10 · Q 11 · K 12 — VCC 5 · GND 13
// ═══════════════════════════════════════════════════════════
const jkNext = 'PR==0&CLR==0 ? 2 : (PR==0 ? 1 : (CLR==0 ? 0 : (J&K ? 1^Qn : (J ? 1 : (K ? 0 : Qn)))))';
const jkNextB = 'PR==0&CLR==0 ? 2 : (PR==0 ? 0 : (CLR==0 ? 1 : (J&K ? 1^Qbarn : (J ? 0 : (K ? 1 : Qbarn)))))';
const jk76 = (() => {
  const U1 = U('U1', '7476', 1);
  return build({
    id: 'dsd-6a-jk-flipflop-7476',
    exp: '6A',
    title: 'J K flip-flop using IC 7476 (with preset and clear)',
    summary: 'The 7476 master–slave JK flip-flop: verify set, reset, hold and toggle, plus the asynchronous preset and clear.',
    aim: 'To verify the truth table of a J K flip-flop using IC 7476.',
    theory: 'IC 7476 holds two JK flip-flops with active-low preset (PR̅) and clear (CLR̅). PR̅ = 0 forces Q = 1 and CLR̅ = 0 forces Q = 0 regardless of the clock; for normal clocked operation both must be 1. The 7476 is master–slave: J and K are taken in while the clock is HIGH and Q changes when the clock falls, so J = K = 1 toggles exactly once per pulse. Watch out: VCC is pin 5 and GND is pin 13.',
    units: [U1],
    groups: [
      { title: 'J (S1), K (S2), PR̅ (S3), CLR̅ (S4) and the clock', explain: 'The pulser drives CLK (pin 1). PR̅ and CLR̅ are active LOW, so keep S3 and S4 at 1 for normal operation.', pairs: [[SW(1), pin(U1, 4)], [SW(2), pin(U1, 16)], [SW(3), pin(U1, 2)], [SW(4), pin(U1, 3)], [P, pin(U1, 1)]], color: YEL },
      { title: 'Outputs Q → L1, Q̅ → L2', explain: 'Pin 15 is Q, pin 14 is Q̅.', pairs: [[pin(U1, 15), LED(1)], [pin(U1, 14), LED(2)]], color: GREEN },
    ],
    digital: { sequential: true, inputs: [{ node: SW(1), label: 'J' }, { node: SW(2), label: 'K' }, { node: SW(3), label: 'PR' }, { node: SW(4), label: 'CLR' }], outputs: seqOut(jkNext, jkNextB, 'J·Q̅n + K̅·Qn when PR̅ = CLR̅ = 1; PR̅ = 0 → 1, CLR̅ = 0 → 0') },
    verify: [
      pulseStep('clr', 'Clear, then preset', 'Preset and clear act immediately, without any clock: they are asynchronous inputs.', 'Set S3 (PR̅) = 1, S4 (CLR̅) = 0: Q = 0. Then S3 = 0, S4 = 1: Q = 1. Finally S3 = S4 = 1.', { all: [sw(3, true), sw(4, true)] }),
      pulseStep('modes', 'Set, reset, hold and toggle', 'With PR̅ = CLR̅ = 1, each pulse applies J and K. J = K = 1 now toggles exactly once — the master–slave structure stops race-around.', 'Try JK = 10, 01, 00 and 11, pressing the pulser after each. Do at least 8 pulses so every Qn appears.', { recorded: 8 }),
      resultStep('JK flip-flop truth table verified with IC 7476, including preset and clear.'),
    ],
    quiz: {
      pre: [Q('PR̅ and CLR̅ of the 7476 are…', ['Active-low asynchronous inputs', 'Clocked inputs', 'Outputs', 'Active-high'], 0, 'They override the clock.'), Q('VCC and GND of the 7476 are pins…', ['5 and 13', '16 and 8', '14 and 7', '1 and 16'], 0, 'Non-standard pinout.'), Q('For normal clocked operation PR̅ and CLR̅ must be…', ['1 and 1', '0 and 0', '0 and 1', '1 and 0'], 0, 'Inactive HIGH.')],
      post: [Q('J = K = 1 on the 7476 gives…', ['One toggle per clock pulse', 'Race-around', 'Reset', 'Hold'], 0, 'Master–slave.'), Q('With PR̅ = 0, CLR̅ = 1 Q is…', ['1', '0', 'Toggling', 'Unchanged'], 0, 'Preset.'), Q('When does the Q output of the 7476 change?', ['When the clock falls', 'When the clock rises', 'Continuously', 'Never'], 0, 'The slave copies the master on the falling edge.')],
    },
  });
})();

const t76 = (() => {
  const U1 = U('U1', '7476', 1);
  return build({
    id: 'dsd-6b-t-flipflop-7476',
    exp: '6B',
    title: 'T (toggle) flip-flop using IC 7476',
    summary: 'Tie J and K together as T: T = 0 holds, T = 1 toggles on every clock pulse.',
    aim: 'To verify the truth table of a T flip-flop using IC 7476.',
    theory: 'With J = K = T the JK flip-flop becomes a T flip-flop: Qn+1 = T ⊕ Qn. T = 0 holds, T = 1 toggles. PR̅ and CLR̅ are tied HIGH (inactive). A T flip-flop with T = 1 divides the clock frequency by 2 — the building block of counters.',
    units: [U1],
    groups: [
      { title: 'T (S1) to both J and K, PR̅ and CLR̅ HIGH, clock', explain: 'One switch drives J (pin 4) and K (pin 16).', pairs: [[SW(1), pin(U1, 4)], [SW(1), pin(U1, 16)], [VCC, pin(U1, 2)], [VCC, pin(U1, 3)], [P, pin(U1, 1)]], color: YEL },
      { title: 'Outputs Q → L1, Q̅ → L2', explain: 'Pins 15 and 14.', pairs: [[pin(U1, 15), LED(1)], [pin(U1, 14), LED(2)]], color: GREEN },
    ],
    digital: { sequential: true, inputs: [{ node: SW(1), label: 'T' }], outputs: seqOut('T ? 1^Qn : Qn', 'T ? 1^Qbarn : Qbarn', 'T ⊕ Qn') },
    verify: [
      pulseStep('t0', 'T = 0: hold', 'Q stays as it is.', 'S1 = 0, press the pulser twice.', { all: [sw(1, false), { recorded: 2 }] }),
      pulseStep('t1', 'T = 1: toggle', 'Q flips on every pulse: two pulses bring it back, so Q runs at half the clock frequency.', 'S1 = 1, press the pulser at least 4 times.', { all: [sw(1, true), { recorded: 6 }] }),
      resultStep('T flip-flop verified: Qn+1 = T ⊕ Qn.'),
    ],
    quiz: {
      pre: [Q('A T flip-flop is a JK with…', ['J = K = T', 'J = T, K = T̅', 'J = 1', 'K = 0'], 0, 'Tied inputs.'), Q('T = 1 makes Q…', ['Toggle', 'Hold', 'Set', 'Reset'], 0, 'Complement.'), Q('Qn+1 for a T flip-flop is…', ['T ⊕ Qn', 'T', 'T·Qn', 'Q̅n'], 0, 'Characteristic equation.')],
      post: [Q('With T = 1 and a 1 kHz clock, Q runs at…', ['500 Hz', '1 kHz', '2 kHz', '250 Hz'], 0, 'Divide by 2.'), Q('Why are PR̅ and CLR̅ tied to +5 V?', ['To keep them inactive', 'To power the IC', 'To toggle', 'To clear'], 0, 'Active-low inputs.'), Q('Chaining T flip-flops with T = 1 gives a…', ['Ripple counter', 'Shift register', 'Multiplexer', 'Comparator'], 0, 'Experiment 7.')],
    },
  });
})();

const d76 = (() => {
  const U1 = U('U1', '7476', 1), U2 = U('U2', '7404', 2);
  return build({
    id: 'dsd-6c-d-flipflop-7476',
    exp: '6C',
    title: 'D (data) flip-flop using IC 7476',
    summary: 'D drives J directly and K through an inverter, so after each clock pulse Q = D.',
    aim: 'To verify the truth table of a D flip-flop using IC 7476.',
    theory: 'With J = D and K = D̅ the JK flip-flop can only set (D = 1) or reset (D = 0): Qn+1 = D. The D flip-flop is the basic 1-bit storage element of registers. The inverter is a 7404.',
    units: [U1, U2],
    groups: [
      { title: 'D (S1) to J and through the inverter to K; PR̅, CLR̅ HIGH; clock', explain: 'K always receives the opposite of J.', pairs: [[SW(1), pin(U1, 4)], [SW(1), pin(U2, 1)], [VCC, pin(U1, 2)], [VCC, pin(U1, 3)], [P, pin(U1, 1)]], color: YEL },
      { title: 'Inverter output to K', explain: '7404 pin 2 = D̅ → K (pin 16).', pairs: [[pin(U2, 2), pin(U1, 16)]], color: BLUE },
      { title: 'Outputs Q → L1, Q̅ → L2', explain: 'Pins 15 and 14.', pairs: [[pin(U1, 15), LED(1)], [pin(U1, 14), LED(2)]], color: GREEN },
    ],
    digital: { sequential: true, inputs: [{ node: SW(1), label: 'D' }], outputs: seqOut('D', '1^D', 'D') },
    verify: [
      pulseStep('d', 'Store 0s and 1s', 'Changing D alone does nothing; Q only copies D when the clock pulse comes. That is what makes it a storage element.', 'Change S1 (D) and press the pulser after each change: try D = 1, 1, 0, 0 so every Qn/D combination appears.', { recorded: 4 }),
      resultStep('D flip-flop verified: Qn+1 = D.'),
    ],
    quiz: {
      pre: [Q('Qn+1 of a D flip-flop is…', ['D', 'D̅', 'Qn', 'D ⊕ Qn'], 0, 'Data latch.'), Q('Why is an inverter needed?', ['K must be the complement of J', 'To clock it', 'To power it', 'To toggle'], 0, 'J = D, K = D̅.'), Q('A D flip-flop is used in…', ['Registers and memory', 'Adders only', 'Comparators', 'Decoders'], 0, 'Stores one bit.')],
      post: [Q('If D changes between pulses, Q…', ['Does not change until the next pulse', 'Follows immediately', 'Toggles', 'Clears'], 0, 'Clocked storage.'), Q('Can a D flip-flop ever toggle with a fixed D?', ['No, it always copies D', 'Yes with D = 1', 'Yes with D = 0', 'Only at power-up'], 0, 'No hold/toggle modes.'), Q('Four D flip-flops sharing a clock make a…', ['4-bit register', 'Counter', 'MUX', 'Decoder'], 0, 'Parallel storage.')],
    },
  });
})();

const msNand = (() => {
  const U1 = U('U1', '7410', 1), U2 = U('U2', '7410', 2), U3 = U('U3', '7400', 3);
  const J = SW(1), K = SW(2), PR = SW(3), CLR = SW(4);
  const gs: G[] = [
    { name: 'M1', u: U1, g: 1, ins: [J, P, 'Qb'] },
    { name: 'M2', u: U1, g: 2, ins: [K, P, 'Q'] },
    { name: 'Ym', u: U1, g: 3, ins: ['M1', 'Ymb', PR] },
    { name: 'Ymb', u: U2, g: 1, ins: ['M2', 'Ym', CLR] },
    { name: 'Q', u: U2, g: 2, ins: ['S1', 'Qb', PR] },
    { name: 'Qb', u: U2, g: 3, ins: ['S2', 'Q', CLR] },
    { name: 'Pn', u: U3, g: 1, ins: [P, P] },
    { name: 'S1', u: U3, g: 2, ins: ['Ym', 'Pn'] },
    { name: 'S2', u: U3, g: 3, ins: ['Ymb', 'Pn'] },
  ];
  const n = netlist(gs);
  return build({
    id: 'dsd-6d-jk-master-slave-nand',
    exp: '6D',
    title: 'J K master–slave flip-flop using NAND gates',
    summary: 'A master JK latch enabled while CLK = 1 and a slave latch enabled by CLK̅: the output changes only when the clock falls, so J = K = 1 toggles exactly once.',
    aim: 'To verify the truth table of a J K master–slave flip-flop using NAND gates.',
    theory: 'Two latches in series. The master (gates M1, M2, Ym, Ym̅) takes in J and K while CLK = 1, using the slave’s Q and Q̅ as feedback. The slave (S1, S2, Q, Q̅) is enabled by CLK̅ (a NAND used as inverter), so it copies the master only after the clock falls. While the master changes, the slave — and therefore the feedback — is frozen, so the race-around of experiment 5B cannot happen. Preset and clear (active LOW) go to the third inputs of the latch NANDs. ICs: two 7410 (3-input NAND) and one 7400.',
    units: [U1, U2, U3],
    groups: [
      { title: 'J (S1), K (S2), PR̅ (S3), CLR̅ (S4) and the clock', explain: 'The pulser drives both master input gates and the clock inverter.', pairs: n.inputs, color: YEL },
      { title: 'Master latch, clock inverter and slave latch', explain: 'Wire one latch at a time: the master gates (U1, U2 gate 1), then the inverter and slave gates. Q and Q̅ feed back to the master input gates.', pairs: n.internal, color: BLUE },
      { title: 'Outputs Q → L1, Q̅ → L2', explain: 'Taken from the slave latch.', pairs: [[n.out('Q'), LED(1)], [n.out('Qb'), LED(2)]], color: GREEN },
    ],
    digital: { sequential: true, inputs: [{ node: J, label: 'J' }, { node: K, label: 'K' }, { node: PR, label: 'PR' }, { node: CLR, label: 'CLR' }], outputs: seqOut(jkNext, jkNextB, 'J·Q̅n + K̅·Qn when PR̅ = CLR̅ = 1; PR̅ = 0 → 1, CLR̅ = 0 → 0') },
    verify: [
      pulseStep('init', 'Preset/clear off', 'With PR̅ = CLR̅ = 1 both are inactive and the flip-flop is clocked normally. Clear it once first with CLR̅ = 0 if you like.', 'Set S3 = 1 and S4 = 1.', { all: [sw(3, true), sw(4, true)] }),
      pulseStep('modes', 'Set, reset, hold and toggle', 'Hold the pulser down and watch: L1 does not change until you release (clock falls). With J = K = 1 it toggles exactly once per pulse — no race-around.', 'Apply JK = 10, 01, 00 and 11, pressing the pulser after each. Record at least 8 pulses.', { recorded: 8 }),
      resultStep('Master–slave JK flip-flop verified: the output changes once per clock pulse and J = K = 1 toggles cleanly.'),
    ],
    quiz: {
      pre: [Q('The master latch is enabled when…', ['CLK = 1', 'CLK = 0', 'Always', 'Never'], 0, 'It samples J, K.'), Q('The slave is clocked by…', ['CLK̅', 'CLK', 'J', 'PR̅'], 0, 'Inverted clock.'), Q('Master–slave removes…', ['Race-around', 'Preset', 'Clear', 'Fan-out'], 0, 'Feedback is frozen while the master changes.')],
      post: [Q('The output Q changes when…', ['The clock falls', 'The clock rises', 'J changes', 'K changes'], 0, 'The slave copies the master.'), Q('Which IC in the trainer kit already contains a master–slave JK?', ['7476', '7474', '7400', '7495'], 0, 'Experiment 6A.'), Q('How many NAND gates are used here?', ['9', '4', '6', '12'], 0, '6 three-input + 3 two-input.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENTS 7, 8 — COUNTERS (two 7476 = three flip-flops)
// FF0 = U1 FF1, FF1 = U1 FF2, FF2 = U2 FF1
// ═══════════════════════════════════════════════════════════
type FF = { u: U; clk: number; pr: number; clr: number; j: number; k: number; q: number; qb: number };
const ffs = (U1: U, U2: U): FF[] => [
  { u: U1, clk: 1, pr: 2, clr: 3, j: 4, k: 16, q: 15, qb: 14 },
  { u: U1, clk: 6, pr: 7, clr: 8, j: 9, k: 12, q: 11, qb: 10 },
  { u: U2, clk: 1, pr: 2, clr: 3, j: 4, k: 16, q: 15, qb: 14 },
];
const F = (f: FF, k: keyof Omit<FF, 'u'>) => pin(f.u, f[k]);
const cntOutputs = (f: FF[]): Pair[] => [[F(f[2], 'q'), LED(1)], [F(f[1], 'q'), LED(2)], [F(f[0], 'q'), LED(3)]];
const prClr = (f: FF[]): Pair[] => f.flatMap((x) => [[SW(1), F(x, 'pr')], [SW(2), F(x, 'clr')]] as Pair[]);
const cntDigital = (next: [string, string, string], withPRCLR = true, show?: [string, string, string]): NonNullable<ExperimentDef['digital']> => ({
  sequential: true,
  inputs: withPRCLR ? [{ node: SW(1), label: 'PR' }, { node: SW(2), label: 'CLR' }] : [],
  outputs: [{ node: LED(1), label: 'Q2', next: next[0], show: show?.[0] }, { node: LED(2), label: 'Q1', next: next[1], show: show?.[1] }, { node: LED(3), label: 'Q0', next: next[2], show: show?.[2] }],
});
const UP: [string, string, string] = ['Q2n ⊕ Q1n·Q0n', 'Q1n ⊕ Q0n', 'Q̅0n  (count up; PR̅ = 0 → 1, CLR̅ = 0 → 0)'];
const guard = (e: string) => `PR==0&CLR==0 ? 2 : (CLR==0 ? 0 : (PR==0 ? 1 : (${e})))`;
const clearStep = (): Step => ({ id: 'clr', title: 'Clear the counter', explain: 'PR̅ = 1, CLR̅ = 0 forces every flip-flop to 0 at once, without a clock. (PR̅ = CLR̅ = 0 together is not allowed.)', instruction: 'Set S1 (PR̅) = 1 and S2 (CLR̅) = 0: L1–L3 show 000. Then set S2 = 1 to count.', targets: ['tr.swbtn1', 'tr.swbtn2'], view: 'trainer', done: { all: [sw(1, true), lit([1, 0], [2, 0], [3, 0])] } });
const countStep = (n: number, what: string): Step => pulseStep('count', 'Count with the pulser', `${what} Each press of the pulser is one clock pulse; a row is recorded every time.`, `With S1 = S2 = 1, press the pulser ${n} times and watch L1 L2 L3 (Q2 Q1 Q0).`, { all: [sw(1, true), sw(2, true), { recorded: n }] });
const runStep: Step = { id: 'run', title: 'Optional: let it run on the 1 Hz clock', explain: 'The trainer’s 1 Hz clock does the same job automatically. Patching Q0, Q1, Q2 to the 7-segment inputs A, B, C shows the count in decimal.', instruction: 'Move the clock cord from the pulser P to the 1 Hz clock output and watch the LEDs count. Patch Q0 → 7-seg A, Q1 → B, Q2 → C if you like.', targets: ['tr.clk1', 'tr.bcd1', 'tr.bcd2', 'tr.bcd3'], view: 'trainer', done: { manual: true } };

const asyncUp = (() => {
  const U1 = U('U1', '7476', 1), U2 = U('U2', '7476', 2);
  const f = ffs(U1, U2);
  return build({
    id: 'dsd-7a-async-up-counter',
    exp: '7A',
    title: '3-bit asynchronous (ripple) up counter using IC 7476',
    summary: 'Three JK flip-flops in toggle mode. The clock drives FF0, Q0 clocks FF1 and Q1 clocks FF2, giving 000 → 111 → 000.',
    aim: 'To realize a 3-bit asynchronous up counter using IC 7476.',
    theory: 'With J = K = 1 each flip-flop toggles on the falling edge of its clock. Q0 toggles on every pulse. Q1 toggles when Q0 falls (1 → 0) and Q2 when Q1 falls, which is exactly binary up counting. The flip-flops do not change together — each waits for the one before it to ripple, hence “asynchronous”. PR̅ and CLR̅ of all three flip-flops come from switches: PR̅ = 1, CLR̅ = 0 clears; PR̅ = 0, CLR̅ = 1 presets to 111; both 1 = count.',
    units: [U1, U2],
    groups: [
      { title: 'J = K = 1 on all three flip-flops', explain: 'Toggle mode. (Open TTL inputs also float HIGH, but tie them for a reliable circuit.)', pairs: f.flatMap((x) => [[VCC, F(x, 'j')], [VCC, F(x, 'k')]] as Pair[]), color: RED },
      { title: 'PR̅ (S1) and CLR̅ (S2) to all flip-flops', explain: 'Common preset and clear lines.', pairs: prClr(f), color: YEL },
      { title: 'Clock chain', explain: 'Pulser → CLK of FF0; Q0 → CLK of FF1; Q1 → CLK of FF2.', pairs: [[P, F(f[0], 'clk')], [F(f[0], 'q'), F(f[1], 'clk')], [F(f[1], 'q'), F(f[2], 'clk')]], color: PURPLE },
      { title: 'Outputs Q2 → L1, Q1 → L2, Q0 → L3', explain: 'L1 L2 L3 read as the binary count.', pairs: cntOutputs(f), color: GREEN },
    ],
    digital: cntDigital([guard('Q2n^(Q1n&Q0n)'), guard('Q1n^Q0n'), guard('1^Q0n')], true, UP),
    verify: [clearStep(), countStep(9, 'The count goes 000, 001, … 111 and back to 000.'), runStep, resultStep('3-bit ripple up counter verified: it counts 0 to 7 and wraps.')],
    quiz: {
      pre: [Q('Why is it called asynchronous?', ['The flip-flops are not clocked together', 'It has no clock', 'It counts randomly', 'It uses gates only'], 0, 'Each stage is clocked by the previous output.'), Q('For an up counter with falling-edge flip-flops, the next stage is clocked by…', ['Q of the previous stage', 'Q̅ of the previous stage', 'The pulser', 'PR̅'], 0, 'Q falls when the lower bit carries.'), Q('A 3-bit counter has how many states?', ['8', '3', '6', '9'], 0, '2³.')],
      post: [Q('After 111 the next pulse gives…', ['000', '1000', '110', '111'], 0, 'Wraps around.'), Q('What limits the speed of a ripple counter?', ['The delays add up along the chain', 'The LEDs', 'J and K', 'The supply'], 0, 'Ripple delay.'), Q('Q2 runs at what fraction of the clock frequency?', ['1/8', '1/2', '1/4', '1/3'], 0, 'Divide by 2 per stage.')],
    },
  });
})();

const asyncDown = (() => {
  const U1 = U('U1', '7476', 1), U2 = U('U2', '7476', 2);
  const f = ffs(U1, U2);
  return build({
    id: 'dsd-7b-async-down-counter',
    exp: '7B',
    title: '3-bit asynchronous (ripple) down counter using IC 7476',
    summary: 'Same as the up counter, but each stage is clocked by Q̅ of the one before, giving 111 → 000 → 111.',
    aim: 'To realize a 3-bit asynchronous down counter using IC 7476.',
    theory: 'Clocking each stage from the previous Q̅ instead of Q makes it toggle when the lower bit goes 0 → 1, which is the borrow of binary down counting: 111, 110, 101, … 000, 111. Preset to 111 first (PR̅ = 0, CLR̅ = 1).',
    units: [U1, U2],
    groups: [
      { title: 'J = K = 1 on all three flip-flops', explain: 'Toggle mode.', pairs: f.flatMap((x) => [[VCC, F(x, 'j')], [VCC, F(x, 'k')]] as Pair[]), color: RED },
      { title: 'PR̅ (S1) and CLR̅ (S2) to all flip-flops', explain: 'Common preset and clear.', pairs: prClr(f), color: YEL },
      { title: 'Clock chain from Q̅', explain: 'Pulser → FF0; Q̅0 (pin 14) → FF1; Q̅1 (pin 10) → FF2.', pairs: [[P, F(f[0], 'clk')], [F(f[0], 'qb'), F(f[1], 'clk')], [F(f[1], 'qb'), F(f[2], 'clk')]], color: PURPLE },
      { title: 'Outputs Q2 → L1, Q1 → L2, Q0 → L3', explain: 'Read the count on L1 L2 L3.', pairs: cntOutputs(f), color: GREEN },
    ],
    digital: cntDigital([guard('Q2n^((1^Q1n)&(1^Q0n))'), guard('Q1n^(1^Q0n)'), guard('1^Q0n')], true, ['Q2n ⊕ Q̅1n·Q̅0n', 'Q1n ⊕ Q̅0n', 'Q̅0n  (count down)']),
    verify: [
      { id: 'pre', title: 'Preset the counter to 111', explain: 'PR̅ = 0 forces every Q to 1.', instruction: 'Set S1 (PR̅) = 0 and S2 (CLR̅) = 1: L1–L3 show 111. Then set S1 = 1.', targets: ['tr.swbtn1', 'tr.swbtn2'], view: 'trainer', done: { all: [sw(2, true), lit([1, 1], [2, 1], [3, 1])] } },
      countStep(9, 'The count goes 111, 110, … 000 and back to 111.'),
      resultStep('3-bit ripple down counter verified.'),
    ],
    quiz: {
      pre: [Q('A ripple down counter clocks each stage from…', ['Q̅ of the previous stage', 'Q of the previous stage', 'The pulser only', 'J'], 0, 'Borrow propagation.'), Q('Starting value for counting down is usually…', ['111 (preset)', '000', '101', 'Any'], 0, 'Use PR̅.'), Q('After 000 the next state is…', ['111', '001', '000', '100'], 0, 'Wraps.')],
      post: [Q('The only wiring difference from the up counter is…', ['Q̅ instead of Q drives the next clock', 'J and K', 'The ICs', 'Power'], 0, 'One cord per stage moves.'), Q('Q0 toggles on…', ['Every clock pulse', 'Every second pulse', 'Never', 'Only at 000'], 0, 'First stage.'), Q('How could one counter count both ways?', ['Select Q or Q̅ with gates (up/down control)', 'Reverse the supply', 'Use the 7-seg', 'Impossible'], 0, 'Up/down counter.')],
    },
  });
})();

const modN = (() => {
  const U1 = U('U1', '7476', 1), U2 = U('U2', '7476', 2), U3 = U('U3', '7400', 3);
  const f = ffs(U1, U2);
  const n = '(Q2n*4+Q1n*2+Q0n)';
  const nx = `(${n}>=4 ? 0 : ${n}+1)`;
  return build({
    id: 'dsd-7c-mod5-ripple-counter',
    exp: '7C',
    title: 'Mod-5 ripple counter (Mod-N, N ≤ 7) using IC 7476',
    summary: 'A 3-bit ripple up counter whose CLR̅ is driven by NAND(Q0, Q2): the moment it reaches 101 it clears, so it counts 0–4.',
    aim: 'To realize a Mod-N ripple counter (N = 5).',
    theory: 'N = 5 = 101 in binary. A NAND of the outputs that are 1 in state N (Q2 and Q0) goes LOW exactly when the counter reaches 101, and drives the CLR̅ inputs of all flip-flops, which instantly reset it to 000. State 101 lasts only a few nanoseconds, so the visible sequence is 000 → 001 → 010 → 011 → 100 → 000. For another N, NAND together the Q outputs that are 1 in N. PR̅ is tied HIGH.',
    units: [U1, U2, U3],
    groups: [
      { title: 'J = K = 1 and PR̅ = 1 on all flip-flops', explain: 'Toggle mode with preset inactive.', pairs: f.flatMap((x) => [[VCC, F(x, 'j')], [VCC, F(x, 'k')], [VCC, F(x, 'pr')]] as Pair[]), color: RED },
      { title: 'Clock chain', explain: 'Pulser → FF0, Q0 → FF1, Q1 → FF2, as in the up counter.', pairs: [[P, F(f[0], 'clk')], [F(f[0], 'q'), F(f[1], 'clk')], [F(f[1], 'q'), F(f[2], 'clk')]], color: PURPLE },
      { title: 'Reset logic: NAND(Q0, Q2) → all CLR̅', explain: 'NAND gate 1 of the 7400 watches for 101 and clears all three flip-flops.', pairs: [[F(f[0], 'q'), pin(U3, 1)], [F(f[2], 'q'), pin(U3, 2)], [pin(U3, 3), F(f[0], 'clr')], [pin(U3, 3), F(f[1], 'clr')], [pin(U3, 3), F(f[2], 'clr')]], color: BLUE },
      { title: 'Outputs Q2 → L1, Q1 → L2, Q0 → L3', explain: 'Read the count.', pairs: cntOutputs(f), color: GREEN },
    ],
    digital: { ...cntDigital([`(${nx}>>2)&1`, `(${nx}>>1)&1`, `${nx}&1`], false, ['next count: 0→1→2→3→4→0 (bit 2)', '… (bit 1)', '… (bit 0)']) },
    verify: [countStep(6, 'The count goes 000 … 100 and then back to 000: state 101 never stays.'), resultStep('Mod-5 ripple counter verified: 0, 1, 2, 3, 4, 0.')],
    quiz: {
      pre: [Q('For a Mod-5 counter, which outputs go into the NAND?', ['Q2 and Q0', 'Q1 and Q0', 'All three', 'Q2 only'], 0, '5 = 101.'), Q('The NAND output drives…', ['CLR̅ of all flip-flops', 'PR̅', 'J and K', 'The clock'], 0, 'Asynchronous reset.'), Q('How many flip-flops does a Mod-5 counter need?', ['3', '5', '2', '4'], 0, '2² < 5 ≤ 2³.')],
      post: [Q('Why is state 101 not seen?', ['It lasts only nanoseconds before the clear acts', 'It is skipped by the clock', 'The LED is faulty', 'It is 100'], 0, 'Glitch state.'), Q('For Mod-6 (110) you would NAND…', ['Q2 and Q1', 'Q2 and Q0', 'Q1 and Q0', 'Q0 only'], 0, 'Bits that are 1 in 6.'), Q('Mod-5 output frequency (Q2) for 1 kHz clock is…', ['200 Hz', '125 Hz', '500 Hz', '1 kHz'], 0, 'One Q2 pulse per 5 clocks.')],
    },
  });
})();

const syncCnt = (() => {
  const U1 = U('U1', '7476', 1), U2 = U('U2', '7476', 2), U3 = U('U3', '7400', 3);
  const f = ffs(U1, U2);
  return build({
    id: 'dsd-8-synchronous-counter',
    exp: '8',
    title: '3-bit synchronous counter using IC 7476',
    summary: 'All three flip-flops share the clock. From the excitation table: Jc = Kc = 1, Jb = Kb = C (Q0), Ja = Ka = B·C (Q1·Q0).',
    aim: 'To design and realize a 3-bit synchronous up counter using IC 7476.',
    theory: 'In a synchronous counter every flip-flop gets the same clock, so all outputs change together — no ripple delay. The JK excitation table (0→0: J=0 K=X; 0→1: J=1 K=X; 1→0: J=X K=1; 1→1: J=X K=0) applied to the 000…111 sequence and simplified with K-maps gives Jc = Kc = 1 for FF-C (Q0), Jb = Kb = C for FF-B (Q1) and Ja = Ka = B·C for FF-A (Q2). B·C is made with two NANDs (NAND then NAND-as-inverter).',
    units: [U1, U2, U3],
    groups: [
      { title: 'Common clock, PR̅ (S1) and CLR̅ (S2)', explain: 'The pulser goes to the CLK of every flip-flop.', pairs: [...f.map((x) => [P, F(x, 'clk')] as Pair), ...prClr(f)], color: YEL },
      { title: 'FF-C: Jc = Kc = 1; FF-B: Jb = Kb = Q0', explain: 'Q0 toggles every pulse; Q1 toggles when Q0 = 1.', pairs: [[VCC, F(f[0], 'j')], [VCC, F(f[0], 'k')], [F(f[0], 'q'), F(f[1], 'j')], [F(f[0], 'q'), F(f[1], 'k')]], color: BLUE },
      { title: 'FF-A: Ja = Ka = Q1·Q0', explain: 'NAND gate 1 makes (Q1Q0)̅, gate 2 inverts it to Q1·Q0.', pairs: [[F(f[1], 'q'), pin(U3, 1)], [F(f[0], 'q'), pin(U3, 2)], [pin(U3, 3), pin(U3, 4)], [pin(U3, 3), pin(U3, 5)], [pin(U3, 6), F(f[2], 'j')], [pin(U3, 6), F(f[2], 'k')]], color: BLUE },
      { title: 'Outputs Q2 → L1, Q1 → L2, Q0 → L3', explain: 'Read the count.', pairs: cntOutputs(f), color: GREEN },
    ],
    digital: cntDigital([guard('Q2n^(Q1n&Q0n)'), guard('Q1n^Q0n'), guard('1^Q0n')], true, UP),
    verify: [clearStep(), countStep(9, 'All three outputs change at the same instant on each falling clock edge.'), runStep, resultStep('3-bit synchronous counter verified: 000 to 111, all flip-flops clocked together.')],
    quiz: {
      pre: [Q('In a synchronous counter the clock goes to…', ['Every flip-flop', 'Only the first', 'Only the last', 'J inputs'], 0, 'Common clock.'), Q('From the excitation table, 1 → 0 needs…', ['J = X, K = 1', 'J = 1, K = X', 'J = 0, K = X', 'J = X, K = 0'], 0, 'Reset or toggle.'), Q('Ja = Ka = ?', ['Q1·Q0', 'Q0', '1', 'Q1 + Q0'], 0, 'MSB toggles when both lower bits are 1.')],
      post: [Q('Advantage over a ripple counter?', ['No accumulated delay: all outputs change together', 'Fewer flip-flops', 'No clock', 'Cheaper'], 0, 'Faster.'), Q('Why two NAND gates for Ja?', ['NAND then NAND-as-inverter gives AND', 'For fan-out', 'For the clock', 'To clear'], 0, 'AND from NANDs.'), Q('Jb = Kb = Q0 means FF-B toggles when…', ['Q0 = 1', 'Q0 = 0', 'Always', 'Never'], 0, 'T = Q0.')],
    },
  });
})();

// ═══════════════════════════════════════════════════════════
// EXPERIMENTS 9, 10 — SHIFT REGISTER 7495
// SER 1 · A–D 2–5 · MODE 6 · CLK2 (load) 8 · CLK1 (shift) 9 · QD 10 · QC 11 · QB 12 · QA 13 · VCC 14 · GND 7
// ═══════════════════════════════════════════════════════════
const srOutputs = (U1: U): Pair[] => [[pin(U1, 13), LED(1)], [pin(U1, 12), LED(2)], [pin(U1, 11), LED(3)], [pin(U1, 10), LED(4)]];
const srOut = (qa: string, qaShow: string) => [
  { node: LED(1), label: 'QA', next: `Mode ? A : ${qa}`, show: `Mode = 1: A · Mode = 0: ${qaShow}` },
  { node: LED(2), label: 'QB', next: 'Mode ? B : QAn', show: 'Mode = 1: B · Mode = 0: QAn' },
  { node: LED(3), label: 'QC', next: 'Mode ? C : QBn', show: 'Mode = 1: C · Mode = 0: QBn' },
  { node: LED(4), label: 'QD', next: 'Mode ? D : QCn', show: 'Mode = 1: D · Mode = 0: QCn' },
];
const qs = (...v: [0 | 1, 0 | 1, 0 | 1, 0 | 1]): Condition => lit([1, v[0]], [2, v[1]], [3, v[2]], [4, v[3]]);
const clockBoth = (U1: U): Pair[] => [[P, pin(U1, 9)], [P, pin(U1, 8)]];

const shift95 = (() => {
  const U1 = U('U1', '7495', 1);
  return build({
    id: 'dsd-9-shift-register-7495',
    exp: '9',
    title: 'Shift register IC 7495: SIPO, SISO, PIPO, PISO',
    summary: 'One 7495, four modes: shift serial data in (SIPO), on through to QD (SISO), load in parallel (PIPO), then shift it out serially (PISO).',
    aim: 'To verify shift-right, SIPO, SISO, PIPO and PISO operations using IC 7495.',
    theory: 'The 7495 is a 4-bit shift register. Mode = 0 enables CK1 (pin 9): on each falling clock edge the data shifts right, QA ← SI, QB ← QA, QC ← QB, QD ← QC. Mode = 1 enables CK2 (pin 8): the parallel inputs A–D are loaded into QA–QD. The clock not selected by Mode is ignored, so here the pulser is patched to both pin 8 and pin 9 and only the Mode switch changes — the same as moving the clock cord as the manual describes. Shift-left is done with Mode = 1 by wiring QD → C, QC → B, QB → A and the serial input to D. VCC = pin 14, GND = pin 7.',
    units: [U1],
    groups: [
      { title: 'SI (S1), A–D (S2–S5), Mode (S6)', explain: 'S1 is the serial input, S2–S5 the parallel inputs A B C D, S6 the mode control.', pairs: [[SW(1), pin(U1, 1)], [SW(2), pin(U1, 2)], [SW(3), pin(U1, 3)], [SW(4), pin(U1, 4)], [SW(5), pin(U1, 5)], [SW(6), pin(U1, 6)]], color: YEL },
      { title: 'Pulser to CK1 (pin 9) and CK2 (pin 8)', explain: 'Mode picks which clock acts.', pairs: clockBoth(U1), color: PURPLE },
      { title: 'Outputs QA → L1, QB → L2, QC → L3, QD → L4', explain: 'QA is the first stage (MSB in the manual), QD the last.', pairs: srOutputs(U1), color: GREEN },
    ],
    digital: { sequential: true, inputs: [['SI', 1], ['A', 2], ['B', 3], ['C', 4], ['D', 5], ['Mode', 6]].map(([l, i]) => ({ node: SW(i as number), label: l as string })), outputs: srOut('SI', 'SI') },
    verify: [
      pulseStep('sipo', 'SIPO: serial in, parallel out', 'With Mode = 0 every pulse moves the data one place right and takes the new bit into QA. After 4 pulses the 4 serial bits sit on QA–QD.', 'Set S6 (Mode) = 0. Enter the bits 1, 1, 0, 1 on S1 (SI), pressing the pulser after each. QA QB QC QD end as 1 0 1 1.', { all: [sw(6, false), qs(1, 0, 1, 1)] }),
      pulseStep('siso', 'SISO: serial out at QD', 'Keep pulsing: the stored bits come out one at a time at QD, 4 pulses after they went in.', 'Keep Mode = 0, set SI = 0 and press the pulser 4 more times while watching L4 (QD).', { all: [sw(6, false), qs(0, 0, 0, 0)] }),
      pulseStep('pipo', 'PIPO: parallel in, parallel out', 'With Mode = 1 a single CK2 pulse copies A–D straight into QA–QD.', 'Set S6 (Mode) = 1, set A B C D = 1 0 1 0 on S2–S5, press the pulser once: QA–QD = 1 0 1 0.', { all: [sw(6, true), qs(1, 0, 1, 0)] }),
      pulseStep('piso', 'PISO: parallel in, serial out', 'Load in parallel, then switch to Mode = 0 and shift: the loaded bits leave one by one at QD.', 'After loading 1010, set Mode = 0 (and SI = 0) and press the pulser 3 times, watching L4.', { all: [sw(6, false), { recorded: 12 }] }),
      resultStep('SIPO, SISO, PIPO and PISO operations verified with IC 7495.'),
    ],
    quiz: {
      pre: [Q('Mode = 0 on the 7495 selects…', ['Shift right with CK1', 'Parallel load with CK2', 'Clear', 'Shift left with CK1'], 0, 'Serial mode.'), Q('How many pulses does a 4-bit SIPO need?', ['4', '1', '8', '2'], 0, 'One per bit.'), Q('VCC and GND of the 7495 are…', ['14 and 7', '16 and 8', '5 and 13', '5 and 10'], 0, 'Standard 14-pin.')],
      post: [Q('PIPO needs how many clock pulses?', ['1', '4', '8', '0'], 0, 'All bits load together.'), Q('In SISO, a bit entered at SI appears at QD after…', ['4 pulses', '1 pulse', '3 pulses', '8 pulses'], 0, 'Through 4 stages (on the 4th it is at QD).'), Q('A shift register converts…', ['Serial ↔ parallel data', 'Analog ↔ digital', 'Binary ↔ Gray', 'AC ↔ DC'], 0, 'Data format conversion.')],
    },
  });
})();

const ring = (() => {
  const U1 = U('U1', '7495', 1);
  return build({
    id: 'dsd-10a-ring-counter-7495',
    exp: '10A',
    title: 'Ring counter using IC 7495',
    summary: 'Feed QD back to the serial input, load 0001, then shift: the single 1 circulates 1000 → 0100 → 0010 → 0001.',
    aim: 'To design and test a ring counter using IC 7495.',
    theory: 'A ring counter is a shift register whose last output feeds its serial input. Loaded with a single 1 (0001), every clock pulse moves the 1 one place, so the pattern repeats every 4 pulses: a mod-4 counter whose outputs need no decoding (one-hot). Load with Mode = 1 (CK2), then count with Mode = 0 (CK1).',
    units: [U1],
    groups: [
      { title: 'A–D (S2–S5), Mode (S6)', explain: 'Parallel inputs for the starting pattern and the mode switch.', pairs: [[SW(2), pin(U1, 2)], [SW(3), pin(U1, 3)], [SW(4), pin(U1, 4)], [SW(5), pin(U1, 5)], [SW(6), pin(U1, 6)]], color: YEL },
      { title: 'Feedback QD → SI', explain: 'QD (pin 10) goes back to the serial input (pin 1): the data goes round in a ring.', pairs: [[pin(U1, 10), pin(U1, 1)]], color: BLUE },
      { title: 'Pulser to CK1 and CK2', explain: 'Mode decides which acts.', pairs: clockBoth(U1), color: PURPLE },
      { title: 'Outputs QA–QD → L1–L4', explain: 'Exactly one LED is lit at a time.', pairs: srOutputs(U1), color: GREEN },
    ],
    digital: { sequential: true, inputs: [['A', 2], ['B', 3], ['C', 4], ['D', 5], ['Mode', 6]].map(([l, i]) => ({ node: SW(i as number), label: l as string })), outputs: srOut('QDn', 'QDn (ring)') },
    verify: [
      pulseStep('load', 'Load 0001', 'Mode = 1 with A B C D = 0 0 0 1 and one pulse loads the starting pattern.', 'S6 (Mode) = 1, S2–S5 = 0 0 0 1, press the pulser once.', { all: [sw(6, true), qs(0, 0, 0, 1)] }),
      pulseStep('rotate', 'Rotate', 'Each pulse moves the 1 one place to the right; from QD it re-enters at QA.', 'Set Mode = 0 and press the pulser 4 times: 1000, 0100, 0010, 0001.', { all: [sw(6, false), qs(0, 0, 0, 1), { recorded: 5 }] }),
      resultStep('Ring counter verified: a single 1 circulates through QA–QD, mod-4.'),
    ],
    quiz: {
      pre: [Q('A 4-bit ring counter has how many states?', ['4', '8', '16', '2'], 0, 'n states for n flip-flops.'), Q('The feedback connection is…', ['QD → SI', 'QD̅ → SI', 'QA → D', 'SI → QA'], 0, 'Straight feedback.'), Q('Why load 0001 first?', ['A ring counter needs a single 1 to circulate', 'To clear it', 'For power', 'It does not matter'], 0, 'All-0s would stay 0s.')],
      post: [Q('After loading 0001, one shift gives…', ['1000', '0010', '0000', '0011'], 0, 'QD wraps to QA.'), Q('Advantage of a ring counter?', ['Outputs need no decoding', 'Most states per flip-flop', 'No clock', 'Fewest wires'], 0, 'One-hot.'), Q('If loaded with 0000 it will…', ['Stay at 0000', 'Count', 'Toggle', 'Load 0001'], 0, 'Nothing to circulate.')],
    },
  });
})();

const johnson = (() => {
  const U1 = U('U1', '7495', 1), U2 = U('U2', '7404', 2);
  return build({
    id: 'dsd-10b-johnson-counter-7495',
    exp: '10B',
    title: 'Johnson (twisted-ring) counter using IC 7495',
    summary: 'Feed Q̅D back to the serial input through a 7404: from 0000 it fills with 1s, then with 0s — 8 states with 4 flip-flops.',
    aim: 'To design and test a Johnson counter using IC 7495.',
    theory: 'In a Johnson counter the inverted last output feeds the serial input. Starting from 0000 it goes 1000, 1100, 1110, 1111, 0111, 0011, 0001, 0000 — 2n = 8 states with n = 4 flip-flops, each state decodable with a single 2-input gate.',
    units: [U1, U2],
    groups: [
      { title: 'A–D (S2–S5), Mode (S6)', explain: 'Parallel inputs (all 0 to start) and the mode switch.', pairs: [[SW(2), pin(U1, 2)], [SW(3), pin(U1, 3)], [SW(4), pin(U1, 4)], [SW(5), pin(U1, 5)], [SW(6), pin(U1, 6)]], color: YEL },
      { title: 'Twisted feedback QD → 7404 → SI', explain: 'QD (pin 10) into inverter pin 1; inverter pin 2 to the serial input.', pairs: [[pin(U1, 10), pin(U2, 1)], [pin(U2, 2), pin(U1, 1)]], color: BLUE },
      { title: 'Pulser to CK1 and CK2', explain: 'Mode decides which acts.', pairs: clockBoth(U1), color: PURPLE },
      { title: 'Outputs QA–QD → L1–L4', explain: 'Watch the 1s fill in and then drain out.', pairs: srOutputs(U1), color: GREEN },
    ],
    digital: { sequential: true, inputs: [['A', 2], ['B', 3], ['C', 4], ['D', 5], ['Mode', 6]].map(([l, i]) => ({ node: SW(i as number), label: l as string })), outputs: srOut('1^QDn', 'Q̅Dn (twisted ring)') },
    verify: [
      pulseStep('load', 'Load 0000', 'Start from all zeros.', 'S6 (Mode) = 1, S2–S5 = 0 0 0 0, press the pulser once.', { all: [sw(6, true), qs(0, 0, 0, 0)] }),
      pulseStep('run', 'Count through 8 states', '1000, 1100, 1110, 1111, 0111, 0011, 0001, 0000 — then it repeats.', 'Set Mode = 0 and press the pulser 8 times.', { all: [sw(6, false), { recorded: 9 }] }),
      resultStep('Johnson counter verified: 8 states with 4 flip-flops.'),
    ],
    quiz: {
      pre: [Q('A 4-bit Johnson counter has how many states?', ['8', '4', '16', '2'], 0, '2n.'), Q('Its feedback is…', ['Q̅D → SI', 'QD → SI', 'QA → SI', 'SI → QD'], 0, 'Twisted ring.'), Q('Which extra IC is needed?', ['7404', '7400', '7408', 'None'], 0, 'To invert QD.')],
      post: [Q('From 1111 the next state is…', ['0111', '1110', '0000', '1000'], 0, 'Q̅D = 0 enters QA.'), Q('Johnson vs ring counter with 4 flip-flops?', ['8 states vs 4', '4 vs 8', '16 vs 4', 'Same'], 0, 'Twice as many.'), Q('Each Johnson state can be decoded with…', ['One 2-input gate', 'A 4-input gate', 'A 74138', 'A 7483'], 0, 'Adjacent-bit pairs.')],
    },
  });
})();

export const DSD_EXPERIMENTS: ExperimentDef[] = [ha, fa, add83, mux153, mux8, muxFA, muxHA, dmx139, fullSub, gray, cmp1, cmp1n, cmp85, srNand, jkNand, jk76, t76, d76, msNand, asyncUp, asyncDown, modN, syncCnt, shift95, ring, johnson];
