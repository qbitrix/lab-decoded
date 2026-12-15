import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { AM, DMM, DMM_DIAL, DMM_JACK, DMM_MODES, DMM_MODE_LABEL, dmmXZ, BB, bbCol, bbRowZ, CLIPS, FG, icPin, instMatrix, ctlLocal, nodePos, RAIL_Z, railCol, ROWS, SCOPE, targetPos, INST_OFF, instOfClip, icPins } from '../lab/layout';
import { useLab, sim } from '../lab/store';
import type { BjtC, ComponentDef, IC, MosC, TwoLead } from '../lab/types';
import woodUrl from '../assets/wood.jpg';
import { planPlacement } from '../lab/placement';
import { leads } from '../lab/parts';
import { DIODES } from '../lab/sim/spice';
import { sigAt } from '../lab/sim/analog';
import { drag, setOrbit } from '../lab/drag';

// ── bench top from the photo ─────────────────────────────────
export function Benchtop() {
  const tex = useMemo(() => {
    const t = new THREE.TextureLoader().load(woodUrl);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(8.5, 8.4);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={() => useLab.getState().set({ pending: null, selectedWire: null, selectedComp: null })}>
        <planeGeometry args={[30, 16]} />
        <meshStandardMaterial map={tex} color="#cf9f74" roughness={0.82} />
      </mesh>
      <mesh position={[0, -0.18, 0]} receiveShadow>
        <boxGeometry args={[30.02, 0.35, 16.02]} />
        <meshStandardMaterial color="#5a3a22" roughness={0.8} />
      </mesh>
    </group>
  );
}

// ── node hover / click helpers ───────────────────────────────
export function nodeEvents(id: string) {
  const st = useLab.getState;
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      st().clickNode(id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      st().set({ hovered: id });
      document.body.style.cursor = 'crosshair';
    },
    onPointerOut: () => {
      st().set({ hovered: null });
      document.body.style.cursor = '';
    },
  };
}

// ── breadboard ───────────────────────────────────────────────
const HOLES: string[] = [];
for (let c = 1; c <= 30; c++) for (const r of ROWS) HOLES.push(`bb:${c}:${r}`);
for (const k of ['T-', 'T+', 'B+', 'B-']) for (let i = 1; i <= 25; i++) HOLES.push(`rail:${k}:${i}`);

function boardTexture() {
  const W = 1024, H = 660, bw = 3.7, bd = 2.38;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const X = (x: number) => ((x - BB.center.x) / bw + 0.5) * W, Z = (z: number) => ((z - BB.center.z) / bd + 0.5) * H;
  c.fillStyle = '#f3f1ea';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#dedad0';
  c.fillRect(0, Z(BB.center.z - 0.06), W, Z(BB.center.z + 0.06) - Z(BB.center.z - 0.06));
  const rail = (z: number, col: string) => {
    c.strokeStyle = col;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(X(bbCol(1)), Z(z));
    c.lineTo(X(bbCol(30)), Z(z));
    c.stroke();
  };
  rail(BB.center.z - 1.08, '#2a62c4');
  rail(BB.center.z - 0.8, '#d33');
  rail(BB.center.z + 0.8, '#d33');
  rail(BB.center.z + 1.08, '#2a62c4');
  c.fillStyle = '#777';
  c.font = '20px Arial';
  c.textAlign = 'center';
  for (let k = 1; k <= 30; k++) if (k === 1 || k % 5 === 0) {
    c.fillText(String(k), X(bbCol(k)), Z(bbRowZ('a') - 0.1) + 6);
    c.fillText(String(k), X(bbCol(k)), Z(bbRowZ('j') + 0.1) + 6);
  }
  for (const r of ROWS) {
    c.fillText(r, X(bbCol(1) - 0.12), Z(bbRowZ(r)) + 7);
    c.fillText(r, X(bbCol(30) + 0.12), Z(bbRowZ(r)) + 7);
  }
  c.font = 'bold 24px Arial';
  c.fillStyle = '#d33';
  c.fillText('+', X(bbCol(1) - 0.13), Z(BB.center.z + RAIL_Z['T+']) + 8);
  c.fillText('+', X(bbCol(1) - 0.13), Z(BB.center.z + RAIL_Z['B+']) + 8);
  c.fillStyle = '#2a62c4';
  c.fillText('−', X(bbCol(1) - 0.13), Z(BB.center.z + RAIL_Z['T-']) + 8);
  c.fillText('−', X(bbCol(1) - 0.13), Z(BB.center.z + RAIL_Z['B-']) + 8);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function Breadboard() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const hit = useRef<THREE.InstancedMesh>(null!);
  const tex = useMemo(boardTexture, []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    HOLES.forEach((id, i) => {
      const p = nodePos(id)!;
      m.makeTranslation(p.x, p.y - 0.004, p.z);
      ref.current.setMatrixAt(i, m);
      hit.current.setMatrixAt(i, m);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    hit.current.instanceMatrix.needsUpdate = true;
    hit.current.computeBoundingSphere();
  }, []);
  const ev = (e: ThreeEvent<any>) => (e.instanceId === undefined ? null : HOLES[e.instanceId]);
  return (
    <group>
      <mesh position={[BB.center.x, BB.top / 2, BB.center.z]} castShadow receiveShadow>
        <boxGeometry args={[3.7, BB.top, 2.38]} />
        <meshStandardMaterial attach="material-0" color="#e9e6dd" />
        <meshStandardMaterial attach="material-1" color="#e9e6dd" />
        <meshStandardMaterial attach="material-2" map={tex} roughness={0.75} />
        <meshStandardMaterial attach="material-3" color="#e9e6dd" />
        <meshStandardMaterial attach="material-4" color="#e9e6dd" />
        <meshStandardMaterial attach="material-5" color="#e9e6dd" />
      </mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, HOLES.length]} raycast={() => null}>
        <boxGeometry args={[0.038, 0.012, 0.038]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </instancedMesh>
      <HoleColors mesh={ref} />
      <instancedMesh
        ref={hit}
        args={[undefined, undefined, HOLES.length]}
        material={hitMat}
        onClick={(e) => {
          e.stopPropagation();
          const id = ev(e);
          if (id) useLab.getState().clickNode(id);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          const id = ev(e);
          if (id && useLab.getState().hovered !== id) useLab.getState().set({ hovered: id });
          document.body.style.cursor = 'crosshair';
        }}
        onPointerOut={() => {
          useLab.getState().set({ hovered: null });
          document.body.style.cursor = '';
        }}
      >
        <boxGeometry args={[0.1, 0.03, 0.1]} />
      </instancedMesh>
      <HoverDot />
      <Components />
    </group>
  );
}

const C_IDLE = new THREE.Color('#3a3a3a'), C_USED = new THREE.Color('#2fb36b'), C_NET = new THREE.Color('#f2b705');
export const isNode = (h: string | null) => !!h && /^(bb:|rail:|zif:|tr\.(5v|gnd|sw\d|led|bcd|clk|pls)|fg\.(out|gnd)$|scope\.ch\d(\.gnd)?$|dmm\.(v|com)$|rps\.[ab][+-]$|am\.[+-]$)/.test(h);
/** Fritzing-style feedback: holes in use turn green; hovering shows every hole on the same electrical node */
function HoleColors({ mesh }: { mesh: React.MutableRefObject<THREE.InstancedMesh> }) {
  const wires = useLab((s) => s.wires), comps = useLab((s) => s.comps), hovered = useLab((s) => s.hovered);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const s = useLab.getState();
    const { nets } = sim(s);
    const used = new Set<string>();
    for (const w of wires) {
      used.add(w.a);
      used.add(w.b);
    }
    for (const c of comps) {
      if (!(c.kind === 'IC' && c.socket)) for (const l of leads(c)) used.add(l);
    }
    const hNet = isNode(hovered) ? nets.of(hovered!) : null;
    HOLES.forEach((id, i) => m.setColorAt(i, hNet && nets.of(id) === hNet ? C_NET : used.has(id) ? C_USED : C_IDLE));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [wires, comps, hovered]);
  return null;
}

function HoverDot() {
  const hovered = useLab((s) => s.hovered);
  const p = hovered ? nodePos(hovered) : null;
  if (!p || !hovered!.match(/^(bb:|rail:|zif:|tr\.(5v|gnd|sw\d|led|bcd|clk|pls))/)) return null;
  const tr = !hovered!.match(/^(bb|rail):/);
  return (
    <mesh position={[p.x, p.y + (tr ? 0.035 : 0.004), p.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={tr ? [0.045, 0.065, 24] : [0.035, 0.05, 24]} />
      <meshBasicMaterial color="#ffb300" />
    </mesh>
  );
}

// ── components ───────────────────────────────────────────────
const BAND = ['#111', '#7b3f00', '#d01c1c', '#f07c00', '#f2d100', '#2c9a2c', '#1f4fd1', '#7f3fbf', '#8a8a8a', '#f5f5f5'];
function bands(R: number) {
  const exp = Math.floor(Math.log10(R)) - 1;
  const sig = Math.round(R / 10 ** exp);
  return [BAND[Math.floor(sig / 10)], BAND[sig % 10], BAND[Math.max(0, exp)] ?? '#111', '#c8a23a'];
}
export const lead = new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.8, roughness: 0.35 });
export const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

function Seg({ a, b, r = 0.008, mat = lead }: { a: THREE.Vector3; b: THREE.Vector3; r?: number; mat?: THREE.Material }) {
  const len = a.distanceTo(b);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return (
    <mesh position={mid} quaternion={q} material={mat}>
      <cylinderGeometry args={[r, r, len, 8]} />
    </mesh>
  );
}


export function pressPart(id: string) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (useLab.getState().locked) return; // locked: parts can be selected but not dragged
    setOrbit(false);
    drag.press = { id, x: e.clientX, y: e.clientY };
  };
}
function partEvents(id: string) {
  return {
    onPointerDown: pressPart(id),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      useLab.getState().set({ selectedComp: id, selectedWire: null });
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      useLab.getState().set({ hovered: `comp:${id}` });
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      useLab.getState().set({ hovered: null });
      document.body.style.cursor = '';
    },
  };
}
const LED_RGB: Record<string, string> = { 'LED-red': '#ff3020', 'LED-white': '#f4f6ff', 'LED-blue': '#2a6bff' };

/** transistor / MOSFET standing on three adjacent breadboard holes */
function ThreeLeadPart({ c }: { c: BjtC | MosC }) {
  const sel = useLab((s) => s.selectedComp === c.id);
  const ls = leads(c).map((n) => nodePos(n)!);
  const h = 0.32;
  const mid = ls[1].clone().setY(h);
  const ang = Math.atan2(ls[2].z - ls[0].z, ls[2].x - ls[0].x);
  const ev = partEvents(c.id);
  const emissive = sel ? '#5a3a00' : '#000';
  const can = c.kind === 'Q';
  const big = c.kind === 'Q' && c.part !== 'BC107';
  const label = c.kind === 'Q' ? c.part : c.part === 'NMOS-IC' ? 'CD4007' : 'NMOS';
  const tex = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const g = cv.getContext('2d')!;
    g.fillStyle = can ? '#b9bcc2' : '#1d1d1f';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = can ? '#222' : '#ddd';
    g.font = 'bold 34px Arial';
    g.textAlign = 'center';
    g.fillText(label, 128, 44);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [label, can]);
  return (
    <group>
      {ls.map((p, i) => (
        <Seg key={i} a={p} b={new THREE.Vector3(mid.x + (p.x - ls[1].x) * 0.35, h - 0.06, mid.z + (p.z - ls[1].z) * 0.35)} />
      ))}
      <group position={mid} rotation={[0, -ang, 0]} {...ev}>
        {can ? (
          <>
            <mesh castShadow position={[0, 0.04, 0]}>
              <cylinderGeometry args={[big ? 0.13 : 0.1, big ? 0.13 : 0.1, big ? 0.17 : 0.14, 28]} />
              <meshStandardMaterial color="#c2c5cb" metalness={0.7} roughness={0.3} emissive={emissive} />
            </mesh>
            <mesh position={[0, -0.035, 0]}>
              <cylinderGeometry args={[big ? 0.15 : 0.115, big ? 0.15 : 0.115, 0.02, 28]} />
              <meshStandardMaterial color="#b0b3b9" metalness={0.7} roughness={0.35} />
            </mesh>
            {/* emitter tab */}
            <mesh position={[-(big ? 0.15 : 0.12), -0.035, 0]}>
              <boxGeometry args={[0.04, 0.02, 0.03]} />
              <meshStandardMaterial color="#b0b3b9" metalness={0.7} />
            </mesh>
            <mesh position={[0, big ? 0.13 : 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[big ? 0.24 : 0.19, 0.06]} />
              <meshBasicMaterial map={tex} />
            </mesh>
          </>
        ) : (
          <>
            <mesh castShadow position={[0, 0.05, 0]}>
              <boxGeometry args={[0.24, 0.18, 0.1]} />
              <meshStandardMaterial color="#1d1d1f" roughness={0.5} emissive={emissive} />
            </mesh>
            <mesh position={[0, 0.06, 0.051]}>
              <planeGeometry args={[0.22, 0.055]} />
              <meshBasicMaterial map={tex} />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

function PassivePart({ c }: { c: TwoLead }) {
  const sel = useLab((s) => s.selectedComp === c.id);
  const isLed = c.kind === 'D' && c.part.startsWith('LED');
  const ledMats = useRef<THREE.MeshStandardMaterial[]>([]);
  const ledLight = useRef<THREE.PointLight>(null);
  // LED brightness follows the simulated current at this instant, so slow square waves visibly blink
  useFrame(({ clock }) => {
    if (!isLed || c.kind !== 'D') return;
    const { model } = sim(useLab.getState());
    const sa = model.signal(c.a), sb = model.signal(c.b);
    const slow = sa.f > 0 && sa.f < 8 && (sa.h.length || sb.h.length);
    const vd = slow ? sigAt(sa, clock.elapsedTime) - sigAt(sb, clock.elapsedTime) : sa.dc - sb.dc;
    const m = DIODES[c.part];
    let i = m.is * (Math.exp(Math.min(vd / (m.n * 0.025852), 80)) - 1);
    if (!slow && sa.h.length) {
      // fast AC: show the average brightness over one cycle
      let acc = 0;
      for (let k = 0; k < 32; k++) {
        const t = k / 32 / (sa.f || 1);
        const v = sigAt(sa, t) - sigAt(sb, t);
        acc += Math.max(0, m.is * (Math.exp(Math.min(v / (m.n * 0.025852), 80)) - 1));
      }
      i = acc / 32;
    }
    const g = Math.max(0, Math.min(1, i / 8e-3));
    for (const mat of ledMats.current) if (mat) mat.emissiveIntensity = 0.05 + g * 2.5;
    if (ledLight.current) ledLight.current.intensity = g * 1.2;
  });
  const a = nodePos(c.a)!, b = nodePos(c.b)!;
  const h = 0.2;
  const a2 = a.clone().setY(h), b2 = b.clone().setY(h);
  const dir = b2.clone().sub(a2);
  const mid = a2.clone().add(b2).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const ev = partEvents(c.id);
  const emissive = sel ? '#5a3a00' : '#000';
  return (
    <group>
      <Seg a={a} b={a2} />
      <Seg a={b} b={b2} />
      <Seg a={a2} b={b2} />
      {c.kind === 'R' && (
        <group position={mid} quaternion={q} {...ev}>
          <mesh castShadow>
            <capsuleGeometry args={[0.038, 0.16, 6, 14]} />
            <meshStandardMaterial color="#d8c39a" roughness={0.6} emissive={emissive} />
          </mesh>
          {bands(c.value).map((col, i) => (
            <mesh key={i} position={[0, -0.07 + i * 0.04 + (i === 3 ? 0.02 : 0), 0]}>
              <cylinderGeometry args={[0.04, 0.04, 0.018, 16]} />
              <meshStandardMaterial color={col} roughness={0.5} />
            </mesh>
          ))}
        </group>
      )}
      {c.kind === 'C' && c.value < 1e-6 && (
        <mesh position={mid.clone().setY(h + 0.06)} rotation={[0, Math.atan2(dir.x, dir.z) + Math.PI / 2, 0]} {...ev} castShadow>
          <cylinderGeometry args={[0.075, 0.075, 0.03, 24]} />
          <meshStandardMaterial color="#d98c1f" roughness={0.55} emissive={emissive} />
        </mesh>
      )}
      {c.kind === 'C' && c.value >= 1e-6 && (
        <mesh position={mid.clone().setY(h + 0.1)} {...ev} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 0.22, 24]} />
          <meshStandardMaterial color="#1d3f8a" roughness={0.4} emissive={emissive} />
        </mesh>
      )}
      {c.kind === 'D' && !c.part.startsWith('LED') && (
        <group position={mid} quaternion={q} {...ev}>
          <mesh castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.17, 18]} />
            <meshStandardMaterial color={c.part.startsWith('Z') ? '#d9772b' : '#141414'} roughness={c.part.startsWith('Z') ? 0.15 : 0.5} transparent={c.part.startsWith('Z')} opacity={c.part.startsWith('Z') ? 0.85 : 1} emissive={emissive} />
          </mesh>
          {/* cathode band — at the b end */}
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.042, 0.042, 0.025, 18]} />
            <meshStandardMaterial color={c.part.startsWith('Z') ? '#111' : '#d8d8d8'} />
          </mesh>
        </group>
      )}
      {c.kind === 'D' && c.part.startsWith('LED') && (
        <group position={mid.clone().setY(h + 0.06)} {...ev}>
          <mesh castShadow>
            <cylinderGeometry args={[0.07, 0.075, 0.12, 22]} />
            <meshStandardMaterial ref={(m) => (ledMats.current[0] = m!)} color={LED_RGB[c.part]} transparent opacity={0.75} roughness={0.15} emissive={LED_RGB[c.part]} emissiveIntensity={0.05} />
          </mesh>
          <mesh position={[0, 0.06, 0]}>
            <sphereGeometry args={[0.07, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial ref={(m) => (ledMats.current[1] = m!)} color={LED_RGB[c.part]} transparent opacity={0.75} roughness={0.15} emissive={LED_RGB[c.part]} emissiveIntensity={0.05} />
          </mesh>
          <pointLight ref={ledLight} color={LED_RGB[c.part]} intensity={0} distance={1.4} position={[0, 0.15, 0]} />
          {sel && (
            <mesh position={[0, -0.07, 0]}>
              <torusGeometry args={[0.09, 0.012, 8, 24]} />
              <meshBasicMaterial color="#ffb300" />
            </mesh>
          )}
        </group>
      )}
      {c.kind === 'X' && (
        <group position={mid.clone().setY(h + 0.1)} rotation={[0, Math.atan2(dir.x, dir.z) + Math.PI / 2, 0]} {...ev}>
          <mesh castShadow>
            <boxGeometry args={[0.26, 0.2, 0.08]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.75} roughness={0.28} emissive={emissive} />
          </mesh>
        </group>
      )}
      {c.kind === 'L' && (
        <mesh position={mid} quaternion={q} {...ev}>
          <cylinderGeometry args={[0.05, 0.05, 0.16, 16]} />
          <meshStandardMaterial color="#3d6b3d" emissive={emissive} />
        </mesh>
      )}
    </group>
  );
}

export function icLabel(part: string) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 96;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#1b1b1d';
  c.fillRect(0, 0, 512, 96);
  c.fillStyle = '#d9d9d9';
  c.font = 'bold 34px Arial';
  c.fillText(`SN74LS${part.slice(2)}N`, 70, 44);
  c.font = '24px Arial';
  c.fillText('HCL 2147', 70, 80);
  c.fillStyle = '#0c0c0c';
  c.beginPath();
  c.arc(0, 48, 22, -Math.PI / 2, Math.PI / 2);
  c.fill();
  c.beginPath();
  c.arc(34, 74, 7, 0, Math.PI * 2);
  c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function ICPart({ c }: { c: IC }) {
  const sel = useLab((s) => s.selectedComp === c.id);
  const tex = useMemo(() => icLabel(c.part), [c.part]);
  if (c.socket) return null; // drawn by the trainer
  const n = icPins(c.part), h = n / 2;
  const p1 = nodePos(icPin(c, 1))!, ph = nodePos(icPin(c, h))!, pn = nodePos(icPin(c, n))!;
  const cx = (p1.x + ph.x) / 2, cz = (p1.z + pn.z) / 2;
  const len = ph.x - p1.x + 0.12;
  return (
    <group
      onPointerDown={pressPart(c.id)}
      onClick={(e) => {
        e.stopPropagation();
        useLab.getState().set({ selectedComp: c.id, selectedWire: null });
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        useLab.getState().set({ hovered: `comp:${c.id}` });
      }}
      onPointerOut={() => useLab.getState().set({ hovered: null })}
    >
      <mesh position={[cx, BB.top + 0.07, cz]} castShadow>
        <boxGeometry args={[len, 0.08, 0.22]} />
        <meshStandardMaterial color="#1b1b1d" roughness={0.5} emissive={sel ? '#3a2a00' : '#000'} />
      </mesh>
      <mesh position={[cx, BB.top + 0.111, cz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[len, 0.2]} />
        <meshStandardMaterial map={tex} roughness={0.5} />
      </mesh>
      {Array.from({ length: n }, (_, i) => {
        const p = nodePos(icPin(c, i + 1))!;
        const z = p.z + (p.z > cz ? -0.03 : 0.03);
        return (
          <mesh key={i} position={[p.x, BB.top + 0.035, z]} material={lead}>
            <boxGeometry args={[0.025, 0.08, 0.02]} />
          </mesh>
        );
      })}
    </group>
  );
}

function Components() {
  const comps = useLab((s) => s.comps);
  return (
    <>
      {comps.map((c: ComponentDef) => (c.kind === 'IC' ? <ICPart key={c.id} c={c} /> : c.kind === 'Q' || c.kind === 'M' ? <ThreeLeadPart key={c.id} c={c} /> : <PassivePart key={c.id} c={c} />))}
    </>
  );
}

// ── clip leads (FG + scope probes) ───────────────────────────
export function ClipLeads({ only }: { only?: (id: string) => boolean }) {
  const instOff = useLab((s) => s.instOff);
  const items = useMemo(() => {
    return Object.entries(CLIPS).filter(([id]) => !only || only(id)).map(([id, c]) => {
      const spec = c.from.startsWith('fg') ? FG : SCOPE;
      const ctl = spec.controls.find((x) => x.id === c.from);
      const off = INST_OFF[instOfClip(id)];
      const start = (c.fromPos ? c.fromPos.clone().setY(c.fromPos.y + 0.03) : ctlLocal(spec, ctl!, 0.12).applyMatrix4(instMatrix(spec))).add(off);
      const end = c.pos.clone().add(off).setY(0.04);
      const curve = new THREE.CatmullRomCurve3([start, start.clone().add(new THREE.Vector3(0, -0.15, 0.5)), new THREE.Vector3((start.x + end.x) / 2, 0.06, (start.z + end.z) / 2 + 0.3), end.clone().add(new THREE.Vector3(0, 0.02, -0.25)), end]);
      return { id, c, end, geo: new THREE.TubeGeometry(curve, 40, 0.022, 8, false) };
    });
  }, [instOff, only]);
  return (
    <group>
      {items.map(({ id, c, end, geo }) => (
        <group key={id}>
          <mesh geometry={geo} castShadow>
            <meshStandardMaterial color={c.color === '#1b1b1b' ? '#1b1b1b' : '#202020'} roughness={0.6} />
          </mesh>
          <group position={end.clone().setY(c.pos.y)} {...nodeEvents(id)}>
            <mesh position={[0, 0.05, 0.08]} material={hitMat}>
              <boxGeometry args={[0.24, 0.16, 0.42]} />
            </mesh>
            <mesh position={[0, 0.02, 0.05]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.035, 0.22, 12]} />
              <meshStandardMaterial color={c.color} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.02, 0.2]} rotation={[Math.PI / 2, 0, 0]} material={lead}>
              <coneGeometry args={[0.03, 0.1, 8]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

// ── jumper wires ─────────────────────────────────────────────
function voltColor(nodeId: string): string {
  const s = useLab.getState();
  const { nets, model, digital } = sim(s);
  const net = nets.of(nodeId);
  if (nets.same(nodeId, 'tr.gnd') || nets.same(nodeId, 'fg.gnd')) return '#8a9097';
  const d = digital?.net.get(net);
  if (d !== undefined) return d ? '#22c55e' : '#8a9097';
  const sig = model.signal(nodeId);
  const pk = Math.abs(sig.dc) + sig.h.reduce((a, x) => a + Math.abs(x.amp), 0);
  const src = model.signal('fg.out');
  const ref = Math.max(0.05, Math.abs(src.dc) + src.h.reduce((a, x) => a + Math.abs(x.amp), 0));
  const k = Math.min(1, pk / ref);
  if (k < 0.02) return '#8a9097';
  return '#' + new THREE.Color('#8a9097').lerp(new THREE.Color(sig.dc < -0.05 ? '#ef4444' : '#22c55e'), 0.25 + 0.75 * k).getHexString();
}

export function Wires() {
  const wires = useLab((s) => s.wires);
  const selected = useLab((s) => s.selectedWire);
  const volts = useLab((s) => s.showVolts);
  useLab((s) => s.instOff); // clip ends move with their instrument
  useLab((s) => (volts ? JSON.stringify([s.fg, s.switches, s.comps]) : ''));
  return (
    <group>
      {wires.map((w) => {
        const a = nodePos(w.a), b = nodePos(w.b);
        if (!a || !b) return null;
        const up = (n: string, v: THREE.Vector3) => (CLIPS[n] ? v.clone().add(new THREE.Vector3(0, 0.02, 0.25)) : n.startsWith('tr.') || n.startsWith('zif:') ? v.clone().add(new THREE.Vector3(0, 0.13, 0)) : v);
        const pa = up(w.a, a), pb = up(w.b, b);
        const d = pa.distanceTo(pb);
        const onTr = (n: string) => n.startsWith('tr.') || n.startsWith('zif:');
        const lift = onTr(w.a) && onTr(w.b) ? Math.min(0.4, 0.08 + d * 0.09) : Math.min(0.9, 0.15 + d * 0.12);
        const curve = new THREE.CatmullRomCurve3([pa, pa.clone().setY(pa.y + lift * 0.6), pa.clone().lerp(pb, 0.5).setY(Math.max(pa.y, pb.y) + lift), pb.clone().setY(pb.y + lift * 0.6), pb]);
        const geo = new THREE.TubeGeometry(curve, 48, selected === w.id ? 0.03 : 0.02, 8, false);
        const plugs = [w.a, w.b].filter((n) => n.startsWith('tr.') || n.startsWith('zif:')).map((n) => nodePos(n)!);
        return (
          <group key={w.id + (selected === w.id ? 's' : '')}>
          {plugs.map((p, i) => (
            <mesh key={i} position={[p.x, p.y + 0.07, p.z]} castShadow>
              <cylinderGeometry args={[0.032, 0.026, 0.12, 12]} />
              <meshStandardMaterial color={w.color} roughness={0.4} />
            </mesh>
          ))}
          <mesh
            geometry={geo}
            castShadow
            onClick={(e) => {
              e.stopPropagation();
              useLab.getState().set({ selectedWire: w.id, selectedComp: null, pending: null });
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              useLab.getState().set({ hovered: `wire:${w.id}` });
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              useLab.getState().set({ hovered: null });
              document.body.style.cursor = '';
            }}
          >
            <meshStandardMaterial color={volts ? voltColor(w.a) : w.color} roughness={0.45} emissive={selected === w.id ? '#ffb300' : volts ? voltColor(w.a) : '#000'} emissiveIntensity={selected === w.id ? 0.6 : volts ? 0.35 : 0} />
          </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ── step highlighter ─────────────────────────────────────────
const NONE: string[] = [];
export function Highlighter() {
  const targets = useLab((s) => (s.guideTargets.length ? s.guideTargets : s.mode === 'practice' ? NONE : s.exp.steps[s.stepIdx]?.targets ?? NONE));
  const pending = useLab((s) => s.pending);
  const comps = useLab((s) => s.comps);
  useLab((s) => s.instOff);
  const group = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    const k = 1 + 0.25 * Math.sin(clock.elapsedTime * 5);
    group.current?.children.forEach((c) => c.userData.pulse && c.scale.setScalar(k));
  });
  const pts = targets.map((t) => ({ t, p: targetPos(t, comps) })).filter((x) => x.p) as { t: string; p: THREE.Vector3 }[];
  const pend = pending ? nodePos(pending) : null;
  return (
    <group ref={group}>
      {pts.map(({ t, p }) => {
        const onPanel = t.startsWith('scope.') || t.startsWith('fg.');
        const isClip = !!CLIPS[t];
        const panelSpec = t.startsWith('scope.') && !isClip ? SCOPE : t.startsWith('fg.') && !isClip ? FG : null;
        if (onPanel && panelSpec) {
          const rot = new THREE.Euler(panelSpec.tilt, panelSpec.rotY, 0, 'YXZ');
          const big = t.includes('knob.ch') || t.includes('timediv') || t === 'scope.screen';
          return (
            <mesh key={t} position={p} rotation={rot} userData={{ pulse: true }}>
              <ringGeometry args={t === 'scope.screen' ? [0.85, 0.92, 48] : big ? [0.17, 0.21, 40] : [0.11, 0.145, 32]} />
              <meshBasicMaterial color="#ffb300" transparent opacity={0.95} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          );
        }
        return (
          <group key={t} position={p}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} userData={{ pulse: true }}>
              <ringGeometry args={t.startsWith('comp:') ? [0.28, 0.33, 40] : [0.06, 0.09, 32]} />
              <meshBasicMaterial color="#ffb300" toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}
      {pend && (
        <mesh position={[pend.x, pend.y + 0.02, pend.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.04, 0.075, 24]} />
          <meshBasicMaterial color="#3fd16b" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

export { railCol };

// ── digital multimeter ───────────────────────────────────────
function dmmFace() {
  const W = 600, H = 1000;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#f2c230';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#2b2e31';
  c.beginPath();
  c.roundRect(40, 40, W - 80, H - 80, 30);
  c.fill();
  c.fillStyle = '#e8e8e8';
  c.font = 'bold 34px Arial';
  c.textAlign = 'center';
  c.fillText('DIGITAL MULTIMETER', W / 2, 95);
  // dial ring labels
  const cx = W / 2, cy = 0.57 * H, R = 175;
  c.strokeStyle = '#9aa0a6';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(cx, cy, R - 40, 0, Math.PI * 2);
  c.stroke();
  DMM_MODES.forEach((m, i) => {
    const a = -Math.PI / 2 + (i - 2) * 0.7;
    c.fillStyle = m === 'OFF' ? '#ff6b5e' : '#f2f2f2';
    c.font = 'bold 38px Arial';
    c.fillText(DMM_MODE_LABEL[m], cx + Math.cos(a) * R, cy + Math.sin(a) * R + 12);
  });
  c.font = 'bold 30px Arial';
  c.fillStyle = '#f2f2f2';
  c.fillText('COM', 0.3 * W, 0.9 * H - 60);
  c.fillText('VΩ', 0.7 * W, 0.9 * H - 60);
  c.font = '22px Arial';
  c.fillStyle = '#ff8a80';
  c.fillText('600V MAX', W / 2, 0.9 * H + 10);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function Multimeter({ lcd }: { lcd: THREE.Texture }) {
  const face = useMemo(dmmFace, []);
  const mode = useLab((s) => s.dmmMode);
  const angle = (DMM_MODES.indexOf(mode) - 2) * 0.7;
  const [w, h, d] = DMM.size;
  const ev = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      useLab.getState().control('dmm.dial', 1);
    },
    onContextMenu: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      e.nativeEvent.preventDefault();
      useLab.getState().control('dmm.dial', -1);
    },
    onWheel: (e: ThreeEvent<WheelEvent>) => {
      e.stopPropagation();
      useLab.getState().control('dmm.dial', e.deltaY < 0 ? 1 : -1);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      useLab.getState().set({ hovered: 'dmm.dial' });
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      useLab.getState().set({ hovered: null });
      document.body.style.cursor = '';
    },
  };
  return (
    <group>
      <mesh position={[DMM.center.x, h / 2, DMM.center.z]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial attach="material-0" color="#e0ad1c" />
        <meshStandardMaterial attach="material-1" color="#e0ad1c" />
        <meshStandardMaterial attach="material-2" map={face} roughness={0.6} />
        <meshStandardMaterial attach="material-3" color="#e0ad1c" />
        <meshStandardMaterial attach="material-4" color="#e0ad1c" />
        <meshStandardMaterial attach="material-5" color="#e0ad1c" />
      </mesh>
      <mesh position={dmmXZ(0.5, 0.22, h + 0.003)} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.72, d * 0.24]} />
        <meshBasicMaterial map={lcd} toneMapped={false} />
      </mesh>
      <group position={DMM_DIAL} rotation={[0, -angle, 0]} {...ev}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.08, 32]} />
          <meshStandardMaterial color="#1d1f21" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.09, -0.1]}>
          <boxGeometry args={[0.05, 0.03, 0.2]} />
          <meshStandardMaterial color="#f2f2f2" />
        </mesh>
      </group>
      {[DMM_JACK.com, DMM_JACK.v].map((p, i) => (
        <mesh key={i} position={[p.x, h + 0.01, p.z]}>
          <cylinderGeometry args={[0.06, 0.06, 0.02, 20]} />
          <meshStandardMaterial color={i ? '#c62828' : '#111'} />
        </mesh>
      ))}
    </group>
  );
}

// ── Tinkercad-style ghost while placing a part ───────────────
export function PlacementGhost() {
  const placing = useLab((s) => s.placing);
  const hovered = useLab((s) => s.hovered);
  const comps = useLab((s) => s.comps);
  if (!placing || !hovered) return null;
  const plan = planPlacement(placing, hovered, comps);
  if (!plan) return null;
  const mat = <meshBasicMaterial color="#2fb36b" transparent opacity={0.55} depthWrite={false} toneMapped={false} />;
  if (plan.kind === 'IC') {
    const ic = plan as any;
    const p1 = nodePos(icPin(ic, 1))!, p8 = nodePos(icPin(ic, 8))!;
    const c = p1.clone().add(p8).multiplyScalar(0.5);
    const sock = !!ic.socket;
    return (
      <mesh position={[c.x, c.y + 0.08, c.z]}>
        <boxGeometry args={sock ? [0.16, 0.06, Math.abs(p8.z - p1.z) + 0.12] : [Math.abs(p8.x - p1.x) + 0.12, 0.08, 0.24]} />
        {mat}
      </mesh>
    );
  }
  const a = nodePos((plan as any).a)!, b = nodePos((plan as any).b)!;
  const mid = a.clone().add(b).multiplyScalar(0.5).setY(0.2);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).setY(0).normalize());
  return (
    <group>
      <mesh position={mid} quaternion={q}>
        <capsuleGeometry args={[0.05, Math.max(0.05, a.distanceTo(b) - 0.06), 4, 10]} />
        {mat}
      </mesh>
      {[a, b].map((p, i) => (
        <mesh key={i} position={[p.x, p.y + 0.01, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.03, 0.06, 20]} />
          {mat}
        </mesh>
      ))}
    </group>
  );
}

// ── live "rubber band" wire while connecting (Tinkercad-style) ─
export function PendingWire() {
  const pending = useLab((s) => s.pending);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: '#2fb36b', dashSize: 0.06, gapSize: 0.04, linewidth: 2 }));
    l.frustumCulled = false;
    return l;
  }, []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.14), []);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  useFrame(({ camera, pointer }) => {
    const st = useLab.getState();
    const a = st.pending ? nodePos(st.pending) : null;
    line.visible = !!a;
    if (!a) return;
    let b = st.hovered ? nodePos(st.hovered) : null;
    if (!b) {
      ray.setFromCamera(pointer, camera);
      b = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, b)) return;
    }
    const mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + Math.min(0.6, a.distanceTo(b) * 0.12) + 0.05);
    const pts = new THREE.QuadraticBezierCurve3(a.clone().setY(a.y + 0.03), mid, b.clone().setY(b.y + 0.03)).getPoints(24);
    line.geometry.setFromPoints(pts);
    line.computeLineDistances();
  });
  return pending ? <primitive object={line} /> : null;
}

/** small DC ammeter (0–200 mA panel meter) */
export function Ammeter({ lcd }: { lcd: THREE.Texture }) {
  const [w, h, d] = AM.size;
  const c = AM.center;
  return (
    <group>
      <mesh position={[c.x, h / 2, c.z]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#2f3640" roughness={0.6} />
      </mesh>
      <mesh position={[c.x, h + 0.003, c.z - 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.82, w * 0.3]} />
        <meshBasicMaterial map={lcd} toneMapped={false} />
      </mesh>
      {[
        [-0.25, '#c62828'],
        [0.25, '#1b1b1b'],
      ].map(([dx, col], i) => (
        <mesh key={i} position={[c.x + (dx as number), h + 0.04, c.z + 0.33]}>
          <cylinderGeometry args={[0.06, 0.07, 0.08, 18]} />
          <meshStandardMaterial color={col as string} />
        </mesh>
      ))}
    </group>
  );
}
