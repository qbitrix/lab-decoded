// Lets the student slide an instrument across the bench by dragging its body.
// Knobs, buttons and sockets stop the press themselves, so they still work as controls.
import type { ReactNode } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { useLab } from '../lab/store';
import { drag, setOrbit } from '../lab/drag';

export function Movable({ k, children }: { k: string; children: ReactNode }) {
  const off = useLab((s) => s.instOff[k] ?? [0, 0]);
  return (
    <group
      position={[off[0], 0, off[1]]}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        const s = useLab.getState();
        if (e.button !== 0 || s.locked || s.placing) return;
        e.stopPropagation();
        setOrbit(false);
        drag.inst = { k, hit: { x: e.point.x, z: e.point.z }, off: [off[0], off[1]] };
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (useLab.getState().locked) return;
        e.stopPropagation();
        document.body.style.cursor = 'grab';
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      {children}
    </group>
  );
}
