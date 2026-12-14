// Tinkercad-style drag & drop bookkeeping shared by the 3D scene and the HTML panels.
export const drag = {
  orbit: null as null | { enabled: boolean },
  press: null as null | { id: string; x: number; y: number },
  start: null as null | { x: number; y: number },
  moved: false,
  suppressUntil: 0,
};
export function setOrbit(on: boolean) {
  if (drag.orbit) drag.orbit.enabled = on;
}
