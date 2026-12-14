import type { ComponentDef, FGState, Passive } from '../types';
import { FG_RANGES } from '../layout';
import { Nets } from './netlist';

// ── tiny complex helpers ─────────────────────────────────────
export type Cx = { re: number; im: number };
const cx = (re: number, im = 0): Cx => ({ re, im });
const add = (a: Cx, b: Cx) => cx(a.re + b.re, a.im + b.im);
const sub = (a: Cx, b: Cx) => cx(a.re - b.re, a.im - b.im);
const mul = (a: Cx, b: Cx) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a: Cx, b: Cx) => {
  const d = b.re * b.re + b.im * b.im || 1e-300;
  return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
};
export const mag = (a: Cx) => Math.hypot(a.re, a.im);
export const arg = (a: Cx) => Math.atan2(a.im, a.re);
export const cdiv = div;

// ── function generator output model ──────────────────────────
export const fgFreq = (fg: FGState) => Math.min(3e6, FG_RANGES[fg.rangeIdx] * fg.vernier);
export const fgAttenK = (fg: FGState) => Math.pow(10, -fg.atten / 20);
export const fgVppSet = (fg: FGState) => 20 * fg.amp;
export const fgVpp = (fg: FGState) => (fg.power ? fgVppSet(fg) * fgAttenK(fg) : 0);
export const fgOffset = (fg: FGState) => (!fg.power || Math.abs(fg.offset) < 0.03 ? 0 : fg.offset * 10 * fgAttenK(fg));

export type Harm = { n: number; amp: number; ph: number };
/** v(t) = dc + Σ amp·cos(2π n f t + ph)  (open-circuit generator output) */
export function fgSpectrum(fg: FGState): { f: number; dc: number; h: Harm[] } {
  const f = fgFreq(fg), A = fgVpp(fg) / 2, off = fgOffset(fg);
  const h: Harm[] = [];
  let dc = off;
  if (fg.waveform === 'sine') h.push({ n: 1, amp: A, ph: -Math.PI / 2 });
  else if (fg.waveform === 'square') {
    const D = fg.duty;
    dc += A * (2 * D - 1);
    for (let n = 1; n <= 41; n++) {
      const a = ((4 * A) / (n * Math.PI)) * Math.sin(n * Math.PI * D);
      if (Math.abs(a) > 1e-9) h.push({ n, amp: a, ph: -n * Math.PI * D });
    }
  } else {
    for (let k = 0; k < 12; k++) {
      const n = 2 * k + 1;
      h.push({ n, amp: ((8 * A) / (Math.PI * Math.PI)) * (k % 2 ? -1 : 1) / (n * n), ph: -Math.PI / 2 });
    }
  }
  return { f, dc, h };
}

// ── modified nodal analysis (linear R/L/C + 50 Ω source + 1 MΩ‖30 pF probes) ──
export function solveAC(nets: Nets, comps: Passive[], f: number): Map<string, Cx> {
  const gnd = nets.of('fg.gnd');
  const src = nets.of('fg.out');
  const probes = [nets.of('scope.ch1'), nets.of('scope.ch2')];
  const dv = nets.of('dmm.v'), dc = nets.of('dmm.com');
  const all = new Set<string>([src, ...probes, dv, dc]);
  for (const c of comps) {
    all.add(nets.of(c.a));
    all.add(nets.of(c.b));
  }
  all.delete(gnd);
  const idx = new Map<string, number>();
  [...all].forEach((n, i) => idx.set(n, i));
  const N = idx.size;
  const out = new Map<string, Cx>([[gnd, cx(0)]]);
  if (src === gnd) {
    for (const k of idx.keys()) out.set(k, cx(0));
    return out;
  }
  const Y: Cx[][] = Array.from({ length: N }, () => Array.from({ length: N }, () => cx(0)));
  const I: Cx[] = Array.from({ length: N }, () => cx(0));
  const w = 2 * Math.PI * f;
  const stamp = (a: string, b: string, y: Cx) => {
    const i = idx.get(a), j = idx.get(b);
    if (i !== undefined) Y[i][i] = add(Y[i][i], y);
    if (j !== undefined) Y[j][j] = add(Y[j][j], y);
    if (i !== undefined && j !== undefined) {
      Y[i][j] = sub(Y[i][j], y);
      Y[j][i] = sub(Y[j][i], y);
    }
  };
  for (const c of comps) {
    const a = nets.of(c.a), b = nets.of(c.b);
    if (a === b) continue;
    const y = c.kind === 'R' ? cx(1 / Math.max(c.value, 1e-3)) : c.kind === 'C' ? cx(0, w * c.value) : div(cx(1), cx(0.5, w * c.value));
    stamp(a, b, y);
  }
  // source: 1 V (unit) behind 50 Ω → Norton
  stamp(src, gnd, cx(1 / 50));
  I[idx.get(src)!] = add(I[idx.get(src)!], cx(1 / 50));
  for (const p of probes) if (p !== gnd) stamp(p, gnd, cx(1e-6, w * 30e-12));
  if (dv !== dc) stamp(dv, dc, cx(1e-7)); // multimeter 10 MΩ input
  for (let i = 0; i < N; i++) Y[i][i] = add(Y[i][i], cx(1e-12)); // gmin
  // Gaussian elimination with partial pivoting
  for (let col = 0; col < N; col++) {
    let piv = col;
    for (let r = col + 1; r < N; r++) if (mag(Y[r][col]) > mag(Y[piv][col])) piv = r;
    [Y[col], Y[piv]] = [Y[piv], Y[col]];
    [I[col], I[piv]] = [I[piv], I[col]];
    const d = Y[col][col];
    for (let r = col + 1; r < N; r++) {
      const k = div(Y[r][col], d);
      if (k.re === 0 && k.im === 0) continue;
      for (let c2 = col; c2 < N; c2++) Y[r][c2] = sub(Y[r][c2], mul(k, Y[col][c2]));
      I[r] = sub(I[r], mul(k, I[col]));
    }
  }
  const V: Cx[] = Array(N);
  for (let r = N - 1; r >= 0; r--) {
    let s = I[r];
    for (let c2 = r + 1; c2 < N; c2++) s = sub(s, mul(Y[r][c2], V[c2]));
    V[r] = div(s, Y[r][r]);
  }
  for (const [k, i] of idx) out.set(k, V[i]);
  return out;
}

export type Sig = { f: number; dc: number; h: Harm[] };
export const sigAt = (s: Sig, t: number) => {
  let v = s.dc;
  const w = 2 * Math.PI * s.f;
  for (const x of s.h) v += x.amp * Math.cos(w * x.n * t + x.ph);
  return v;
};
export function sigStats(s: Sig) {
  let mn = Infinity, mx = -Infinity;
  const T = 1 / s.f;
  for (let i = 0; i < 400; i++) {
    const v = sigAt(s, (i / 400) * T);
    mn = Math.min(mn, v);
    mx = Math.max(mx, v);
  }
  return { pp: mx - mn, min: mn, max: mx, mean: s.dc };
}

/** Caches solves for one circuit + generator state. */
export class AnalogModel {
  mode = 'linear' as const;
  spec;
  passives: Passive[];
  cache = new Map<number, Map<string, Cx>>();
  constructor(public nets: Nets, comps: ComponentDef[], public fg: FGState) {
    this.spec = fgSpectrum(fg);
    this.passives = comps.filter((c): c is Passive => c.kind === 'R' || c.kind === 'C' || c.kind === 'L');
  }
  volt(net: string, f: number): Cx {
    const key = Math.round(f * 1000) / 1000;
    let m = this.cache.get(key);
    if (!m) {
      m = solveAC(this.nets, this.passives, Math.max(f, 1e-6));
      this.cache.set(key, m);
    }
    return m.get(net) ?? cx(0);
  }
  /** waveform seen at a node id (e.g. 'scope.ch1') */
  signal(nodeId: string): Sig {
    const net = this.nets.of(nodeId);
    const { f, dc, h } = this.spec;
    const H0 = this.volt(net, 0);
    return {
      f,
      dc: dc * H0.re,
      h: h.map((x) => {
        const H = this.volt(net, x.n * f);
        return { n: x.n, amp: x.amp * mag(H), ph: x.ph + arg(H) };
      }),
    };
  }
  /** complex ratio V(b)/V(a) at frequency f (sine drive) */
  ratio(aNode: string, bNode: string, f: number) {
    const a = this.volt(this.nets.of(aNode), f), b = this.volt(this.nets.of(bNode), f);
    return mag(a) < 1e-9 ? null : div(b, a);
  }
}

/** resistance between two nets from R and L only (C open, sources ignored), Infinity if open */
export function measureR(nets: Nets, comps: ComponentDef[], aNode: string, bNode: string): number {
  const a = nets.of(aNode), b = nets.of(bNode);
  if (a === b) return 0;
  const ps = comps.filter((c): c is Passive => c.kind === 'R' || c.kind === 'L');
  const all = new Set<string>([a]);
  for (const c of ps) {
    all.add(nets.of(c.a));
    all.add(nets.of(c.b));
  }
  all.delete(b);
  const idx = new Map<string, number>();
  [...all].forEach((n, i) => idx.set(n, i));
  const N = idx.size;
  const G = Array.from({ length: N }, () => new Array(N).fill(0));
  const I = new Array(N).fill(0);
  for (const c of ps) {
    const x = idx.get(nets.of(c.a)), y = idx.get(nets.of(c.b));
    if (nets.of(c.a) === nets.of(c.b)) continue;
    const g = 1 / (c.kind === 'R' ? Math.max(c.value, 1e-3) : 0.1);
    if (x !== undefined) G[x][x] += g;
    if (y !== undefined) G[y][y] += g;
    if (x !== undefined && y !== undefined) {
      G[x][y] -= g;
      G[y][x] -= g;
    }
  }
  for (let i = 0; i < N; i++) G[i][i] += 1e-10;
  I[idx.get(a)!] = 1;
  for (let col = 0; col < N; col++) {
    let piv = col;
    for (let r = col + 1; r < N; r++) if (Math.abs(G[r][col]) > Math.abs(G[piv][col])) piv = r;
    [G[col], G[piv]] = [G[piv], G[col]];
    [I[col], I[piv]] = [I[piv], I[col]];
    for (let r = col + 1; r < N; r++) {
      const k = G[r][col] / G[col][col];
      if (!k) continue;
      for (let c2 = col; c2 < N; c2++) G[r][c2] -= k * G[col][c2];
      I[r] -= k * I[col];
    }
  }
  const V = new Array(N).fill(0);
  for (let r = N - 1; r >= 0; r--) {
    let t = I[r];
    for (let c2 = r + 1; c2 < N; c2++) t -= G[r][c2] * V[c2];
    V[r] = t / G[r][r];
  }
  const R = V[idx.get(a)!];
  return R > 5e7 ? Infinity : R;
}
