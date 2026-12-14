import type { ComponentDef, Wire } from '../types';
import { icPin } from '../layout';

/** Physical net a node belongs to before any wiring (breadboard strips, rails, earth). */
export function baseNet(id: string): string {
  if (id.startsWith('bb:')) {
    const [, c, r] = id.split(':');
    return `col${c}${'abcde'.includes(r) ? 'T' : 'B'}`;
  }
  if (id.startsWith('rail:')) return `rail${id.split(':')[1]}`;
  // FG and scope grounds are tied to mains earth inside the instruments
  if (id === 'fg.gnd' || id === 'scope.ch1.gnd' || id === 'scope.ch2.gnd') return 'EARTH';
  return id;
}

export class Nets {
  parent = new Map<string, string>();
  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let p = this.parent.get(x)!;
    if (p !== x) {
      p = this.find(p);
      this.parent.set(x, p);
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
  /** net of a node id */
  of(id: string) {
    return this.find(baseNet(id));
  }
  same(a: string, b: string) {
    return this.of(a) === this.of(b);
  }
}

export function buildNets(wires: Wire[], comps: ComponentDef[]): Nets {
  const n = new Nets();
  for (const w of wires) n.union(baseNet(w.a), baseNet(w.b));
  // make sure every component lead exists in the map
  for (const c of comps) {
    if (c.kind === 'IC') for (let p = 1; p <= 14; p++) n.find(baseNet(icPin(c, p)));
    else {
      n.find(baseNet(c.a));
      n.find(baseNet(c.b));
    }
  }
  return n;
}
