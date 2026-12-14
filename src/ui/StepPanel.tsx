import { useEffect, useRef } from 'react';
import { useLab, checkCond, readings } from '../lab/store';
import { FG_RANGE_LABEL, TDIV, VDIV } from '../lab/layout';
import { eng } from '../lab/sim/calcs';
import { fgFreq, fgVpp } from '../lab/sim/analog';
import type { ViewName } from '../lab/types';
import { DMM_MODE_LABEL } from '../lab/layout';
import { NICE } from './Ohmi';
import { dmmRead } from '../lab/sim/dmm';


export function StepPanel() {
  const s = useLab();
  const { exp, stepIdx } = s;
  const done = exp.steps.map((st) => checkCond(st.done, s, st.id));
  const step = exp.steps[stepIdx];
  const prevDone = useRef<string>('');
  const listRef = useRef<HTMLOListElement>(null);

  // auto-advance when the current step's condition becomes true
  useEffect(() => {
    const key = `${exp.id}:${step.id}`;
    if (done[stepIdx] && prevDone.current !== key && !('manual' in step.done)) {
      prevDone.current = key;
      if (useLab.getState().mode === 'learn') s.say({ role: 'assistant', kind: 'ok', text: `✓ Step ${stepIdx + 1} done — ${step.title}.` });
      s.doCheer(`${NICE[stepIdx % NICE.length]} Step ${stepIdx + 1} done.${stepIdx < exp.steps.length - 1 ? ` Next: ${exp.steps[stepIdx + 1].title}.` : ''}`);
      const t = setTimeout(() => {
        const st = useLab.getState();
        if (st.stepIdx === stepIdx && stepIdx < exp.steps.length - 1) st.setStep(stepIdx + 1);
      }, 900);
      return () => clearTimeout(t);
    }
  }, [done[stepIdx], stepIdx, exp.id]);

  // announce each new step in the tutor and fly the camera
  useEffect(() => {
    const st = useLab.getState();
    if (st.mode === 'learn') {
      st.say({ role: 'assistant', kind: 'step', text: `**Step ${stepIdx + 1}: ${step.title}**\n${step.instruction}` });
      if (st.autoFocus && step.view) st.goView(step.view);
    }
    st.set({ guideTargets: [] });
    listRef.current?.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
  }, [stepIdx, exp.id]);

  const progress = done.filter(Boolean).length;
  useEffect(() => {
    const st = useLab.getState();
    if (progress === exp.steps.length && st.completedFor !== exp.id) {
      st.set({ completedFor: exp.id });
      st.doCheer('Lab complete!', true);
    }
  }, [progress, exp.id]);
  const open = s.open.steps;
  return (
    <aside className={`steps-panel ${open ? 'open' : 'rail'}`} aria-label="Steps">
      <button className="rail-toggle" onClick={() => s.toggle('steps')} aria-expanded={open} aria-label={open ? 'Collapse steps' : 'Expand steps'} title={open ? 'Collapse' : 'Show steps'}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d={open ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {!open ? (
        <ol className="rail-dots" ref={listRef}>
          {exp.steps.map((st, i) => (
            <li key={st.id} className={`${i === stepIdx ? 'cur' : ''} ${done[i] ? 'done' : ''}`}>
              <button onClick={() => s.setStep(i)} title={`${i + 1}. ${st.title}`} aria-label={`Step ${i + 1}: ${st.title}${done[i] ? ' (done)' : ''}`}>{done[i] ? '✓' : i + 1}</button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="steps-body">
          <div className="exp-head">
            <h2>Steps</h2>
            <div className="bar"><i style={{ width: `${(progress / exp.steps.length) * 100}%` }} /></div>
            <span className="muted small">{progress} of {exp.steps.length} complete</span>
          </div>
          <ol className="steps path" ref={listRef}>
            {exp.steps.map((st, i) => (
              <li key={st.id} className={`${i === stepIdx ? 'cur' : ''} ${done[i] ? 'done' : ''}`} onClick={() => s.setStep(i)}>
                <span className="num">{done[i] ? '✓' : i + 1}</span>
                <span>{st.title}</span>
              </li>
            ))}
          </ol>
          <details className="fold" open>
            <summary>Readings <span className="muted small">{s.observations.length} recorded</span></summary>
            <LiveReadout />
            <button className="btn primary wide sm" onClick={s.record}>Record reading</button>
          </details>
          <QuickControls />
        </div>
      )}
    </aside>
  );
}

function LiveReadout() {
  const s = useLab();
  const r = readings(s);
  if (s.exp.category === 'Digital' && r.digital)
    return (
      <div className="readout">
        {s.switches.slice(0, 2).map((v, i) => <span key={i}>S{i + 1} <b>{+v}</b></span>)}
        {r.digital.led.slice(0, 2).map((v, i) => <span key={i}>L{i + 1} <b className={v ? 'lit' : ''}>{v ? 'ON' : 'off'}</b></span>)}
      </div>
    );
  const d = dmmRead(s, s.dmmMode);
  return (
    <div className="readout">
      {s.dmmMode !== 'OFF' && <span className="full">Multimeter {DMM_MODE_LABEL[s.dmmMode]} <b>{d.value} {d.unit}</b></span>}
      <span>f <b>{eng(r.f, 'Hz')}</b></span>
      <span>CH1 <b>{r.ch1.pp.toFixed(2)} Vpp</b></span>
      <span>CH2 <b>{r.ch2.pp.toFixed(2)} Vpp</b></span>
      <span>Δφ <b>{r.phaseDeg === null ? '—' : `${r.phaseDeg.toFixed(1)}°`}</b></span>
    </div>
  );
}

function QuickControls() {
  const s = useLab();
  const { fg, scope } = s;
  if (s.exp.category === 'Digital')
    return (
      <details className="fold">
        <summary><b>Trainer switches</b></summary>
        <div className="row gap wrap">
          {s.switches.map((v, i) => (
            <button key={i} className={`btn sm ${v ? 'primary' : 'ghost'}`} onClick={() => s.toggleSwitch(i)}>S{i + 1} = {+v}</button>
          ))}
        </div>
      </details>
    );
  return (
    <details className="fold">
      <summary><b>Instrument quick controls</b></summary>
      <p className="muted small">Same controls as the 3D panels (scroll on a knob, click / right-click to step).</p>
      <div className="qc">
        <span>Function</span>
        <select value={fg.waveform} onChange={(e) => s.setFG({ waveform: e.target.value as any })}><option value="sine">Sine</option><option value="square">Square</option><option value="triangle">Triangle</option></select>
        <span>Range</span>
        <select value={fg.rangeIdx} onChange={(e) => s.setFG({ rangeIdx: Number(e.target.value) })}>{FG_RANGE_LABEL.map((l, i) => <option key={l} value={i}>{l} Hz</option>)}</select>
        <span>Freq var.</span>
        <input type="range" min={0} max={1} step={0.001} value={Math.log(fg.vernier / 0.033) / Math.log(1 / 0.033)} onChange={(e) => s.setFG({ vernier: 0.033 * Math.pow(1 / 0.033, Number(e.target.value)) })} />
        <span />
        <b className="small">{eng(fgFreq(fg), 'Hz')}</b>
        <span>Amplitude</span>
        <input type="range" min={0} max={1} step={0.005} value={fg.amp} onChange={(e) => s.setFG({ amp: Number(e.target.value) })} />
        <span>Atten</span>
        <select value={fg.atten} onChange={(e) => s.setFG({ atten: Number(e.target.value) as any })}><option value={0}>0 dB</option><option value={20}>−20 dB</option><option value={40}>−40 dB</option></select>
        <span />
        <b className="small">{fgVpp(fg).toFixed(2)} Vpp out</b>
        <span>CH1 V/div</span>
        <select value={scope.ch1.vdivIdx} onChange={(e) => s.setCh(1, { vdivIdx: Number(e.target.value) })}>{VDIV.map((v, i) => <option key={i} value={i}>{eng(v, 'V')}</option>)}</select>
        <span>CH2 V/div</span>
        <select value={scope.ch2.vdivIdx} onChange={(e) => s.setCh(2, { vdivIdx: Number(e.target.value) })}>{VDIV.map((v, i) => <option key={i} value={i}>{eng(v, 'V')}</option>)}</select>
        <span>Time/div</span>
        <select value={scope.timeIdx} onChange={(e) => s.setScope({ timeIdx: Number(e.target.value) })}>{TDIV.map((v, i) => <option key={i} value={i}>{eng(v, 's')}</option>)}</select>
        <span>Coupling</span>
        <div className="row gap">
          {([1, 2] as const).map((ch) => (
            <select key={ch} value={scope[`ch${ch}`].coupling} onChange={(e) => s.setCh(ch, { coupling: e.target.value as any })}>
              <option value="AC">CH{ch} AC</option><option value="DC">CH{ch} DC</option><option value="GND">CH{ch} GND</option>
            </select>
          ))}
        </div>
        <span>Display</span>
        <div className="row gap wrap">
          <label className="check"><input type="checkbox" checked={scope.dual} onChange={(e) => s.setScope({ dual: e.target.checked })} /> Dual</label>
          <label className="check"><input type="checkbox" checked={scope.xy} onChange={(e) => s.setScope({ xy: e.target.checked })} /> XY</label>
          <label className="check"><input type="checkbox" checked={scope.autoLevel} onChange={(e) => s.setScope({ autoLevel: e.target.checked })} /> Auto Level</label>
        </div>
      </div>
    </details>
  );
}

