// One registry of measurable quantities, shared by "Record reading", the I–V sweeps,
// the lab record and the tutor. Keys are plain strings so experiments stay JSON.
import type { ComponentDef } from './types';
import type { Model } from './sim/bench';
import { sigStats, fgFreq } from './sim/analog';
import { partLabel, leads } from './parts';
import { dmmRead } from './sim/dmm';
import type { useLab } from './store';
import { DIODES } from './sim/spice';

type State = ReturnType<typeof useLab.getState>;
type Ctx = { s: State; model: Model };

export const MEASURE_LABEL: Record<string, string> = {
  rpsA: 'Supply A (V)',
  rpsB: 'Supply B (V)',
  f: 'f (Hz)',
  vin: 'Vin (Vpp)',
  vout: 'Vout (Vpp)',
  gainDb: 'Gain (dB)',
  phase: 'Phase (°)',
  dmm: 'Multimeter',
  am: 'Ammeter (mA)',
  ch1max: 'CH1 max (V)',
  ch1min: 'CH1 min (V)',
  ch2max: 'CH2 max (V)',
  ch2min: 'CH2 min (V)',
  fosc: 'f osc (Hz)',
};

const dcOf = (m: Model, n: string) => m.signal(n).dc;

/** value of a measurement key (numbers in SI base units unless noted; ammeter in mA) */
export function measure(key: string, { s, model }: Ctx): number | string {
  const [k, arg] = key.split(':');
  const comp = arg ? s.comps.find((c) => c.id === arg) : undefined;
  switch (k) {
    case 'rpsA': return s.rps.a;
    case 'rpsB': return s.rps.b;
    case 'f': return fgFreq(s.fg);
    case 'fosc': return model.mode === 'osc' ? model.signal('scope.ch1').f : NaN;
    case 'vin': return sigStats(model.signal('scope.ch1')).pp;
    case 'vout': return sigStats(model.signal('scope.ch2')).pp;
    case 'gainDb': {
      const a = sigStats(model.signal('scope.ch1')).pp, b = sigStats(model.signal('scope.ch2')).pp;
      return a > 1e-9 ? 20 * Math.log10(b / a) : NaN;
    }
    case 'phase': {
      if (model.mode !== 'linear') {
        const h1 = model.signal('scope.ch1').h.find((x) => x.n === 1), h2 = model.signal('scope.ch2').h.find((x) => x.n === 1);
        if (!h1 || !h2 || h1.amp < 1e-6 || h2.amp < 1e-6) return NaN;
        return ((((h2.ph - h1.ph) * 180) / Math.PI) % 360 + 540) % 360 - 180;
      }
      const r = model.ratio('scope.ch1', 'scope.ch2', fgFreq(s.fg));
      return r ? (Math.atan2(r.im, r.re) * 180) / Math.PI : NaN;
    }
    case 'ch1pp': return sigStats(model.signal('scope.ch1')).pp;
    case 'ch2pp': return sigStats(model.signal('scope.ch2')).pp;
    case 'ch1max': return sigStats(model.signal('scope.ch1')).max;
    case 'ch1min': return sigStats(model.signal('scope.ch1')).min;
    case 'ch2max': return sigStats(model.signal('scope.ch2')).max;
    case 'ch2min': return sigStats(model.signal('scope.ch2')).min;
    case 'dmm': {
      const r = dmmRead(s, s.dmmMode);
      return r.num ?? NaN;
    }
    case 'am': return (dcOf(model, 'am.+') - dcOf(model, 'am.-')) * 1000;
    case 'node': return dcOf(model, arg);
    case 'val': return comp && 'value' in comp ? comp.value : NaN;
    case 'part': return comp ? partLabel(comp) : '';
    case 'v': {
      // DC voltage across a part, first lead minus last lead (anode − cathode, C − E, D − S)
      if (!comp) return NaN;
      const l = leads(comp);
      return dcOf(model, l[0]) - dcOf(model, l[l.length - 1]);
    }
    case 'vr': {
      // reverse voltage across a diode (cathode − anode)
      if (!comp) return NaN;
      const l = leads(comp);
      return dcOf(model, l[1]) - dcOf(model, l[0]);
    }
    case 'vce': return comp?.kind === 'Q' ? dcOf(model, comp.c) - dcOf(model, comp.e) : NaN;
    case 'vbe': return comp?.kind === 'Q' ? dcOf(model, comp.b) - dcOf(model, comp.e) : NaN;
    case 'vds': return comp?.kind === 'M' ? dcOf(model, comp.d) - dcOf(model, comp.s) : NaN;
    case 'vgs': return comp?.kind === 'M' ? dcOf(model, comp.g) - dcOf(model, comp.s) : NaN;
    case 'ir': {
      // current through a resistor in mA (a → b)
      if (!comp || comp.kind !== 'R') return NaN;
      return ((dcOf(model, comp.a) - dcOf(model, comp.b)) / comp.value) * 1000;
    }
    case 'led': {
      // LED glows when its forward current exceeds ~0.5 mA: estimate from the series resistor if any
      if (!comp || comp.kind !== 'D') return '';
      return ledCurrent(comp, model) > 0.5e-3 ? 'ON' : 'off';
    }
  }
  return NaN;
}

/** forward current of a diode from its model and DC voltage */
export function ledCurrent(c: ComponentDef, model: Model) {
  if (c.kind !== 'D') return 0;
  const m = DIODES[c.part];
  const vd = dcOf(model, c.a) - dcOf(model, c.b);
  return m.is * (Math.exp(Math.min(vd / (m.n * 0.025852), 80)) - 1);
}

export function fmtMeasure(key: string, v: number | string) {
  if (typeof v === 'string') return v;
  if (!isFinite(v)) return '—';
  const k = key.split(':')[0];
  if (k === 'f' || k === 'fosc') return v >= 1e6 ? `${(v / 1e6).toFixed(4)} M` : v >= 1e3 ? `${(v / 1e3).toFixed(3)} k` : v.toFixed(1);
  if (k === 'val') return v >= 1e3 ? `${+(v / 1e3).toPrecision(3)} k` : `${+v.toPrecision(3)}`;
  if (k === 'phase') return v.toFixed(1);
  if (Math.abs(v) >= 100) return v.toFixed(1);
  return v.toFixed(3);
}
