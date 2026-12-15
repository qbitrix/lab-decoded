// ─────────────────────────────────────────────────────────────
// Experiment schema — everything here is plain JSON so experiments
// can be published, shared as links, uploaded and edited by hand.
// ─────────────────────────────────────────────────────────────

/** Node ids:
 *  bb:<col>:<row>        breadboard hole, col 1-30, row a-j
 *  rail:<T|B><+|->:<i>   power rail hole, i 1-25
 *  fg.out / fg.gnd       function generator red / black clip
 *  dmm.v / dmm.com       multimeter red (VΩ) / black (COM) leads
 *  rps.a+ / rps.a- / rps.b+ / rps.b-   dual DC power supply output clips (floating)
 *  am.+ / am.-           ammeter (0–100 mA) clips
 *  scope.ch1 / scope.ch1.gnd / scope.ch2 / scope.ch2.gnd   probe tip / ground clip
 *  tr.5v / tr.gnd / tr.sw1..8 / tr.led1..8 / tr.bcd1..4   digital trainer banana sockets
 *  zif:<socket 1-4>:<pin 1-14>                          trainer IC-socket pin sockets
 */
export type NodeId = string;

export type Passive = {
  id: string;
  kind: 'R' | 'C' | 'L';
  value: number; // ohm, farad, henry
  a: NodeId;
  b: NodeId;
  /** student may change the value from a standard series */
  adjustable?: boolean;
};

export type ICPart =
  | '7400' | '7402' | '7404' | '7408' | '7410' | '7411' | '7420' | '7427' | '7432' | '7486'
  | '7474' | '7476' | '7483' | '7485' | '7490' | '7493' | '7495'
  | '74138' | '74139' | '74147' | '74148' | '74151' | '74153' | '74192' | '74193' | '74194';
/** An IC sits either in a trainer ZIF socket (socket 1-4) or on the breadboard (pin1 = row-f hole). */
export type IC = { id: string; kind: 'IC'; part: ICPart; socket?: number; pin1?: NodeId };

export type DiodePart = '1N4007' | 'BY127' | 'LED-red' | 'LED-white' | 'LED-blue' | 'Z4.7' | 'Z6.2';
/** diode / LED / Zener: a = anode, b = cathode (band) */
export type DiodeC = { id: string; kind: 'D'; part: DiodePart; a: NodeId; b: NodeId };
export type BjtPart = 'BC107' | 'SL100' | 'SK100';
/** transistor: leads are placed E-B-C left to right */
export type BjtC = { id: string; kind: 'Q'; part: BjtPart; e: NodeId; b: NodeId; c: NodeId };
export type MosPart = 'NMOS' | 'NMOS-IC';
/** MOSFET: leads are placed S-G-D left to right */
export type MosC = { id: string; kind: 'M'; part: MosPart; s: NodeId; g: NodeId; d: NodeId };
/** quartz crystal, value = series-resonant frequency in Hz */
export type XtalC = { id: string; kind: 'X'; value: number; a: NodeId; b: NodeId };

export type ComponentDef = Passive | IC | DiodeC | BjtC | MosC | XtalC;
export type TwoLead = Passive | DiodeC | XtalC;

export type Condition =
  | { connect: [NodeId, NodeId] }
  | { setting: string; eq?: string | number | boolean; min?: number; max?: number }
  | { recorded: number }
  /** a part of this kind whose first/second lead (anode→cathode, a→b, E/B/C…) sits on the nets of these nodes */
  | { has: { kind: ComponentDef['kind']; leads: NodeId[]; part?: string } }
  | { all: Condition[] }
  | { any: Condition[] }
  /** true when the inner condition is false — e.g. a clip that must be removed. `text` explains it to the tutor */
  | { not: Condition; text?: string }
  /** logic levels on the trainer, e.g. [['tr.led1', 0], ['tr.led2', 0]] */
  | { logic: [NodeId, 0 | 1][] }
  | { manual: true };

export type ViewName = 'kit' | 'bench' | 'scope' | 'fg' | 'breadboard' | 'trainer' | 'dmm' | 'rps';

export type Step = {
  id: string;
  title: string;
  instruction: string;
  /** the guide character's "why" explanation for this step */
  explain?: string;
  hint?: string;
  /** ids of 3D things to highlight: node ids, control ids (scope.knob.ch1 …) or comp:<id> */
  targets: string[];
  view?: ViewName;
  done: Condition;
};

export type WireDef = { a: NodeId; b: NodeId; color?: string };

/** one multiple-choice question; `answer` is the index of the correct option */
export type QuizQ = { q: string; options: string[]; answer: number; why: string };

export type ExperimentDef = {
  schema: 1;
  id: string;
  title: string;
  category: 'Analog' | 'Digital';
  author?: string;
  summary: string;
  aim: string;
  apparatus: string[];
  theory: string;
  components: ComponentDef[];
  steps: Step[];
  /** analog: nodes used for the analysis drawer (vin, vout, gnd) */
  analysis?: {
    vin?: NodeId;
    vout?: NodeId;
    gnd?: NodeId;
    theory?: 'rc-lowpass' | 'rc-highpass' | 'none';
    /** which analysis tabs to show (default: response + transfer) */
    tabs?: ('response' | 'transfer' | 'iv' | 'waves')[];
    /** a free-running oscillator: simulate it without the generator */
    osc?: boolean;
    fMin?: number;
    fMax?: number;
    /** DC sweeps for characteristic curves: sweep a supply (or a part value) and plot two measurements */
    iv?: IVSpec[];
    /** nodes to plot together over one period (e.g. phase-shift taps, input vs output) */
    waves?: { node: NodeId; label: string }[];
    /** theoretical numbers shown beside the plots */
    expect?: { label: string; value: string }[];
  };
  /** columns stored by "Record reading" — keys from the measurement registry (see lab/measure.ts) */
  record?: { key: string; label: string }[];
  /** digital: which trainer switches are inputs, which LEDs are outputs, expected logic */
  digital?: {
    /** logic switches (tr.swN) and the names used for them in expressions */
    inputs: { node: NodeId; label: string }[];
    /** logic indicators (tr.ledN). `expr` = combinational output; `next` = next state after a clock pulse,
     *  using inputs and the previous outputs as <label>n, e.g. Q: "J&K ? 1^Qn : J ? 1 : K ? 0 : Qn" (2 = don't care) */
    outputs: { node: NodeId; label: string; expr?: string; next?: string; /** readable form of next/expr for students */ show?: string }[];
    /** input combinations to tabulate (default: all, for ≤ 6 inputs) */
    rows?: number[][];
    /** flip-flops, counters, registers: each pulser press records a row with Qn and Qn+1 */
    sequential?: boolean;
  };
  /** component-selection helper (see calcs.ts registry) */
  design?: { calc: 'rc-cutoff' | 'led-resistor'; params: Record<string, number> };
  /** starting instrument settings; `wires` are breadboard jumpers that are part of the pre-built board */
  initial?: { fg?: Partial<FGState>; scope?: Partial<ScopeState>; rps?: Partial<RPSState>; wires?: WireDef[] };
  /** which lab the experiment belongs to (default: Digital → dsd, everything else → aec) */
  lab?: 'aec' | 'dsd';
  /** groups experiments in the library, e.g. "AEC Lab — BMSCE 26EC3IPAEC" */
  group?: string;
  /** Virtual-Labs-style self checks: a pretest before the lab, a viva/posttest after it */
  quiz?: { pre: QuizQ[]; post: QuizQ[] };
  /** reference wiring — used by "Show solution" and as a teacher answer key */
  solution?: WireDef[];
};

export type IVSpec = {
  title: string;
  sweep: { key: 'rpsA' | 'rpsB' | `val:${string}`; from: number; to: number; points?: number };
  family?: { key: 'rpsA' | 'rpsB' | `val:${string}`; values: number[]; label: string };
  x: { key: string; label: string };
  y: { key: string; label: string; scale?: number };
};

export type RPSState = { on: boolean; a: number; b: number };

export type Waveform = 'sine' | 'square' | 'triangle';

export type FGState = {
  power: boolean;
  waveform: Waveform;
  rangeIdx: number; // index into FG_RANGES
  vernier: number; // 0.033 – 1.0 of range
  amp: number; // 0 – 1 → 0 – 20 Vpp open circuit
  offset: number; // -1 – 1 (|x|<0.03 = Off) → ±10 V
  duty: number; // 0.1 – 0.9
  atten: 0 | 20 | 40;
  menu: number;
};

export type ScopeCh = { vdivIdx: number; coupling: 'AC' | 'DC' | 'GND'; yshift: number };

export type ScopeState = {
  power: boolean;
  ch1: ScopeCh;
  ch2: ScopeCh;
  timeIdx: number;
  dual: boolean; // Mono / Dual
  chSel: 1 | 2; // shown channel in mono, also trigger source
  xy: boolean;
  x10: boolean;
  autoLevel: boolean;
  level: number; // -1 – 1 (×4 div)
  slope: 1 | -1;
  xshift: number; // div
  intensity: number; // 0 – 1
  focus: number; // 0 – 1 (0.5 sharpest)
  invert2: boolean;
};

export type Wire = { id: string; a: NodeId; b: NodeId; color: string };

export type Observation = { id: string; kind: 'analog' | 'digital'; data: Record<string, number | string> };
