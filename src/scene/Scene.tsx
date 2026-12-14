import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { FG, SCOPE, RPS } from '../lab/layout';
import { useLab, readings } from '../lab/store';
import type { ViewName } from '../lab/types';
import { Instrument } from './Instrument';
import { Ammeter, Benchtop, Breadboard, ClipLeads, Highlighter, Multimeter, PendingWire, PlacementGhost, Trainer, Wires } from './Bench';
import { amLcdCanvas, drawAmLcd, drawRpsLcd, rpsLcdCanvas, dmmLcdCanvas, drawDmmLcd, drawFgLcd, drawScope, drawScopeLcd, fgLcdCanvas, scopeCanvas, scopeLcdCanvas } from './screens';
import { dmmRead } from '../lab/sim/dmm';
import { drag } from '../lab/drag';

export const VIEWS: Record<ViewName, { pos: [number, number, number]; target: [number, number, number] }> = {
  bench: { pos: [1.0, 9.6, 12.0], target: [1.0, 0.0, 0.9] },
  scope: { pos: [-3.0, 1.55, 3.0], target: [-3.4, 0.95, -0.8] },
  fg: { pos: [2.05, 1.25, 1.9], target: [2.35, 0.72, -1.25] },
  breadboard: { pos: [0.2, 3.9, 4.3], target: [0.2, 0, 1.45] },
  dmm: { pos: [-3.4, 3.4, 4.6], target: [-3.6, 0.1, 2.0] },
  trainer: { pos: [4.75, 4.3, 5.4], target: [4.75, 0.1, 1.55] },
  rps: { pos: [6.2, 1.9, 1.6], target: [6.6, 0.6, -2.2] },
};

function CameraRig() {
  const view = useLab((s) => s.view);
  const { camera, controls } = useThree() as any;
  (window as any).labCamera = camera;
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3; toP: THREE.Vector3; toT: THREE.Vector3 } | null>(null);
  useEffect(() => {
    if (!controls) return;
    const v = VIEWS[view.name];
    anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: new THREE.Vector3(...v.pos), toT: new THREE.Vector3(...v.target) };
  }, [view.seq, controls]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (!a || !controls) return;
    a.t = Math.min(1, a.t + dt / 0.9);
    const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - (-2 * a.t + 2) ** 2 / 2;
    camera.position.lerpVectors(a.fromP, a.toP, e);
    controls.target.lerpVectors(a.fromT, a.toT, e);
    controls.update();
    if (a.t >= 1) anim.current = null;
  });
  return null;
}

function ScreenUpdater({ tex }: { tex: Record<string, THREE.CanvasTexture> }) {
  const last = useRef({ t: 0, lcd: '', fg: '', dmm: '', rps: '', am: '' });
  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000;
    if (now - last.current.t < 33) return;
    last.current.t = now;
    const s = useLab.getState();
    const r = readings(s);
    drawScope(s.scope, r.sig1, r.sig2, now);
    tex['scope.screen'].needsUpdate = true;
    const k1 = JSON.stringify(s.scope);
    if (k1 !== last.current.lcd) {
      drawScopeLcd(s.scope);
      tex['scope.lcd'].needsUpdate = true;
      last.current.lcd = k1;
    }
    const dr = dmmRead(s, s.dmmMode);
    const k3 = s.dmmMode + dr.value + dr.unit;
    if (k3 !== last.current.dmm) {
      drawDmmLcd(s.dmmMode, dr);
      tex['dmm.lcd'].needsUpdate = true;
      last.current.dmm = k3;
    }
    const k4 = JSON.stringify(s.rps);
    if (k4 !== last.current.rps) {
      drawRpsLcd(s.rps);
      tex['rps.lcd'].needsUpdate = true;
      last.current.rps = k4;
    }
    const mA = r.am;
    const k5 = mA.toFixed(3);
    if (k5 !== last.current.am) {
      drawAmLcd(mA);
      tex['am.lcd'].needsUpdate = true;
      last.current.am = k5;
    }
    const k2 = JSON.stringify(s.fg);
    if (k2 !== last.current.fg) {
      drawFgLcd(s.fg);
      tex['fg.lcd'].needsUpdate = true;
      last.current.fg = k2;
    }
  });
  return null;
}

function Controls() {
  const hovered = useLab((s) => s.hovered);
  const zoomOff = !!hovered && (hovered.includes('.knob.') || hovered.includes('.btn.'));
  return <OrbitControls ref={(c: any) => (drag.orbit = c)} makeDefault enableZoom={!zoomOff} enableDamping dampingFactor={0.12} minDistance={0.8} maxDistance={16} maxPolarAngle={Math.PI * 0.47} target={VIEWS.bench.target} />;
}

export function LabScene() {
  const tex = useMemo(() => {
    const mk = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    return { 'scope.screen': mk(scopeCanvas), 'scope.lcd': mk(scopeLcdCanvas), 'fg.lcd': mk(fgLcdCanvas), 'dmm.lcd': mk(dmmLcdCanvas), 'rps.lcd': mk(rpsLcdCanvas), 'am.lcd': mk(amLcdCanvas) };
  }, []);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: VIEWS.bench.pos, fov: 42, near: 0.05, far: 80 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      onPointerMissed={() => useLab.getState().set({ pending: null, selectedWire: null, selectedComp: null })}
      onContextMenu={(e) => e.preventDefault()}
    >
      <color attach="background" args={['#d9e4ea']} />
      <fog attach="fog" args={['#d9e4ea', 16, 34]} />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.2} position={[0, 6, -4]} scale={[14, 3, 1]} color="#fff7ea" />
        <Lightformer intensity={1.2} position={[-8, 3, 4]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} color="#eaf4ff" />
        <Lightformer intensity={1} position={[8, 3, 4]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>
      {/* plain lab wall behind the bench */}
      <mesh position={[0, 4.5, -8.1]} receiveShadow>
        <planeGeometry args={[60, 14]} />
        <meshStandardMaterial color="#eef1f3" roughness={1} />
      </mesh>

      <hemisphereLight args={['#fff6e8', '#3a2a1c', 0.6]} />
      <directionalLight position={[3, 9, 6]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-bias={-0.0004} />
      <directionalLight position={[-6, 4, 6]} intensity={0.45} />
      <Benchtop />
      <Instrument spec={SCOPE} screens={tex} />
      <Instrument spec={FG} screens={tex} />
      <Instrument spec={RPS} screens={tex} />
      <Ammeter lcd={tex['am.lcd']} />
      <Breadboard />
      <Trainer />
      <Multimeter lcd={tex['dmm.lcd']} />
      <PlacementGhost />
      <PendingWire />
      <ClipLeads />
      <Wires />
      <Highlighter />
      <ScreenUpdater tex={tex} />
      <CameraRig />
      <Controls />
    </Canvas>
  );
}
