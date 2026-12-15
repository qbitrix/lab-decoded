import { useEffect } from 'react';
import { useLab, readings, sim } from './lab/store';
import { CAP_CHOICES, E24, eng, seriesValues } from './lab/sim/calcs';
import { FG, SCOPE, RPS, nodeLabel, TDIV, VDIV, FG_RANGE_LABEL } from './lab/layout';
import { labOf } from './lab/store';
import { fgFreq, fgVpp } from './lab/sim/analog';
import { LabScene } from './scene/Scene';
import { StepPanel } from './ui/StepPanel';
import { TutorPanel } from './ui/TutorPanel';
import { AnalysisDrawer } from './ui/AnalysisDrawer';
import { GuidePanel } from './ui/GuidePanel';
import { LibraryModal, RecordModal, loadFromHash } from './ui/Modals';
import { knobNorm } from './scene/Instrument';
import { GuideBuddy, FinishCard } from './ui/Ohmi';
import { ComponentsPanel, Inspector, Toolbar } from './ui/Workbench';
import { drag, setOrbit } from './lab/drag';
import * as THREE from 'three';
import { instBase, type InstKey } from './lab/layout';
import { KnobPanel } from './ui/KnobPanel';
import { QuizModal } from './ui/Quiz';
import { partLabel } from './lab/parts';
import { dmmRead } from './lab/sim/dmm';
import { DMM_MODE_LABEL } from './lab/layout';
import type { Passive } from './lab/types';

const RES = seriesValues(E24, 10, 1e6);

function controlValue(id: string, s = useLab.getState()): string {
  const { fg, scope: sc } = s;
  const m: Record<string, string> = {
    'scope.knob.ch1': `${eng(VDIV[sc.ch1.vdivIdx], 'V')}/div`,
    'scope.knob.ch2': `${eng(VDIV[sc.ch2.vdivIdx], 'V')}/div`,
    'scope.knob.timediv': `${eng(TDIV[sc.timeIdx], 's')}/div`,
    'scope.btn.autolevel': sc.autoLevel ? 'ON' : 'off',
    'scope.btn.mono': sc.dual ? 'Dual' : 'Mono',
    'scope.btn.xy': sc.xy ? 'ON' : 'off',
    'scope.btn.chsel': `CH${sc.chSel} (trigger source)`,
    'scope.btn.ch1acdc': sc.ch1.coupling,
    'scope.btn.ch2acdc': sc.ch2.coupling,
    'scope.btn.ch1gnd': sc.ch1.coupling === 'GND' ? 'GND' : 'released',
    'scope.btn.ch2gnd': sc.ch2.coupling === 'GND' ? 'GND' : 'released',
    'scope.btn.slope': sc.slope > 0 ? 'rising edge' : 'falling edge',
    'scope.knob.level': sc.autoLevel ? 'auto' : `${(sc.level * 4).toFixed(1)} div`,
    'fg.btn.function': fg.waveform,
    'fg.btn.range': `${FG_RANGE_LABEL[fg.rangeIdx]} Hz`,
    'fg.knob.freq': eng(fgFreq(fg), 'Hz'),
    'fg.knob.amp': `${fgVpp(fg).toFixed(2)} Vpp`,
    'fg.btn.atten': fg.atten ? `−${fg.atten} dB` : '0 dB',
    'fg.knob.offset': Math.abs(fg.offset) < 0.03 ? 'Off' : `${(fg.offset * 10).toFixed(1)} V`,
    'fg.knob.duty': `${Math.round(fg.duty * 100)} %`,
  };
  if (m[id]) return m[id];
  if (id.includes('.knob.')) return `${Math.round(knobNorm(id, s) * 100)} %`;
  return '';
}

function hoverText(h: string | null): string | null {
  if (!h) return null;
  const s = useLab.getState();
  const spec = h.startsWith('scope.') ? SCOPE : h.startsWith('fg.') ? FG : null;
  const ctl = spec?.controls.find((c) => c.id === h);
  if (h === 'dmm.dial') {
    const r = dmmRead(s, s.dmmMode);
    return `Multimeter dial — ${DMM_MODE_LABEL[s.dmmMode]}${s.dmmMode !== 'OFF' ? ` · reads ${r.value} ${r.unit}` : ''} · click / right-click / scroll to turn`;
  }
  if (h === 'scope.screen') {
    const r = readings(s);
    return `CRT — CH1 ${r.ch1.pp.toFixed(2)} Vpp, CH2 ${r.ch2.pp.toFixed(2)} Vpp`;
  }
  if (ctl) {
    const name = `${ctl.label ?? h.split('.').pop()}${ctl.sub && ctl.kind !== 'bnc' ? ` / ${ctl.sub}` : ''}`;
    const v = controlValue(h, s);
    const how = ctl.kind === 'button' ? 'click to press' : ctl.kind === 'bnc' ? 'BNC socket' : 'scroll, or click / right-click (Shift = faster)';
    return `${name}${v ? ` — ${v}` : ''} · ${how}`;
  }
  if (h.startsWith('comp:')) {
    const c = s.comps.find((x) => x.id === h.slice(5));
    if (!c) return null;
    return `${c.id}: ${partLabel(c)} · ${c.kind === 'IC' ? 'click for pinout' : 'drag to move, click to edit'}`;
  }
  if (h.startsWith('wire:')) {
    const w = s.wires.find((x) => x.id === h.slice(5));
    return w ? `Wire: ${nodeLabel(w.a)} ↔ ${nodeLabel(w.b)} · click to select, Delete to remove` : null;
  }
  if (h.startsWith('tr.swbtn')) return `Logic switch S${h.slice(8)} = ${+s.switches[Number(h.slice(8)) - 1]} · click to toggle`;
  if (h === 'tr.pulsebtn') return 'Pulser — press and hold: P goes HIGH (P̅ LOW) for exactly one clean pulse, no switch bounce';
  const { nets, digital } = sim(s);
  const lvl = digital?.net.get(nets.of(h));
  const level = (h.startsWith('tr.') || h.startsWith('zif:')) && lvl !== undefined ? ` = ${lvl ? 'HIGH (1)' : 'LOW (0)'}` : '';
  const net = nets.of(h);
  const others = new Set<string>();
  for (const w of s.wires) for (const [x, y] of [[w.a, w.b], [w.b, w.a]]) if (nets.of(x) === net && y !== h && x !== y) others.add(nodeLabel(y, s.comps));
  return `${nodeLabel(h, s.comps)}${level}${others.size ? ` — linked to ${[...others].slice(0, 3).join(', ')}` : ''} · click to start / finish a wire`;
}

function Hud() {
  const hovered = useLab((s) => s.hovered), pending = useLab((s) => s.pending), toast = useLab((s) => s.toast), placing = useLab((s) => s.placing);
  const placingTxt = placing ? `${placing.from ? 'Moving' : 'Placing'} ${placing.kind === 'IC' ? placing.part : placing.kind === 'R' ? 'a resistor' : 'a capacitor'}: ${placing.dragging ? 'release over a hole to drop' : 'click a hole to drop'} · R rotates · Esc cancels` : null;
  useLab((s) => s.fg);
  useLab((s) => s.scope);
  const text = hoverText(hovered);
  return (
    <>
      <div className="hud">
        {placingTxt && <div className="hud-pending">{placingTxt}</div>}
        {pending && <div className="hud-pending">Wire from <b>{nodeLabel(pending)}</b> — click the second point · Esc to cancel</div>}
        {text && <div className="hud-hover">{text}</div>}
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function TopBar() {
  const s = useLab();
  const cat = s.exp.category;
  const lab = labOf(s.exp);
  return (
    <header className="top">
      <div className="brand">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M2 12h3l2-6 4 12 3-9 2 3h6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /></svg>
        <b>Lab Decoded</b>
      </div>
      <div className="seg mini lab-seg" role="radiogroup" aria-label="Lab">
        <button role="radio" aria-checked={lab === 'aec'} className={lab === 'aec' ? 'on' : ''} onClick={() => s.switchLab('aec')} title="Analog Electronic Circuits lab: CRO, function generator, power supply, breadboard">AEC Lab</button>
        <button role="radio" aria-checked={lab === 'dsd'} className={lab === 'dsd' ? 'on' : ''} onClick={() => s.switchLab('dsd')} title="Digital System Design lab: the digital IC trainer kit">DSD Lab</button>
      </div>
      <button className="exp-chip" onClick={() => s.toggle('library', true)} title="Change experiment">
        <span className={`tag ${cat.toLowerCase()}`}>{cat}</span>
        <span className="exp-title">{s.exp.title}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
      </button>
      <div className="seg mini" role="radiogroup" aria-label="Lab mode">
        <button role="radio" aria-checked={s.mode === 'learn'} className={s.mode === 'learn' ? 'on' : ''} onClick={() => s.set({ mode: 'learn' })} title="Ohmi guides you step by step">Learn</button>
        <button role="radio" aria-checked={s.mode === 'practice'} className={s.mode === 'practice' ? 'on' : ''} onClick={() => s.set({ mode: 'practice', guideTargets: [] })} title="Connect, test and verify on your own">Practice</button>
      </div>
      <nav className="actions">
        <button className={`btn ghost ${s.open.quiz ? 'on' : ''}`} onClick={() => s.toggle('quiz', true)}>Viva prep</button>
        <button className={`btn ghost ${s.open.guide ? 'on' : ''}`} onClick={() => s.toggle('guide')}>Instruments</button>
        <button className={`btn ghost ${s.open.drawer ? 'on' : ''}`} onClick={() => s.toggle('drawer')}>Analysis</button>
        <button className={`btn ghost ${s.open.tutor ? 'on' : ''}`} onClick={() => s.toggle('tutor')}>Ask tutor</button>
        <button className="btn primary" onClick={() => s.toggle('record', true)}>Lab record</button>
      </nav>
    </header>
  );
}

export default function App() {
  useEffect(() => {
    loadFromHash();
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const s = useLab.getState();
      if (e.key === 'l' || e.key === 'L') { s.set({ locked: !s.locked }); setOrbit(s.locked); s.showToast(s.locked ? 'View unlocked' : 'View locked — the camera and instruments stay put'); }
      if (e.key === 'Escape') { s.set({ knob: null }); s.cancelPlacing(); s.set({ pending: null, selectedWire: null, selectedComp: null, guideTargets: [] }); }
      if ((e.key === 'r' || e.key === 'R') && s.placing) s.rotatePlacing();
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedComp && !s.selectedWire) s.deleteComp(s.selectedComp);
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedWire) s.removeWire(s.selectedWire);
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); s.undo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); s.redo(); }
    };
    // Tinkercad-style drag & drop: tiles → bench, and moving placed parts
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ray = new THREE.Raycaster();
    const move = (e: PointerEvent) => {
      const s = useLab.getState();
      if (drag.inst) {
        const cam = (window as any).labCamera as THREE.Camera | undefined;
        const cv = document.querySelector('.stage canvas') as HTMLCanvasElement | null;
        if (!cam || !cv) return;
        const r = cv.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
        const p = new THREE.Vector3();
        if (!ray.ray.intersectPlane(plane, p)) return;
        const { k, hit, off } = drag.inst;
        const base = instBase(k as InstKey);
        // keep the instrument on the table
        const x = Math.min(13.5, Math.max(-13.5, base.x + off[0] + p.x - hit.x)) - base.x;
        const z = Math.min(6.8, Math.max(-6.8, base.z + off[1] + p.z - hit.z)) - base.z;
        s.setInstOff(k, x, z);
        drag.moved = true;
        return;
      }
      if (drag.press && !s.placing && Math.hypot(e.clientX - drag.press.x, e.clientY - drag.press.y) > 6) {
        s.moveComp(drag.press.id, true);
        drag.moved = true;
        drag.press = null;
        return;
      }
      if (drag.start && Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > 6) drag.moved = true;
    };
    const up = (e: PointerEvent) => {
      const s = useLab.getState();
      drag.press = null;
      drag.inst = null;
      setOrbit(!s.locked);
      const p = s.placing;
      if (p?.dragging) {
        if (!drag.moved) s.set({ placing: { ...p, dragging: false } }); // a plain click on a tile: now click a hole to drop
        else if ((e.target as HTMLElement)?.tagName === 'CANVAS' && s.hovered) {
          s.dropPlacing(s.hovered);
          drag.suppressUntil = Date.now() + 300;
        } else s.cancelPlacing();
      }
      drag.start = null;
      drag.moved = false;
    };
    window.addEventListener('keydown', k);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('keydown', k);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, []);
  return (
    <div className="app">
      <TopBar />
      <main>
        <StepPanel />
        <div className="stage">
          <LabScene />
          <Toolbar />
          <Hud />
          <Inspector />
          <KnobPanel />
          <GuideBuddy />
          <GuidePanel />
          <TutorPanel />
          <AnalysisDrawer />
        </div>
        <ComponentsPanel />
      </main>
      <RecordModal />
      <FinishCard />
      <LibraryModal />
      <QuizModal />
    </div>
  );
}
