import { useEffect, useRef, useState } from 'react';
import { useLab } from '../lab/store';
import { TDIV, VDIV } from '../lab/layout';
import { eng } from '../lab/sim/calcs';
import { fgFreq, fgVpp, fgVppSet } from '../lab/sim/analog';
import { fgLcdCanvas, scopeCanvas } from '../scene/screens';
import type { ViewName } from '../lab/types';

function Mirror({ src, w, h, overlay, onDrag }: { src: HTMLCanvasElement; w: number; h: number; overlay?: (c: CanvasRenderingContext2D) => void; onDrag?: (x: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ov = useRef(overlay);
  ov.current = overlay;
  useEffect(() => {
    let id = 0;
    const loop = () => {
      const c = ref.current?.getContext('2d');
      if (c) {
        c.drawImage(src, 0, 0, w, h);
        ov.current?.(c);
      }
      id = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [src]);
  const drag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onDrag || (e.type === 'pointermove' && e.buttons !== 1)) return;
    const r = e.currentTarget.getBoundingClientRect();
    onDrag(((e.clientX - r.left) / r.width) * 10);
  };
  return <canvas ref={ref} width={w} height={h} className="mirror" onPointerDown={drag} onPointerMove={drag} style={{ touchAction: onDrag ? 'none' : undefined }} />;
}

function CursorHelper() {
  const cursors = useLab((s) => s.cursors), set = useLab((s) => s.set), timeIdx = useLab((s) => s.scope.timeIdx), x10 = useLab((s) => s.scope.x10), xy = useLab((s) => s.scope.xy), fg = useLab((s) => s.fg);
  const tdiv = TDIV[timeIdx] / (x10 ? 10 : 1);
  const dDiv = Math.abs(cursors[1] - cursors[0]);
  const T = dDiv * tdiv;
  return (
    <div>
      <Mirror
        src={scopeCanvas}
        w={500}
        h={400}
        onDrag={(x) => {
          const c = useLab.getState().cursors;
          const k = Math.abs(c[0] - x) < Math.abs(c[1] - x) ? 0 : 1;
          const n: [number, number] = [...c] as any;
          n[k] = Math.round(Math.max(0, Math.min(10, x)) * 20) / 20;
          set({ cursors: n });
        }}
        overlay={(c) => {
          const cs = useLab.getState().cursors;
          c.strokeStyle = '#ffb300';
          c.lineWidth = 2;
          c.setLineDash([6, 4]);
          cs.forEach((x, i) => {
            c.beginPath();
            c.moveTo(x * 50, 0);
            c.lineTo(x * 50, 400);
            c.stroke();
            c.fillStyle = '#ffb300';
            c.font = 'bold 15px sans-serif';
            c.fillText(i ? 'X2' : 'X1', x * 50 + 4, 16);
          });
          c.setLineDash([]);
        }}
      />
      {xy ? (
        <p className="note">The scope is in X-Y mode — switch XY off to measure time.</p>
      ) : (
        <div className="formula">
          <div>Drag the amber cursors onto two matching points one cycle apart.</div>
          <div>
            Δ = <b>{dDiv.toFixed(2)} div</b> × {eng(tdiv, 's')}/div = <b>T = {eng(T, 's')}</b>
          </div>
          <div>
            f = 1/T = <b>{T > 0 ? eng(1 / T, 'Hz') : '—'}</b> <span className="muted">(generator LCD: {eng(fgFreq(fg), 'Hz')})</span>
          </div>
        </div>
      )}
    </div>
  );
}

function AttenDemo() {
  const fg = useLab((s) => s.fg), setFG = useLab((s) => s.setFG);
  return (
    <div>
      <Mirror src={fgLcdCanvas} w={400} h={150} />
      <div className="row gap wrap">
        {([0, 20, 40] as const).map((a) => (
          <button key={a} className={`btn sm ${fg.atten === a ? 'primary' : 'ghost'}`} onClick={() => setFG({ atten: a, menu: 0 })}>
            {a ? `−${a} dB` : '0 dB'}
          </button>
        ))}
      </div>
      <table className="mini">
        <tbody>
          <tr><td>Amplitude knob sets</td><td>{fgVppSet(fg).toFixed(2)} Vpp</td></tr>
          <tr><td>Attenuation factor</td><td>× {fg.atten === 0 ? '1' : fg.atten === 20 ? '0.1' : '0.01'} (10^(−dB/20))</td></tr>
          <tr><td>Output (open circuit)</td><td><b>{fgVpp(fg) >= 1 ? `${fgVpp(fg).toFixed(2)} Vpp` : `${(fgVpp(fg) * 1000).toFixed(1)} mVpp`}</b></td></tr>
        </tbody>
      </table>
      <p className="muted small">Line 2 of the LCD shows the output amplitude (press MENU to cycle lines). Watch CH1 on the scope shrink by 10× per step.</p>
    </div>
  );
}

type Topic = { title: string; body: string[]; targets: string[]; view: ViewName; extra?: () => JSX.Element };
const SCOPE_TOPICS: Topic[] = [
  { title: 'Power, Intensity and Focus', body: ['Press the orange power button (top-left of the control panel).', 'Intensity sets trace brightness. Focus makes it sharp — turn it until the line is thinnest.'], targets: ['scope.btn.power', 'scope.knob.intensity', 'scope.knob.focus'], view: 'scope' },
  { title: 'Coupling: AC / DC / Gnd', body: ['DC shows the whole signal including its DC level. AC blocks the DC part, so only the changing part is shown.', 'Gnd disconnects the input: you see a flat 0 V line. Use it with Y Shift to park the zero line on a graticule line before measuring.'], targets: ['scope.btn.ch1acdc', 'scope.btn.ch1gnd', 'scope.btn.ch2acdc', 'scope.btn.ch2gnd'], view: 'scope' },
  { title: 'Volts/Div and Y Shift', body: ['The blue CH1 and green CH2 knobs set Volts/Div. Choose a value that makes the wave 4–6 divisions tall.', 'Vpp = vertical divisions × Volts/Div. Example: 4 div × 1 V/div = 4 Vpp.', 'Y Shift 1 / Y Shift 2 move each trace up or down.'], targets: ['scope.knob.ch1', 'scope.knob.ch2', 'scope.knob.yshift1', 'scope.knob.yshift2'], view: 'scope' },
  { title: 'Time/Div', body: ['The red Time/Div knob sets how much time each horizontal division represents. The small LCD shows the value (e.g. “.2mS”).', 'Aim for 1–3 complete cycles across the screen.'], targets: ['scope.knob.timediv', 'scope.lcd'], view: 'scope' },
  { title: 'Getting a stable trace (trigger)', body: ['A trace that rolls sideways is untriggered: each sweep starts at a different point of the wave.', 'Press AUTO LEVEL, or turn LEVEL until the trace locks. +/− chooses the rising or falling edge. CH1/2 (Trig 1/2) chooses which channel triggers.'], targets: ['scope.btn.autolevel', 'scope.knob.level', 'scope.btn.slope', 'scope.btn.chsel'], view: 'scope' },
  { title: 'Reading frequency from the graticule', body: ['T = (divisions for one cycle) × Time/Div, then f = 1/T.'], targets: ['scope.screen'], view: 'scope', extra: () => <CursorHelper /> },
  { title: 'Dual and X-Y modes', body: ['Mono/Dual shows one or both channels. XY plots CH1 (vertical) against CH2 (horizontal): a line means in phase, an ellipse means a phase shift.'], targets: ['scope.btn.mono', 'scope.btn.xy'], view: 'scope' },
];
const FG_TOPICS: Topic[] = [
  { title: 'Waveform (Function)', body: ['Press the yellow FUNCTION button to cycle Sine → Square → Triangle. The LCD shows the choice on line 4.'], targets: ['fg.btn.function', 'fg.lcd'], view: 'fg' },
  { title: 'Frequency: Range + Frequency Variable', body: ['The white FREQUENCY RANGE button picks the decade (3, 30, 300, 3K … 3M). The LCD shows it at the start of line 4.', 'FREQUENCY VARIABLE tunes within that range. Example: range 3K, knob near 1/3 → about 1.00 kHz.'], targets: ['fg.btn.range', 'fg.knob.freq'], view: 'fg' },
  { title: 'Amplitude and DC Offset', body: ['AMPLITUDE VARIABLE sets the peak-to-peak output (up to 20 Vpp open circuit).', 'DC OFFSET adds a DC level; fully centred (the “Off” mark) means no offset. Duty Cycle changes the square-wave high time.'], targets: ['fg.knob.amp', 'fg.knob.offset', 'fg.knob.duty'], view: 'fg' },
  { title: 'Attenuation (red ATTEN)', body: ['Each press steps 0 dB → −20 dB → −40 dB. −20 dB divides the output by 10, −40 dB by 100. Use it for millivolt signals.'], targets: ['fg.btn.atten', 'fg.lcd'], view: 'fg', extra: () => <AttenDemo /> },
  { title: 'Output 50Ω and the clip lead', body: ['The signal leaves through the OUTPUT 50Ω BNC. On the bench the lead splits into a red clip (signal) and a black clip (ground).', 'Always connect the black clip to circuit ground, otherwise there is no return path.'], targets: ['fg.bnc.out', 'fg.out', 'fg.gnd'], view: 'bench' },
];

export function GuidePanel() {
  const open = useLab((s) => s.open.guide), toggle = useLab((s) => s.toggle), set = useLab((s) => s.set), goView = useLab((s) => s.goView);
  const [tab, setTab] = useState<'scope' | 'fg'>('scope');
  const [openIdx, setOpenIdx] = useState(0);
  const sc = useLab((s) => s.scope);
  if (!open) return null;
  const topics = tab === 'scope' ? SCOPE_TOPICS : FG_TOPICS;
  return (
    <aside className="guide" aria-label="Instrument basics">
      <header>
        <b>Instrument basics</b>
        <button className="btn ghost sm" onClick={() => { toggle('guide', false); set({ guideTargets: [] }); }}>Close</button>
      </header>
      <nav className="tabs">
        <button className={tab === 'scope' ? 'on' : ''} onClick={() => { setTab('scope'); setOpenIdx(0); }}>Oscilloscope · 801C</button>
        <button className={tab === 'fg' ? 'on' : ''} onClick={() => { setTab('fg'); setOpenIdx(0); }}>Function generator · 4061</button>
      </nav>
      <div className="guide-body">
        {tab === 'scope' && (
          <p className="muted small">
            Now: CH1 {eng(VDIV[sc.ch1.vdivIdx], 'V')}/div {sc.ch1.coupling} · CH2 {eng(VDIV[sc.ch2.vdivIdx], 'V')}/div {sc.ch2.coupling} · {eng(TDIV[sc.timeIdx], 's')}/div · {sc.autoLevel ? 'Auto Level' : 'manual trigger'}
          </p>
        )}
        {topics.map((t, i) => (
          <div key={t.title} className={`topic ${openIdx === i ? 'open' : ''}`}>
            <button className="topic-h" onClick={() => setOpenIdx(openIdx === i ? -1 : i)} aria-expanded={openIdx === i}>
              <span>{t.title}</span>
              <span className="muted">{openIdx === i ? '−' : '+'}</span>
            </button>
            {openIdx === i && (
              <div className="topic-b">
                {t.body.map((b) => <p key={b}>{b}</p>)}
                <button className="btn sm" onClick={() => { set({ guideTargets: t.targets }); goView(t.view); }}>Show me on the bench</button>
                {t.extra && t.extra()}
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}
