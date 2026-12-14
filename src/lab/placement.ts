import type { ComponentDef, IC, ICPart, Passive } from './types';
import { ROWS, railCol } from './layout';

/** Tinkercad-style "part in hand": what the student picked from the parts bin */
export type Placing = { kind: 'R' | 'C' | 'IC'; value?: number; part?: ICPart; orient: 'h' | 'v'; dragging?: boolean; from?: ComponentDef };

export function nextId(prefix: string, comps: ComponentDef[]) {
  let i = 1;
  while (comps.some((c) => c.id === `${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

/** where the part would land if dropped on `node` (null = not allowed there) */
export function planPlacement(p: Placing, node: string | null, comps: ComponentDef[]): Omit<Passive, 'id'> | Omit<IC, 'id'> | null {
  if (!node) return null;
  if (p.kind === 'IC') {
    if (node.startsWith('zif:')) {
      const s = Number(node.split(':')[1]);
      if (comps.some((c) => c.kind === 'IC' && c.socket === s)) return null;
      return { kind: 'IC', part: p.part!, socket: s };
    }
    if (node.startsWith('bb:')) {
      const c = Math.min(Number(node.split(':')[1]), 24);
      return { kind: 'IC', part: p.part!, pin1: `bb:${c}:f` };
    }
    return null;
  }
  const value = p.value ?? (p.kind === 'R' ? 1000 : 100e-9);
  const span = p.kind === 'R' ? 4 : 3;
  if (node.startsWith('bb:')) {
    const [, cs, r] = node.split(':');
    let c = Number(cs);
    if (p.orient === 'h') {
      let c2 = c + span;
      if (c2 > 30) {
        c2 = c;
        c = c - span;
      }
      return { kind: p.kind, value, a: `bb:${c}:${r}`, b: `bb:${c2}:${r}`, adjustable: true };
    }
    const i = ROWS.indexOf(r);
    const i2 = i < 5 ? i + 5 : i - 5; // vertical parts bridge the centre channel
    return { kind: p.kind, value, a: `bb:${c}:${r}`, b: `bb:${c}:${ROWS[i2]}`, adjustable: true };
  }
  if (node.startsWith('rail:')) {
    const [, k, is] = node.split(':');
    return { kind: p.kind, value, a: node, b: `bb:${railCol(Number(is))}:${k[0] === 'T' ? 'a' : 'j'}`, adjustable: true };
  }
  return null;
}
