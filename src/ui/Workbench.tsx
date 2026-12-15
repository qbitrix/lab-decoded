import { useState } from 'react';
import { setOrbit } from '../lab/drag';
import { useLab } from '../lab/store';
import { drag } from '../lab/drag';
import { IC_NAME, nodeLabel, icPins } from '../lab/layout';
import { IC_MODELS, IC_PARTS } from '../lab/sim/ics';
import { labOf } from '../lab/store';
import { eng } from '../lab/sim/calcs';
import type { ICPart, Passive, ViewName, DiodePart, ComponentDef } from '../lab/types';
import { DIODES, BJTS, MOSFETS } from '../lab/sim/spice';
import { LEAD_NAMES, leads } from '../lab/parts';

const VIEWS_BY_LAB: Record<'aec' | 'dsd', [ViewName, string][]> = {
  aec: [['bench', 'Whole bench'], ['scope', 'Oscilloscope'], ['fg', 'Function generator'], ['dmm', 'Multimeter'], ['breadboard', 'Breadboard'], ['rps', 'Power supply']],
  dsd: [['trainer', 'Whole trainer'], ['kit', 'IC sockets (top view)']],
};
import type { Placing } from '../lab/placement';

// ── part icons (drawn like the Tinkercad component tiles) ────
const Icon = {
  R: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="2" y1="20" x2="16" y2="20" stroke="#9aa0a6" strokeWidth="3" />
      <line x1="48" y1="20" x2="62" y2="20" stroke="#9aa0a6" strokeWidth="3" />
      <rect x="14" y="11" width="36" height="18" rx="9" fill="#d8c39a" />
      <rect x="20" y="11" width="4" height="18" fill="#7b3f00" />
      <rect x="27" y="11" width="4" height="18" fill="#111" />
      <rect x="34" y="11" width="4" height="18" fill="#d01c1c" />
      <rect x="42" y="11" width="3" height="18" fill="#c8a23a" />
    </svg>
  ),
  C: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="24" y1="38" x2="24" y2="24" stroke="#9aa0a6" strokeWidth="3" />
      <line x1="40" y1="38" x2="40" y2="24" stroke="#9aa0a6" strokeWidth="3" />
      <ellipse cx="32" cy="16" rx="16" ry="12" fill="#d98c1f" />
      <text x="32" y="20" fontSize="9" textAnchor="middle" fill="#5a3300" fontFamily="Arial">104</text>
    </svg>
  ),
  E: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="26" y1="38" x2="26" y2="30" stroke="#9aa0a6" strokeWidth="3" />
      <line x1="38" y1="38" x2="38" y2="30" stroke="#9aa0a6" strokeWidth="3" />
      <rect x="20" y="3" width="24" height="28" rx="5" fill="#1d3f8a" />
      <rect x="36" y="3" width="5" height="28" fill="#c9d3e6" />
    </svg>
  ),
  D: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="2" y1="20" x2="62" y2="20" stroke="#9aa0a6" strokeWidth="3" />
      <rect x="18" y="12" width="28" height="16" rx="3" fill="#161616" />
      <rect x="38" y="12" width="5" height="16" fill="#d8d8d8" />
    </svg>
  ),
  Z: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="2" y1="20" x2="62" y2="20" stroke="#9aa0a6" strokeWidth="3" />
      <rect x="20" y="13" width="24" height="14" rx="6" fill="#e0843a" opacity="0.9" />
      <rect x="37" y="13" width="4" height="14" fill="#222" />
    </svg>
  ),
  LED: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="27" y1="38" x2="27" y2="26" stroke="#9aa0a6" strokeWidth="3" />
      <line x1="37" y1="38" x2="37" y2="26" stroke="#9aa0a6" strokeWidth="3" />
      <path d="M22 26 V14 a10 10 0 0 1 20 0 V26 z" fill="#ff3b2f" opacity="0.85" />
      <rect x="20" y="25" width="24" height="3" fill="#d9302a" />
    </svg>
  ),
  Q: (
    <svg viewBox="0 0 64 40" aria-hidden>
      {[24, 32, 40].map((x) => <line key={x} x1={x} y1="38" x2={x} y2="26" stroke="#9aa0a6" strokeWidth="3" />)}
      <ellipse cx="32" cy="16" rx="13" ry="11" fill="#c2c5cb" />
      <ellipse cx="32" cy="14" rx="10" ry="7" fill="#d9dce1" />
      <rect x="17" y="21" width="5" height="3" fill="#b0b3b9" />
    </svg>
  ),
  M: (
    <svg viewBox="0 0 64 40" aria-hidden>
      {[24, 32, 40].map((x) => <line key={x} x1={x} y1="38" x2={x} y2="26" stroke="#9aa0a6" strokeWidth="3" />)}
      <path d="M19 26 V10 h26 V26 z" fill="#1d1d1f" />
      <path d="M19 10 a13 6 0 0 1 26 0" fill="#1d1d1f" />
    </svg>
  ),
  X: (
    <svg viewBox="0 0 64 40" aria-hidden>
      <line x1="26" y1="38" x2="26" y2="30" stroke="#9aa0a6" strokeWidth="3" />
      <line x1="38" y1="38" x2="38" y2="30" stroke="#9aa0a6" strokeWidth="3" />
      <rect x="15" y="8" width="34" height="22" rx="10" fill="#c9ccd2" />
      <text x="32" y="23" fontSize="8" textAnchor="middle" fill="#333" fontFamily="Arial">1.000</text>
    </svg>
  ),
  IC: (
    <svg viewBox="0 0 64 40" aria-hidden>
      {[12, 20, 28, 36, 44, 52].map((x) => <rect key={x} x={x - 2} y="3" width="4" height="7" fill="#b9bcc0" />)}
      {[12, 20, 28, 36, 44, 52].map((x) => <rect key={'b' + x} x={x - 2} y="30" width="4" height="7" fill="#b9bcc0" />)}
      <rect x="6" y="9" width="52" height="22" rx="2" fill="#1b1b1d" />
      <path d="M6 16 a4 4 0 0 1 0 8" fill="#444" />
    </svg>
  ),
};

type Cat = 'Basic' | 'Semiconductors' | 'Gates' | 'Combinational' | 'Sequential';
const LAB_CATS: Record<'aec' | 'dsd', Cat[]> = { aec: ['Basic', 'Semiconductors'], dsd: ['Gates', 'Combinational', 'Sequential'] };
type Tile = { key: string; label: string; sub: string; icon: keyof typeof Icon; cat: Cat; placing: Placing };
const TILES: Tile[] = [
  { key: 'R', label: 'Resistor', sub: '1 kΩ', icon: 'R', cat: 'Basic', placing: { kind: 'R', value: 1000, orient: 'h' } },
  { key: 'C', label: 'Capacitor', sub: '100 nF ceramic', icon: 'C', cat: 'Basic', placing: { kind: 'C', value: 100e-9, orient: 'h' } },
  { key: 'E', label: 'Electrolytic', sub: '10 µF', icon: 'E', cat: 'Basic', placing: { kind: 'C', value: 10e-6, orient: 'h' } },
  { key: 'Rpot', label: 'Pot / DRB', sub: '1 kΩ — set any value', icon: 'R', cat: 'Basic', placing: { kind: 'R', value: 1000, orient: 'h' } },
  { key: 'D', label: 'Diode', sub: '1N4007 / BY127', icon: 'D', cat: 'Semiconductors', placing: { kind: 'D', part: '1N4007', orient: 'h' } },
  { key: 'LED', label: 'LED', sub: 'red / white / blue', icon: 'LED', cat: 'Semiconductors', placing: { kind: 'D', part: 'LED-red', orient: 'h' } },
  { key: 'Z', label: 'Zener', sub: '4.7 V / 6.2 V', icon: 'Z', cat: 'Semiconductors', placing: { kind: 'D', part: 'Z4.7', orient: 'h' } },
  { key: 'QN', label: 'NPN transistor', sub: 'BC107 / SL100', icon: 'Q', cat: 'Semiconductors', placing: { kind: 'Q', part: 'BC107', orient: 'h' } },
  { key: 'QP', label: 'PNP transistor', sub: 'SK100', icon: 'Q', cat: 'Semiconductors', placing: { kind: 'Q', part: 'SK100', orient: 'h' } },
  { key: 'M', label: 'n-MOSFET', sub: 'enhancement', icon: 'M', cat: 'Semiconductors', placing: { kind: 'M', part: 'NMOS', orient: 'h' } },
  { key: 'X', label: 'Crystal', sub: '1 MHz', icon: 'X', cat: 'Semiconductors', placing: { kind: 'X', value: 1e6, orient: 'h' } },
  ...IC_PARTS.map((part) => ({ key: part, label: `74LS${part.slice(2)}`, sub: `${IC_MODELS[part].name} · ${IC_MODELS[part].pins}-pin`, icon: 'IC' as const, cat: IC_MODELS[part].family as Cat, placing: { kind: 'IC' as const, part, orient: 'h' as const } })),
];

/** Tinkercad-style "Components" panel: drag a tile onto the bench (or click it, then click a hole) */
export function ComponentsPanel() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'All' | Cat>('All');
  const placing = useLab((s) => s.placing);
  const open = useLab((s) => s.open.parts), toggle = useLab((s) => s.toggle);
  if (!open)
    return (
      <aside className="parts-tab">
        <button onClick={() => toggle('parts', true)} aria-label="Open the Components panel" title="Components">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>Components</span>
        </button>
      </aside>
    );
  const lab = useLab((s) => labOf(s.exp));
  const cats = LAB_CATS[lab];
  const tiles = TILES.filter((t) => cats.includes(t.cat) && (cat === 'All' || t.cat === cat) && `${t.label} ${t.sub} ${t.key}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <aside className="side right" aria-label="Components">
      <div className="row between">
        <h3>Components</h3>
        <button className="icon-btn" onClick={() => toggle('parts', false)} aria-label="Hide the Components panel" title="Hide">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <select value={cat} onChange={(e) => setCat(e.target.value as any)} aria-label="Component category">
        <option>All</option>
        {cats.map((c) => <option key={c}>{c}</option>)}
      </select>
      {lab === 'dsd' && <p className="muted small">Drag an IC onto a ZIF socket on the trainer (or click it, then click any pin of a socket).</p>}
      <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search components" />
      <div className="tiles">
        {tiles.map((t) => (
          <button
            key={t.key}
            className={`ctile ${placing && !placing.from && placing.kind === t.placing.kind && placing.part === t.placing.part && placing.value === t.placing.value ? 'on' : ''}`}
            data-tile={t.key}
            onPointerDown={(e) => {
              e.preventDefault();
              drag.start = { x: e.clientX, y: e.clientY };
              drag.moved = false;
              useLab.getState().startPlacing({ ...t.placing, dragging: true });
            }}
            title={lab === 'dsd' ? `Drag ${t.label} onto a trainer IC socket` : `Drag ${t.label} onto the breadboard`}
          >
            {Icon[t.icon]}
            <b>{t.label}</b>
            <small>{t.sub}</small>
          </button>
        ))}
      </div>
      <p className="muted small tip">Drag a part onto the breadboard. Drag placed parts to move them. Click two holes or sockets to draw a wire.</p>
    </aside>
  );
}

const RU: [string, number][] = [['Ω', 1], ['kΩ', 1e3], ['MΩ', 1e6]];
const CU: [string, number][] = [['pF', 1e-12], ['nF', 1e-9], ['µF', 1e-6]];
function pickUnit(v: number, units: [string, number][]) {
  let u = units[0];
  for (const x of units) if (v >= x[1] * 0.999) u = x;
  return u;
}

const XU: [string, number][] = [['kHz', 1e3], ['MHz', 1e6]];
function ValueField({ c }: { c: { id: string; kind: string; value: number } }) {
  const setCompValue = useLab((s) => s.setCompValue);
  const units = c.kind === 'R' ? RU : c.kind === 'X' ? XU : CU;
  const [u, setU] = useState(pickUnit(c.value, units));
  const [txt, setTxt] = useState(String(+(c.value / u[1]).toPrecision(4)));
  const commit = (t = txt, unit = u) => {
    const n = parseFloat(t);
    if (isFinite(n) && n > 0) setCompValue(c.id, n * unit[1]);
  };
  return (
    <div className="vf">
      <input type="number" min="0" step="any" value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={() => commit()} onKeyDown={(e) => e.key === 'Enter' && commit()} aria-label={`${c.id} value`} />
      <select
        value={u[0]}
        onChange={(e) => {
          const nu = units.find((x) => x[0] === e.target.value)!;
          setU(nu);
          commit(txt, nu);
        }}
        aria-label="Unit"
      >
        {units.map((x) => <option key={x[0]}>{x[0]}</option>)}
      </select>
    </div>
  );
}

/** Tinkercad-style inspector for the selected part or wire */
export function Inspector() {
  const id = useLab((s) => s.selectedComp), wid = useLab((s) => s.selectedWire), comps = useLab((s) => s.comps), wires = useLab((s) => s.wires);
  const st = useLab.getState;
  const c = comps.find((x) => x.id === id);
  const w = wires.find((x) => x.id === wid);
  if (w)
    return (
      <div className="inspector">
        <div className="row between"><b>Wire</b><button className="icon-btn" onClick={() => st().set({ selectedWire: null })} aria-label="Close">×</button></div>
        <p className="small muted">{nodeLabel(w.a)} → {nodeLabel(w.b)}</p>
        <label className="field">Colour</label>
        <div className="swatches">
          {WIRE_COLORS.map((col) => (
            <button key={col} aria-label={`colour ${col}`} className={w.color === col ? 'on' : ''} style={{ background: col }} onClick={() => { st().snapshot(); st().set({ wires: st().wires.map((x) => (x.id === w.id ? { ...x, color: col } : x)) }); }} />
          ))}
        </div>
        <button className="btn sm ghost" onClick={() => st().removeWire(w.id)}>Delete wire</button>
      </div>
    );
  if (!c) return null;
  return (
    <div className="inspector">
      <div className="row between"><b>{c.id}</b><button className="icon-btn" onClick={() => st().set({ selectedComp: null })} aria-label="Close">×</button></div>
      {c.kind === 'IC' ? (
        <>
          <label className="field">Part
            <select value={c.part} onChange={(e) => st().setPart(c.id, e.target.value)}>
              {(Object.keys(IC_NAME) as ICPart[]).map((p) => <option key={p} value={p}>{p} · {IC_NAME[p]}</option>)}
            </select>
          </label>
          <p className="small"><b>{IC_MODELS[c.part].name}</b> · VCC = pin {IC_MODELS[c.part].vcc}, GND = pin {IC_MODELS[c.part].gnd}</p>
          <table className="pin-table small">
            <tbody>
              {Array.from({ length: icPins(c.part) / 2 }, (_, i) => {
                const n = icPins(c.part), m = IC_MODELS[c.part];
                return (
                  <tr key={i}>
                    <td className="pn">{i + 1}</td><td>{m.pinNames[i]}</td>
                    <td className="pn">{n - i}</td><td>{m.pinNames[n - 1 - i]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">{c.socket ? `In trainer socket IC ${c.socket}, pin 1 at the lever end.${icPins(c.part) === 14 ? ' A 14-pin IC uses socket pins 1–7 and 10–16 (pins 8–14 of the IC).' : ''}` : `On the breadboard, pin 1 at ${c.pin1!.split(':').slice(1).join('')} (notch left).`}</p>
        </>
      ) : c.kind === 'D' ? (
        <>
          <label className="field">Part
            <select value={c.part} onChange={(e) => st().setPart(c.id, e.target.value)}>
              {(Object.keys(DIODES) as DiodePart[]).map((p) => <option key={p} value={p}>{DIODES[p].label}</option>)}
            </select>
          </label>
          <p className="muted small">Anode {nodeLabel(c.a)} → cathode {nodeLabel(c.b)} (band end). Use Flip to reverse it.</p>
        </>
      ) : c.kind === 'Q' || c.kind === 'M' ? (
        <>
          <label className="field">Part
            <select value={c.part} onChange={(e) => st().setPart(c.id, e.target.value)}>
              {Object.entries(c.kind === 'Q' ? BJTS : MOSFETS).map(([p, m]) => <option key={p} value={p}>{p} · {m.label}</option>)}
            </select>
          </label>
          <ul className="small pinout">
            {leads(c as ComponentDef).map((n, i) => <li key={n}>{LEAD_NAMES[c.kind][i]}: {nodeLabel(n)}</li>)}
          </ul>
        </>
      ) : (
        <>
          <label className="field">{c.kind === 'R' ? 'Resistance' : c.kind === 'C' ? 'Capacitance' : c.kind === 'X' ? 'Crystal frequency' : 'Inductance'}</label>
          <ValueField key={c.id + c.value} c={c} />
          <p className="muted small">{nodeLabel(c.a)} ↔ {nodeLabel(c.b)} · {eng(c.value, c.kind === 'R' ? 'Ω' : c.kind === 'X' ? 'Hz' : 'F')}</p>
        </>
      )}
      <div className="row gap wrap">
        {c.kind !== 'IC' && c.kind !== 'Q' && c.kind !== 'M' && <button className="btn sm" onClick={() => st().rotateComp(c.id)}>Rotate</button>}
        {(c.kind === 'D' || c.kind === 'X') && <button className="btn sm" onClick={() => st().flipComp(c.id)}>Flip</button>}
        <button className="btn sm" onClick={() => st().moveComp(c.id)}>Move</button>
        <button className="btn sm ghost" onClick={() => st().deleteComp(c.id)}>Delete</button>
      </div>
    </div>
  );
}

export const WIRE_COLORS = ['#e0a100', '#c62828', '#222222', '#2f86c9', '#2f9a4e', '#7b3fa0', '#f5f5f5'];

const I = {
  rot: <path d="M17 4a9 9 0 1 0 4 7M17 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  del: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />,
  undo: <path d="M9 7H4V2M4 7a9 9 0 1 1 2 9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  redo: <path d="M15 7h5V2M20 7a9 9 0 1 0-2 9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
};

/** Tinkercad-style top toolbar over the canvas */
export function Toolbar() {
  const s = useLab();
  const canRotate = !!s.placing || (!!s.selectedComp && s.comps.find((c) => c.id === s.selectedComp)?.kind !== 'IC');
  const canDelete = !!s.selectedComp || !!s.selectedWire;
  return (
    <div className="toolbar3d" role="toolbar" aria-label="Edit">
      <button className="tb" disabled={!canRotate} onClick={() => (s.placing ? s.rotatePlacing() : s.selectedComp && s.rotateComp(s.selectedComp))} title="Rotate (R)" aria-label="Rotate"><svg viewBox="0 0 24 24">{I.rot}</svg></button>
      <button className="tb" disabled={!canDelete} onClick={() => (s.selectedWire ? s.removeWire(s.selectedWire) : s.selectedComp && s.deleteComp(s.selectedComp))} title="Delete (Del)" aria-label="Delete"><svg viewBox="0 0 24 24">{I.del}</svg></button>
      <span className="sep" />
      <button className="tb" disabled={!s.past.length} onClick={s.undo} title="Undo (Ctrl+Z)" aria-label="Undo"><svg viewBox="0 0 24 24">{I.undo}</svg></button>
      <button className="tb" disabled={!s.future.length} onClick={s.redo} title="Redo (Ctrl+Y)" aria-label="Redo"><svg viewBox="0 0 24 24">{I.redo}</svg></button>
      <span className="sep" />
      <span className="small muted">Wire</span>
      <div className="swatches inline">
        {WIRE_COLORS.map((c) => (
          <button key={c} aria-label={`new wire colour ${c}`} className={s.wireColor === c ? 'on' : ''} style={{ background: c }} onClick={() => s.set({ wireColor: c })} />
        ))}
      </div>
      <span className="sep" />
      <select className="view-sel" value={labOf(s.exp) === 'dsd' && s.view.name !== 'kit' ? 'trainer' : s.view.name} onChange={(e) => s.goView(e.target.value as ViewName)} aria-label="Camera view" title="Camera view">
        {VIEWS_BY_LAB[labOf(s.exp)].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className={`tb wide ${s.showVolts ? 'on' : ''}`} onClick={() => s.set({ showVolts: !s.showVolts })} aria-pressed={s.showVolts} title="Colour wires by voltage / logic level">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor" /></svg>
        <span>Voltages</span>
      </button>
      <button
        className={`tb wide ${s.locked ? 'on' : ''}`}
        onClick={() => {
          setOrbit(s.locked);
          s.set({ locked: !s.locked });
        }}
        aria-pressed={s.locked}
        title="Lock the view: the camera, instruments and parts stay still while you wire (L)"
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          {s.locked ? <path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z" fill="currentColor" /> : <path d="M9 10V7a3 3 0 0 1 5.8-1.1l1.9-.7A5 5 0 0 0 7 7v3H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1z" fill="currentColor" />}
        </svg>
        <span>{s.locked ? 'Locked' : 'Lock'}</span>
      </button>
      <details className="more">
        <summary className="tb" aria-label="More" title="More">⋯</summary>
        <div className="menu">
          <button onClick={s.clearWires} disabled={!s.wires.length}>Clear all wires</button>
          <button onClick={() => { for (const k of Object.keys(s.instOff)) s.setInstOff(k, 0, 0); }} disabled={!Object.values(s.instOff).some(([x, z]) => x || z)}>Put instruments back</button>
          <button onClick={s.applySolution}>Show solution (answer key)</button>
          <label><input type="checkbox" checked={s.autoFocus} onChange={(e) => s.set({ autoFocus: e.target.checked })} /> Fly to each step</label>
        </div>
      </details>
    </div>
  );
}
