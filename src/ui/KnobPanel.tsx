// On-screen control for whichever instrument knob the student clicked: a big slider,
// fine −/+ steps and, where it makes sense, a box to type the exact value.
import { useEffect, useState } from 'react';
import { useLab } from '../lab/store';
import { FG, RPS, SCOPE, TDIV, VDIV, FG_RANGES } from '../lab/layout';
import { knobNorm } from '../scene/Instrument';
import { fgFreq, fgVpp, fgOffset, fgAttenK } from '../lab/sim/analog';
import { eng } from '../lab/sim/calcs';

const SPECS = [SCOPE, FG, RPS];
function ctlOf(id: string) {
  for (const s of SPECS) {
    const c = s.controls.find((x) => x.id === id);
    if (c) return { spec: s, c };
  }
  return null;
}
const INST_NAME: Record<string, string> = { scope: 'CRO', fg: 'Function generator', rps: 'Power supply' };

function valueText(id: string, s = useLab.getState()): string {
  const { scope: sc, fg, rps } = s;
  switch (id) {
    case 'scope.knob.ch1': return `${eng(VDIV[sc.ch1.vdivIdx], 'V')}/div`;
    case 'scope.knob.ch2': return `${eng(VDIV[sc.ch2.vdivIdx], 'V')}/div`;
    case 'scope.knob.timediv': return `${eng(TDIV[sc.timeIdx], 's')}/div`;
    case 'scope.knob.yshift1': return `${sc.ch1.yshift.toFixed(1)} div`;
    case 'scope.knob.yshift2': return `${sc.ch2.yshift.toFixed(1)} div`;
    case 'scope.knob.xshift': return `${sc.xshift.toFixed(1)} div`;
    case 'scope.knob.level': return sc.autoLevel ? 'Auto' : `${(sc.level * 100).toFixed(0)} %`;
    case 'scope.knob.intensity': return `${Math.round(sc.intensity * 100)} %`;
    case 'scope.knob.focus': return `${Math.round(sc.focus * 100)} %`;
    case 'scope.knob.tbvar': return 'CAL';
    case 'fg.knob.freq': return eng(fgFreq(fg), 'Hz');
    case 'fg.knob.amp': return `${(20 * fg.amp * fgAttenK(fg)).toPrecision(3)} Vpp${fg.atten ? ` (−${fg.atten} dB)` : ''}`;
    case 'fg.knob.offset': return Math.abs(fg.offset) < 0.03 ? 'Off' : `${(fg.offset * 10 * fgAttenK(fg)).toFixed(2)} V`;
    case 'fg.knob.duty': return `${Math.round(fg.duty * 100)} %`;
    case 'rps.knob.a': return `${rps.a.toFixed(1)} V`;
    case 'rps.knob.b': return `${rps.b.toFixed(1)} V`;
  }
  return '';
}

/** parses 1k, 2.5 k, 3M, 470m, 1e3 */
function parseNum(t: string): number {
  const m = t.trim().replace(/hz|v|pp/gi, '').match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)\s*([kKmMuµ]?)$/);
  if (!m) return NaN;
  const mult: Record<string, number> = { '': 1, k: 1e3, K: 1e3, M: 1e6, m: 1e-3, u: 1e-6, µ: 1e-6 };
  return Number(m[1]) * mult[m[2]];
}

/** exact-value entry: returns an error message or null */
function applyExact(id: string, v: number): string | null {
  const s = useLab.getState();
  if (!isFinite(v)) return 'Type a number, e.g. 1k or 2.5';
  switch (id) {
    case 'fg.knob.freq': {
      if (v < 0.1 || v > 3e6) return 'Range is 0.1 Hz – 3 MHz';
      const r = FG_RANGES.findIndex((R) => v <= R && v >= R * 0.033);
      const idx = r < 0 ? 0 : r;
      s.setFG({ rangeIdx: idx, vernier: Math.min(1, Math.max(0.033, v / FG_RANGES[idx])) });
      return null;
    }
    case 'fg.knob.amp': {
      const k = fgAttenK(s.fg);
      if (v < 0 || v > 20 * k + 1e-9) return `Max ${(20 * k).toPrecision(3)} Vpp at this ATTEN setting`;
      s.setFG({ amp: v / 20 / k });
      return null;
    }
    case 'fg.knob.offset': {
      const k = fgAttenK(s.fg);
      if (Math.abs(v) > 10 * k) return `Offset is ±${(10 * k).toPrecision(3)} V at this ATTEN setting`;
      s.setFG({ offset: v / 10 / k });
      return null;
    }
    case 'fg.knob.duty':
      if (v < 10 || v > 90) return 'Duty cycle is 10 – 90 %';
      s.setFG({ duty: v / 100 });
      return null;
    case 'rps.knob.a':
    case 'rps.knob.b':
      if (v < 0 || v > 30) return 'Supply range is 0 – 30 V';
      s.setRPS(id.endsWith('a') ? { a: Math.round(v * 100) / 100 } : { b: Math.round(v * 100) / 100 });
      return null;
  }
  return 'This knob has fixed steps — use the slider';
}
const EXACT: Record<string, string> = { 'fg.knob.freq': 'Hz (e.g. 1k)', 'fg.knob.amp': 'Vpp', 'fg.knob.offset': 'V', 'fg.knob.duty': '%', 'rps.knob.a': 'V', 'rps.knob.b': 'V' };

export function KnobPanel() {
  const id = useLab((s) => s.knob);
  const norm = useLab((s) => (s.knob ? knobNorm(s.knob, s) : 0));
  const text = useLab((s) => (s.knob ? valueText(s.knob, s) : ''));
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    setTyped('');
    setErr('');
  }, [id]);
  if (!id) return null;
  const info = ctlOf(id);
  if (!info) return null;
  const st = useLab.getState;
  const close = () => st().set({ knob: null });
  const unit = EXACT[id];
  void fgVpp;
  void fgOffset;
  return (
    <div className="knob-panel" role="dialog" aria-label={`${info.c.label ?? id} control`}>
      <div className="row between">
        <div>
          <div className="muted small">{INST_NAME[info.spec.id] ?? ''}</div>
          <b>{info.c.label ?? id}</b> {info.c.sub && <span className="muted small">· {info.c.sub}</span>}
        </div>
        <button className="btn ghost sm" onClick={close} aria-label="Close">✕</button>
      </div>
      <div className="knob-value">{text}</div>
      <div className="row gap center">
        <button className="btn sm" onClick={() => st().control(id, -1)} aria-label="Turn down">−</button>
        <input className="knob-slider" type="range" min={0} max={1000} value={Math.round(norm * 1000)} onChange={(e) => st().setKnobNorm(id, Number(e.target.value) / 1000)} aria-label="Knob position" />
        <button className="btn sm" onClick={() => st().control(id, 1)} aria-label="Turn up">+</button>
      </div>
      {unit && (
        <form
          className="row gap"
          onSubmit={(e) => {
            e.preventDefault();
            const v = id === 'fg.knob.freq' ? parseNum(typed) : Number(typed.replace(',', '.'));
            setErr(applyExact(id, v) ?? '');
          }}
        >
          <input className="knob-exact" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Exact value, ${unit}`} aria-label="Exact value" />
          <button className="btn primary sm" type="submit">Set</button>
        </form>
      )}
      {err && <div className="err small">{err}</div>}
      <p className="muted small">Tip: scroll on the knob for fine steps. Hold Shift for bigger steps.</p>
    </div>
  );
}
