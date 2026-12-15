// Micro Logic ML-5551-style digital IC trainer: 8 × 16-pin ZIF sockets with banana-socket
// pins, 16 logic indicators, 12 logic switches, BCD-to-7-segment display, +5 V / GND,
// clock outputs (1 Hz, 10 Hz, 100 Hz, 1 kHz) and a pulser push-button.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useLab, sim } from '../lab/store';
import type { IC } from '../lab/types';
import { BCD_X, CLK_X, LED_POS, LED_X, N_ZIF, PULSE_BTN, SWITCH_POS, SW_X, TR, TR_NODE_IDS, ZIF_HALF, ZIF_PITCH, icPin, icPins, nodePos, trP, zifGeom } from '../lab/layout';
import { IC_MODELS } from '../lab/sim/ics';
import { logic, CLOCKS } from '../lab/sim/logic';
import { hitMat, icLabel, isNode, lead, nodeEvents, pressPart } from './Bench';

const W = 2400, H = 1600; // panel texture, same aspect as TR.size (8.4 × 5.6)
const U = (x: number) => ((x + TR.size[0] / 2) / TR.size[0]) * W;
const V = (z: number) => ((z + TR.size[2] / 2) / TR.size[2]) * H;

function panelTexture() {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#eceeed';
  c.fillRect(0, 0, W, H);
  const box = (x0: number, z0: number, x1: number, z1: number, title: string) => {
    c.strokeStyle = '#7f8d99';
    c.lineWidth = 4;
    c.strokeRect(U(x0), V(z0), U(x1) - U(x0), V(z1) - V(z0));
    c.font = 'bold 30px Arial';
    const tw = c.measureText(title).width;
    c.fillStyle = '#eceeed';
    c.fillRect(U(x0) + 18, V(z0) - 18, tw + 20, 36);
    c.fillStyle = '#23303c';
    c.textAlign = 'left';
    c.fillText(title, U(x0) + 28, V(z0) + 11);
  };
  const txt = (s: string, x: number, z: number, size = 26, col = '#23303c', bold = true) => {
    c.fillStyle = col;
    c.font = `${bold ? 'bold ' : ''}${size}px Arial`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(s, U(x), V(z));
    c.textBaseline = 'alphabetic';
  };
  // header strip
  c.fillStyle = '#d7dee4';
  c.fillRect(0, 0, W, V(-2.38));
  c.fillStyle = '#1e3f7a';
  c.font = 'italic bold 54px Arial';
  c.textAlign = 'left';
  c.fillText('Micro Logic', U(-4.05), V(-2.5));
  txt('DIGITAL IC TRAINER', 0, -2.58, 64);
  c.fillStyle = '#c62828';
  c.font = 'bold 56px Arial';
  c.textAlign = 'right';
  c.fillText('ML-5551', U(4.05), V(-2.5));

  box(-4.08, -2.28, -1.55, -1.38, 'BCD TO 7 SEGMENT');
  ['A', 'B', 'C', 'D'].forEach((l, i) => txt(l, BCD_X(i + 1), -1.86, 30));
  txt('A = LSB', -3.4, -2.08, 22, '#55616c', false);
  box(-1.45, -2.28, 4.08, -1.38, 'LOGIC INDICATORS');
  for (let i = 1; i <= 16; i++) txt(`L${i}`, LED_X(i), -1.82, 24);

  box(-4.08, -1.32, 4.08, 1.56, 'IC SOCKETS  ·  notch / lever end = pin 1  ·  14-pin ICs sit at the pin-1 end');
  for (let s = 1; s <= N_ZIF; s++) {
    const { cx, z1 } = zifGeom(s);
    txt(`IC ${s}`, cx, z1 - 0.19, 30);
    for (let p = 1; p <= 16; p++) {
      const left = p <= 8;
      const z = z1 + (left ? p - 1 : 16 - p) * ZIF_PITCH;
      txt(String(p), cx + (left ? -ZIF_HALF - 0.17 : ZIF_HALF + 0.17), z, 22, '#3b4a57');
    }
  }

  box(-4.08, 1.66, -3.2, 2.7, 'DC POWER');
  txt('+5V', -3.85, 1.83, 24, '#b71c1c');
  txt('GND', -3.45, 1.83, 24);
  box(-3.1, 1.66, -1.38, 2.7, 'CLOCK');
  CLOCKS.forEach(([, , l], i) => txt(l, CLK_X(i + 1), 2.0, 22));
  txt('TTL square wave', -2.25, 2.55, 20, '#55616c', false);
  box(-1.28, 1.66, -0.12, 2.7, 'PULSER');
  txt('P', -0.25, 2.02, 26);
  txt('P̅', -0.25, 2.42, 26);
  txt('press', -0.95, 2.55, 20, '#55616c', false);
  box(-0.02, 1.66, 4.08, 2.7, 'LOGIC SWITCHES');
  for (let i = 1; i <= 12; i++) txt(`S${i}`, SW_X(i), 2.6, 22);
  txt('UP = 1', 3.75, 1.88, 18, '#55616c', false);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const sockColor = (id: string) =>
  id.startsWith('zif:') ? '#1f5fbf'
  : id.startsWith('tr.5v') || id.startsWith('tr.led') ? '#c62828'
  : id.startsWith('tr.gnd') ? '#1b1b1b'
  : id.startsWith('tr.sw') || id.startsWith('tr.pls') ? '#2f8a3e'
  : '#e0b000';

function Socket({ id }: { id: string }) {
  const p = nodePos(id)!;
  const onNet = useLab((s) => isNode(s.hovered) && s.hovered !== id && sim(s).nets.same(s.hovered!, id));
  const col = onNet ? '#f2b705' : sockColor(id);
  return (
    <group position={[p.x, TR.size[1], p.z]} {...nodeEvents(id)}>
      <mesh position={[0, 0.03, 0]} material={hitMat}>
        <cylinderGeometry args={[0.07, 0.07, 0.12, 10]} />
      </mesh>
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.046, 0.05, 0.03, 16]} />
        <meshStandardMaterial color={col} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.019, 0.019, 0.004, 10]} />
        <meshStandardMaterial color="#111" />
      </mesh>
    </group>
  );
}

function Zif({ s }: { s: number }) {
  const { cx, z1 } = zifGeom(s);
  const len = 7 * ZIF_PITCH + 0.16;
  const p = trP(cx, z1 + 3.5 * ZIF_PITCH, TR.size[1]);
  return (
    <group position={p}>
      <mesh position={[0, 0.035, 0]} castShadow>
        <boxGeometry args={[0.36, 0.07, len]} />
        <meshStandardMaterial color="#2f8a3e" roughness={0.5} />
      </mesh>
      {/* contact slots */}
      {Array.from({ length: 16 }, (_, i) => {
        const left = i < 8;
        const k = left ? i : 15 - i;
        return (
          <mesh key={i} position={[left ? -0.11 : 0.11, 0.072, -len / 2 + 0.08 + k * ZIF_PITCH]}>
            <boxGeometry args={[0.05, 0.004, 0.035]} />
            <meshStandardMaterial color="#173f1f" />
          </mesh>
        );
      })}
      {/* lever at the pin-1 end */}
      <mesh position={[0.2, 0.11, -len / 2 + 0.04]} rotation={[0, 0, -0.25]} material={lead}>
        <cylinderGeometry args={[0.014, 0.014, 0.2, 8]} />
      </mesh>
    </group>
  );
}

/** an IC sitting in a ZIF socket, with its pin names printed beside the banana sockets */
function SocketIC({ c }: { c: IC }) {
  const sel = useLab((s) => s.selectedComp === c.id);
  const tex = useMemo(() => icLabel(c.part), [c.part]);
  const m = IC_MODELS[c.part];
  const n = icPins(c.part);
  const { cx, z1 } = zifGeom(c.socket!);
  const len = (n / 2 - 1) * ZIF_PITCH + 0.14;
  const names = useMemo(() => {
    const mk = (side: 'L' | 'R') => {
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 1024;
      const g = cv.getContext('2d')!;
      g.font = 'bold 40px Arial';
      g.textBaseline = 'middle';
      g.textAlign = side === 'L' ? 'right' : 'left';
      for (let i = 0; i < 8; i++) {
        const sockPin = side === 'L' ? i + 1 : 16 - i;
        const pin = n === 14 ? (sockPin <= 7 ? sockPin : sockPin >= 10 ? sockPin - 2 : 0) : sockPin;
        if (!pin) continue;
        const nm = m.pinNames[pin - 1];
        g.fillStyle = nm === 'VCC' ? '#c62828' : nm === 'GND' ? '#111' : '#0b3d91';
        g.fillText(nm, side === 'L' ? 124 : 4, 64 + i * 128);
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { L: mk('L'), R: mk('R') };
  }, [c.part]);
  return (
    <group
      onPointerDown={pressPart(c.id)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        useLab.getState().set({ selectedComp: c.id, selectedWire: null });
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        useLab.getState().set({ hovered: `comp:${c.id}` });
      }}
      onPointerOut={() => useLab.getState().set({ hovered: null })}
    >
      <mesh position={trP(cx, z1 + len / 2 - 0.07, TR.size[1] + 0.1)} castShadow>
        <boxGeometry args={[0.2, 0.05, len]} />
        <meshStandardMaterial color="#1b1b1d" roughness={0.5} emissive={sel ? '#3a2a00' : '#000'} />
      </mesh>
      <mesh position={trP(cx, z1 + len / 2 - 0.07, TR.size[1] + 0.126)} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <planeGeometry args={[len, 0.19]} />
        <meshStandardMaterial map={tex} roughness={0.5} />
      </mesh>
      {/* pin names between the socket and the banana sockets */}
      <mesh position={trP(cx - 0.235, z1 + 3.5 * ZIF_PITCH, TR.size[1] + 0.074)} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.15, 8 * ZIF_PITCH]} />
        <meshBasicMaterial map={names.L} transparent />
      </mesh>
      <mesh position={trP(cx + 0.235, z1 + 3.5 * ZIF_PITCH, TR.size[1] + 0.074)} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.15, 8 * ZIF_PITCH]} />
        <meshBasicMaterial map={names.R} transparent />
      </mesh>
    </group>
  );
}

const SEG: Record<number, string> = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function SevenSeg() {
  const mats = useRef<Record<string, THREE.MeshStandardMaterial>>({});
  const o = trP(-2.25, -1.86, TR.size[1] + 0.012);
  useFrame(() => {
    const v = logic.result.bcd;
    const on = v !== null && v <= 9 ? SEG[v] : '';
    for (const [k, mat] of Object.entries(mats.current)) {
      const lit = on.includes(k);
      mat.color.set(lit ? '#ff3b2f' : '#3a1210');
      mat.emissive.set(lit ? '#ff2a1a' : '#000');
      mat.emissiveIntensity = lit ? 2 : 0;
    }
  });
  const seg: [string, number, number, number, number][] = [
    ['a', 0, -0.2, 0.17, 0.04], ['g', 0, 0, 0.17, 0.04], ['d', 0, 0.2, 0.17, 0.04],
    ['f', -0.1, -0.1, 0.04, 0.17], ['b', 0.1, -0.1, 0.04, 0.17], ['e', -0.1, 0.1, 0.04, 0.17], ['c', 0.1, 0.1, 0.04, 0.17],
  ];
  return (
    <group position={o}>
      <mesh position={[0, -0.004, 0]}>
        <boxGeometry args={[0.42, 0.012, 0.6]} />
        <meshStandardMaterial color="#141414" />
      </mesh>
      {seg.map(([k, x, z, w, d]) => (
        <mesh key={k} position={[x, 0.005, z]}>
          <boxGeometry args={[w, 0.006, d]} />
          <meshStandardMaterial ref={(m) => m && (mats.current[k] = m)} color="#3a1210" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Lamp({ pos, idx }: { pos: THREE.Vector3; idx: number | 'clk' }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    const lvl = idx === 'clk' ? logic.clockValue(1) : logic.result.ledLevel[idx] ?? 0;
    if (!mat.current) return;
    mat.current.color.set(lvl > 0.02 ? '#ff3b2f' : '#5a1512');
    mat.current.emissive.set('#ff2a1a');
    mat.current.emissiveIntensity = 2.4 * lvl;
  });
  return (
    <mesh position={pos}>
      <sphereGeometry args={[idx === 'clk' ? 0.045 : 0.07, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial ref={mat} color="#5a1512" toneMapped={false} />
    </mesh>
  );
}

function Toggle({ i }: { i: number }) {
  const on = useLab((s) => s.switches[i - 1]);
  return (
    <group
      position={SWITCH_POS(i)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        useLab.getState().toggleSwitch(i - 1);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        useLab.getState().set({ hovered: `tr.swbtn${i}` });
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        useLab.getState().set({ hovered: null });
        document.body.style.cursor = '';
      }}
    >
      <mesh position={[0, 0.07, 0]} material={hitMat}>
        <boxGeometry args={[0.24, 0.18, 0.4]} />
      </mesh>
      <mesh position={[0, 0.025, 0]}>
        <boxGeometry args={[0.16, 0.05, 0.28]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh position={[0, 0.11, on ? -0.05 : 0.05]} rotation={[on ? -0.5 : 0.5, 0, 0]} material={lead}>
        <cylinderGeometry args={[0.025, 0.032, 0.18, 10]} />
      </mesh>
    </group>
  );
}

function PulseButton() {
  const down = useLab((s) => s.pulse);
  const release = () => {
    useLab.getState().setPulse(false);
    window.removeEventListener('pointerup', release);
  };
  return (
    <group
      position={PULSE_BTN}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        useLab.getState().setPulse(true);
        window.addEventListener('pointerup', release);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        useLab.getState().set({ hovered: 'tr.pulsebtn' });
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        useLab.getState().set({ hovered: null });
        document.body.style.cursor = '';
      }}
    >
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[0.34, 0.06, 0.34]} />
        <meshStandardMaterial color="#2a2a2a" />
      </mesh>
      <mesh position={[0, down ? 0.07 : 0.1, 0]}>
        <cylinderGeometry args={[0.11, 0.11, 0.08, 24]} />
        <meshStandardMaterial color="#d23b2f" roughness={0.4} />
      </mesh>
    </group>
  );
}

/** advances the trainer's clocks in real time */
function LogicClock() {
  useFrame((_, dt) => logic.tick(dt));
  return null;
}

export function Trainer() {
  const tex = useMemo(panelTexture, []);
  const comps = useLab((s) => s.comps);
  const ics = comps.filter((c): c is IC => c.kind === 'IC' && !!c.socket);
  return (
    <group>
      <mesh position={[TR.center.x, TR.size[1] / 2, TR.center.z]} castShadow receiveShadow>
        <boxGeometry args={TR.size} />
        <meshStandardMaterial attach="material-0" color="#c9ced1" />
        <meshStandardMaterial attach="material-1" color="#c9ced1" />
        <meshStandardMaterial attach="material-2" map={tex} roughness={0.7} />
        <meshStandardMaterial attach="material-3" color="#c9ced1" />
        <meshStandardMaterial attach="material-4" color="#c9ced1" />
        <meshStandardMaterial attach="material-5" color="#c9ced1" />
      </mesh>
      {TR_NODE_IDS.map((id) => <Socket key={id} id={id} />)}
      {Array.from({ length: N_ZIF }, (_, k) => <Zif key={k} s={k + 1} />)}
      {ics.map((c) => <SocketIC key={c.id} c={c} />)}
      <SevenSeg />
      {Array.from({ length: 16 }, (_, k) => <Lamp key={k} pos={LED_POS(k + 1)} idx={k} />)}
      <Lamp pos={trP(-1.62, 1.8, TR.size[1] + 0.01)} idx="clk" />
      {Array.from({ length: 12 }, (_, k) => <Toggle key={k} i={k + 1} />)}
      <PulseButton />
      <LogicClock />
    </group>
  );
}
export { icPin };
