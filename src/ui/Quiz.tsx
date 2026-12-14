import { useEffect, useMemo, useState } from 'react';
import { useLab } from '../lab/store';
import { OhmiFace } from './Ohmi';
import { Rich } from './TutorPanel';

/** Virtual-Labs-style pretest / viva practice, one question at a time with Ohmi explaining */
export function QuizModal() {
  const open = useLab((s) => s.open.quiz), toggle = useLab((s) => s.toggle), exp = useLab((s) => s.exp);
  const [set, setSet] = useState<'pre' | 'post'>('pre');
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const qs = exp.quiz?.[set] ?? [];
  // shuffle the options once per question so the answer is not always first
  const order = useMemo(() => {
    const q = qs[i];
    if (!q) return [];
    const idx = q.options.map((_, k) => k);
    // seeded Fisher-Yates so the order is stable while answering but differs per question
    let seed = [...q.q].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 2166136261);
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let k = idx.length - 1; k > 0; k--) {
      const r = Math.floor(rnd() * (k + 1));
      [idx[k], idx[r]] = [idx[r], idx[k]];
    }
    return idx;
  }, [set, i, exp.id]);
  useEffect(() => {
    setI(0);
    setPick(null);
    setRight(0);
  }, [set, exp.id, open]);
  if (!open) return null;
  const close = () => toggle('quiz', false);
  const q = qs[i];
  const finished = i >= qs.length;
  const correct = pick !== null && q && pick === q.answer;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal quiz" role="dialog" aria-label="Viva prep">
        <header>
          <nav className="tabs">
            <button className={set === 'pre' ? 'on' : ''} onClick={() => setSet('pre')}>Before the lab</button>
            <button className={set === 'post' ? 'on' : ''} onClick={() => setSet('post')}>Viva practice</button>
          </nav>
          <button className="btn ghost sm" onClick={close}>Close</button>
        </header>
        {!exp.quiz ? (
          <p className="pad muted">This experiment has no questions yet.</p>
        ) : finished ? (
          <div className="pad quiz-end">
            <OhmiFace mood="cheer" size={96} />
            <h3>{set === 'pre' ? 'You’re ready for the lab.' : 'Nice, you’re viva-ready.'}</h3>
            <p className="muted">You got {right} of {qs.length} right on the first try. Go over any you missed before the real lab.</p>
            <div className="row gap wrap center">
              <button className="btn" onClick={() => { setI(0); setPick(null); setRight(0); }}>Try again</button>
              {set === 'pre' ? <button className="btn primary" onClick={() => setSet('post')}>Viva practice</button> : <button className="btn primary" onClick={close}>Back to the bench</button>}
            </div>
          </div>
        ) : (
          <div className="pad">
            <div className="qbar"><i style={{ width: `${(i / qs.length) * 100}%` }} /></div>
            <p className="muted small">Question {i + 1} of {qs.length}</p>
            <h3 className="qtext">{q.q}</h3>
            <div className="opts">
              {order.map((k) => (
                <button
                  key={k}
                  className={`opt ${pick === null ? '' : k === q.answer ? 'right' : k === pick ? 'wrong' : 'dim'}`}
                  disabled={pick !== null}
                  onClick={() => {
                    setPick(k);
                    if (k === q.answer) setRight((r) => r + 1);
                  }}
                >
                  {q.options[k]}
                </button>
              ))}
            </div>
            {pick !== null && (
              <div className={`feedback ${correct ? 'ok' : 'no'}`}>
                <OhmiFace mood={correct ? 'cheer' : 'think'} size={58} />
                <div>
                  <b>{correct ? 'That’s right!' : 'Not quite.'}</b>
                  <Rich text={q.why} />
                </div>
                <button className="btn primary" onClick={() => { setI(i + 1); setPick(null); }} autoFocus>{i + 1 < qs.length ? 'Continue' : 'Finish'}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
