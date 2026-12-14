import { useMemo, useState } from 'react';
import { useLab, sim } from '../lab/store';
import { buildNets } from '../lab/sim/netlist';
import { AnalogModel, fgFreq, fgVpp, mag, arg, sigAt } from '../lab/sim/analog';
import { evalDigital, evalExpr } from '../lab/sim/digital';
import { CAP_CHOICES, DESIGN_CALCS, E24, eng, rcCutoff, seriesValues, theoryH, ttlVTC } from '../lab/sim/calcs';
import { findFc } from '../lab/record';
import { LineChart } from './Charts';
import type { Passive } from '../lab/types';

const RES = seriesValues(E24, 10, 1e6);
const fmtHz = (f: number) => (f >= 1e6 ? `${f / 1e6}M` : f >= 1e3 ? `${f / 1e3}k` : `${f}`);
const C_BLUE = '#2f6fb0', C_GREY = '#8a8f96', C_AMBER = '#c98a00', C_GREEN = '#2f8f4e', C_RED = '#c0392b';

function useResponse() {
  const exp = useLab((s) => s.exp), wires = useLab((s) => s.wires), comps = useLab((s) => s.comps), fg = useLab((s) => s.fg);
  return useMemo(() => {
    const a = exp.analysis;
    if (!a) return null;
    let nets = buildNets(wires, comps);
    let m = new AnalogModel(nets, comps, fg);
    let preview = false;
    if (!m.ratio(a.vin, a.vout, 1000)) {
      preview = true;
      const extra = [{ id: 'v1', a: 'fg.out', b: a.vin, color: '' }, ...(a.gnd ? [{ id: 'v2', a: 'fg.gnd', b: a.gnd, color: '' }] : [])];
      nets = buildNets([...wires, ...extra], comps);
      m = new AnalogModel(nets, comps, fg);
    }
    const fs = Array.from({ length: 90 }, (_, i) => 10 * 10 ** ((i / 89) * 5));
    const meas = fs.map((f) => {
      const h = m.ratio(a.vin, a.vout, f);
      return { f, g: h ? 20 * Math.log10(Math.max(mag(h), 1e-9)) : NaN, ph: h ? (arg(h) * 180) / Math.PI : NaN };
    });
    const R = comps.find((c) => c.id === 'R1') as Passive | undefined, C = comps.find((c) => c.id === 'C1') as Passive | undefined;
    const th = R && C ? fs.map((f) => ({ f, h: theoryH(a.theory, R.value, C.value, f) })) : [];
    const f0 = fgFreq(fg);
    const h0 = m.ratio(a.vin, a.vout, f0);
    const sIn = m.signal(a.vin), sOut = m.signal(a.vout);
    return { meas, th, preview, R, C, f0, h0, sIn, sOut, fcT: R && C ? rcCutoff(R.value, C.value) : NaN, fcM: findFc(meas.map((x) => ({ f: x.f, g: x.g }))) };
  }, [exp, wires, comps, fg]);
}

function ResponseTab() {
  const r = useResponse();
  const obs = useLab((s) => s.observations);
  if (!r) return <p className="muted">This experiment has no analog analysis nodes.</p>;
  if (r.preview && useLab.getState().exp.analysis?.vin.startsWith('scope')) return <p className="muted">Wire the generator into your circuit, put CH1 on the input and CH2 on the output, and the gain/phase plots will appear here.</p>;
  const vl = [
    { x: r.f0, label: `FG ${eng(r.f0, 'Hz')}`, color: C_AMBER },
    ...(isFinite(r.fcT) ? [{ x: r.fcT, label: `fc theory ${eng(r.fcT, 'Hz')}`, color: C_GREY }] : []),
  ];
  const dots = obs.filter((o) => o.kind === 'analog').map((o) => [Number(o.data.f), Number(o.data.gainDb)] as [number, number]);
  const pdots = obs.filter((o) => o.kind === 'analog').map((o) => [Number(o.data.f), Number(o.data.phase)] as [number, number]);
  return (
    <div>
      <div className="stats">
        <div><b>{isFinite(r.fcT) ? eng(r.fcT, 'Hz') : '—'}</b><span>fc = 1/(2πRC)</span></div>
        <div><b>{isFinite(r.fcM) ? eng(r.fcM, 'Hz') : '—'}</b><span>simulated −3 dB point</span></div>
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
          yDomain={[-65, 5]}
          vlines={vl}
          hlines={[{ y: -3, label: '−3 dB', color: C_RED }]}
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

function TransferTab() {
  const r = useResponse();
  const fg = useLab((s) => s.fg);
  if (!r) return null;
  const T = 1 / r.f0;
  const pts: [number, number][] = Array.from({ length: 241 }, (_, i) => {
    const t = (i / 240) * T;
    return [sigAt(r.sIn, t), sigAt(r.sOut, t)];
  });
  const A = Math.max(0.1, ...pts.map((p) => Math.abs(p[0])), ...pts.map((p) => Math.abs(p[1])));
  const k = r.h0 ? mag(r.h0) : 0;
  return (
    <div className="grid2">
      <LineChart
        square
        xLabel="Vin (V)"
        yLabel="Vout (V)"
        xDomain={[-A * 1.1, A * 1.1]}
        yDomain={[-A * 1.1, A * 1.1]}
        series={[
          { name: `Vout vs Vin at ${eng(r.f0, 'Hz')}`, color: C_BLUE, pts },
          { name: 'Vout = Vin', color: C_GREY, dash: true, pts: [[-A, -A], [A, A]] },
          { name: `|H| = ${k.toFixed(3)} line`, color: C_GREEN, dash: true, pts: [[-A, -A * k], [A, A * k]] },
        ]}
      />
      <div className="explain">
        <h4>Reading the transfer plot</h4>
        <p>Each point is (Vin, Vout) at the same instant over one cycle — exactly what the CRO shows in <b>XY</b> mode with Vin on CH1 and Vout on CH2(X).</p>
        <ul>
          <li>A straight line means Vout is in phase with Vin. Its slope is the gain.</li>
          <li>An ellipse means a phase shift. For a sine, sin φ = (height where Vin = 0) ÷ (peak height).</li>
          <li>At fc the ellipse leans at 0.707 and φ = −45°.</li>
        </ul>
        <p className="muted">
          Now: {fg.waveform}, {fgVpp(fg).toFixed(2)} Vpp, gain {k.toFixed(3)} ({k ? (20 * Math.log10(k)).toFixed(2) : '—'} dB), phase {r.h0 ? ((arg(r.h0) * 180) / Math.PI).toFixed(1) : '—'}°. Change R1, C1 or the generator and the plot follows.
        </p>
      </div>
    </div>
  );
}

function CompareTab() {
  const exp = useLab((s) => s.exp), comps = useLab((s) => s.comps), setCompValue = useLab((s) => s.setCompValue);
  const [params, setParams] = useState<Record<string, number>>(exp.design?.params ?? {});
  const vals = Object.fromEntries(comps.filter((c) => c.kind !== 'IC').map((c) => [c.id, (c as Passive).value]));
  if (!exp.design) return <p className="muted">No design calculator for this experiment.</p>;
  const out = DESIGN_CALCS[exp.design.calc]({ ...exp.design.params, ...params }, vals);
  const adjustable = comps.filter((c): c is Passive => c.kind !== 'IC' && !!c.adjustable);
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
      <p className="row gap"><button className="btn sm ghost" onClick={clear}>Clear all</button><span className="muted small">{exp.category === 'Analog' ? 'Readings at the same frequency replace each other.' : 'One row per input combination.'}</span></p>
    </div>
  );
}

function useTruth() {
  const exp = useLab((s) => s.exp), wires = useLab((s) => s.wires), comps = useLab((s) => s.comps), switches = useLab((s) => s.switches);
  return useMemo(() => {
    const d = exp.digital;
    if (!d) return null;
    const nets = buildNets(wires, comps);
    const n = d.inputs.length;
    const rows = Array.from({ length: 1 << n }, (_, k) => {
      const vars: Record<string, number> = {};
      const sw: boolean[] = Array(8).fill(false);
      d.inputs.forEach((inp, i) => {
        const v = (k >> (n - 1 - i)) & 1;
        vars['ABCD'[i]] = v;
        sw[Number(inp.node.slice(5)) - 1] = !!v;
      });
      const res = evalDigital(nets, comps, sw);
      return { k, vars, exp: d.outputs.map((o) => evalExpr(o.expr, vars)), got: d.outputs.map((o) => +res.led[Number(o.node.slice(6)) - 1]) };
    });
    const cur = d.inputs.reduce((a, inp) => a * 2 + +switches[Number(inp.node.slice(5)) - 1], 0);
    return { d, rows, cur };
  }, [exp, wires, comps, switches]);
}

function TruthTab() {
  const t = useTruth();
  const obs = useLab((s) => s.observations);
  const digital = useLab((s) => sim(s).digital);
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
              const rec = obs.find((o) => o.id === Object.values(r.vars).join(''));
              const ok = r.exp.join() === r.got.join();
              return (
                <tr key={r.k} className={r.k === t.cur ? 'cur' : ''}>
                  {Object.values(r.vars).map((v, i) => <td key={i}>{v}</td>)}
                  {r.exp.map((v, i) => <td key={i}>{v}</td>)}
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
            {Object.entries(digital.powered).map(([k, v]) => <li key={k} className={v ? 'ok' : 'bad'}>{k}: {v ? 'powered (pin 14 = +5 V, pin 7 = GND)' : 'NOT powered'}</li>)}
            {digital.floatingInputs.filter((f) => [1, 2].includes(f.pin)).length > 0 && <li className="bad">Floating inputs read HIGH: {[...new Set(digital.floatingInputs.filter((f) => [1, 2].includes(f.pin)).map((f) => `${f.ic} pin ${f.pin}`))].join(', ')}</li>}
            {digital.contention.length > 0 && <li className="bad">Output contention on {digital.contention.length} net(s)</li>}
          </ul>
        ) : null}
        <p className="muted small">The highlighted row is the combination currently set on the trainer switches. “On LEDs” evaluates your wiring for every combination.</p>
      </div>
    </div>
  );
}

function TimingTab() {
  const t = useTruth();
  if (!t) return null;
  const sigs = [...t.d.inputs.map((inp, i) => ({ name: inp.label, v: t.rows.map((r) => r.vars['ABCD'[i]]) })), ...t.d.outputs.map((o, j) => ({ name: `${o.label} (your wiring)`, v: t.rows.map((r) => r.got[j]) }))];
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
  const tabs = cat === 'Analog'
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
        {active === 'obs' && <ObsTab />}
        {active === 'truth' && <TruthTab />}
        {active === 'timing' && <TimingTab />}
      </div>
    </section>
  );
}
