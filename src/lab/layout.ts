import * as THREE from 'three';
import type { ComponentDef, ICPart } from './types';
import { IC_MODELS, IC_PARTS } from './sim/ics';

// ── instrument value tables ──────────────────────────────────
export const FG_RANGES = [3, 30, 300, 3e3, 30e3, 300e3, 3e6];
export const FG_RANGE_LABEL = ['3', '30', '300', '3K', '30K', '300K', '3M'];
export const VDIV = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
export const TDIV = [0.2e-6, 0.5e-6, 1e-6, 2e-6, 5e-6, 10e-6, 20e-6, 50e-6, 0.1e-3, 0.2e-3, 0.5e-3, 1e-3, 2e-3, 5e-3, 10e-3, 20e-3, 50e-3, 0.1, 0.2];

// ── instrument front-panel specs (u,v in 0..1 of the front face) ──
export type CtlKind = 'knob' | 'bigknob' | 'button' | 'bnc' | 'screen' | 'jack';
export type Ctl = { id: string; kind: CtlKind; u: number; v: number; label?: string; sub?: string; color?: string; ring?: string; w?: number; h?: number };
export type InstSpec = { id: 'scope' | 'fg' | 'rps'; pos: [number, number, number]; rotY: number; tilt: number; size: [number, number, number]; controls: Ctl[] };

const CREAM = '#ece8dc';

export const SCOPE: InstSpec = {
  id: 'scope',
  pos: [-3.5, 0.95, -2.3],
  rotY: 0.16,
  tilt: -0.07,
  size: [3.6, 1.8, 3.0],
  controls: [
    { id: 'scope.screen', kind: 'screen', u: 0.255, v: 0.43, w: 0.4, h: 0.62 },
    { id: 'scope.knob.intensity', kind: 'knob', u: 0.07, v: 0.91, label: 'Intensity' },
    { id: 'scope.knob.focus', kind: 'knob', u: 0.19, v: 0.91, label: 'Focus' },
    { id: 'scope.btn.power', kind: 'button', u: 0.565, v: 0.09, color: '#f29a1c', w: 0.03, h: 0.07 },
    { id: 'scope.btn.x10', kind: 'button', u: 0.62, v: 0.1, label: 'X10', color: CREAM },
    { id: 'scope.btn.xy', kind: 'button', u: 0.66, v: 0.1, label: 'XY', color: CREAM },
    { id: 'scope.btn.chsel', kind: 'button', u: 0.7, v: 0.1, label: 'CH1/2', sub: 'Trig 1/2', color: CREAM },
    { id: 'scope.btn.mono', kind: 'button', u: 0.74, v: 0.1, label: 'Mono', sub: 'Dual', color: CREAM },
    { id: 'scope.btn.slope', kind: 'button', u: 0.885, v: 0.1, label: '+/−', color: CREAM },
    { id: 'scope.btn.autolevel', kind: 'button', u: 0.94, v: 0.1, label: 'Auto', sub: 'Level', color: CREAM },
    { id: 'scope.btn.comptest', kind: 'button', u: 0.575, v: 0.32, label: 'Comp. Tester', color: CREAM },
    { id: 'scope.knob.xshift', kind: 'knob', u: 0.66, v: 0.31, label: 'X Shift' },
    { id: 'scope.knob.tbvar', kind: 'knob', u: 0.8, v: 0.31, label: 'TB Var', sub: 'Cal' },
    { id: 'scope.knob.level', kind: 'knob', u: 0.955, v: 0.34, label: 'Level' },
    { id: 'scope.knob.yshift1', kind: 'knob', u: 0.575, v: 0.52, label: 'Y Shift 1' },
    { id: 'scope.lcd', kind: 'screen', u: 0.84, v: 0.47, w: 0.1, h: 0.14 },
    { id: 'scope.knob.yshift2', kind: 'knob', u: 0.955, v: 0.5, label: 'Y Shift 2' },
    { id: 'scope.btn.invert2', kind: 'button', u: 0.955, v: 0.64, label: 'Invert CH2', color: CREAM },
    { id: 'scope.knob.ch1', kind: 'bigknob', u: 0.66, v: 0.75, label: 'CH1', color: '#2f86c9' },
    { id: 'scope.knob.ch2', kind: 'bigknob', u: 0.765, v: 0.75, label: 'CH2', color: '#2f9a4e' },
    { id: 'scope.knob.timediv', kind: 'bigknob', u: 0.87, v: 0.75, label: 'Time/Div', color: '#d23a2f' },
    { id: 'scope.bnc.ch1', kind: 'bnc', u: 0.575, v: 0.89, label: 'CH1(Y)', ring: '#2f86c9' },
    { id: 'scope.btn.ch1gnd', kind: 'button', u: 0.635, v: 0.9, label: 'Gnd', color: CREAM },
    { id: 'scope.btn.ch1acdc', kind: 'button', u: 0.675, v: 0.9, label: 'AC', sub: 'DC', color: CREAM },
    { id: 'scope.btn.ch2acdc', kind: 'button', u: 0.745, v: 0.9, label: 'AC', sub: 'DC', color: CREAM },
    { id: 'scope.btn.ch2gnd', kind: 'button', u: 0.785, v: 0.9, label: 'Gnd', color: CREAM },
    { id: 'scope.bnc.ch2', kind: 'bnc', u: 0.85, v: 0.89, label: 'CH2(X)', ring: '#2f9a4e' },
  ],
};

export const FG: InstSpec = {
  id: 'fg',
  pos: [2.4, 0.72, -2.5],
  rotY: -0.14,
  tilt: -0.1,
  size: [3.0, 1.25, 2.5],
  controls: [
    { id: 'fg.btn.power', kind: 'button', u: 0.1, v: 0.4, color: '#f29a1c', w: 0.045, h: 0.1, label: 'Power' },
    { id: 'fg.lcd', kind: 'screen', u: 0.43, v: 0.47, w: 0.3, h: 0.3 },
    { id: 'fg.knob.duty', kind: 'knob', u: 0.68, v: 0.27, label: 'Duty Cycle' },
    { id: 'fg.knob.freq', kind: 'knob', u: 0.79, v: 0.22, label: 'Frequency', sub: 'Variable' },
    { id: 'fg.knob.amp', kind: 'knob', u: 0.91, v: 0.18, label: 'Amplitude', sub: 'Variable' },
    { id: 'fg.knob.offset', kind: 'knob', u: 0.91, v: 0.44, label: 'DC Offset', sub: 'Off' },
    { id: 'fg.bnc.ext', kind: 'bnc', u: 0.71, v: 0.56, label: 'External', sub: 'Counter' },
    { id: 'fg.bnc.out', kind: 'bnc', u: 0.92, v: 0.68, label: 'Output 50Ω', sub: '20Vpp', ring: '#222' },
    { id: 'fg.bnc.fm', kind: 'bnc', u: 0.12, v: 0.8, label: 'FM Input', sub: 'max 2Vpp' },
    { id: 'fg.btn.range', kind: 'button', u: 0.33, v: 0.83, label: 'Frequency', sub: 'Range (Hz)', color: '#f3f1ea' },
    { id: 'fg.btn.function', kind: 'button', u: 0.42, v: 0.79, label: 'Function', color: '#f2cf1d' },
    { id: 'fg.btn.mod', kind: 'button', u: 0.51, v: 0.75, label: 'Modulation', color: '#ee7a22' },
    { id: 'fg.btn.atten', kind: 'button', u: 0.6, v: 0.71, label: 'Atten', color: '#d8262a' },
    { id: 'fg.btn.menu', kind: 'button', u: 0.69, v: 0.68, label: 'Menu', color: '#6b2f8f' },
  ],
};

export const RPS: InstSpec = {
  id: 'rps',
  pos: [6.7, 0.72, -2.6],
  rotY: -0.3,
  tilt: -0.08,
  size: [2.8, 1.25, 2.3],
  controls: [
    { id: 'rps.btn.power', kind: 'button', u: 0.08, v: 0.3, color: '#f29a1c', w: 0.05, h: 0.12, label: 'Power' },
    { id: 'rps.lcd', kind: 'screen', u: 0.4, v: 0.3, w: 0.46, h: 0.3 },
    { id: 'rps.knob.a', kind: 'knob', u: 0.27, v: 0.74, label: 'Voltage A', sub: '0–30 V' },
    { id: 'rps.knob.b', kind: 'knob', u: 0.53, v: 0.74, label: 'Voltage B', sub: '0–30 V' },
    { id: 'rps.jack.a+', kind: 'jack', u: 0.76, v: 0.5, color: '#c62828', label: 'A +' },
    { id: 'rps.jack.a-', kind: 'jack', u: 0.9, v: 0.5, color: '#1b1b1b', label: 'A −' },
    { id: 'rps.jack.b+', kind: 'jack', u: 0.76, v: 0.82, color: '#c62828', label: 'B +' },
    { id: 'rps.jack.b-', kind: 'jack', u: 0.9, v: 0.82, color: '#1b1b1b', label: 'B −' },
  ],
};
/** ammeter: a small panel meter lying on the bench */
export const AM = { center: new THREE.Vector3(-6.6, 0, 0.9), size: [1.3, 0.55, 1.05] as [number, number, number] };

export function instMatrix(s: InstSpec) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(...s.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(s.tilt, s.rotY, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  return m;
}
/** local position of a control on the front face (z just in front of face) */
export function ctlLocal(s: InstSpec, c: { u: number; v: number }, dz = 0.02) {
  const [w, h, d] = s.size;
  return new THREE.Vector3((c.u - 0.5) * w, (0.5 - c.v) * h, d / 2 + dz);
}

// ── breadboard ───────────────────────────────────────────────
export const BB = { center: new THREE.Vector3(0.2, 0, 1.55), pitch: 0.11, cols: 30, top: 0.11 };
export const ROWS = 'abcdefghij';
export function bbCol(c: number) {
  return BB.center.x + (c - 15.5) * BB.pitch;
}
export function bbRowZ(r: string) {
  const i = ROWS.indexOf(r);
  return BB.center.z + (i < 5 ? -0.15 - (4 - i) * BB.pitch : 0.15 + (i - 5) * BB.pitch);
}
export const RAIL_Z: Record<string, number> = { 'T-': -1.0, 'T+': -0.88, 'B+': 0.88, 'B-': 1.0 };
export function railCol(i: number) {
  return 2 + Math.floor((i - 1) / 5) * 6 + ((i - 1) % 5);
}
export function colToRail(c: number) {
  const g = Math.floor((c - 2) / 6), k = (c - 2) % 6;
  if (c < 2 || k > 4 || g > 4) return null;
  return g * 5 + k + 1;
}

// ── digital IC trainer kit (Micro Logic ML-5551 style, 16-pin ZIF sockets) ──
// Panel-local coordinates: x left→right, z back→front, origin at the panel centre.
export const TR = { center: new THREE.Vector3(0, 0, 0.7), size: [8.4, 0.3, 5.6] as [number, number, number] };
export const trTop = TR.size[1] + 0.012;
export const trP = (x: number, z: number, y = trTop) => new THREE.Vector3(TR.center.x + x, y, TR.center.z + z);
export const N_ZIF = 8;
export const ZIF_PITCH = 0.15;
export const ZIF_HALF = 0.36; // banana sockets either side of the socket centre
/** centre x and pin-1 z of ZIF socket s (1–8) */
export const zifGeom = (s: number) => ({ cx: -3.15 + ((s - 1) % 4) * 2.1, z1: (s <= 4 ? -1.02 : 0.4) });
export const BCD_X = (i: number) => -3.85 + (i - 1) * 0.3;
export const LED_X = (i: number) => -1.25 + (i - 1) * 0.34;
export const SW_X = (i: number) => 0.25 + (i - 1) * 0.32;
export const CLK_X = (i: number) => -2.85 + (i - 1) * 0.4;
export const PULSE_BTN = trP(-0.95, 2.22, TR.size[1]);
const TR_NODES: Record<string, THREE.Vector3> = {
  'tr.5v': trP(-3.85, 2.0),
  'tr.5v.2': trP(-3.85, 2.38),
  'tr.gnd': trP(-3.45, 2.0),
  'tr.gnd.2': trP(-3.45, 2.38),
  'tr.clk1': trP(CLK_X(1), 2.22),
  'tr.clk10': trP(CLK_X(2), 2.22),
  'tr.clk100': trP(CLK_X(3), 2.22),
  'tr.clk1k': trP(CLK_X(4), 2.22),
  'tr.pls': trP(-0.45, 2.02),
  'tr.plsn': trP(-0.45, 2.42),
};
for (let i = 1; i <= 16; i++) TR_NODES[`tr.led${i}`] = trP(LED_X(i), -1.62);
for (let i = 1; i <= 12; i++) TR_NODES[`tr.sw${i}`] = trP(SW_X(i), 1.86);
for (let i = 1; i <= 4; i++) TR_NODES[`tr.bcd${i}`] = trP(BCD_X(i), -1.62);
for (let s = 1; s <= N_ZIF; s++) {
  const { cx, z1 } = zifGeom(s);
  for (let p = 1; p <= 16; p++) {
    const left = p <= 8;
    TR_NODES[`zif:${s}:${p}`] = trP(cx + (left ? -ZIF_HALF : ZIF_HALF), z1 + (left ? p - 1 : 16 - p) * ZIF_PITCH);
  }
}
export const TR_NODE_IDS = Object.keys(TR_NODES);
export const SWITCH_POS = (i: number) => trP(SW_X(i), 2.3, TR.size[1]);
export const LED_POS = (i: number) => trP(LED_X(i), -2.02, TR.size[1] + 0.01);

// ── clip leads on the bench ─────────────────────────────────
// ── digital multimeter (flat on the bench, yellow holster) ────
export const DMM = { center: new THREE.Vector3(-3.9, 0, 2.0), size: [1.2, 0.17, 2.0] as [number, number, number] };
export const dmmXZ = (u: number, v: number, y = DMM.size[1]) => new THREE.Vector3(DMM.center.x + (u - 0.5) * DMM.size[0], y, DMM.center.z + (v - 0.5) * DMM.size[2]);
export const DMM_MODES = ['OFF', 'DCV', 'ACV', 'OHM', 'CONT'] as const;
export type DmmMode = (typeof DMM_MODES)[number];
export const DMM_MODE_LABEL: Record<DmmMode, string> = { OFF: 'OFF', DCV: 'V⎓', ACV: 'V~', OHM: 'Ω', CONT: '·)))' };
export const DMM_DIAL = dmmXZ(0.5, 0.57);
export const DMM_JACK = { com: dmmXZ(0.3, 0.9), v: dmmXZ(0.7, 0.9) };

const rpsJack = (id: string) => {
  const c = RPS.controls.find((x) => x.id === id)!;
  return ctlLocal(RPS, c, 0.06).applyMatrix4(instMatrix(RPS));
};
export const CLIPS: Record<string, { pos: THREE.Vector3; color: string; from: string; label: string; fromPos?: THREE.Vector3 }> = {
  'rps.a+': { pos: new THREE.Vector3(5.45, 0.05, -0.75), color: '#c62828', from: 'rps', fromPos: rpsJack('rps.jack.a+'), label: 'Power supply A + (red clip)' },
  'rps.a-': { pos: new THREE.Vector3(5.85, 0.05, -0.68), color: '#1b1b1b', from: 'rps', fromPos: rpsJack('rps.jack.a-'), label: 'Power supply A − (black clip)' },
  'rps.b+': { pos: new THREE.Vector3(6.6, 0.05, -0.85), color: '#c62828', from: 'rps', fromPos: rpsJack('rps.jack.b+'), label: 'Power supply B + (red clip)' },
  'rps.b-': { pos: new THREE.Vector3(7.0, 0.05, -0.8), color: '#1b1b1b', from: 'rps', fromPos: rpsJack('rps.jack.b-'), label: 'Power supply B − (black clip)' },
  'am.+': { pos: new THREE.Vector3(-6.85, 0.05, 2.05), color: '#c62828', from: 'am', fromPos: new THREE.Vector3(-6.85, 0.6, 1.23), label: 'Ammeter + (red clip)' },
  'am.-': { pos: new THREE.Vector3(-6.35, 0.05, 2.15), color: '#1b1b1b', from: 'am', fromPos: new THREE.Vector3(-6.35, 0.6, 1.23), label: 'Ammeter − (black clip)' },
  'dmm.v': { pos: new THREE.Vector3(-2.75, 0.05, 2.85), color: '#c62828', from: 'dmm', fromPos: DMM_JACK.v, label: 'Multimeter red lead (VΩ)' },
  'dmm.com': { pos: new THREE.Vector3(-2.75, 0.05, 3.35), color: '#1b1b1b', from: 'dmm', fromPos: DMM_JACK.com, label: 'Multimeter black lead (COM)' },
  'fg.out': { pos: new THREE.Vector3(2.75, 0.05, -0.55), color: '#c62828', from: 'fg.bnc.out', label: 'FG output (red clip)' },
  'fg.gnd': { pos: new THREE.Vector3(3.2, 0.05, -0.45), color: '#1b1b1b', from: 'fg.bnc.out', label: 'FG ground (black clip)' },
  'scope.ch1': { pos: new THREE.Vector3(-3.6, 0.05, -0.35), color: '#2f86c9', from: 'scope.bnc.ch1', label: 'CH1 probe tip' },
  'scope.ch1.gnd': { pos: new THREE.Vector3(-3.2, 0.05, -0.25), color: '#1b1b1b', from: 'scope.bnc.ch1', label: 'CH1 ground clip' },
  'scope.ch2': { pos: new THREE.Vector3(-2.55, 0.05, -0.3), color: '#2f9a4e', from: 'scope.bnc.ch2', label: 'CH2 probe tip' },
  'scope.ch2.gnd': { pos: new THREE.Vector3(-2.15, 0.05, -0.2), color: '#1b1b1b', from: 'scope.bnc.ch2', label: 'CH2 ground clip' },
};

// ── IC pin geometry ──────────────────────────────────────────
/** node id of an IC pin: a ZIF-socket banana socket on the trainer, or a breadboard hole.
 *  A 14-pin IC sits at the pin-1 end of a 16-pin socket, so its pins 8–14 land on socket pins 10–16. */
export function icPin(ic: { part?: ICPart; pin1?: string; socket?: number }, pin: number) {
  const n = icPins(ic.part);
  if (ic.socket) return `zif:${ic.socket}:${n === 14 && pin > 7 ? pin + 2 : pin}`;
  return icPinHole(ic.pin1!, pin, n);
}
export function icPinHole(pin1: string, pin: number, n = 14) {
  const col = Number(pin1.split(':')[1]);
  const h = n / 2;
  return pin <= h ? `bb:${col + pin - 1}:f` : `bb:${col + n - pin}:e`;
}
export const icPins = (part?: ICPart) => (part ? IC_MODELS[part]?.pins ?? 14 : 14);
export const IC_NAME = Object.fromEntries(IC_PARTS.map((p) => [p, IC_MODELS[p].name])) as Record<ICPart, string>;
/** which IC pin (if any) sits on a ZIF banana socket */
export function zifPinInfo(id: string, comps: ComponentDef[]) {
  const [, sk, sp] = id.split(':');
  const ic = comps.find((c): c is Extract<ComponentDef, { kind: 'IC' }> => c.kind === 'IC' && c.socket === Number(sk));
  if (!ic) return null;
  const n = icPins(ic.part), p = Number(sp);
  const pin = n === 14 ? (p <= 7 ? p : p >= 10 ? p - 2 : 0) : p;
  if (!pin) return { ic, pin: 0, name: 'unused (14-pin IC)' };
  return { ic, pin, name: IC_MODELS[ic.part].pinNames[pin - 1] };
}

// ── movable instruments ─────────────────────────────────────
export type InstKey = 'scope' | 'fg' | 'rps' | 'dmm' | 'am';
/** current displacement of each instrument from its home position (kept in step with the store) */
export const INST_OFF: Record<InstKey, THREE.Vector3> = { scope: new THREE.Vector3(), fg: new THREE.Vector3(), rps: new THREE.Vector3(), dmm: new THREE.Vector3(), am: new THREE.Vector3() };
export function instBase(k: InstKey): THREE.Vector3 {
  if (k === 'dmm') return DMM.center.clone();
  if (k === 'am') return AM.center.clone();
  const s = k === 'scope' ? SCOPE : k === 'fg' ? FG : RPS;
  return new THREE.Vector3(s.pos[0], 0, s.pos[2]);
}
/** which instrument a clip lead belongs to */
export function instOfClip(id: string): InstKey {
  const k = id.split('.')[0];
  return (k === 'scope' || k === 'fg' || k === 'rps' || k === 'dmm' || k === 'am' ? k : 'scope') as InstKey;
}

// ── world position of any node / control / component ─────────
const tmp = new THREE.Vector3();
export function nodePos(id: string): THREE.Vector3 | null {
  if (id.startsWith('bb:')) {
    const [, c, r] = id.split(':');
    return new THREE.Vector3(bbCol(Number(c)), BB.top, bbRowZ(r));
  }
  if (id.startsWith('rail:')) {
    const [, k, i] = id.split(':');
    return new THREE.Vector3(bbCol(railCol(Number(i))), BB.top, BB.center.z + RAIL_Z[k]);
  }
  if (CLIPS[id]) return CLIPS[id].pos.clone().add(INST_OFF[instOfClip(id)]);
  if (TR_NODES[id]) return TR_NODES[id].clone();
  return null;
}

export function targetPos(id: string, comps: ComponentDef[]): THREE.Vector3 | null {
  const n = nodePos(id);
  if (n) return n;
  if (id.startsWith('comp:')) {
    const c = comps.find((x) => x.id === id.slice(5));
    if (!c) return null;
    if (c.kind === 'IC') {
      const n = icPins(c.part);
      const a = nodePos(icPin(c, 1))!, b = nodePos(icPin(c, n / 2 + 1))!;
      return a.add(b).multiplyScalar(0.5).setY(c.socket ? TR.size[1] + 0.15 : 0.3);
    }
    const ls = 'a' in c ? [c.a, c.b] : c.kind === 'Q' ? [c.e, c.c] : [c.s, c.d];
    const a = nodePos(ls[0])!, b = nodePos(ls[1])!;
    return a.add(b).multiplyScalar(0.5).setY(0.3);
  }
  if (id.startsWith('tr.swbtn')) return SWITCH_POS(Number(id.slice(8)));
  if (id === 'tr.pulsebtn') return PULSE_BTN.clone();
  if (id.startsWith('tr.ledlamp')) return LED_POS(Number(id.slice(10)));
  if (id === 'dmm.dial') return DMM_DIAL.clone().add(INST_OFF.dmm);
  for (const s of [SCOPE, FG, RPS]) {
    const c = s.controls.find((x) => x.id === id);
    if (c) return ctlLocal(s, c, 0.06).applyMatrix4(instMatrix(s)).add(INST_OFF[s.id]);
  }
  return null;
}

export function nodeLabel(id: string, comps?: ComponentDef[]): string {
  if (id.startsWith('bb:')) {
    const [, c, r] = id.split(':');
    return `Breadboard ${c}${r}`;
  }
  if (id.startsWith('rail:')) {
    const [, k] = id.split(':');
    return `${k[0] === 'T' ? 'Top' : 'Bottom'} rail ${k[1] === '+' ? '+ (red)' : '− (blue)'}`;
  }
  if (CLIPS[id]) return CLIPS[id].label;
  const m: Record<string, string> = {
    'tr.5v': 'Trainer +5 V',
    'tr.5v.2': 'Trainer +5 V',
    'tr.gnd': 'Trainer GND',
    'tr.gnd.2': 'Trainer GND',
    'tr.clk1': 'Clock output 1 Hz',
    'tr.clk10': 'Clock output 10 Hz',
    'tr.clk100': 'Clock output 100 Hz',
    'tr.clk1k': 'Clock output 1 kHz',
    'tr.pls': 'Pulser P (HIGH while the button is pressed)',
    'tr.plsn': 'Pulser P̅ (LOW while the button is pressed)',
    'tr.pulsebtn': 'Pulser push-button',
  };
  if (m[id]) return m[id];
  if (id.startsWith('tr.sw')) return `Logic switch S${id.slice(5)} output`;
  if (id.startsWith('tr.led')) return `Logic indicator L${id.slice(6)} input`;
  if (id.startsWith('tr.bcd')) return `7-segment BCD input ${'ABCD'[Number(id.slice(6)) - 1]}`;
  if (id.startsWith('zif:')) {
    const [, sk, p] = id.split(':');
    const info = comps ? zifPinInfo(id, comps) : null;
    if (info) return info.pin ? `IC ${sk} (${info.ic.part}) pin ${info.pin} · ${info.name}` : `IC ${sk} socket pin ${p} · ${info.name}`;
    return `IC socket ${sk} pin ${p}`;
  }
  return id;
}

export { tmp };
