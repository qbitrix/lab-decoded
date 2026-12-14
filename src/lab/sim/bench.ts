// Builds the SPICE-style circuit from the bench (parts + wires + instruments) and
// exposes the same interface the scope / multimeter / analysis already use.
import type { ComponentDef, FGState, RPSState } from '../types';
import { Nets } from './netlist';
import { Circuit, DIODES, BJTS, MOSFETS, fourier } from './spice';
import { fgFreq, fgVpp, fgOffset, fgSpectrum, type Cx, type Sig } from './analog';

export interface Model {
  spec: { f: number; dc: number; h: { n: number; amp: number; ph: number }[] };
  signal(nodeId: string): Sig;
  volt(net: string, f: number): Cx;
  ratio(aNode: string, bNode: string, f: number): Cx | null;
  /** 'linear' = exact AC phasors; 'dc' = operating point only; 'driven' = time-domain with the generator; 'osc' = free-running oscillator */
  mode: 'linear' | 'dc' | 'driven' | 'osc';
}

export function fgWave(fg: FGState) {
  const f = fgFreq(fg), A = fgVpp(fg) / 2, off = fgOffset(fg);
  if (fg.waveform === 'sine') return (t: number) => off + A * Math.sin(2 * Math.PI * f * t);
  if (fg.waveform === 'square') return (t: number) => off + ((t * f) % 1 < fg.duty ? A : -A);
  return (t: number) => {
    const p = (t * f + 0.25) % 1;
    return off + A * (p < 0.5 ? 4 * p - 1 : 3 - 4 * p);
  };
}

export class SpiceModel implements Model {
  mode: Model['mode'] = 'dc';
  spec;
  c = new Circuit();
  gnd: string;
  Vop: Float64Array;
  f: number;
  private rec: { v: Float64Array[] } | null = null;
  private sigCache = new Map<string, Sig>();
  private acCache = new Map<number, { re: Float64Array; im: Float64Array }>();

  constructor(public nets: Nets, comps: ComponentDef[], public fg: FGState, rps: RPSState, opts: { forceDC?: boolean; osc?: boolean } = {}) {
    this.spec = fgSpectrum(fg);
    this.f = fgFreq(fg);
    this.gnd = nets.of('fg.gnd');
    const c = this.c;
    const N = (id: string) => {
      const net = nets.of(id);
      return net === this.gnd ? -1 : c.node(net);
    };
    const compNets = new Set<string>();
    let hasReactive = false, hasActive = false, xtal = 0, minC = Infinity, mon = -1;
    for (const p of comps) {
      switch (p.kind) {
        case 'R': c.R(N(p.a), N(p.b), p.value); break;
        case 'C':
          c.C(N(p.a), N(p.b), p.value);
          hasReactive = true;
          if (p.value >= 1e-9) minC = Math.min(minC, p.value);
          break;
        case 'L': c.L(N(p.a), N(p.b), p.value); hasReactive = true; break;
        case 'D': c.D(N(p.a), N(p.b), DIODES[p.part]); break;
        case 'Q': c.Q(N(p.c), N(p.b), N(p.e), BJTS[p.part]); hasActive = true; if (mon < 0) mon = N(p.c); break;
        case 'M': c.M(N(p.d), N(p.g), N(p.s), MOSFETS[p.part]); hasActive = true; if (mon < 0) mon = N(p.d); break;
        case 'X': c.X(N(p.a), N(p.b), p.value); hasReactive = true; xtal = p.value; break;
        case 'IC': continue;
      }
      for (const k of ['a', 'b', 'c', 'e', 'd', 'g', 's'] as const) if (k in p) compNets.add(nets.of((p as any)[k]));
    }
    const fgNet = nets.of('fg.out');
    if (fg.power) c.V(N('fg.out'), -1, 50, fgWave(fg), 1);
    if (rps.on) {
      c.V(N('rps.a+'), N('rps.a-'), 0.05, () => rps.a);
      c.V(N('rps.b+'), N('rps.b-'), 0.05, () => rps.b);
    }
    for (const ch of ['scope.ch1', 'scope.ch2']) {
      c.R(N(ch), -1, 1e6);
      c.C(N(ch), -1, 30e-12);
    }
    c.R(N('dmm.v'), N('dmm.com'), 1e7);
    c.R(N('am.+'), N('am.-'), 1);

    this.Vop = c.dcOp(0);
    const driven = fg.power && compNets.has(fgNet);
    if (opts.forceDC) this.mode = 'dc';
    else if (driven) {
      this.mode = 'driven';
      const T = 1 / this.f, n = 400;
      const tr = c.transient({ dt: T / n, tStop: 8 * T, record: T - T / (2 * n) });
      this.rec = { v: tr.v };
    } else if (opts.osc && hasActive && hasReactive && mon >= 0) this.runOscillator(xtal, minC, mon);
  }

  private runOscillator(xtal: number, minC: number, mon: number) {
    const c = this.c;
    const fEst = xtal || 1 / (2 * Math.PI * 1e3 * (isFinite(minC) ? minC : 1e-8) * 2.45);
    const spp = xtal ? 40 : 120;
    const dt = 1 / (fEst * spp);
    const tStop = xtal ? 2.5e-3 : 900 / fEst;
    // watch the transistor's collector (or the MOSFET's drain)
    const win = Math.round(10 * spp);
    let k = 0, lo = Infinity, hi = -Infinity, prevAmp = -1, stable = 0;
    const tr = c.transient({
      dt,
      tStop,
      record: 8 / fEst,
      trap: true,
      kick: true,
      until: (t, V) => {
        lo = Math.min(lo, V[mon]);
        hi = Math.max(hi, V[mon]);
        if (++k < win) return false;
        const amp = hi - lo;
        k = 0;
        lo = Infinity;
        hi = -Infinity;
        if (prevAmp > 0.05 && Math.abs(amp - prevAmp) < 0.015 * amp) stable++;
        else stable = 0;
        prevAmp = amp;
        if (stable >= 3) return true;
        return t > 40 / fEst && amp < 1e-3;
      },
    });
    // find one clean period on the monitored node
    const xs = tr.v.map((v) => v[mon]);
    const mean = xs.reduce((a, x) => a + x, 0) / xs.length;
    const amp = Math.max(...xs) - Math.min(...xs);
    if (amp < 0.02) return; // did not oscillate → stays a DC solution
    const cr: number[] = [];
    for (let i = 1; i < xs.length; i++) if (xs[i - 1] < mean && xs[i] >= mean) cr.push(i);
    if (cr.length < 2) return;
    const i0 = cr[cr.length - 2], i1 = cr[cr.length - 1];
    this.rec = { v: tr.v.slice(i0, i1) };
    this.f = 1 / ((i1 - i0) * dt);
    this.mode = 'osc';
  }

  signal(nodeId: string): Sig {
    const net = this.nets.of(nodeId);
    let s = this.sigCache.get(net);
    if (s) return s;
    const i = net === this.gnd ? -1 : this.c.index(net);
    if (i === undefined || i < 0) s = { f: this.f, dc: 0, h: [] };
    else if (!this.rec) s = { f: this.f, dc: this.Vop[i], h: [] };
    else {
      const N = 48;
      const fr = fourier(this.rec.v.map((v) => v[i]), N);
      // Lanczos σ-factors: removes the Gibbs overshoot a truncated series puts on square edges
      const h = fr.h.map((x) => ({ ...x, amp: x.amp * (x.n === 0 ? 1 : Math.sin((Math.PI * x.n) / (N + 1)) / ((Math.PI * x.n) / (N + 1))) }));
      s = { f: this.f, dc: fr.dc, h };
    }
    this.sigCache.set(net, s);
    return s;
  }
  volt(net: string, f: number): Cx {
    if (net === this.gnd) return { re: 0, im: 0 };
    const i = this.c.index(net);
    if (i === undefined) return { re: 0, im: 0 };
    const key = Math.round(f * 1000) / 1000;
    let r = this.acCache.get(key);
    if (!r) {
      r = this.c.ac(this.Vop, Math.max(f, 1e-6));
      this.acCache.set(key, r);
    }
    return { re: r.re[i], im: r.im[i] };
  }
  ratio(aNode: string, bNode: string, f: number): Cx | null {
    const a = this.volt(this.nets.of(aNode), f), b = this.volt(this.nets.of(bNode), f);
    const d = a.re * a.re + a.im * a.im;
    if (d < 1e-18) return null;
    return { re: (b.re * a.re + b.im * a.im) / d, im: (b.im * a.re - b.re * a.im) / d };
  }
}

/** does this bench need the nonlinear engine? */
export function needsSpice(comps: ComponentDef[], wires: { a: string; b: string }[]) {
  return comps.some((c) => c.kind === 'D' || c.kind === 'Q' || c.kind === 'M' || c.kind === 'X') || wires.some((w) => /^(rps|am)\./.test(w.a) || /^(rps|am)\./.test(w.b));
}
