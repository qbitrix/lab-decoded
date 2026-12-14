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
  return (
    <aside className="side left">
      <div className="exp-head">
        <span className={`tag ${exp.category.toLowerCase()}`}>{exp.category}</span>
        <h2>{exp.title}</h2>
        <div className="bar"><i style={{ width: `${(progress / exp.steps.length) * 100}%` }} /></div>
        <span className="muted small">{progress} of {exp.steps.length} steps complete</span>
        <div className="seg" role="radiogroup" aria-label="Lab mode">
          <button role="radio" aria-checked={s.mode === 'learn'} className={s.mode === 'learn' ? 'on' : ''} onClick={() => { s.set({ mode: 'learn' }); s.toggle('tutor', true); }}>Learn<small>tutor guides you</small></button>
          <button role="radio" aria-checked={s.mode === 'practice'} className={s.mode === 'practice' ? 'on' : ''} onClick={() => s.set({ mode: 'practice', guideTargets: [] })}>Practice<small>connect · test · verify</small></button>
        </div>
      </div>

      {s.mode === 'practice' ? (
        <div className="card current">
          <b>Practice mode</b>
          <p className="small">Build it your own way. Steps tick off as soon as your bench meets them, with no hints and no camera moves. Ask the tutor any time, or switch to Learn.</p>
          <button className="btn sm ghost" onClick={() => { s.set({ mode: 'learn' }); s.toggle('tutor', true); }}>Teach me this lab</button>
        </div>
      ) : (
      <div className="card current">
        <div className="row between">
          <b>Step {stepIdx + 1}</b>
          <span className={done[stepIdx] ? 'pill ok' : 'pill'}>{done[stepIdx] ? 'Done' : 'In progress'}</span>
        </div>
        <h3>{step.title}</h3>
        <p className="small muted">Ohmi explains this step at the bottom of the bench. Tap “Why?” there for the reason behind it.</p>
        <div className="row gap wrap">
          <button className="btn ghost" onClick={() => s.setStep(stepIdx - 1)} disabled={stepIdx === 0}>Back</button>
          {'manual' in step.done && !done[stepIdx] ? (
            <button className="btn primary" onClick={() => { s.markManual(step.id); s.doCheer(`${NICE[stepIdx % NICE.length]} On to step ${Math.min(stepIdx + 2, exp.steps.length)}.`); s.setStep(stepIdx + 1); }}>Mark done</button>
          ) : (
            <button className="btn primary" onClick={() => s.setStep(stepIdx + 1)} disabled={stepIdx === exp.steps.length - 1}>Next</button>
          )}
          {step.targets.length > 0 && <button className="btn ghost" onClick={() => step.view && s.goView(step.view)}>Show me</button>}
        </div>
      </div>
      )}


      <ol className="steps path" ref={listRef}>
        {exp.steps.map((st, i) => (
          <li key={st.id} className={`${i === stepIdx ? 'cur' : ''} ${done[i] ? 'done' : ''}`} onClick={() => s.setStep(i)}>
            <span className="num">{done[i] ? '✓' : i + 1}</span>
            <span>{st.title}</span>
          </li>
        ))}
      </ol>

      <div className="card">
        <div className="row between">
          <b>Readings</b>
          <span className="muted small">{s.observations.length} recorded</span>
        </div>
        <LiveReadout />
        <button className="btn primary wide" onClick={s.record}>Record reading</button>
      </div>

      <QuickControls />

      <div className="card">
        <b>Camera</b>
        <div className="row gap wrap">
          {(['bench', 'scope', 'fg', 'dmm', 'breadboard', 'trainer'] as ViewName[]).map((v) => (
            <button key={v} className="btn sm ghost" onClick={() => s.goView(v)}>{{ bench: 'Bench', scope: 'Scope', fg: 'Generator', dmm: 'Multimeter', breadboard: 'Breadboard', trainer: 'Trainer' }[v]}</button>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={s.autoFocus} onChange={(e) => s.set({ autoFocus: e.target.checked })} /> Fly to each step automatically</label>
      </div>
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
      <details className="card">
        <summary><b>Trainer switches</b></summary>
        <div className="row gap wrap">
          {s.switches.map((v, i) => (
            <button key={i} className={`btn sm ${v ? 'primary' : 'ghost'}`} onClick={() => s.toggleSwitch(i)}>S{i + 1} = {+v}</button>
          ))}
        </div>
      </details>
    );
  return (
    <details className="card">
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

