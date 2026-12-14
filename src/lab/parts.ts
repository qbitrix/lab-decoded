import type { ComponentDef, NodeId, Passive, TwoLead } from './types';
import { icPin } from './layout';

/** every lead node of a part, in its natural order (a,b · e,b,c · s,g,d · IC pins 1-14) */
export function leads(c: ComponentDef): NodeId[] {
  switch (c.kind) {
    case 'IC': return Array.from({ length: 14 }, (_, i) => icPin(c, i + 1));
    case 'Q': return [c.e, c.b, c.c];
    case 'M': return [c.s, c.g, c.d];
    default: return [c.a, c.b];
  }
}
export const isPassive = (c: ComponentDef): c is Passive => c.kind === 'R' || c.kind === 'C' || c.kind === 'L';
export const isTwoLead = (c: ComponentDef): c is TwoLead => c.kind === 'R' || c.kind === 'C' || c.kind === 'L' || c.kind === 'D' || c.kind === 'X';
export const isThreeLead = (c: ComponentDef) => c.kind === 'Q' || c.kind === 'M';
export function unitOf(c: ComponentDef) {
  return c.kind === 'R' ? 'Ω' : c.kind === 'C' ? 'F' : c.kind === 'L' ? 'H' : c.kind === 'X' ? 'Hz' : '';
}

import { IC_NAME } from './layout';
import { eng } from './sim/calcs';
import { BJTS, DIODES, MOSFETS } from './sim/spice';

/** human name of a part, e.g. "Resistor 2.2 kΩ", "SL100 NPN", "Red LED" */
export function partLabel(c: ComponentDef): string {
  switch (c.kind) {
    case 'IC': return `IC ${c.part} — ${IC_NAME[c.part]}`;
    case 'R': return `Resistor ${eng(c.value, 'Ω')}`;
    case 'C': return `Capacitor ${eng(c.value, 'F')}`;
    case 'L': return `Inductor ${eng(c.value, 'H')}`;
    case 'D': return DIODES[c.part].label;
    case 'Q': return BJTS[c.part].label;
    case 'M': return MOSFETS[c.part].label;
    case 'X': return `Crystal ${eng(c.value, 'Hz')}`;
  }
}
export const LEAD_NAMES: Record<string, string[]> = { D: ['anode', 'cathode'], Q: ['E', 'B', 'C'], M: ['S', 'G', 'D'] };
