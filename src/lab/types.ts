// ─────────────────────────────────────────────────────────────
// Experiment schema — everything here is plain JSON so experiments
// can be published, shared as links, uploaded and edited by hand.
// ─────────────────────────────────────────────────────────────

/** Node ids:
 *  bb:<col>:<row>        breadboard hole, col 1-30, row a-j
 *  rail:<T|B><+|->:<i>   power rail hole, i 1-25
 *  fg.out / fg.gnd       function generator red / black clip
 *  dmm.v / dmm.com       multimeter red (VΩ) / black (COM) leads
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

export type ICPart = '7400' | '7402' | '7404' | '7408' | '7432' | '7486';
/** An IC sits either in a trainer ZIF socket (socket 1-4) or on the breadboard (pin1 = row-f hole). */
export type IC = { id: string; kind: 'IC'; part: ICPart; socket?: number; pin1?: NodeId };

export type ComponentDef = Passive | IC;

export type Condition =
  | { connect: [NodeId, NodeId] }
  | { setting: string; eq?: string | number | boolean; min?: number; max?: number }
  | { recorded: number }
  | { all: Condition[] }
  | { any: Condition[] }
  | { manual: true };

export type ViewName = 'bench' | 'scope' | 'fg' | 'breadboard' | 'trainer' | 'dmm';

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
  analysis?: { vin: NodeId; vout: NodeId; gnd?: NodeId; theory?: 'rc-lowpass' | 'rc-highpass' | 'none' };
  /** digital: which trainer switches are inputs, which LEDs are outputs, expected logic */
  digital?: {
    inputs: { node: NodeId; label: string }[];
    outputs: { node: NodeId; label: string; expr: string }[];
  };
  /** component-selection helper (see calcs.ts registry) */
  design?: { calc: 'rc-cutoff' | 'led-resistor'; params: Record<string, number> };
  initial?: { fg?: Partial<FGState>; scope?: Partial<ScopeState> };
  /** Virtual-Labs-style self checks: a pretest before the lab, a viva/posttest after it */
  quiz?: { pre: QuizQ[]; post: QuizQ[] };
  /** reference wiring — used by "Show solution" and as a teacher answer key */
  solution?: WireDef[];
};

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
