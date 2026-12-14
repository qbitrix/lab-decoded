// ─────────────────────────────────────────────────────────────
// A compact SPICE-style engine: modified nodal analysis with
// Newton–Raphson for diodes, LEDs, Zeners, BJTs and MOSFETs.
//   • dcOp()        DC operating point (source stepping fallback)
//   • transient()   backward-Euler (driven) / trapezoidal (oscillators)
//   • ac(f)         small-signal analysis linearised at the operating point
// Sources are Norton equivalents (generator 50 Ω, bench supply 0.05 Ω),
// so the only unknowns are node voltages.
// ─────────────────────────────────────────────────────────────

export const VT = 0.025852;
const GMIN = 1e-12;

export type DiodeModel = { is: number; n: number; bv?: number; ibv?: number; nbv?: number; cj: number };
export type BjtModel = { type: 1 | -1; is: number; bf: number; br: number; va: number; cbe: number; cbc: number };
export type MosModel = { type: 1 | -1; vt: number; k: number; lambda: number; cgs: number; cgd: number };

export const DIODES: Record<string, DiodeModel & { label: string; color?: string }> = {
  '1N4007': { label: '1N4007 silicon diode', is: 7e-9, n: 1.75, cj: 15e-12 },
  BY127: { label: 'BY127 silicon diode', is: 5e-9, n: 1.7, cj: 20e-12 },
  'LED-red': { label: 'Red LED', is: 1e-18, n: 1.9, cj: 30e-12, color: '#ff3b2f' },
  'LED-white': { label: 'White LED', is: 2.2e-23, n: 2.4, cj: 30e-12, color: '#f4f7ff' },
  'LED-blue': { label: 'Blue LED', is: 1.2e-23, n: 2.4, cj: 30e-12, color: '#3b7bff' },
  'Z4.7': { label: '4.7 V Zener', is: 1e-12, n: 1.3, bv: 4.7, ibv: 1e-3, nbv: 1.6, cj: 50e-12 },
  'Z6.2': { label: '6.2 V Zener', is: 1e-12, n: 1.3, bv: 6.2, ibv: 1e-3, nbv: 1.6, cj: 50e-12 },
};
export const BJTS: Record<string, BjtModel & { label: string }> = {
  BC107: { label: 'BC107 NPN', type: 1, is: 2e-14, bf: 125, br: 2, va: 80, cbe: 18e-12, cbc: 4e-12 },
  SL100: { label: 'SL100 NPN', type: 1, is: 4e-14, bf: 100, br: 2, va: 100, cbe: 25e-12, cbc: 6e-12 },
  SK100: { label: 'SK100 PNP', type: -1, is: 4e-14, bf: 100, br: 2, va: 100, cbe: 25e-12, cbc: 6e-12 },
};
export const MOSFETS: Record<string, MosModel & { label: string }> = {
  NMOS: { label: 'n-channel enhancement MOSFET (Vt ≈ 1 V)', type: 1, vt: 1.0, k: 1e-3, lambda: 0.02, cgs: 40e-12, cgd: 8e-12 },
  'NMOS-IC': { label: 'n-MOSFET W/L = 22 µm / 0.6 µm', type: 1, vt: 0.856, k: 9.84e-3, lambda: 0.02, cgs: 0.05e-12, cgd: 0.008e-12 },
};

// ── elements ─────────────────────────────────────────────────
type Lin = { t: 'G'; a: number; b: number; g: number };
type Cap = { t: 'C'; a: number; b: number; c: number; v: number; i: number };
type Ind = { t: 'L'; a: number; b: number; l: number; i: number; v: number };
type Src = { t: 'S'; a: number; b: number; g: number; v: (time: number) => number; ac: number };
type Dio = { t: 'D'; a: number; k: number; m: DiodeModel; vd: number };
type Bjt = { t: 'Q'; c: number; b: number; e: number; m: BjtModel; vbe: number; vbc: number };
type Mos = { t: 'M'; d: number; g: number; s: number; m: MosModel };
type El = Lin | Cap | Ind | Src | Dio | Bjt | Mos;

function pnjlim(vnew: number, vold: number, vt: number, vcrit: number) {
  if (vnew > vcrit && Math.abs(vnew - vold) > 2 * vt) {
    if (vold > 0) {
      const arg = 1 + (vnew - vold) / vt;
      vnew = arg > 0 ? vold + vt * Math.log(arg) : vcrit;
    } else vnew = vt * Math.log(vnew / vt);
  }
  return vnew;
}
/** exp with linear continuation to avoid overflow */
function sexp(x: number): [number, number] {
  if (x > 60) {
    const e = Math.exp(60);
    return [e * (1 + x - 60), e];
  }
  const e = Math.exp(x);
  return [e, e];
}

export class Circuit {
  n = 0; // node count (excluding ground = -1)
  els: El[] = [];
  names: string[] = [];
  private idx = new Map<string, number>();
  node(name: string | null): number {
    if (name === null) return -1;
    let i = this.idx.get(name);
    if (i === undefined) {
      i = this.n++;
      this.idx.set(name, i);
      this.names.push(name);
    }
    return i;
  }
  internal(tag: string) {
    return this.node(`#${tag}#${this.n}`);
  }
  has(name: string) {
    return this.idx.has(name);
  }
  index(name: string) {
    return this.idx.get(name);
  }
  R(a: number, b: number, r: number) {
    if (a !== b) this.els.push({ t: 'G', a, b, g: 1 / Math.max(r, 1e-6) });
  }
  C(a: number, b: number, c: number) {
    if (a !== b && c > 0) this.els.push({ t: 'C', a, b, c, v: 0, i: 0 });
  }
  L(a: number, b: number, l: number) {
    if (a !== b) this.els.push({ t: 'L', a, b, l, i: 0, v: 0 });
  }
  V(a: number, b: number, rs: number, v: (t: number) => number, ac = 0) {
    if (a !== b) this.els.push({ t: 'S', a, b, g: 1 / rs, v, ac });
  }
  D(a: number, k: number, m: DiodeModel) {
    if (a === k) return;
    this.els.push({ t: 'D', a, k, m, vd: 0 });
    this.C(a, k, m.cj);
  }
  Q(c: number, b: number, e: number, m: BjtModel) {
    this.els.push({ t: 'Q', c, b, e, m, vbe: 0, vbc: 0 });
    this.C(b, e, m.cbe);
    this.C(b, c, m.cbc);
  }
  M(d: number, g: number, s: number, m: MosModel) {
    this.els.push({ t: 'M', d, g, s, m });
    this.C(g, s, m.cgs);
    this.C(g, d, m.cgd);
  }
  /** quartz crystal: series Rm–Lm–Cm with parallel Cp (Q reduced so start-up is quick to simulate) */
  X(a: number, b: number, f: number, q = 1000) {
    // realistic motional resistance (≈100 Ω); Q lowered from ~10⁵ to a few thousand so start-up takes ~1 ms of simulated time
    const w = 2 * Math.PI * f, rm = 100, cm = 1 / (w * rm * q), lm = 1 / (w * w * cm);
    const n1 = this.internal('xr'), n2 = this.internal('xl');
    this.R(a, n1, rm);
    this.L(n1, n2, lm);
    this.C(n2, b, cm);
    this.C(a, b, 5e-12);
  }
  get nonlinear() {
    return this.els.some((e) => e.t === 'D' || e.t === 'Q' || e.t === 'M');
  }

  // ── assembly ──
  private G!: Float64Array;
  /** set when a junction voltage was limited this iteration — then Newton is not yet converged */
  private limited = false;
  private rhs!: Float64Array;
  private add(i: number, j: number, g: number) {
    if (i >= 0 && j >= 0) this.G[i * this.n + j] += g;
  }
  private inj(i: number, x: number) {
    if (i >= 0) this.rhs[i] += x;
  }
  private stampG(a: number, b: number, g: number) {
    this.add(a, a, g);
    this.add(b, b, g);
    this.add(a, b, -g);
    this.add(b, a, -g);
  }
  /** device whose terminal currents (into the device) linearise as I0 + J·(V − V0), V0 = terminal voltages it was evaluated at */
  private stampDev(nodes: number[], I: number[], J: number[][], V0: number[]) {
    for (let p = 0; p < nodes.length; p++) {
      const i = nodes[p];
      if (i < 0) continue;
      let lin = I[p];
      for (let q = 0; q < nodes.length; q++) {
        lin -= J[p][q] * V0[q];
        this.add(i, nodes[q], J[p][q]);
      }
      this.rhs[i] -= lin;
    }
  }
  private vAt(V: Float64Array, i: number) {
    return i >= 0 ? V[i] : 0;
  }

  /** evaluate a diode; returns [I, g] and updates limiting state */
  private diode(e: Dio, V: Float64Array, limit: boolean): [number, number, number] {
    const m = e.m, nvt = m.n * VT;
    let vd = this.vAt(V, e.a) - this.vAt(V, e.k);
    if (limit) {
      const vcrit = nvt * Math.log(nvt / (Math.SQRT2 * m.is));
      const raw = vd;
      vd = pnjlim(vd, e.vd, nvt, vcrit);
      if (m.bv) {
        // limit the breakdown side too
        const r = -(vd + m.bv), rold = -(e.vd + m.bv), nb = (m.nbv ?? 1) * VT;
        if (r > 0) vd = -m.bv - pnjlim(r, rold, nb, nb * Math.log(nb / (Math.SQRT2 * (m.ibv ?? 1e-3))));
      }
      if (Math.abs(vd - raw) > 1e-9) this.limited = true;
      e.vd = vd;
    }
    const [ex, dex] = sexp(vd / nvt);
    let I = m.is * (ex - 1), g = (m.is * dex) / nvt;
    if (m.bv) {
      const nb = (m.nbv ?? 1) * VT;
      const [eb, deb] = sexp(-(vd + m.bv) / nb);
      I -= (m.ibv ?? 1e-3) * eb;
      g += ((m.ibv ?? 1e-3) * deb) / nb;
    }
    return [I + GMIN * vd, g + GMIN, vd];
  }

  private bjt(e: Bjt, V: Float64Array, limit: boolean) {
    const m = e.m, t = m.type;
    let vbe = t * (this.vAt(V, e.b) - this.vAt(V, e.e)), vbc = t * (this.vAt(V, e.b) - this.vAt(V, e.c));
    if (limit) {
      const vcrit = VT * Math.log(VT / (Math.SQRT2 * m.is));
      const rbe = vbe, rbc = vbc;
      vbe = pnjlim(vbe, e.vbe, VT, vcrit);
      vbc = pnjlim(vbc, e.vbc, VT, vcrit);
      if (Math.abs(vbe - rbe) > 1e-9 || Math.abs(vbc - rbc) > 1e-9) this.limited = true;
      e.vbe = vbe;
      e.vbc = vbc;
    }
    const [xf, dxf] = sexp(vbe / VT), [xr, dxr] = sexp(vbc / VT);
    const If = m.is * (xf - 1), Ir = m.is * (xr - 1), gif = (m.is * dxf) / VT, gir = (m.is * dxr) / VT;
    const q = Math.max(0.2, 1 - vbc / m.va);
    const Ict = (If - Ir) * q;
    const Ic = Ict - Ir / m.br, Ib = If / m.bf + Ir / m.br;
    const dIc_be = gif * q, dIc_bc = -gir * q - ((If - Ir) / m.va) * (q > 0.2 ? 1 : 0) - gir / m.br;
    const dIb_be = gif / m.bf + GMIN, dIb_bc = gir / m.br + GMIN;
    // terminals c, b, e — currents into the device
    const I = [t * Ic, t * Ib, -t * (Ic + Ib)];
    const dc = [-dIc_bc, dIc_be + dIc_bc, -dIc_be]; // d/dVc, d/dVb, d/dVe
    const db = [-dIb_bc, dIb_be + dIb_bc, -dIb_be];
    const de = [-(dc[0] + db[0]), -(dc[1] + db[1]), -(dc[2] + db[2])];
    const vb = this.vAt(V, e.b);
    return { I, J: [dc, db, de], nodes: [e.c, e.b, e.e], V0: [vb - t * vbc, vb, vb - t * vbe] };
  }

  private mos(e: Mos, V: Float64Array) {
    const m = e.m, t = m.type;
    let vgs = t * (this.vAt(V, e.g) - this.vAt(V, e.s)), vds = t * (this.vAt(V, e.d) - this.vAt(V, e.s));
    const rev = vds < 0;
    if (rev) {
      vgs = vgs - vds;
      vds = -vds;
    }
    const vov = vgs - m.vt;
    let id = 0, gm = 0, gds = 0;
    if (vov > 0) {
      const cl = 1 + m.lambda * vds;
      if (vds < vov) {
        id = m.k * (vov * vds - (vds * vds) / 2) * cl;
        gm = m.k * vds * cl;
        gds = m.k * (vov - vds) * cl + m.k * (vov * vds - (vds * vds) / 2) * m.lambda;
      } else {
        id = (m.k / 2) * vov * vov * cl;
        gm = m.k * vov * cl;
        gds = (m.k / 2) * vov * vov * m.lambda;
      }
    }
    gds += GMIN;
    id += GMIN * vds;
    // current flows into the "drain" of the oriented device
    const [dn, sn] = rev ? [e.s, e.d] : [e.d, e.s];
    // d id / d(Vd', Vg, Vs') for the oriented device
    const I = [t * id, 0, -t * id];
    const Jd = [gds, gm, -(gm + gds)];
    return { I, J: [Jd, [0, 0, 0], Jd.map((x) => -x)], nodes: [dn, e.g, sn], V0: [this.vAt(V, dn), this.vAt(V, e.g), this.vAt(V, sn)] };
  }

  // ── Newton solve for one time point (or DC when dt = 0) ──
  private assemble(V: Float64Array, time: number, dt: number, scale: number, limit: boolean, trap: boolean) {
    const n = this.n;
    this.limited = false;
    this.G.fill(0);
    this.rhs.fill(0);
    for (let i = 0; i < n; i++) this.G[i * n + i] = GMIN * 10;
    for (const e of this.els) {
      switch (e.t) {
        case 'G':
          this.stampG(e.a, e.b, e.g);
          break;
        case 'S':
          this.stampG(e.a, e.b, e.g);
          this.inj(e.a, e.v(time) * e.g * scale);
          this.inj(e.b, -e.v(time) * e.g * scale);
          break;
        case 'C':
          if (dt > 0) {
            const geq = (trap ? 2 : 1) * (e.c / dt);
            const J = geq * e.v + (trap ? e.i : 0);
            this.stampG(e.a, e.b, geq);
            this.inj(e.a, J);
            this.inj(e.b, -J);
          }
          break;
        case 'L':
          if (dt > 0) {
            const geq = dt / ((trap ? 2 : 1) * e.l);
            const J = e.i + (trap ? geq * e.v : 0);
            this.stampG(e.a, e.b, geq);
            this.inj(e.a, -J);
            this.inj(e.b, J);
          } else this.stampG(e.a, e.b, 1e3);
          break;
        case 'D': {
          const [I, g, vd] = this.diode(e, V, limit);
          const vk = this.vAt(V, e.k);
          this.stampDev([e.a, e.k], [I, -I], [[g, -g], [-g, g]], [vk + vd, vk]);
          break;
        }
        case 'Q': {
          const r = this.bjt(e, V, limit);
          this.stampDev(r.nodes, r.I, r.J, r.V0);
          break;
        }
        case 'M': {
          const r = this.mos(e, V);
          this.stampDev(r.nodes, r.I, r.J, r.V0);
          break;
        }
      }
    }
  }
  private solveLinear(): Float64Array | null {
    const n = this.n, A = this.G, b = this.rhs;
    for (let c = 0; c < n; c++) {
      let p = c, best = Math.abs(A[c * n + c]);
      for (let r = c + 1; r < n; r++) {
        const v = Math.abs(A[r * n + c]);
        if (v > best) {
          best = v;
          p = r;
        }
      }
      if (best < 1e-300) return null;
      if (p !== c) {
        for (let k = 0; k < n; k++) {
          const tmp = A[c * n + k];
          A[c * n + k] = A[p * n + k];
          A[p * n + k] = tmp;
        }
        const tb = b[c];
        b[c] = b[p];
        b[p] = tb;
      }
      const d = A[c * n + c];
      for (let r = c + 1; r < n; r++) {
        const f = A[r * n + c] / d;
        if (f === 0) continue;
        for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k];
        b[r] -= f * b[c];
      }
    }
    const x = new Float64Array(n);
    for (let r = n - 1; r >= 0; r--) {
      let s = b[r];
      for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k];
      x[r] = s / A[r * n + r];
    }
    return x;
  }
  private newton(V: Float64Array, time: number, dt: number, scale = 1, maxIt = 60, trap = false): boolean {
    for (let it = 0; it < maxIt; it++) {
      this.assemble(V, time, dt, scale, it > 0, trap);
      const x = this.solveLinear();
      if (!x) return false;
      let ok = true;
      for (let i = 0; i < this.n; i++) {
        let dv = x[i] - V[i];
        if (Math.abs(dv) > 1e-6 + 1e-4 * Math.abs(x[i])) ok = false;
        if (Math.abs(dv) > 5) dv = Math.sign(dv) * 5; // damp large steps
        V[i] += dv;
      }
      if (ok && it > 0 && !this.limited) return true;
    }
    return false;
  }
  private init() {
    this.G = new Float64Array(this.n * this.n);
    this.rhs = new Float64Array(this.n);
  }

  /** DC operating point (capacitors open, inductors short, sources at t = 0) */
  dcOp(time = 0): Float64Array {
    this.init();
    const V = new Float64Array(this.n);
    if (this.newton(V, time, 0, 1, 120)) return V;
    // source stepping
    V.fill(0);
    for (const e of this.els) if (e.t === 'D') e.vd = 0;
    for (let k = 1; k <= 20; k++) this.newton(V, time, 0, k / 20, 80);
    return V;
  }

  /** time-domain run from the DC operating point; records samples of the last `record` seconds */
  transient(opts: { dt: number; tStop: number; record: number; trap?: boolean; kick?: boolean; until?: (t: number, V: Float64Array) => boolean }) {
    const V = this.dcOp(0);
    // initialise reactive elements at the operating point
    for (const e of this.els) {
      if (e.t === 'C') {
        e.v = this.vAt(V, e.a) - this.vAt(V, e.b);
        e.i = 0;
      }
      if (e.t === 'L') {
        e.i = 0;
        e.v = 0;
      }
    }
    if (opts.kick) {
      // a tiny disturbance (like switch-on noise) lets an oscillator start
      for (const e of this.els) {
        if (e.t === 'C' && e.c < 1e-6) e.v += 0.02;
        if (e.t === 'L') e.i += 2e-4;
      }
    }
    // ring buffer holding the last `record` seconds
    const cap = Math.max(2, Math.ceil(opts.record / opts.dt));
    const bufV: Float64Array[] = new Array(cap), bufT = new Float64Array(cap);
    let count = 0, t = 0, fails = 0;
    const steps = Math.ceil(opts.tStop / opts.dt);
    for (let s = 1; s <= steps; s++) {
      t = s * opts.dt;
      const ok = this.newton(V, t, opts.dt, 1, 40, !!opts.trap);
      if (!ok) fails++;
      for (const e of this.els) {
        if (e.t === 'C') {
          const v = this.vAt(V, e.a) - this.vAt(V, e.b);
          const geq = ((opts.trap ? 2 : 1) * e.c) / opts.dt;
          e.i = opts.trap ? geq * (v - e.v) - e.i : geq * (v - e.v);
          e.v = v;
        } else if (e.t === 'L') {
          const v = this.vAt(V, e.a) - this.vAt(V, e.b);
          e.i = opts.trap ? e.i + (opts.dt / (2 * e.l)) * (v + e.v) : e.i + (opts.dt / e.l) * v;
          e.v = v;
        }
      }
      const k = count % cap;
      bufV[k] = V.slice();
      bufT[k] = t;
      count++;
      if (opts.until && opts.until(t, V)) break;
    }
    const nrec = Math.min(cap, count), start = count - nrec;
    const rec = { t: [] as number[], v: [] as Float64Array[] };
    for (let i = 0; i < nrec; i++) {
      const k = (start + i) % cap;
      rec.t.push(bufT[k]);
      rec.v.push(bufV[k]);
    }
    return { ...rec, fails };
  }

  /** small-signal admittance solve at frequency f; returns complex node voltages per 1 V of AC source */
  ac(Vop: Float64Array, f: number): { re: Float64Array; im: Float64Array } {
    const n = this.n, w = 2 * Math.PI * f;
    const Gr = new Float64Array(n * n), Gi = new Float64Array(n * n), br = new Float64Array(n), bi = new Float64Array(n);
    const add = (i: number, j: number, re: number, im: number) => {
      if (i >= 0 && j >= 0) {
        Gr[i * n + j] += re;
        Gi[i * n + j] += im;
      }
    };
    const st = (a: number, b: number, re: number, im: number) => {
      add(a, a, re, im);
      add(b, b, re, im);
      add(a, b, -re, -im);
      add(b, a, -re, -im);
    };
    for (let i = 0; i < n; i++) Gr[i * n + i] += GMIN * 10;
    const devJ = (nodes: number[], J: number[][]) => {
      for (let p = 0; p < nodes.length; p++) for (let q = 0; q < nodes.length; q++) add(nodes[p], nodes[q], J[p][q], 0);
    };
    for (const e of this.els) {
      switch (e.t) {
        case 'G': st(e.a, e.b, e.g, 0); break;
        case 'C': st(e.a, e.b, 0, w * e.c); break;
        case 'L': {
          const z = w * e.l;
          st(e.a, e.b, z === 0 ? 1e3 : 0, z === 0 ? 0 : -1 / z);
          break;
        }
        case 'S':
          st(e.a, e.b, e.g, 0);
          if (e.ac) {
            if (e.a >= 0) br[e.a] += e.ac * e.g;
            if (e.b >= 0) br[e.b] -= e.ac * e.g;
          }
          break;
        case 'D': {
          const [, g] = this.diode(e, Vop, false);
          devJ([e.a, e.k], [[g, -g], [-g, g]]);
          break;
        }
        case 'Q': {
          const r = this.bjt(e, Vop, false);
          devJ(r.nodes, r.J);
          break;
        }
        case 'M': {
          const r = this.mos(e, Vop);
          devJ(r.nodes, r.J);
          break;
        }
      }
    }
    // complex Gaussian elimination
    for (let c = 0; c < n; c++) {
      let p = c, best = -1;
      for (let r = c; r < n; r++) {
        const m = Math.hypot(Gr[r * n + c], Gi[r * n + c]);
        if (m > best) {
          best = m;
          p = r;
        }
      }
      if (p !== c) {
        for (let k = 0; k < n; k++) {
          [Gr[c * n + k], Gr[p * n + k]] = [Gr[p * n + k], Gr[c * n + k]];
          [Gi[c * n + k], Gi[p * n + k]] = [Gi[p * n + k], Gi[c * n + k]];
        }
        [br[c], br[p]] = [br[p], br[c]];
        [bi[c], bi[p]] = [bi[p], bi[c]];
      }
      const dr = Gr[c * n + c], di = Gi[c * n + c], dd = dr * dr + di * di || 1e-300;
      for (let r = c + 1; r < n; r++) {
        const ar = Gr[r * n + c], ai = Gi[r * n + c];
        if (ar === 0 && ai === 0) continue;
        const fr = (ar * dr + ai * di) / dd, fi = (ai * dr - ar * di) / dd;
        for (let k = c; k < n; k++) {
          const xr = Gr[c * n + k], xi = Gi[c * n + k];
          Gr[r * n + k] -= fr * xr - fi * xi;
          Gi[r * n + k] -= fr * xi + fi * xr;
        }
        br[r] -= fr * br[c] - fi * bi[c];
        bi[r] -= fr * bi[c] + fi * br[c];
      }
    }
    const xr = new Float64Array(n), xi = new Float64Array(n);
    for (let r = n - 1; r >= 0; r--) {
      let sr = br[r], si = bi[r];
      for (let k = r + 1; k < n; k++) {
        const ar = Gr[r * n + k], ai = Gi[r * n + k];
        sr -= ar * xr[k] - ai * xi[k];
        si -= ar * xi[k] + ai * xr[k];
      }
      const dr = Gr[r * n + r], di = Gi[r * n + r], dd = dr * dr + di * di || 1e-300;
      xr[r] = (sr * dr + si * di) / dd;
      xi[r] = (si * dr - sr * di) / dd;
    }
    return { re: xr, im: xi };
  }
}

/** Fourier series of one period of samples: v(t) = dc + Σ amp·cos(2π n f t + ph) */
export function fourier(samples: ArrayLike<number>, nh = 48) {
  const N = samples.length;
  let dc = 0;
  for (let i = 0; i < N; i++) dc += samples[i];
  dc /= N;
  const h: { n: number; amp: number; ph: number }[] = [];
  for (let k = 1; k <= Math.min(nh, Math.floor(N / 2) - 1); k++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * k * i) / N;
      re += samples[i] * Math.cos(a);
      im -= samples[i] * Math.sin(a);
    }
    const amp = (2 * Math.hypot(re, im)) / N;
    if (amp > 1e-7) h.push({ n: k, amp, ph: Math.atan2(im, re) });
  }
  return { dc, h };
}
