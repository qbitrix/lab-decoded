import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { ctlLocal, FG_RANGES, TDIV, VDIV, type Ctl, type InstSpec } from '../lab/layout';
import { useLab } from '../lab/store';
import { paintPanel } from './screens';

export function knobNorm(id: string, s = useLab.getState()): number {
  const { scope: sc, fg } = s;
  switch (id) {
    case 'scope.knob.ch1': return sc.ch1.vdivIdx / (VDIV.length - 1);
    case 'scope.knob.ch2': return sc.ch2.vdivIdx / (VDIV.length - 1);
    case 'scope.knob.timediv': return sc.timeIdx / (TDIV.length - 1);
    case 'scope.knob.yshift1': return (sc.ch1.yshift + 4) / 8;
    case 'scope.knob.yshift2': return (sc.ch2.yshift + 4) / 8;
    case 'scope.knob.level': return (sc.level + 1) / 2;
    case 'scope.knob.xshift': return (sc.xshift + 5) / 10;
    case 'scope.knob.intensity': return sc.intensity;
    case 'scope.knob.focus': return sc.focus;
    case 'scope.knob.tbvar': return 1;
    case 'fg.knob.freq': return Math.log(fg.vernier / 0.033) / Math.log(1 / 0.033);
    case 'fg.knob.amp': return fg.amp;
    case 'fg.knob.offset': return (fg.offset + 1) / 2;
    case 'fg.knob.duty': return (fg.duty - 0.1) / 0.8;
    case 'rps.knob.a': return s.rps.a / 30;
    case 'rps.knob.b': return s.rps.b / 30;
  }
  return 0.5;
}
export function isPressed(id: string, s = useLab.getState()): boolean {
  const { scope: sc, fg } = s;
  const m: Record<string, boolean> = {
    'scope.btn.power': sc.power,
    'scope.btn.xy': sc.xy,
    'scope.btn.x10': sc.x10,
    'scope.btn.chsel': sc.chSel === 2,
    'scope.btn.mono': sc.dual,
    'scope.btn.slope': sc.slope < 0,
    'scope.btn.autolevel': sc.autoLevel,
    'scope.btn.invert2': sc.invert2,
    'scope.btn.ch1acdc': sc.ch1.coupling === 'DC',
    'scope.btn.ch2acdc': sc.ch2.coupling === 'DC',
    'scope.btn.ch1gnd': sc.ch1.coupling === 'GND',
    'scope.btn.ch2gnd': sc.ch2.coupling === 'GND',
    'fg.btn.power': fg.power,
    'rps.btn.power': s.rps.on,
  };
  return !!m[id];
}

export function ctlEvents(id: string) {
  const { control, set } = useLab.getState();
  return {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => e.stopPropagation(),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      // knobs open the on-screen control panel; buttons just press
      if (id.includes('.knob.')) set({ knob: id });
      else control(id, e.shiftKey ? 5 : 1);
    },
    onContextMenu: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      e.nativeEvent.preventDefault();
      control(id, e.shiftKey ? -5 : -1);
    },
    onWheel: (e: ThreeEvent<WheelEvent>) => {
      e.stopPropagation();
      control(id, (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 4 : 1));
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      set({ hovered: id });
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      set({ hovered: null });
      document.body.style.cursor = '';
    },
  };
}

const knobMat = new THREE.MeshStandardMaterial({ color: '#efece4', roughness: 0.55 });
const dotMat = new THREE.MeshStandardMaterial({ color: '#1f7a6a', roughness: 0.4 });
const metal = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.85, roughness: 0.3 });
const dark = new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.7 });

function Knob({ c, spec }: { c: Ctl; spec: InstSpec }) {
  const norm = useLab((s) => knobNorm(c.id, s));
  const big = c.kind === 'bigknob';
  const r = big ? 0.13 : 0.075;
  const p = ctlLocal(spec, c, 0);
  return (
    <group position={p} rotation={[0, 0, (0.75 - 1.5 * norm) * Math.PI]} {...ctlEvents(c.id)}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.02]} material={knobMat} castShadow>
        <cylinderGeometry args={[r * 1.08, r * 1.12, 0.04, 40]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, big ? 0.09 : 0.07]} material={knobMat} castShadow>
        <cylinderGeometry args={[r * 0.92, r, big ? 0.1 : 0.06, 40]} />
      </mesh>
      <mesh position={[0, r * 0.62, big ? 0.142 : 0.102]} material={dotMat}>
        <circleGeometry args={[r * 0.12, 16]} />
      </mesh>
    </group>
  );
}

function Button({ c, spec }: { c: Ctl; spec: InstSpec }) {
  const pressed = useLab((s) => isPressed(c.id, s));
  const p = ctlLocal(spec, c, 0);
  const oval = spec.id === 'fg' && c.id !== 'fg.btn.power';
  const w = (c.w ?? 0.032) * spec.size[0], h = (c.h ?? 0.06) * spec.size[1];
  return (
    <group position={p} {...ctlEvents(c.id)}>
      {oval ? (
        <mesh position={[0, 0, 0.03]} scale={[1.45, 1, 0.6]}>
          <sphereGeometry args={[0.075, 24, 16]} />
          <meshStandardMaterial color={c.color} roughness={0.35} />
        </mesh>
      ) : (
        <mesh position={[0, 0, pressed ? 0.018 : 0.035]} castShadow>
          <boxGeometry args={[w, h, 0.06]} />
          <meshStandardMaterial color={c.color ?? '#eee'} roughness={0.45} emissive={c.id.endsWith('power') && pressed ? '#7a3b00' : '#000'} />
        </mesh>
      )}
    </group>
  );
}

function Bnc({ c, spec }: { c: Ctl; spec: InstSpec }) {
  const p = ctlLocal(spec, c, 0);
  return (
    <group position={p} {...ctlEvents(c.id)}>
      {c.ring && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]}>
          <cylinderGeometry args={[0.085, 0.085, 0.02, 32]} />
          <meshStandardMaterial color={c.ring} roughness={0.4} />
        </mesh>
      )}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.05]} material={metal}>
        <cylinderGeometry args={[0.06, 0.065, 0.1, 28]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.1]} material={dark}>
        <cylinderGeometry args={[0.035, 0.035, 0.012, 20]} />
      </mesh>
    </group>
  );
}

export function Instrument({ spec, screens }: { spec: InstSpec; screens: Record<string, THREE.Texture> }) {
  const [w, h, d] = spec.size;
  const panel = useMemo(() => {
    const t = new THREE.CanvasTexture(paintPanel(spec));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [spec]);
  return (
    <group position={spec.pos} rotation={new THREE.Euler(spec.tilt, spec.rotY, 0, 'YXZ')}>
      <RoundedBox args={[w + 0.08, h + 0.08, d]} radius={0.07} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color="#e4e0d2" roughness={0.7} />
      </RoundedBox>
      <mesh position={[0, 0, d / 2 + 0.002]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={panel} roughness={0.65} />
      </mesh>
      {/* tilt feet like the photos */}
      {[-w * 0.33, w * 0.33].map((x) => (
        <mesh key={x} position={[x, -h / 2 - 0.12, d * 0.28]} rotation={[0.25, 0, 0]} castShadow>
          <boxGeometry args={[0.22, 0.34, 0.12]} />
          <meshStandardMaterial color="#e8e4d7" roughness={0.6} />
        </mesh>
      ))}
      {spec.controls.map((c) => {
        if (c.kind === 'knob' || c.kind === 'bigknob') return <Knob key={c.id} c={c} spec={spec} />;
        if (c.kind === 'button') return <Button key={c.id} c={c} spec={spec} />;
        if (c.kind === 'bnc') return <Bnc key={c.id} c={c} spec={spec} />;
        if (c.kind === 'jack') {
          const p = ctlLocal(spec, c, 0);
          return (
            <group key={c.id} position={p}>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.04]}>
                <cylinderGeometry args={[0.06, 0.07, 0.08, 20]} />
                <meshStandardMaterial color={c.color} roughness={0.4} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.085]} material={metal}>
                <cylinderGeometry args={[0.025, 0.025, 0.02, 12]} />
              </mesh>
            </group>
          );
        }
        if (c.kind === 'screen') {
          const tex = screens[c.id];
          const p = ctlLocal(spec, c, 0.006);
          return (
            <mesh key={c.id} position={p} {...(c.id === 'scope.screen' ? { onPointerOver: () => useLab.getState().set({ hovered: c.id }), onPointerOut: () => useLab.getState().set({ hovered: null }) } : {})}>
              <planeGeometry args={[c.w! * w, c.h! * h]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
          );
        }
        return null;
      })}
    </group>
  );
}

export { FG_RANGES };
