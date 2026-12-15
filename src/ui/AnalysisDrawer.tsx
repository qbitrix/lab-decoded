import { useMemo, useState } from 'react';
import { useLab, sim } from '../lab/store';
import { buildNets } from '../lab/sim/netlist';
import { AnalogModel, fgFreq, fgVpp, mag, arg, sigAt } from '../lab/sim/analog';
import { DONT_CARE, expectedOf, inputVectors, prevKey, nextKey, rowMatches, simulateVec, swIndex, varsOf, vecKey } from '../lab/sim/digital';
import { CAP_CHOICES, DESIGN_CALCS, E24, eng, rcCutoff, seriesValues, theoryH, ttlVTC } from '../lab/sim/calcs';
import { findFc } from '../lab/record';
import { LineChart } from './Charts';
import type { ComponentDef, ExperimentDef, IVSpec, Passive, RPSState } from '../lab/types';
import { SpiceModel, needsSpice, type Model } from '../lab/sim/bench';
import { measure, MEASURE_LABEL } from '../lab/measure';
import { sigStats } from '../lab/sim/analog';

const RES = seriesValues(E24, 10, 1e6);
const fmtHz = (f: number) => (f >= 1e6 ? `${f / 1e6}M` : f >= 1e3 ? `${f / 1e3}k` : `${f}`);
const C_BLUE = '#2f6fb0', C_GREY = '#8a8f96', C_AMBER = '#c98a00', C_GREEN = '#2f8f4e', C_RED = '#c0392b';

function mkModel(nets: ReturnType<typeof buildNets>, comps: ComponentDef[], fg: any, rps: RPSState, wires: { a: string; b: string }[]): Model {
  return needsSpice(comps, wires) ? new SpiceModel(nets, comps, fg, rps, { forceDC: true }) : new AnalogModel(nets, comps, fg);
}
/** −3 dB band around the peak of a gain curve */
function bandEdges(meas: { f: number; g: number }[]) {
  const ok = meas.filter((x) => isFinite(x.g));
  if (!ok.length) return { peak: NaN, fPeak: NaN, fL: NaN, fH: NaN };
  let k = 0;
  ok.forEach((x, i) => x.g > ok[k].g && (k = i));
  const peak = ok[k].g, lvl = peak - 3;
  const cross = (i: number, j: number) => {
    const A = ok[i], B = ok[j];
    const t = (lvl - A.g) / (B.g - A.g);
    return 10 ** (Math.log10(A.f) + t * (Math.log10(B.f) - Math.log10(A.f)));
  };
  let fL = NaN, fH = NaN;
  for (let i = k; i > 0; i--) if (ok[i - 1].g < lvl) { fL = cross(i - 1, i); break; }
  for (let i = k; i < ok.length - 1; i++) if (ok[i + 1].g < lvl) { fH = cross(i, i + 1); break; }
  return { peak, fPeak: ok[k].f, fL, fH };
}

function useResponse() {
  const exp = useLab((s) => s.exp), wires = useLab((s) => s.wires), comps = useLab((s) => s.comps), fg = useLab((s) => s.fg), rps = useLab((s) => s.rps);
  return useMemo(() => {
    const a = exp.analysis;
    if (!a) return null;
    const vin = a.vin ?? 'scope.ch1', vout = a.vout ?? 'scope.ch2';
    let nets = buildNets(wires, comps);
    let m = mkModel(nets, comps, fg, rps, wires);
    let preview = false;
    if (!m.ratio(vin, vout, 1000)) {
      preview = true;
      const extra = [{ id: 'v1', a: 'fg.out', b: vin, color: '' }, ...(a.gnd ? [{ id: 'v2', a: 'fg.gnd', b: a.gnd, color: '' }] : [])];
      nets = buildNets([...wires, ...extra], comps);
      m = mkModel(nets, comps, { ...fg, power: true }, rps, [...wires, ...extra]);
    }
    const f0min = a.fMin ?? 10, f0max = a.fMax ?? 1e6, N = 90;
    const fs = Array.from({ length: N }, (_, i) => f0min * (f0max / f0min) ** (i / (N - 1)));
    const meas = fs.map((f) => {
      const h = m.ratio(vin, vout, f);
      return { f, g: h ? 20 * Math.log10(Math.max(mag(h), 1e-9)) : NaN, ph: h ? (arg(h) * 180) / Math.PI : NaN };
    });
    const R = comps.find((c) => c.id === 'R1') as Passive | undefined, C = comps.find((c) => c.id === 'C1') as Passive | undefined;
    const rc = !!a.theory && R?.kind === 'R' && C?.kind === 'C';
    const th = rc ? fs.map((f) => ({ f, h: theoryH(a.theory!, R!.value, C!.value, f) })) : [];
    const f0 = fgFreq(fg);
    const h0 = m.ratio(vin, vout, f0);
    return { meas, th, preview, rc, R, C, f0, h0, vin, vout, band: bandEdges(meas), fcT: rc ? rcCutoff(R!.value, C!.value) : NaN, fcM: findFc(meas.map((x) => ({ f: x.f, g: x.g }))) };
  }, [exp, wires, comps, fg, rps]);
}

/** recorded readings as chart points: key names come from the registry, data is stored by column label */
function obsPts(exp: ExperimentDef, obs: { kind: string; data: Record<string, number | string> }[], xKey: string, yKey: string): [number, number][] {
  const lab = (k: string) => exp.record?.find((c) => c.key === k)?.label ?? k;
  const xl = lab(xKey), yl = lab(yKey);
  return obs.filter((o) => o.kind === 'analog' && xl in o.data && yl in o.data).map((o) => [Number(o.data[xl]), Number(o.data[yl])] as [number, number]).filter(([x, y]) => isFinite(x) && isFinite(y));
}

function ResponseTab() {
  const r = useResponse();
  const obs = useLab((s) => s.observations);
  if (!r) return <p className="muted">This experiment has no analog analysis nodes.</p>;
  if (r.preview && r.vin.startsWith('scope')) return <p className="muted">Wire the generator into your circuit, put CH1 on the input and CH2 on the output, and the gain/phase plots will appear here.</p>;
  const vl = [
    { x: r.f0, label: `FG ${eng(r.f0, 'Hz')}`, color: C_AMBER },
    ...(isFinite(r.fcT) ? [{ x: r.fcT, label: `fc theory ${eng(r.fcT, 'Hz')}`, color: C_GREY }] : []),
  ];
  const exp = useLab.getState().exp;
  const dots = obsPts(exp, obs, 'f', 'gainDb');
  const pdots = obsPts(exp, obs, 'f', 'phase');
  const yDom: [number, number] = r.rc || !isFinite(r.band.peak) ? [-65, 5] : [Math.floor(r.band.peak / 10) * 10 - 40, Math.ceil(r.band.peak / 10) * 10 + 5];
  return (
    <div>
      <div className="stats">
        {r.rc ? (
          <>
            <div><b>{isFinite(r.fcT) ? eng(r.fcT, 'Hz') : '—'}</b><span>fc = 1/(2πRC)</span></div>
            <div><b>{isFinite(r.fcM) ? eng(r.fcM, 'Hz') : '—'}</b><span>simulated −3 dB point</span></div>
          </>
        ) : (
          <>
            <div><b>{isFinite(r.band.peak) ? `${r.band.peak.toFixed(1)} dB` : '—'}</b><span>mid-band gain</span></div>
            <div><b>{isFinite(r.band.fL) ? eng(r.band.fL, 'Hz') : '—'}</b><span>lower cut-off fL</span></div>
            <div><b>{isFinite(r.band.fH) ? eng(r.band.fH, 'Hz') : '—'}</b><span>upper cut-off fH</span></div>
            <div><b>{isFinite(r.band.fL) && isFinite(r.band.fH) ? eng(r.band.fH - r.band.fL, 'Hz') : '—'}</b><span>bandwidth fH − fL</span></div>
          </>
        )}
        <div><b>{r.h0 ? `${(20 * Math.log10(mag(r.h0))).toFixed(2)} dB` : '—'}</b><span>gain at {eng(r.f0, 'Hz')}</span></div>
        <div><b>{r.h0 ? `${((arg(r.h0) * 180) / Math.PI).toFixed(1)}°` : '—'}</b><span>phase at {eng(r.f0, 'Hz')}</span></div>
      </div>
      {r.preview && <p className="note">Preview: the generator is not wired to the input yet, so this is the response the circuit will have once it is.</p>}
      <div className="grid2">
        <LineChart
          xLog
          xLabel="Frequency (Hz)"
          yLabel="Gain (dB)"
          xFmt={fmtHz}
          yDomain={yDom}
          vlines={vl}
          hlines={[{ y: r.rc || !isFinite(r.band.peak) ? -3 : r.band.peak - 3, label: '−3 dB', color: C_RED }]}
          series={[
            { name: 'Simulated (your circuit)', color: C_BLUE, pts: r.meas.map((x) => [x.f, x.g]) },
            ...(r.th.length ? [{ name: 'Theory 1/√(1+(ωRC)²)', color: C_GREY, dash: true, pts: r.th.map((x) => [x.f, 20 * Math.log10(x.h!.mag)] as [number, number]) }] : []),
            ...(dots.length ? [{ name: 'Your readings', color: C_AMBER, dots: true, pts: dots }] : []),
          ]}
        />
        <LineChart
          xLog
          xLabel="Frequency (Hz)"
          yLabel="Phase (°)"
          xFmt={fmtHz}
          yDomain={[-100, 10]}
          vlines={vl}
          hlines={[{ y: -45, label: '−45°', color: C_RED }]}
          series={[
            { name: 'Simulated (your circuit)', color: C_BLUE, pts: r.meas.map((x) => [x.f, x.ph]) },
            ...(r.th.length ? [{ name: 'Theory −tan⁻¹(ωRC)', color: C_GREY, dash: true, pts: r.th.map((x) => [x.f, (x.h!.ph * 180) / Math.PI] as [number, number]) }] : []),
            ...(pdots.length ? [{ name: 'Your readings', color: C_AMBER, dots: true, pts: pdots }] : []),
          ]}
        />
      </div>
    </div>
  );
}

function useLive() {
  // subscribe to everything that changes the bench, then read the shared (memoised) simulation
  useLab((s) => s.wires);
  useLab((s) => s.comps);
  useLab((s) => s.fg);
  useLab((s) => s.rps);
  const st = useLab.getState();
  return { st, model: sim(st).model };
}

function TransferTab() {
  const r = useResponse();
  const { st, model } = useLive();
  const a = st.exp.analysis;
  if (!a) return null;
  const vin = a.vin ?? 'scope.ch1', vout = a.vout ?? 'scope.ch2';
  const sIn = model.signal(vin), sOut = model.signal(vout);
  const T = 1 / (sIn.f || 1);
  const pts: [number, number][] = Array.from({ length: 401 }, (_, i) => {
    const t = (i / 400) * T;
    return [sigAt(sIn, t), sigAt(sOut, t)];
  });
  const A = Math.max(0.1, ...pts.map((p) => Math.abs(p[0])), ...pts.map((p) => Math.abs(p[1])));
  const nonlinear = model.mode !== 'linear';
  const k = r?.h0 ? mag(r.h0) : 0;
  return (
    <div className="grid2">
      <LineChart
        square
        xLabel="Vin (V)"
        yLabel="Vout (V)"
        xDomain={[-A * 1.1, A * 1.1]}
        yDomain={[-A * 1.1, A * 1.1]}
        series={[
          { name: `Vout vs Vin over one cycle`, color: C_BLUE, pts },
          { name: 'Vout = Vin', color: C_GREY, dash: true, pts: [[-A, -A], [A, A]] },
          ...(!nonlinear ? [{ name: `|H| = ${k.toFixed(3)} line`, color: C_GREEN, dash: true, pts: [[-A, -A * k], [A, A * k]] as [number, number][] }] : []),
        ]}
      />
      <div className="explain">
        <h4>Reading the transfer plot</h4>
        <p>Each point is (Vin, Vout) at the same instant over one cycle — what the CRO shows in <b>XY</b> mode with Vin on the X channel and Vout on the Y channel.</p>
        {nonlinear ? (
          <ul>
            <li>Where the line has slope 1 the diode is off and the output simply follows the input.</li>
            <li>A flat part means the output is held (clipped) at a level: diode drop + reference voltage.</li>
            <li>The corner tells you exactly where the diode starts to conduct.</li>
          </ul>
        ) : (
          <ul>
            <li>A straight line means Vout is in phase with Vin. Its slope is the gain.</li>
            <li>An ellipse means a phase shift. For a sine, sin φ = (height where Vin = 0) ÷ (peak height).</li>
            <li>At fc the ellipse leans at 0.707 and φ = −45°.</li>
          </ul>
        )}
        <p className="muted">Now: {st.fg.waveform}, {fgVpp(st.fg).toFixed(2)} Vpp. Vout swings {sigStats(sOut).min.toFixed(2)} V to {sigStats(sOut).max.toFixed(2)} V.</p>
      </div>
    </div>
  );
}

const WAVE_COLORS = ['#e0b000', '#2f8fd0', '#c0392b', '#2f8f4e', '#8e44ad'];
function WavesTab() {
  const { st, model } = useLive();
  const a = st.exp.analysis;
  const list = a?.waves?.length ? a.waves : [{ node: a?.vin ?? 'scope.ch1', label: 'CH1' }, { node: a?.vout ?? 'scope.ch2', label: 'CH2' }];
  const sigs = list.map((w) => ({ ...w, sig: model.signal(w.node) }));
  const f = sigs.find((x) => x.sig.h.length)?.sig.f ?? 0;
  const T = f > 0 ? 1 / f : 1e-3;
  const tUnit = T < 2e-6 ? 1e6 : T < 2e-3 ? 1e3 : 1;
  const tl = tUnit === 1e6 ? 'µs' : tUnit === 1e3 ? 'ms' : 's';
  return (
    <div className="grid2">
      <LineChart
        xLabel={`Time (${tl})`}
        yLabel="Voltage (V)"
        series={sigs.map((w, i) => ({
          name: w.label,
          color: WAVE_COLORS[i % WAVE_COLORS.length],
          pts: Array.from({ length: 401 }, (_, k) => {
            const t = (k / 400) * 2 * T;
            return [t * tUnit, sigAt(w.sig, t)] as [number, number];
          }),
        }))}
      />
      <div className="explain">
        <h4>Waveforms (2 cycles)</h4>
        <table>
          <thead><tr><th>Signal</th><th>Max</th><th>Min</th><th>Vpp</th></tr></thead>
          <tbody>
            {sigs.map((w) => {
              const x = sigStats(w.sig);
              return <tr key={w.label}><td>{w.label}</td><td>{x.max.toFixed(2)} V</td><td>{x.min.toFixed(2)} V</td><td>{x.pp.toFixed(2)}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="muted">{model.mode === 'osc' ? `Free-running oscillation at ${eng(f, 'Hz')} — no generator involved.` : model.mode === 'driven' ? `Driven by the generator at ${eng(f, 'Hz')}.` : model.mode === 'dc' ? 'No AC signal yet: the circuit is sitting at its DC operating point.' : `Generator at ${eng(f, 'Hz')}.`}</p>
        {a?.expect?.length ? <ul>{a.expect.map((e) => <li key={e.label}>{e.label}: <b>{e.value}</b></li>)}</ul> : null}
      </div>
    </div>
  );
}

/** DC sweep of one supply (or part value) — builds a fresh DC solution per point */
function sweepIV(spec: IVSpec, st: ReturnType<typeof useLab.getState>) {
  const pts = spec.sweep.points ?? 41;
  const famVals = spec.family ? spec.family.values : [NaN];
  const apply = (key: string, v: number, rps: RPSState, comps: ComponentDef[]) => {
    if (key === 'rpsA') return { rps: { ...rps, a: v }, comps };
    if (key === 'rpsB') return { rps: { ...rps, b: v }, comps };
    const id = key.slice(4);
    return { rps, comps: comps.map((c) => (c.id === id && 'value' in c ? ({ ...c, value: v } as ComponentDef) : c)) };
  };
  const nets = buildNets(st.wires, st.comps);
  return famVals.map((fv) => {
    const out: [number, number][] = [];
    for (let i = 0; i < pts; i++) {
      const v = spec.sweep.from + ((spec.sweep.to - spec.sweep.from) * i) / (pts - 1);
      let x = { rps: { ...st.rps, on: true }, comps: st.comps };
      if (spec.family) x = apply(spec.family.key, fv, x.rps, x.comps);
      x = apply(spec.sweep.key, v, x.rps, x.comps);
      const model = new SpiceModel(nets, x.comps, { ...st.fg, power: false }, x.rps, { forceDC: true });
      const ctx = { s: { ...st, rps: x.rps, comps: x.comps } as any, model };
      const X = Number(measure(spec.x.key, ctx)), Y = Number(measure(spec.y.key, ctx)) * (spec.y.scale ?? 1);
      if (isFinite(X) && isFinite(Y)) out.push([X, Y]);
    }
    return { name: spec.family ? `${spec.family.label} = ${fv}` : spec.y.label, pts: out };
  });
}

function IVTab() {
  const { st } = useLive();
  const obs = useLab((s) => s.observations);
  const specs = st.exp.analysis?.iv ?? [];
  const curves = useMemo(() => specs.map((sp) => sweepIV(sp, st)), [st.wires, st.comps, st.rps, st.exp]);
  if (!specs.length) return <p className="muted">No characteristic curves for this experiment.</p>;
  const wired = st.wires.some((w) => w.a.startsWith('rps.') || w.b.startsWith('rps.'));
  return (
    <div>
      {!wired && <p className="note">Connect the power supply to your circuit — the curves are swept on the circuit you build.</p>}
      <div className="grid2">
        {specs.map((sp, i) => (
          <div key={sp.title}>
            <h4 className="chart-title">{sp.title}</h4>
            <LineChart
              xLabel={sp.x.label}
              yLabel={sp.y.label}
              series={[
                ...curves[i].map((c, k) => ({ name: c.name, color: WAVE_COLORS[(k + 1) % WAVE_COLORS.length], pts: c.pts })),
                ...(() => {
                  const d = obsPts(st.exp, obs, sp.x.key, sp.y.key).map(([x, y]) => [x, y * (sp.y.scale ?? 1)] as [number, number]);
                  return d.length ? [{ name: 'Your readings', color: C_AMBER, dots: true, pts: d }] : [];
                })(),
              ]}
            />
          </div>
        ))}
      </div>
      <p className="muted small">Each curve is the simulator sweeping the supply on your exact circuit. Record readings at a few points with <b>Record reading</b> — they appear as dots so you can compare.</p>
    </div>
  );
}

function CompareTab() {
  const exp = useLab((s) => s.exp), comps = useLab((s) => s.comps), setCompValue = useLab((s) => s.setCompValue);
  const [params, setParams] = useState<Record<string, number>>(exp.design?.params ?? {});
  const vals = Object.fromEntries(comps.filter((c): c is Passive => c.kind === 'R' || c.kind === 'C' || c.kind === 'L').map((c) => [c.id, c.value]));
  if (!exp.design) return <p className="muted">No design calculator for this experiment.</p>;
  const out = DESIGN_CALCS[exp.design.calc]({ ...exp.design.params, ...params }, vals);
  const adjustable = comps.filter((c): c is Passive => (c.kind === 'R' || c.kind === 'C') && !!(c as Passive).adjustable);
  return (
    <div>
      <div className="row wrap gap">
        {Object.entries({ ...exp.design.params, ...params }).map(([k, v]) => (
          <label key={k} className="field">
            Target {k}
            <input type="number" value={v} step="any" onChange={(e) => setParams({ ...params, [k]: Number(e.target.value) || v })} />
          </label>
        ))}
        {adjustable.map((c) => (
          <label key={c.id} className="field">
            {c.id} on the bench
            <select value={c.value} onChange={(e) => setCompValue(c.id, Number(e.target.value))}>
              {(c.kind === 'R' ? RES : CAP_CHOICES).map((v) => (
                <option key={v} value={v}>{eng(v, c.kind === 'R' ? 'Ω' : 'F')}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {out.map((o) => (
        <div key={o.title} className="cmp">
          <h4>{o.title}</h4>
          <p className="muted">{o.target} → ideal <b>{o.ideal}</b></p>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Part</th><th>Series</th><th>Standard value</th><th>vs ideal</th><th>Resulting {o.rows[0]?.resultLabel}</th><th>vs target</th>{o.rows.some((r) => r.apply) && <th />}</tr>
              </thead>
              <tbody>
                {o.rows.map((r, i) => {
                  const best = Math.abs(r.resultErrPct) === Math.min(...o.rows.map((x) => Math.abs(x.resultErrPct)));
                  return (
                    <tr key={i} className={best ? 'best' : ''}>
                      <td>{r.label}</td>
                      <td>{r.series}</td>
                      <td>{eng(r.value, r.unit)}</td>
                      <td className={Math.abs(r.errPct) < 5 ? 'ok' : 'bad'}>{r.errPct >= 0 ? '+' : ''}{r.errPct.toFixed(2)} %</td>
                      <td>{r.result}</td>
                      <td className={Math.abs(r.resultErrPct) < 5 ? 'ok' : 'bad'}>{r.resultErrPct >= 0 ? '+' : ''}{r.resultErrPct.toFixed(2)} %{best ? ' · closest' : ''}</td>
                      {r.apply && (
                        <td>
                          <button className="btn sm" onClick={() => setCompValue(r.apply!.comp, r.apply!.value)} disabled={vals[r.apply.comp] === r.apply.value}>
                            {vals[r.apply.comp] === r.apply.value ? 'On bench' : 'Use'}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted small">{o.note}</p>
        </div>
      ))}
    </div>
  );
}

function ObsTab() {
  const obs = useLab((s) => s.observations), exp = useLab((s) => s.exp), set = useLab((s) => s.set), clear = useLab((s) => s.clearObservations);
  if (!obs.length) return <p className="muted">No readings yet. Use <b>Record reading</b> in the step panel — each press stores the current bench readings.</p>;
  const keys = Object.keys(obs[0].data);
  const fmt = (k: string, v: number | string) => (typeof v === 'number' ? (k === 'f' ? eng(v, 'Hz') : Number.isInteger(v) ? String(v) : v.toFixed(k === 'phase' ? 1 : 3)) : v);
  const label: Record<string, string> = { f: 'f', vin: 'Vin (Vpp)', vout: 'Vout (Vpp)', gainDb: 'Gain (dB)', phase: 'Phase (°)' };
  void MEASURE_LABEL;
  return (
    <div>
      <div className="scroll">
        <table>
          <thead><tr><th>#</th>{keys.map((k) => <th key={k}>{label[k] ?? k}</th>)}<th /></tr></thead>
          <tbody>
            {obs.map((o, i) => (
              <tr key={o.id}>
                <td>{i + 1}</td>
                {keys.map((k) => <td key={k}>{fmt(k, o.data[k])}</td>)}
                <td><button className="btn sm ghost" onClick={() => set({ observations: obs.filter((x) => x.id !== o.id) })}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="row gap"><button className="btn sm ghost" onClick={clear}>Clear all</button><span className="muted small">{exp.record ? 'Every press adds one row with the columns your lab record needs.' : exp.category === 'Analog' ? 'Readings at the same frequency replace each other.' : 'One row per input combination.'}</span></p>
    </div>
  );
}

function useTruth() {
  const exp = useLab((s) => s.exp), wires = useLab((s) => s.wires), comps = useLab((s) => s.comps), switches = useLab((s) => s.switches);
  return useMemo(() => {
    const d = exp.digital;
    if (!d || d.sequential) return null;
    const nets = buildNets(wires, comps);
    const rows = inputVectors(d).map((vec, k) => ({ k, vec, exp: expectedOf(d, varsOf(d, vec)), got: simulateVec(nets, comps, d, vec) }));
    const curVec = d.inputs.map((x) => +switches[swIndex(x.node)]);
    return { d, rows, cur: rows.findIndex((r) => vecKey(r.vec) === vecKey(curVec)) };
  }, [exp, wires, comps, switches]);
}

/** flip-flops, counters, registers: the rows recorded at each clock pulse, checked against the next-state equations */
function SequenceTab() {
  const d = useLab((s) => s.exp.digital)!;
  const obs = useLab((s) => s.observations);
  const head = [...d.inputs.map((x) => x.label), ...d.outputs.map((o) => prevKey(o.label)), ...d.outputs.map((o) => nextKey(o.label))];
  return (
    <div className="grid2">
      <div className="scroll">
        <table>
          <thead><tr><th>#</th>{head.map((h) => <th key={h}>{h}</th>)}<th>Check</th></tr></thead>
          <tbody>
            {obs.map((o, i) => {
              const ok = rowMatches(d, o.data);
              return (
                <tr key={o.id}>
                  <td>{i + 1}</td>
                  {head.map((h) => <td key={h}>{o.data[h] ?? '—'}</td>)}
                  <td className={ok === null ? '' : ok ? 'ok' : 'bad'}>{ok === null ? '—' : ok ? '✓' : '✗'}</td>
                </tr>
              );
            })}
            {!obs.length && <tr><td colSpan={head.length + 2} className="muted">Press the trainer’s PULSER: every pulse adds a row with the state before (n) and after (n+1).</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="explain">
        <h4>Next-state equations</h4>
        <ul>{d.outputs.filter((o) => o.next).map((o) => <li key={o.label}><b>{o.label}(n+1)</b> = {o.show ?? <code>{o.next}</code>}</li>)}</ul>
        <p className="muted small">“n” is the value just before the clock pulse. A ✗ means the circuit did something the equations don’t allow — check the wiring of that input, or the PR/CLR levels.</p>
      </div>
    </div>
  );
}

function TruthTab() {
  const seq = useLab((s) => !!s.exp.digital?.sequential);
  const t = useTruth();
  const obs = useLab((s) => s.observations);
  const digital = useLab((s) => sim(s).digital);
  if (seq) return <SequenceTab />;
  if (!t) return null;
  return (
    <div className="grid2">
      <div className="scroll">
        <table>
          <thead>
            <tr>{t.d.inputs.map((i) => <th key={i.label}>{i.label}</th>)}{t.d.outputs.map((o) => <th key={o.label}>{o.label} expected</th>)}{t.d.outputs.map((o) => <th key={o.label + 'g'}>{o.label} on LEDs</th>)}<th>Recorded</th></tr>
          </thead>
          <tbody>
            {t.rows.map((r) => {
              const rec = obs.find((o) => o.id === vecKey(r.vec));
              const ok = r.exp.every((v, i) => v === DONT_CARE || v === r.got[i]);
              return (
                <tr key={r.k} className={r.k === t.cur ? 'cur' : ''}>
                  {r.vec.map((v, i) => <td key={i}>{v}</td>)}
                  {r.exp.map((v, i) => <td key={i}>{v === DONT_CARE ? 'X' : v}</td>)}
                  {r.got.map((v, i) => <td key={i} className={ok ? 'ok' : 'bad'}>{v}</td>)}
                  <td>{rec ? '✓' : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="explain">
        <h4>Live circuit check</h4>
        {digital ? (
          <ul>
            {Object.entries(digital.powered).map(([k, v]) => <li key={k} className={v ? 'ok' : 'bad'}>{k}: {v ? 'powered' : 'NOT powered — connect its VCC pin to +5 V and its GND pin to GND'}</li>)}
            {digital.contention.length > 0 && <li className="bad">Two outputs are driving the same point on {digital.contention.length} net(s) — remove the extra cord</li>}
          </ul>
        ) : null}
        <p className="muted small">The highlighted row is the combination set on the trainer switches now. “On LEDs” runs your wiring for every row{t.d.rows ? ' listed in the manual' : ''}.</p>
      </div>
    </div>
  );
}

function TimingTab() {
  const t = useTruth();
  if (!t) return <p className="muted">The timing view is for combinational circuits. For flip-flops and counters see the Truth table tab: every clock pulse adds a row.</p>;
  const sigs = [...t.d.inputs.map((inp, i) => ({ name: inp.label, v: t.rows.map((r) => r.vec[i]) })), ...t.d.outputs.map((o, j) => ({ name: `${o.label} (your wiring)`, v: t.rows.map((r) => r.got[j]) }))];
  const W = 640, rowH = 34, L = 130;
  const seg = (W - L - 10) / t.rows.length;
  return (
    <div className="scroll">
      <svg width={W} height={sigs.length * rowH + 30} className="timing">
        {t.rows.map((r, k) => (
          <g key={k}>
            <line x1={L + k * seg} x2={L + k * seg} y1={0} y2={sigs.length * rowH} className="grid" />
            <text x={L + k * seg + seg / 2} y={sigs.length * rowH + 18} textAnchor="middle" className="tick">t{k}</text>
          </g>
        ))}
        {sigs.map((s, i) => {
          const y0 = i * rowH + 26, y1 = i * rowH + 8;
          let d = '';
          s.v.forEach((v, k) => {
            const y = v ? y1 : y0;
            d += `${k ? 'L' : 'M'}${L + k * seg},${y} L${L + (k + 1) * seg},${y} `;
          });
          return (
            <g key={s.name}>
              <text x={4} y={i * rowH + 21} className="axis">{s.name}</text>
              <path d={d} fill="none" stroke={i < t.d.inputs.length ? C_BLUE : C_GREEN} strokeWidth={2} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function VtcTab() {
  const pts: [number, number][] = Array.from({ length: 101 }, (_, i) => [i * 0.05, ttlVTC(i * 0.05)]);
  return (
    <div className="grid2">
      <LineChart xLabel="Vin (V)" yLabel="Vout (V)" xDomain={[0, 5]} yDomain={[0, 4]} vlines={[{ x: 0.8, label: 'VIL 0.8 V', color: C_RED }, { x: 2.0, label: 'VIH 2.0 V', color: C_GREEN }]} hlines={[{ y: 2.7, label: 'VOH min 2.7 V', color: C_GREEN }, { y: 0.5, label: 'VOL max 0.5 V', color: C_RED }]} series={[{ name: '74LS86 as buffer (other input = 0)', color: C_BLUE, pts }]} />
      <div className="explain">
        <h4>Gate transfer characteristic</h4>
        <p>For a digital gate the “transfer function” is Vout vs Vin. Holding one XOR input at 0 makes it a buffer; holding it at 1 makes it an inverter.</p>
        <ul>
          <li>Any input below <b>0.8 V</b> is a guaranteed 0, above <b>2.0 V</b> a guaranteed 1.</li>
          <li>Noise margins: NM<sub>H</sub> = 2.7 − 2.0 = 0.7 V, NM<sub>L</sub> = 0.8 − 0.5 = 0.3 V.</li>
          <li>Between 0.8 V and 2.0 V the output is undefined — that is why floating or half-connected inputs give odd results.</li>
        </ul>
        <p className="muted small">Typical 74LS curve, shown for teaching (not measured from your wiring).</p>
      </div>
    </div>
  );
}

export function AnalysisDrawer() {
  const open = useLab((s) => s.open.drawer), tab = useLab((s) => s.drawerTab), setTab = useLab((s) => s.setDrawerTab), toggle = useLab((s) => s.toggle), cat = useLab((s) => s.exp.category);
  const exTabs = useLab((s) => s.exp.analysis?.tabs), hasDesign = useLab((s) => !!s.exp.design);
  const NAMES: Record<string, string> = { response: 'Frequency response', transfer: 'Transfer Vout vs Vin', iv: 'Characteristics', waves: 'Waveforms' };
  const tabs = exTabs
    ? [...exTabs.map((t) => [t, NAMES[t]]), ...(hasDesign ? [['compare', 'Component match']] : []), ['obs', 'Readings']]
    : cat === 'Analog'
    ? [['response', 'Frequency response'], ['transfer', 'Transfer Vout vs Vin'], ['compare', 'Component match'], ['obs', 'Readings']]
    : [['truth', 'Truth table'], ['timing', 'Timing diagram'], ['transfer', 'Gate transfer (VTC)'], ['compare', 'Component match'], ['obs', 'Readings']];
  if (!open) return null;
  const active = tabs.some((t) => t[0] === tab) ? tab : tabs[0][0];
  return (
    <section className="drawer">
      <header>
        <nav className="tabs">
          {tabs.map(([k, l]) => (
            <button key={k} className={active === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </nav>
        <button className="btn ghost sm" onClick={() => toggle('drawer', false)} aria-label="Close analysis">Close</button>
      </header>
      <div className="drawer-body">
        {active === 'response' && <ResponseTab />}
        {active === 'transfer' && (cat === 'Analog' ? <TransferTab /> : <VtcTab />)}
        {active === 'compare' && <CompareTab />}
        {active === 'iv' && <IVTab />}
        {active === 'waves' && <WavesTab />}
        {active === 'obs' && <ObsTab />}
        {active === 'truth' && <TruthTab />}
        {active === 'timing' && <TimingTab />}
      </div>
    </section>
  );
}
