import type { DmmMode } from '../layout';
import { mag } from './analog';
import { measureR } from './analog';
import { icPin } from '../layout';
import type { ComponentDef, IC } from '../types';
import { sim } from '../store';

type Snap = Parameters<typeof sim>[0];

/** what a cheap handheld DMM would display */
export function dmmRead(s: Snap, mode: DmmMode): { value: string; unit: string; beep?: boolean; num: number | null } {
  if (mode === 'OFF') return { value: '', unit: '', num: null };
  const { nets, model, digital } = sim(s);
  const connected = (n: string) => s.wires.some((w) => w.a === n || w.b === n);
  if (!connected('dmm.v') || !connected('dmm.com')) {
    if (mode === 'OHM' || mode === 'CONT') return { value: 'OL', unit: mode === 'OHM' ? 'MΩ' : '', num: Infinity };
    return { value: '0.00', unit: mode === 'DCV' ? 'V DC' : 'V AC', num: 0 };
  }
  if (mode === 'OHM' || mode === 'CONT') {
    const R = measureR(nets, s.comps, 'dmm.v', 'dmm.com');
    if (mode === 'CONT') return R < 50 ? { value: R.toFixed(0).padStart(3, '0'), unit: 'Ω', beep: true, num: R } : { value: 'OL', unit: '', num: R };
    if (!isFinite(R)) return { value: 'OL', unit: 'MΩ', num: R };
    if (R < 1000) return { value: R.toFixed(1), unit: 'Ω', num: R };
    if (R < 1e6) return { value: (R / 1e3).toFixed(R < 1e4 ? 3 : 2), unit: 'kΩ', num: R };
    return { value: (R / 1e6).toFixed(2), unit: 'MΩ', num: R };
  }
  const ics = s.comps.filter((c): c is IC => c.kind === 'IC');
  // logic-level voltage of a trainer net (null = not a logic net)
  const dv = (node: string): number | null => {
    if (!digital) return null;
    if (nets.same(node, 'tr.5v')) return 5.0;
    if (nets.same(node, 'tr.gnd')) return 0;
    for (let i = 1; i <= 8; i++) if (nets.same(node, `tr.sw${i}`)) return s.switches[i - 1] ? 4.98 : 0;
    const v = digital.net.get(nets.of(node));
    if (v !== undefined) return v ? 3.42 : 0.16;
    const onInput = ics.some((ic) => digital.powered[ic.id] && Array.from({ length: 14 }, (_, k) => k + 1).some((p) => p !== 7 && p !== 14 && nets.same(node, icPin(ic, p))));
    return onInput ? 1.38 : null; // a floating TTL input sits around 1.4 V
  };
  const r = model.signal('dmm.v'), b = model.signal('dmm.com');
  if (mode === 'DCV') {
    const v = r.dc + (dv('dmm.v') ?? 0) - (b.dc + (dv('dmm.com') ?? 0));
    return { value: Math.abs(v) < 20 ? v.toFixed(2) : v.toFixed(1), unit: 'V DC', num: v };
  }
  let sum = 0;
  r.h.forEach((x, i) => {
    const y = b.h[i];
    const re = x.amp * Math.cos(x.ph) - (y?.amp ?? 0) * Math.cos(y?.ph ?? 0);
    const im = x.amp * Math.sin(x.ph) - (y?.amp ?? 0) * Math.sin(y?.ph ?? 0);
    sum += (re * re + im * im) / 2;
  });
  const rms = Math.sqrt(sum);
  return { value: rms.toFixed(rms < 20 ? 2 : 1), unit: 'V AC', num: rms };
}
export { mag };
export type { ComponentDef };
