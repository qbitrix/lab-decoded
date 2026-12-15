// Clocked logic simulator for the digital trainer. It keeps flip-flop / counter state between
// evaluations and advances the trainer's clock outputs in real time, edge by edge.
import type { ComponentDef, IC } from '../types';
import { icPin } from '../layout';
import { Nets } from './netlist';
import { IC_MODELS, type Bit, type ICModel } from './ics';

export type Logic = 0 | 1 | undefined;
export type DigitalResult = {
  net: Map<string, Logic>;
  /** logic indicators L1–L16 at this instant */
  led: boolean[];
  /** fraction of the last frame each indicator was lit (fast clocks look dim/steady) */
  ledLevel: number[];
  /** BCD value on the 7-segment inputs (floating = HIGH), null if nothing is wired to them */
  bcd: number | null;
  powered: Record<string, boolean>;
  floatingInputs: { ic: string; pin: number }[];
  contention: string[];
  clk1: Bit;
};

export const N_LEDS = 16;
export const N_SWITCHES = 12;
export const CLOCKS: [string, number, string][] = [
  ['tr.clk1', 1, '1 Hz'],
  ['tr.clk10', 10, '10 Hz'],
  ['tr.clk100', 100, '100 Hz'],
  ['tr.clk1k', 1000, '1 kHz'],
];

type Chip = { c: IC; m: ICModel; st: any; prev: Record<number, Bit | undefined> };

export class LogicRuntime {
  t = 0;
  private structKey = '';
  private nets = new Nets();
  private chips: Chip[] = [];
  private usedClocks: [string, number][] = [];
  private switches: boolean[] = Array(N_SWITCHES).fill(false);
  pulse = false;
  active = false;
  result: DigitalResult = empty();
  private ledOn = new Float64Array(N_LEDS);
  /** called when something visible changed (throttled by the store) */
  onChange: (() => void) | null = null;

  configure(nets: Nets, comps: ComponentDef[], wires: { a: string; b: string }[], switches: boolean[]) {
    const ics = comps.filter((c): c is IC => c.kind === 'IC');
    const key = JSON.stringify([ics, wires]);
    this.nets = nets;
    this.switches = switches;
    this.active = ics.length > 0 || wires.some((w) => /^(tr|zif)/.test(w.a) || /^(tr|zif)/.test(w.b));
    if (key !== this.structKey) {
      // keep the stored state of chips that are still in the same place
      const old = new Map(this.chips.map((x) => [`${x.c.id}|${x.c.part}|${x.c.socket ?? x.c.pin1}`, x]));
      this.chips = ics.map((c) => {
        const k = `${c.id}|${c.part}|${c.socket ?? c.pin1}`;
        const m = IC_MODELS[c.part];
        return old.get(k) ?? { c, m, st: m.init ? m.init() : {}, prev: {} };
      });
      const nodes = new Set(wires.flatMap((w) => [w.a, w.b]));
      this.usedClocks = CLOCKS.filter(([id]) => nodes.has(id)).map(([id, f]) => [id, f]);
      this.structKey = key;
    }
    this.evaluate();
  }
  setPulse(on: boolean) {
    this.pulse = on;
    this.evaluate();
    this.onChange?.();
  }
  /** clear every flip-flop and counter (like switching the trainer off and on) */
  powerCycle() {
    for (const x of this.chips) {
      x.st = x.m.init ? x.m.init() : {};
      x.prev = {};
    }
    this.t = 0;
    this.evaluate();
    this.onChange?.();
  }
  clockValue(f: number, t = this.t): Bit {
    return (Math.floor(t * 2 * f) % 2) as Bit;
  }

  /** advance real time by dt seconds, processing every clock edge in between */
  tick(dt: number) {
    if (!this.active) return;
    dt = Math.min(dt, 0.1);
    const t0 = this.t, t1 = t0 + dt;
    const events: number[] = [];
    for (const [, f] of this.usedClocks) {
      const h = 1 / (2 * f);
      for (let k = Math.floor(t0 / h) + 1; k * h <= t1 && events.length < 4000; k++) events.push(k * h);
    }
    events.sort((a, b) => a - b);
    this.ledOn.fill(0);
    const before = this.signature();
    let last = t0;
    const acc = (until: number) => {
      const span = until - last;
      if (span > 0) this.result.led.forEach((on, i) => on && (this.ledOn[i] += span));
      last = until;
    };
    for (const te of events) {
      acc(te);
      this.t = te + 1e-9;
      this.evaluate();
    }
    acc(t1);
    this.t = t1;
    if (events.length) this.evaluate();
    this.result.ledLevel = Array.from(this.ledOn, (x) => x / dt);
    if (this.signature() !== before) this.onChange?.();
  }
  private signature() {
    const r = this.result;
    return r.led.map(Number).join('') + '|' + r.bcd + '|' + r.clk1;
  }

  evaluate() {
    const nets = this.nets;
    const fixed = new Map<string, Set<number>>();
    const drive = (m: Map<string, Set<number>>, net: string, v: number) => {
      if (!m.has(net)) m.set(net, new Set());
      m.get(net)!.add(v);
    };
    drive(fixed, nets.of('tr.5v'), 1);
    drive(fixed, nets.of('tr.5v.2'), 1);
    drive(fixed, nets.of('tr.gnd'), 0);
    drive(fixed, nets.of('tr.gnd.2'), 0);
    this.switches.forEach((s, i) => drive(fixed, nets.of(`tr.sw${i + 1}`), s ? 1 : 0));
    for (const [id, f] of CLOCKS) if (this.usedClocks.some(([u]) => u === id)) drive(fixed, nets.of(id), this.clockValue(f));
    drive(fixed, nets.of('tr.pls'), this.pulse ? 1 : 0);
    drive(fixed, nets.of('tr.plsn'), this.pulse ? 0 : 1);

    const powered: Record<string, boolean> = {};
    for (const x of this.chips) powered[x.c.id] = nets.same(icPin(x.c, x.m.vcc), 'tr.5v') && nets.same(icPin(x.c, x.m.gnd), 'tr.gnd');
    const live = this.chips.filter((x) => powered[x.c.id]);

    let outs = new Map<string, Map<string, Bit>>(); // net → (chip:pin → value)
    let drivers = fixed;
    let floating: { ic: string; pin: number }[] = [];
    const value = (net: string): Logic => {
      const d = drivers.get(net);
      if (!d || d.size === 0) return undefined;
      return d.size > 1 ? 0 : ([...d][0] as Bit); // contention pulls low
    };
    const reader = (x: Chip, log: boolean) => (p: number): Bit => {
      const v = value(nets.of(icPin(x.c, p)));
      if (v === undefined) {
        if (log && x.m.ins.includes(p)) floating.push({ ic: x.c.id, pin: p });
        return 1; // TTL: an open input reads HIGH
      }
      return v;
    };
    const settle = () => {
      for (let pass = 0; pass < 40; pass++) {
        const next = new Map<string, Map<string, Bit>>();
        floating = [];
        for (const x of live) {
          const o = x.m.comb(reader(x, true), x.st);
          for (const [p, v] of Object.entries(o)) {
            const net = nets.of(icPin(x.c, Number(p)));
            if (!next.has(net)) next.set(net, new Map());
            next.get(net)!.set(`${x.c.id}:${p}`, v);
          }
        }
        const same = next.size === outs.size && [...next].every(([n, m]) => {
          const o = outs.get(n);
          return !!o && o.size === m.size && [...m].every(([k, v]) => o.get(k) === v);
        });
        outs = next;
        drivers = new Map([...fixed].map(([k, v]) => [k, new Set(v)]));
        for (const [n, m] of outs) for (const v of m.values()) drive(drivers, n, v);
        if (same) break;
      }
    };
    settle();
    // clock edges: sample all chips first, then apply, then re-settle (ripple counters cascade)
    for (let round = 0; round < 24; round++) {
      const fire: [Chip, number][] = [];
      for (const x of live) {
        for (const e of x.m.edges ?? []) {
          const cur = reader(x, false)(e.pin);
          const prev = x.prev[e.pin];
          if (prev !== undefined && prev !== cur && (e.edge === 'rise') === (cur === 1)) fire.push([x, e.pin]);
          x.prev[e.pin] = cur;
        }
      }
      if (!fire.length) break;
      for (const [x, pin] of fire) x.m.clock?.(pin, reader(x, false), x.st);
      settle();
    }
    for (const x of this.chips) if (!powered[x.c.id]) x.prev = {};

    const net = new Map<string, Logic>();
    const contention: string[] = [];
    for (const [k, s] of drivers) {
      net.set(k, value(k));
      if (s.size > 1) contention.push(k);
    }
    const led = Array.from({ length: N_LEDS }, (_, i) => value(nets.of(`tr.led${i + 1}`)) === 1);
    const bcdIn = [1, 2, 3, 4].map((i) => value(nets.of(`tr.bcd${i}`)));
    const bcd = bcdIn.every((v) => v === undefined) ? null : bcdIn.reduce<number>((a, v, i) => a + ((v ?? 1) << i), 0);
    this.result = { net, led, ledLevel: this.usedClocks.length && this.result.ledLevel.length === N_LEDS ? this.result.ledLevel : led.map(Number), bcd, powered, floatingInputs: floating, contention, clk1: this.clockValue(1) };
  }
}

function empty(): DigitalResult {
  return { net: new Map(), led: Array(N_LEDS).fill(false), ledLevel: Array(N_LEDS).fill(0), bcd: null, powered: {}, floatingInputs: [], contention: [], clk1: 0 };
}

export const logic = new LogicRuntime();
