import { icPins } from './layout';
import type { BjtPart, ComponentDef, DiodePart, ICPart, MosPart } from './types';
import { ROWS, railCol } from './layout';

/** Tinkercad-style "part in hand": what the student picked from the Components drawer */
export type Placing = {
  kind: 'R' | 'C' | 'IC' | 'D' | 'Q' | 'M' | 'X';
  value?: number;
  part?: string;
  orient: 'h' | 'v';
  dragging?: boolean;
  from?: ComponentDef;
};

export function nextId(prefix: string, comps: ComponentDef[]) {
  let i = 1;
  while (comps.some((c) => c.id === `${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}
export const idPrefix = (k: Placing['kind']) => (k === 'IC' ? 'U' : k === 'X' ? 'Y' : k);

type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Plan = DistOmit<ComponentDef, 'id'>;

/** span of two-lead parts in breadboard columns when laid flat */
const SPAN: Record<string, number> = { R: 4, C: 3, D: 4, X: 3 };

/** where the part would land if dropped on `node` (null = not allowed there) */
export function planPlacement(p: Placing, node: string | null, comps: ComponentDef[]): Plan | null {
  if (!node) return null;
  if (p.kind === 'IC') {
    if (node.startsWith('zif:')) {
      const s = Number(node.split(':')[1]);
      if (comps.some((c) => c.kind === 'IC' && c.socket === s)) return null;
      return { kind: 'IC', part: p.part as ICPart, socket: s };
    }
    if (node.startsWith('bb:')) {
      const c = Math.min(Number(node.split(':')[1]), 31 - icPins(p.part as ICPart) / 2);
      return { kind: 'IC', part: p.part as ICPart, pin1: `bb:${c}:f` };
    }
    return null;
  }
  if (p.kind === 'Q' || p.kind === 'M') {
    // three legs in three neighbouring columns of the same row
    if (!node.startsWith('bb:')) return null;
    const [, cs, r] = node.split(':');
    const c = Math.min(Number(cs), 28);
    const [l1, l2, l3] = [0, 1, 2].map((k) => `bb:${c + k}:${r}`);
    return p.kind === 'Q' ? { kind: 'Q', part: (p.part ?? 'SL100') as BjtPart, e: l1, b: l2, c: l3 } : { kind: 'M', part: (p.part ?? 'NMOS') as MosPart, s: l1, g: l2, d: l3 };
  }
  const span = SPAN[p.kind] ?? 3;
  const extra = p.kind === 'D' ? { part: (p.part ?? '1N4007') as DiodePart } : { value: p.value ?? (p.kind === 'R' ? 1000 : p.kind === 'X' ? 1e6 : 100e-9), ...(p.kind === 'X' ? {} : { adjustable: true }) };
  let a: string, b: string;
  if (node.startsWith('bb:')) {
    const [, cs, r] = node.split(':');
    let c = Number(cs);
    if (p.orient === 'h') {
      let c2 = c + span;
      if (c2 > 30) {
        c2 = c;
        c = c - span;
      }
      a = `bb:${c}:${r}`;
      b = `bb:${c2}:${r}`;
    } else {
      const i = ROWS.indexOf(r);
      const i2 = i < 5 ? i + 5 : i - 5; // vertical parts bridge the centre channel
      a = `bb:${c}:${r}`;
      b = `bb:${c}:${ROWS[i2]}`;
    }
  } else if (node.startsWith('rail:')) {
    const [, k, is] = node.split(':');
    a = node;
    b = `bb:${railCol(Number(is))}:${k[0] === 'T' ? 'a' : 'j'}`;
  } else return null;
  return { kind: p.kind, a, b, ...extra } as unknown as Plan;
}

/** orientation of an existing two-lead part */
export function orientOf(c: ComponentDef): 'h' | 'v' {
  if (!('a' in c)) return 'h';
  return c.a.startsWith('bb:') && c.b.startsWith('bb:') && c.a.split(':')[1] === c.b.split(':')[1] ? 'v' : 'h';
}
/** the Placing that would re-create this part (used to move it) */
export function placingFor(c: ComponentDef, dragging?: boolean): Placing {
  switch (c.kind) {
    case 'IC': return { kind: 'IC', part: c.part, orient: 'h', from: c, dragging };
    case 'Q':
    case 'M': return { kind: c.kind, part: c.part, orient: 'h', from: c, dragging };
    case 'D': return { kind: 'D', part: c.part, orient: orientOf(c), from: c, dragging };
    case 'L': return { kind: 'R', value: c.value, orient: orientOf(c), from: c, dragging };
    default: return { kind: c.kind, value: c.value, orient: orientOf(c), from: c, dragging };
  }
}
