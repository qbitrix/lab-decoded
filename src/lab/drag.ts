// Tinkercad-style drag & drop bookkeeping shared by the 3D scene and the HTML panels.
export const drag = {
  orbit: null as null | { enabled: boolean },
  press: null as null | { id: string; x: number; y: number },
  start: null as null | { x: number; y: number },
  moved: false,
  suppressUntil: 0,
  /** instrument being slid across the bench */
  inst: null as null | { k: string; hit: { x: number; z: number }; off: [number, number] },
};
export function setOrbit(on: boolean) {
  if (drag.orbit) drag.orbit.enabled = on;
}
