import { create } from 'zustand';
import type { ComponentDef, Condition, ExperimentDef, FGState, Observation, RPSState, ScopeState, ViewName, Wire } from './types';
import { BUILTIN } from './experiments';
import { FG_RANGES, TDIV, VDIV, DMM_MODES, INST_OFF, type DmmMode, type InstKey } from './layout';
import { planPlacement, nextId, placingFor, idPrefix, type Placing } from './placement';
import { drag } from './drag';
import { buildNets, Nets } from './sim/netlist';
import { AnalogModel, fgFreq, fgVpp, mag, arg, sigStats } from './sim/analog';
import { SpiceModel, needsSpice, type Model } from './sim/bench';
import { measure, MEASURE_LABEL, fmtMeasure } from './measure';
import { leads } from './parts';
import { logic, N_SWITCHES, type DigitalResult } from './sim/logic';
import { ledIndex, nextKey, prevKey, rowMatches, swIndex } from './sim/digital';
let pulseBefore: number[] | null = null;

export const DEFAULT_FG: FGState = { power: true, waveform: 'sine', rangeIdx: 3, vernier: 0.413, amp: 0.2, offset: 0, duty: 0.5, atten: 0, menu: 0 };
export const DEFAULT_RPS: RPSState = { on: true, a: 0, b: 0 };
export const DEFAULT_SCOPE: ScopeState = {
  power: true,
  ch1: { vdivIdx: 9, coupling: 'AC', yshift: 1.6 },
  ch2: { vdivIdx: 9, coupling: 'AC', yshift: -1.6 },
  timeIdx: 9,
  dual: true,
  chSel: 1,
  xy: false,
  x10: false,
  autoLevel: true,
  level: 0,
  slope: 1,
  xshift: 0,
  intensity: 0.75,
  focus: 0.5,
  invert2: false,
};

export type TutorMsg = { role: 'user' | 'assistant'; text: string; kind?: 'step' | 'ok' | 'warn' };
export type Panel = 'tutor' | 'drawer' | 'guide' | 'record' | 'library' | 'steps' | 'parts' | 'quiz';
/** what the guide character says in reaction to something (step done, lab complete) */
export type Cheer = { id: number; text: string; big?: boolean };
type Snapshot = { comps: ComponentDef[]; wires: Wire[] };

type S = {
  exp: ExperimentDef;
  comps: ComponentDef[];
  wires: Wire[];
  fg: FGState;
  scope: ScopeState;
  rps: RPSState;
  switches: boolean[];
  stepIdx: number;
  manualDone: Record<string, boolean>;
  observations: Observation[];
  pending: string | null;
  hovered: string | null;
  selectedWire: string | null;
  selectedComp: string | null;
  wireColor: string;
  open: Record<Panel, boolean>;
  drawerTab: string;
  view: { name: ViewName; seq: number };
  autoFocus: boolean;
  guideTargets: string[];
  cursors: [number, number];
  tutor: TutorMsg[];
  tutorBusy: boolean;
  toast: string | null;
  dmmMode: DmmMode;
  placing: Placing | null;
  mode: 'learn' | 'practice';
  cheer: Cheer | null;
  completedFor: string | null;
  speak: boolean;
  /** CircuitJS-style colouring: wires glow green with voltage / logic HIGH, grey at 0 V */
  showVolts: boolean;
  past: Snapshot[];
  future: Snapshot[];

  doCheer: (text: string, big?: boolean) => void;
  snapshot: () => void;
  undo: () => void;
  redo: () => void;
  startPlacing: (p: Placing) => void;
  rotatePlacing: () => void;
  cancelPlacing: () => void;
  dropPlacing: (node: string | null) => void;
  deleteComp: (id: string) => void;
  moveComp: (id: string, dragging?: boolean) => void;
  rotateComp: (id: string) => void;
  flipComp: (id: string) => void;
  setPart: (id: string, part: string) => void;

  loadExperiment: (e: ExperimentDef, keepWires?: boolean) => void;
  clickNode: (id: string) => void;
  removeWire: (id: string) => void;
  undoWire: () => void;
  clearWires: () => void;
  applySolution: () => void;
  setCompValue: (id: string, v: number) => void;
  control: (id: string, delta: number) => void;
  /** set a knob to a position 0–1 along its travel */
  setKnobNorm: (id: string, t: number) => void;
  /** knob whose on-screen control panel is open */
  knob: string | null;
  /** view lock: no camera orbit/zoom, no moving instruments or parts */
  locked: boolean;
  instOff: Record<string, [number, number]>;
  setInstOff: (k: string, x: number, z: number) => void;
  setFG: (p: Partial<FGState>) => void;
  setScope: (p: Partial<ScopeState>) => void;
  setRPS: (p: Partial<RPSState>) => void;
  setCh: (ch: 1 | 2, p: Partial<ScopeState['ch1']>) => void;
  toggleSwitch: (i: number) => void;
  pulse: boolean;
  setPulse: (on: boolean) => void;
  logicSeq: number;
  /** switch between the AEC bench and the DSD trainer */
  switchLab: (lab: 'aec' | 'dsd') => void;
  setStep: (i: number) => void;
  markManual: (id: string) => void;
  record: () => void;
  clearObservations: () => void;
  toggle: (p: Panel, v?: boolean) => void;
  setDrawerTab: (t: string) => void;
  goView: (v: ViewName) => void;
  say: (m: TutorMsg) => void;
  setTutorBusy: (b: boolean) => void;
  showToast: (t: string) => void;
  set: (p: Partial<S>) => void;
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
let wid = 0;
const nid = () => `w${Date.now().toString(36)}${(wid++).toString(36)}`;

export const useLab = create<S>((set, get) => ({
  exp: BUILTIN[0],
  comps: structuredClone(BUILTIN[0].components),
  wires: boardWires(BUILTIN[0]),
  fg: { ...DEFAULT_FG, ...BUILTIN[0].initial?.fg },
  scope: { ...DEFAULT_SCOPE, ...BUILTIN[0].initial?.scope },
  rps: { ...DEFAULT_RPS, ...BUILTIN[0].initial?.rps },
  switches: Array(N_SWITCHES).fill(false),
  pulse: false,
  logicSeq: 0,
  stepIdx: 0,
  manualDone: {},
  observations: [],
  pending: null,
  hovered: null,
  selectedWire: null,
  selectedComp: null,
  wireColor: '#e0a100',
  open: { tutor: false, drawer: false, guide: false, record: false, library: false, quiz: false, steps: false, parts: typeof window === 'undefined' || window.innerWidth > 900 },
  drawerTab: 'response',
  view: { name: 'bench', seq: 0 },
  autoFocus: true,
  guideTargets: [],
  cursors: [2, 6],
  tutor: [],
  tutorBusy: false,
  toast: null,
  dmmMode: 'OFF',
  placing: null,
  mode: 'learn',
  cheer: null,
  completedFor: null,
  speak: false,
  showVolts: false,
  knob: null,
  locked: false,
  instOff: {},
  past: [],
  future: [],

  doCheer: (text, big) => set({ cheer: { id: Date.now(), text, big } }),
  snapshot: () => set((s) => ({ past: [...s.past.slice(-60), { comps: s.comps, wires: s.wires }], future: [] })),
  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return {};
      return { past: s.past.slice(0, -1), future: [{ comps: s.comps, wires: s.wires }, ...s.future], comps: prev.comps, wires: prev.wires, selectedComp: null, selectedWire: null };
    }),
  redo: () =>
    set((s) => {
      const nx = s.future[0];
      if (!nx) return {};
      return { future: s.future.slice(1), past: [...s.past, { comps: s.comps, wires: s.wires }], comps: nx.comps, wires: nx.wires, selectedComp: null, selectedWire: null };
    }),
  startPlacing: (p) => set({ placing: p, pending: null, selectedComp: null, selectedWire: null }),
  rotatePlacing: () => set((s) => (s.placing ? { placing: { ...s.placing, orient: s.placing.orient === 'h' ? 'v' : 'h' } } : {})),
  cancelPlacing: () => {
    const p = get().placing;
    if (p?.from) set((s) => ({ comps: [...s.comps, p.from!], placing: null }));
    else set({ placing: null });
  },
  dropPlacing: (node) => {
    const { placing, comps, snapshot, showToast } = get();
    if (!placing) return;
    const plan = planPlacement(placing, node, comps);
    if (!plan) {
      get().cancelPlacing();
      if (node) showToast(placing.kind === 'IC' ? 'Drop an IC on a breadboard hole or an empty trainer IC socket.' : 'Drop it on a breadboard hole or rail.');
      return;
    }
    // history: the snapshot before the move/insert (a moved part is put back first)
    if (placing.from) set((s) => ({ comps: [...s.comps, placing.from!] }));
    snapshot();
    const base = placing.from ? get().comps.filter((c) => c.id !== placing.from!.id) : get().comps;
    const cid = placing.from?.id ?? nextId(idPrefix(placing.kind), comps);
    set({ comps: [...base, { ...plan, id: cid, ...(placing.from && 'adjustable' in placing.from ? { adjustable: placing.from.adjustable } : {}) } as ComponentDef], placing: null, selectedComp: cid });
  },
  deleteComp: (id) => {
    get().snapshot();
    set((s) => ({ comps: s.comps.filter((c) => c.id !== id), selectedComp: null }));
  },
  moveComp: (id, dragging) => {
    const c = get().comps.find((x) => x.id === id);
    if (!c) return;
    set((s) => ({ comps: s.comps.filter((x) => x.id !== id), selectedComp: null, placing: placingFor(c, dragging) }));
  },
  rotateComp: (id) => {
    const c = get().comps.find((x) => x.id === id);
    if (!c || !('a' in c)) return;
    const p = placingFor(c);
    const plan = planPlacement({ ...p, orient: p.orient === 'h' ? 'v' : 'h', from: undefined }, c.a, get().comps.filter((x) => x.id !== id));
    if (!plan) return;
    get().snapshot();
    set((s) => ({ comps: s.comps.map((x) => (x.id === id ? ({ ...x, ...plan, id } as ComponentDef) : x)) }));
  },
  flipComp: (id) => {
    const c = get().comps.find((x) => x.id === id);
    if (!c || !('a' in c)) return;
    get().snapshot();
    set((s) => ({ comps: s.comps.map((x) => (x.id === id && 'a' in x ? ({ ...x, a: x.b, b: x.a } as ComponentDef) : x)) }));
  },
  setPart: (id, part) => {
    get().snapshot();
    set((s) => ({ comps: s.comps.map((x) => (x.id === id && 'part' in x ? ({ ...x, part } as ComponentDef) : x)) }));
  },

  loadExperiment: (e, keepWires) =>
    set({
      exp: e,
      comps: structuredClone(e.components),
      wires: [...boardWires(e), ...(keepWires && e.solution ? e.solution.map((w) => ({ id: nid(), a: w.a, b: w.b, color: w.color ?? '#e0a100' })) : [])],
      fg: { ...DEFAULT_FG, ...e.initial?.fg },
      scope: { ...DEFAULT_SCOPE, ...e.initial?.scope },
      rps: { ...DEFAULT_RPS, ...e.initial?.rps },
      switches: Array(N_SWITCHES).fill(false),
  pulse: false,
  logicSeq: 0,
      stepIdx: 0,
      manualDone: {},
      observations: [],
      pending: null,
      selectedWire: null,
      selectedComp: null,
      drawerTab: e.category === 'Analog' ? 'response' : 'truth',
      tutor: [],
      guideTargets: [],
      placing: null,
      completedFor: null,
      cheer: null,
      past: [],
      future: [],
      dmmMode: 'OFF',
      view: { name: 'bench', seq: get().view.seq + 1 },
    }),

  clickNode: (id) => {
    if (Date.now() < drag.suppressUntil) return;
    const { pending, wires, wireColor, placing, comps } = get();
    if (placing) return get().dropPlacing(id);
    void comps;
    if (!pending) return set({ pending: id, selectedWire: null });
    if (pending === id) return set({ pending: null });
    const exists = wires.some((w) => (w.a === pending && w.b === id) || (w.b === pending && w.a === id));
    if (exists) return set({ pending: null });
    const color = pending.startsWith('fg.gnd') || pending.endsWith('.gnd') || id.endsWith('.gnd') ? '#222' : pending === 'fg.out' || id === 'fg.out' ? '#c62828' : wireColor;
    get().snapshot();
    set({ wires: [...wires, { id: nid(), a: pending, b: id, color }], pending: null });
  },
  removeWire: (id) => {
    get().snapshot();
    set((s) => ({ wires: s.wires.filter((w) => w.id !== id), selectedWire: null }));
  },
  undoWire: () => get().undo(),
  clearWires: () => {
    get().snapshot();
    set((s) => ({ wires: s.wires.filter((w) => w.id.startsWith('board-')), selectedWire: null, pending: null }));
  },
  applySolution: () => {
    const e = get().exp;
    if (!e.solution) return;
    get().snapshot();
    set({ wires: [...boardWires(e), ...e.solution.map((w) => ({ id: nid(), a: w.a, b: w.b, color: w.color ?? '#e0a100' }))], pending: null });
  },
  setCompValue: (id, v) => set((s) => ({ past: [...s.past.slice(-60), { comps: s.comps, wires: s.wires }], future: [], comps: s.comps.map((c) => (c.id === id && 'value' in c ? { ...c, value: v } : c)) })),

  control: (id, d) => {
    const { fg, scope, setFG, setScope, setCh, showToast } = get();
    switch (id) {
      // function generator
      case 'fg.btn.power': return setFG({ power: !fg.power });
      case 'fg.btn.function': return setFG({ waveform: fg.waveform === 'sine' ? 'square' : fg.waveform === 'square' ? 'triangle' : 'sine' });
      case 'fg.btn.range': return setFG({ rangeIdx: (fg.rangeIdx + (d < 0 ? FG_RANGES.length - 1 : 1)) % FG_RANGES.length });
      case 'fg.btn.atten': return setFG({ atten: fg.atten === 0 ? 20 : fg.atten === 20 ? 40 : 0 });
      case 'fg.btn.menu': return setFG({ menu: (fg.menu + 1) % 3 });
      case 'fg.btn.mod': return showToast('Modulation (AM/FM) is not used in these experiments — it stays Off.');
      case 'fg.knob.freq': return setFG({ vernier: clamp(fg.vernier * Math.pow(1.025, d), 0.033, 1) });
      case 'fg.knob.amp': return setFG({ amp: clamp(fg.amp + d * 0.005, 0, 1) });
      case 'fg.knob.offset': return setFG({ offset: clamp(Math.round((fg.offset + d * 0.02) * 100) / 100, -1, 1) });
      case 'fg.knob.duty': return setFG({ duty: clamp(fg.duty + d * 0.02, 0.1, 0.9) });
      // oscilloscope
      case 'dmm.dial': {
        const i = DMM_MODES.indexOf(get().dmmMode);
        return set({ dmmMode: DMM_MODES[(i + (d < 0 ? DMM_MODES.length - 1 : 1)) % DMM_MODES.length] });
      }
      case 'rps.knob.a': return get().setRPS({ a: clamp(Math.round((get().rps.a + d * 0.1) * 10) / 10, 0, 30) });
      case 'rps.knob.b': return get().setRPS({ b: clamp(Math.round((get().rps.b + d * 0.1) * 10) / 10, 0, 30) });
      case 'rps.btn.power': return get().setRPS({ on: !get().rps.on });
      case 'scope.btn.power': return setScope({ power: !scope.power });
      case 'scope.btn.xy': return setScope({ xy: !scope.xy });
      case 'scope.btn.x10': return setScope({ x10: !scope.x10 });
      case 'scope.btn.chsel': return setScope({ chSel: scope.chSel === 1 ? 2 : 1 });
      case 'scope.btn.mono': return setScope({ dual: !scope.dual });
      case 'scope.btn.slope': return setScope({ slope: scope.slope === 1 ? -1 : 1 });
      case 'scope.btn.autolevel': return setScope({ autoLevel: !scope.autoLevel });
      case 'scope.btn.invert2': return setScope({ invert2: !scope.invert2 });
      case 'scope.btn.comptest': return showToast('Component tester mode is not simulated in this MVP.');
      case 'scope.btn.ch1acdc': return setCh(1, { coupling: scope.ch1.coupling === 'AC' ? 'DC' : 'AC' });
      case 'scope.btn.ch2acdc': return setCh(2, { coupling: scope.ch2.coupling === 'AC' ? 'DC' : 'AC' });
      case 'scope.btn.ch1gnd': return setCh(1, { coupling: scope.ch1.coupling === 'GND' ? 'DC' : 'GND' });
      case 'scope.btn.ch2gnd': return setCh(2, { coupling: scope.ch2.coupling === 'GND' ? 'DC' : 'GND' });
      case 'scope.knob.ch1': return setCh(1, { vdivIdx: clamp(scope.ch1.vdivIdx - Math.sign(d), 0, VDIV.length - 1) });
      case 'scope.knob.ch2': return setCh(2, { vdivIdx: clamp(scope.ch2.vdivIdx - Math.sign(d), 0, VDIV.length - 1) });
      case 'scope.knob.timediv': return setScope({ timeIdx: clamp(scope.timeIdx - Math.sign(d), 0, TDIV.length - 1) });
      case 'scope.knob.yshift1': return setCh(1, { yshift: clamp(scope.ch1.yshift + d * 0.1, -4, 4) });
      case 'scope.knob.yshift2': return setCh(2, { yshift: clamp(scope.ch2.yshift + d * 0.1, -4, 4) });
      case 'scope.knob.level': return setScope({ level: clamp(scope.level + d * 0.04, -1, 1), autoLevel: false });
      case 'scope.knob.xshift': return setScope({ xshift: clamp(scope.xshift + d * 0.1, -5, 5) });
      case 'scope.knob.intensity': return setScope({ intensity: clamp(scope.intensity + d * 0.05, 0.1, 1) });
      case 'scope.knob.focus': return setScope({ focus: clamp(scope.focus + d * 0.05, 0, 1) });
      case 'scope.knob.tbvar': return showToast('TB Var is locked at CAL so Time/Div readings stay calibrated.');
    }
  },
  setKnobNorm: (id, t0) => {
    const t = clamp(t0, 0, 1);
    const { fg, scope, setFG, setScope, setCh, setRPS, showToast } = get();
    const idx = (n: number) => Math.round(t * (n - 1));
    switch (id) {
      case 'scope.knob.ch1': return setCh(1, { vdivIdx: idx(VDIV.length) });
      case 'scope.knob.ch2': return setCh(2, { vdivIdx: idx(VDIV.length) });
      case 'scope.knob.timediv': return setScope({ timeIdx: idx(TDIV.length) });
      case 'scope.knob.yshift1': return setCh(1, { yshift: Math.round((t * 8 - 4) * 10) / 10 });
      case 'scope.knob.yshift2': return setCh(2, { yshift: Math.round((t * 8 - 4) * 10) / 10 });
      case 'scope.knob.level': return setScope({ level: t * 2 - 1, autoLevel: false });
      case 'scope.knob.xshift': return setScope({ xshift: Math.round((t * 10 - 5) * 10) / 10 });
      case 'scope.knob.intensity': return setScope({ intensity: clamp(t, 0.1, 1) });
      case 'scope.knob.focus': return setScope({ focus: t });
      case 'scope.knob.tbvar': return showToast('TB Var is locked at CAL so Time/Div readings stay calibrated.');
      case 'fg.knob.freq': return setFG({ vernier: 0.033 * Math.pow(1 / 0.033, t) });
      case 'fg.knob.amp': return setFG({ amp: t });
      case 'fg.knob.offset': return setFG({ offset: Math.round((t * 2 - 1) * 100) / 100 });
      case 'fg.knob.duty': return setFG({ duty: 0.1 + 0.8 * t });
      case 'rps.knob.a': return setRPS({ a: Math.round(t * 300) / 10 });
      case 'rps.knob.b': return setRPS({ b: Math.round(t * 300) / 10 });
    }
    void fg;
    void scope;
  },
  setInstOff: (k, x, z) => {
    INST_OFF[k as InstKey]?.set(x, 0, z);
    set((s) => ({ instOff: { ...s.instOff, [k]: [x, z] } }));
  },
  setFG: (p) => set((s) => ({ fg: { ...s.fg, ...p } })),
  setScope: (p) => set((s) => ({ scope: { ...s.scope, ...p } })),
  setRPS: (p) => set((s) => ({ rps: { ...s.rps, ...p } })),
  setCh: (ch, p) => set((s) => ({ scope: { ...s.scope, [ch === 1 ? 'ch1' : 'ch2']: { ...s.scope[ch === 1 ? 'ch1' : 'ch2'], ...p } } })),
  toggleSwitch: (i) => set((s) => ({ switches: s.switches.map((v, k) => (k === i ? !v : v)) })),
  setPulse: (on) => {
    const s = get();
    const d = s.exp.digital;
    const leds = () => logic.result.led;
    if (on) {
      if (s.pulse) return;
      pulseBefore = d?.sequential ? d.outputs.map((o) => +leds()[ledIndex(o.node)]) : null;
      logic.setPulse(true);
      return set({ pulse: true });
    }
    if (!s.pulse) return;
    logic.setPulse(false);
    set({ pulse: false });
    // sequential experiments: each pulse records the state before and after it
    if (d?.sequential && pulseBefore && d.outputs.some((o) => s.wires.some((w) => w.a === o.node || w.b === o.node))) {
      const data: Record<string, number | string> = {};
      d.inputs.forEach((x) => (data[x.label] = s.switches[swIndex(x.node)] ? 1 : 0));
      d.outputs.forEach((o, i) => (data[prevKey(o.label)] = pulseBefore![i]));
      d.outputs.forEach((o) => (data[nextKey(o.label)] = +leds()[ledIndex(o.node)]));
      const ok = rowMatches(d, data);
      set((st) => ({ observations: [...st.observations, { id: `p${Date.now()}`, kind: 'digital', data }] }));
      get().showToast(`Pulse ${get().observations.length}: ${d.outputs.map((o) => `${o.label} ${data[prevKey(o.label)]}→${data[nextKey(o.label)]}`).join(', ')}${ok === false ? '  ✗ not what the equations predict' : ok ? '  ✓' : ''}`);
    }
  },
  switchLab: (lab) => {
    if (labOf(get().exp) === lab) return;
    const first = BUILTIN.find((e) => labOf(e) === lab);
    if (first) get().loadExperiment(first);
  },
  setStep: (i) => set((s) => ({ stepIdx: clamp(i, 0, s.exp.steps.length - 1) })),
  markManual: (id) => set((s) => ({ manualDone: { ...s.manualDone, [id]: true } })),
  record: () => {
    const s = get();
    const r = readings(s);
    let obs: Observation;
    if (s.exp.digital?.sequential && r.digital) {
      // without a pulse there is no "before" state: record the present state as the n+1 column
      const d = s.exp.digital;
      const data: Record<string, number | string> = {};
      d.inputs.forEach((x) => (data[x.label] = s.switches[swIndex(x.node)] ? 1 : 0));
      d.outputs.forEach((x) => (data[nextKey(x.label)] = r.digital!.led[ledIndex(x.node)] ? 1 : 0));
      set({ observations: [...s.observations, { id: `r${Date.now()}`, kind: 'digital', data }] });
      return s.showToast(`Recorded ${d.outputs.map((o) => `${o.label}=${data[nextKey(o.label)]}`).join(' ')}`);
    }
    if (s.exp.category === 'Digital' && r.digital && s.exp.digital) {
      const data: Record<string, number | string> = {};
      s.exp.digital.inputs.forEach((x) => (data[x.label] = s.switches[swIndex(x.node)] ? 1 : 0));
      s.exp.digital.outputs.forEach((x) => (data[x.label] = r.digital!.led[ledIndex(x.node)] ? 1 : 0));
      const key = s.exp.digital.inputs.map((x) => data[x.label]).join('');
      obs = { id: key, kind: 'digital', data };
      set({ observations: [...s.observations.filter((o) => o.id !== key), obs].sort((a, b) => a.id.localeCompare(b.id)) });
      return s.showToast(`Recorded ${Object.entries(data).map(([k, v]) => `${k}=${v}`).join('  ')}`);
    }
    if (s.exp.record?.length) {
      const ctx = { s, model: sim(s).model };
      const data: Record<string, number | string> = {};
      for (const c of s.exp.record) data[c.label] = measure(c.key, ctx);
      obs = { id: `r${Date.now()}`, kind: 'analog', data };
      set({ observations: [...s.observations, obs] });
      return s.showToast(`Recorded ${s.exp.record.slice(0, 4).map((c) => `${c.label} ${fmtMeasure(c.key, data[c.label])}`).join(', ')}`);
    }
    const f = fgFreq(s.fg);
    obs = {
      id: `${Math.round(f)}`,
      kind: 'analog',
      data: { f, vin: r.ch1.pp, vout: r.ch2.pp, gainDb: r.ch1.pp > 1e-6 ? 20 * Math.log10(r.ch2.pp / r.ch1.pp) : NaN, phase: r.phaseDeg ?? NaN },
    };
    set({ observations: [...s.observations.filter((o) => o.id !== obs.id), obs].sort((a, b) => Number(a.data.f) - Number(b.data.f)) });
    s.showToast(`Recorded f = ${f.toFixed(f < 100 ? 1 : 0)} Hz, Vin = ${r.ch1.pp.toFixed(2)} Vpp, Vout = ${r.ch2.pp.toFixed(2)} Vpp`);
  },
  clearObservations: () => set({ observations: [] }),
  toggle: (p, v) => set((s) => ({ open: { ...s.open, [p]: v ?? !s.open[p] } })),
  setDrawerTab: (t) => set({ drawerTab: t }),
  goView: (v) => set((s) => ({ view: { name: v, seq: s.view.seq + 1 } })),
  say: (m) => set((s) => ({ tutor: [...s.tutor, m] })),
  setTutorBusy: (b) => set({ tutorBusy: b }),
  showToast: (t) => {
    set({ toast: t });
    setTimeout(() => get().toast === t && set({ toast: null }), 3200);
  },
  set: (p) => set(p),
}));

/** jumpers that come pre-wired on the experiment's breadboard */
export function boardWires(e: ExperimentDef): Wire[] {
  return (e.initial?.wires ?? []).map((w, i) => ({ id: `board-${i}`, a: w.a, b: w.b, color: w.color ?? '#2f9a4e' }));
}

// ── derived values ───────────────────────────────────────────
type Snap = Pick<S, 'wires' | 'comps' | 'fg' | 'scope' | 'switches' | 'exp' | 'rps'> & { dmmMode?: DmmMode };
let memo: { key: string; nets: Nets; model: Model; readonly digital: DigitalResult | null } | null = null;

export const labOf = (e: ExperimentDef): 'aec' | 'dsd' => e.lab ?? (e.category === 'Digital' ? 'dsd' : 'aec');
// re-render the UI (at most ~8× a second) when the clocked logic changes something visible
let lastPublish = 0;
logic.onChange = () => {
  const now = performance.now();
  if (now - lastPublish < 120) return;
  lastPublish = now;
  useLab.setState((s) => ({ logicSeq: s.logicSeq + 1 }));
};
export function sim(s: Snap) {
  const key = JSON.stringify([s.wires, s.comps, s.fg, s.switches, s.rps]);
  if (memo?.key === key) return memo;
  const nets = buildNets(s.wires, s.comps);
  const model: Model = needsSpice(s.comps, s.wires) ? new SpiceModel(nets, s.comps, s.fg, s.rps, { osc: !!s.exp.analysis?.osc || s.exp.id.startsWith('sandbox') }) : new AnalogModel(nets, s.comps, s.fg);
  const hasDigital = s.comps.some((c) => c.kind === 'IC') || s.wires.some((w) => /^(tr\.|zif:)/.test(w.a) || /^(tr\.|zif:)/.test(w.b));
  logic.configure(nets, s.comps, s.wires, s.switches);
  // the trainer is clocked, so its result is read live from the running logic simulator
  memo = { key, nets, model, get digital(): DigitalResult | null { return hasDigital ? logic.result : null; } };
  return memo;
}

export function readings(s: Snap) {
  const { model, digital, nets } = sim(s);
  const c1 = model.signal('scope.ch1'), c2 = model.signal('scope.ch2');
  const r1 = model.volt(nets.of('scope.ch1'), model.spec.f), r2 = model.volt(nets.of('scope.ch2'), model.spec.f);
  const h1 = c1.h.find((x) => x.n === 1), h2 = c2.h.find((x) => x.n === 1);
  let phaseDeg: number | null = null;
  if (model.mode !== 'linear') {
    if (h1 && h2 && h1.amp > 1e-6 && h2.amp > 1e-6) phaseDeg = ((((h2.ph - h1.ph) * 180) / Math.PI) % 360 + 540) % 360 - 180;
  } else if (mag(r1) > 1e-9 && mag(r2) > 1e-9) phaseDeg = (((arg(r2) - arg(r1)) * 180) / Math.PI + 540) % 360 - 180;
  const am = (model.signal('am.+').dc - model.signal('am.-').dc) * 1000;
  return { sig1: c1, sig2: c2, ch1: sigStats(c1), ch2: sigStats(c2), f: model.mode === 'osc' ? c1.f : model.spec.f, phaseDeg, digital, am, mode: model.mode };
}

export function getSetting(s: Snap, key: string): any {
  const { fg, scope } = s;
  const map: Record<string, any> = {
    'fg.waveform': fg.waveform,
    'fg.freq': fgFreq(fg),
    'fg.vpp': fgVpp(fg),
    'fg.atten': fg.atten,
    'fg.power': fg.power,
    'scope.ch1.coupling': scope.ch1.coupling,
    'scope.ch2.coupling': scope.ch2.coupling,
    'scope.ch1.vdiv': VDIV[scope.ch1.vdivIdx],
    'scope.ch2.vdiv': VDIV[scope.ch2.vdivIdx],
    'scope.timeDiv': TDIV[scope.timeIdx],
    'scope.autoLevel': scope.autoLevel,
    'scope.dual': scope.dual,
    'scope.xy': scope.xy,
    'dmm.mode': s.dmmMode,
    'rps.a': s.rps.a,
    'rps.b': s.rps.b,
    'rps.on': s.rps.on,
  };
  if (key.startsWith('sw')) return s.switches[Number(key.slice(2)) - 1];
  if (key.startsWith('val:')) {
    const c = s.comps.find((x) => x.id === key.slice(4));
    return c && 'value' in c ? c.value : undefined;
  }
  return map[key];
}

export function checkCond(c: Condition, s: Snap & { observations: Observation[]; manualDone: Record<string, boolean> }, stepId: string): boolean {
  if ('connect' in c) return sim(s).nets.same(c.connect[0], c.connect[1]);
  if ('setting' in c) {
    const v = getSetting(s, c.setting);
    if (c.eq !== undefined && v !== c.eq) return false;
    if (c.min !== undefined && !(v >= c.min)) return false;
    if (c.max !== undefined && !(v <= c.max)) return false;
    return true;
  }
  if ('recorded' in c) return s.observations.length >= c.recorded;
  if ('not' in c) return !checkCond(c.not, s, stepId);
  if ('logic' in c) {
    const { nets, digital } = sim(s);
    return !!digital && c.logic.every(([n, v]) => (digital.net.get(nets.of(n)) ?? (n.startsWith('tr.led') ? 0 : 1)) === v);
  }
  if ('has' in c) {
    const { nets } = sim(s);
    return s.comps.some((p) => p.kind === c.has.kind && (!c.has.part || ('part' in p && p.part === c.has.part)) && leads(p).length >= c.has.leads.length && c.has.leads.every((n, i) => nets.same(leads(p)[i], n)));
  }
  if ('all' in c) return c.all.every((x) => checkCond(x, s, stepId));
  if ('any' in c) return c.any.some((x) => checkCond(x, s, stepId));
  if ('manual' in c) return !!s.manualDone[stepId];
  return false;
}

/** list the leaf conditions of a step that are not yet satisfied (for tutor diagnostics) */
export function unmet(c: Condition, s: Parameters<typeof checkCond>[1], stepId: string): Condition[] {
  if ('all' in c) return c.all.flatMap((x) => unmet(x, s, stepId));
  if ('any' in c) return c.any.some((x) => checkCond(x, s, stepId)) ? [] : [c];
  return checkCond(c, s, stepId) ? [] : [c];
}
