import { useEffect, useRef, useState } from 'react';
import { useLab, checkCond } from '../lab/store';
import { diagnose } from '../ai/tutor';
import { Rich } from './TutorPanel';

export type Mood = 'talk' | 'cheer' | 'think';

/** Ohmi — an original guide character: a little oscilloscope with a sine-wave smile. */
export function OhmiFace({ mood = 'talk', size = 92, talking = false }: { mood?: Mood; size?: number; talking?: boolean }) {
  const eye = '#9cffb0';
  return (
    <svg viewBox="0 0 120 140" width={size} height={(size * 140) / 120} className={`ohmi ${mood} ${talking ? 'talking' : ''}`} aria-hidden>
      <line x1="60" y1="22" x2="60" y2="9" stroke="#8a8270" strokeWidth="3" />
      <circle cx="60" cy="8" r="6" fill="#ff5a4e" className="ohmi-led" />
      {/* arms */}
      {mood === 'cheer' ? (
        <>
          <path d="M20 58 Q6 40 10 24" stroke="#c9c2ad" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M100 58 Q114 40 110 24" stroke="#c9c2ad" strokeWidth="7" fill="none" strokeLinecap="round" />
        </>
      ) : mood === 'think' ? (
        <>
          <path d="M20 62 Q8 70 14 82" stroke="#c9c2ad" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M100 62 Q112 56 96 44" stroke="#c9c2ad" strokeWidth="7" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M20 62 Q8 70 14 82" stroke="#c9c2ad" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M100 60 Q116 50 112 34" stroke="#c9c2ad" strokeWidth="7" fill="none" strokeLinecap="round" className="ohmi-wave" />
        </>
      )}
      {/* legs */}
      <rect x="38" y="94" width="11" height="22" rx="4" fill="#b9b19b" />
      <rect x="71" y="94" width="11" height="22" rx="4" fill="#b9b19b" />
      <ellipse cx="42" cy="118" rx="11" ry="5" fill="#8a8270" />
      <ellipse cx="78" cy="118" rx="11" ry="5" fill="#8a8270" />
      {/* body */}
      <rect x="16" y="20" width="88" height="78" rx="20" fill="#f3efe2" stroke="#c9c2ad" strokeWidth="3" />
      <rect x="26" y="29" width="68" height="50" rx="11" fill="#1d5f5a" />
      <path d="M26 54 H94 M60 29 V79" stroke="#2f7a73" strokeWidth="1" />
      {/* eyes */}
      {mood === 'cheer' ? (
        <>
          <path d="M38 50 q7 -9 14 0" stroke={eye} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M68 50 q7 -9 14 0" stroke={eye} strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <g className="ohmi-eyes">
          <ellipse cx={mood === 'think' ? 48 : 45} cy={mood === 'think' ? 44 : 47} rx="5.5" ry="7.5" fill={eye} />
          <ellipse cx={mood === 'think' ? 78 : 75} cy={mood === 'think' ? 44 : 47} rx="5.5" ry="7.5" fill={eye} />
        </g>
      )}
      {/* sine-wave mouth */}
      {mood === 'cheer' ? (
        <path d="M42 62 Q60 78 78 62" stroke={eye} strokeWidth="4" fill="none" strokeLinecap="round" />
      ) : mood === 'think' ? (
        <path d="M48 68 q6 -4 12 0 t12 0" stroke={eye} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M42 66 q6 -6 12 0 t12 0 t12 0" stroke={eye} strokeWidth="3.5" fill="none" strokeLinecap="round" className="ohmi-mouth" />
      )}
      <circle cx="30" cy="89" r="3.5" fill="#2f86c9" />
      <circle cx="42" cy="89" r="3.5" fill="#2f9a4e" />
      <circle cx="54" cy="89" r="3.5" fill="#d23a2f" />
    </svg>
  );
}

function say(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''));
    u.rate = 1.02;
    u.pitch = 1.15;
    synth.speak(u);
  } catch {
    /* speech not available */
  }
}

const NICE = ['Nice work!', 'That’s exactly right!', 'Perfect connection!', 'You’re getting the hang of this!', 'Great job!'];

export function GuideBuddy() {
  const s = useLab();
  const { exp, stepIdx, mode, cheer } = s;
  const step = exp.steps[stepIdx];
  const [why, setWhy] = useState(false);
  const [check, setCheck] = useState<string[] | null>(null);
  const [open, setOpen] = useState(true);
  const [showCheer, setShowCheer] = useState(false);
  const lastSpoken = useRef('');
  useEffect(() => {
    setWhy(false);
    setCheck(null);
  }, [stepIdx, exp.id]);
  useEffect(() => {
    if (!cheer || cheer.big) return;
    setShowCheer(true);
    const t = setTimeout(() => setShowCheer(false), 3200);
    return () => clearTimeout(t);
  }, [cheer?.id]);
  const done = checkCond(step.done, s, step.id);
  const practice = mode === 'practice';

  let mood: Mood = 'talk';
  let text: string;
  if (showCheer && cheer) {
    mood = 'cheer';
    text = cheer.text;
  } else if (check) {
    mood = check.length ? 'think' : 'cheer';
    text = check.length ? `Hmm, let’s check a few things:\n${check.slice(0, 3).map((c) => `• ${c}`).join('\n')}` : 'Everything I can check on your bench looks right for this step!';
  } else if (practice) {
    mood = 'think';
    text = `Practice mode: build it your way. Stuck on **${step.title}**? Tap “Hint”.`;
  } else {
    text = `**Step ${stepIdx + 1} of ${exp.steps.length}: ${step.title}**\n${step.instruction}`;
  }
  const whyText = step.explain ?? step.hint ?? 'This step sets up the next measurement. Ask me in the tutor chat if you want the theory behind it.';

  useEffect(() => {
    if (!s.speak || !open) return;
    const t = why ? whyText : text;
    if (t !== lastSpoken.current) {
      lastSpoken.current = t;
      say(t);
    }
  }, [text, why, s.speak, open]);

  if (!open)
    return (
      <button className="buddy-mini" onClick={() => setOpen(true)} aria-label="Open Ohmi, your lab guide">
        <OhmiFace mood={mood} size={58} />
      </button>
    );

  return (
    <div className={`buddy ${practice ? 'quiet' : ''}`}>
      <OhmiFace mood={mood} talking={mood === 'talk' && !practice} size={practice ? 70 : 92} />
      <div className="bubble" role="status" aria-live="polite">
        <div className="bubble-h">
          <b>Ohmi</b>
          <div className="row gap">
            <button className={`icon-btn ${s.speak ? 'on' : ''}`} onClick={() => s.set({ speak: !s.speak })} aria-label={s.speak ? 'Stop reading aloud' : 'Read aloud'} title="Read aloud">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />{s.speak && <path d="M16 8a5 5 0 0 1 0 8M18.5 5.5a8.5 8.5 0 0 1 0 13" stroke="currentColor" strokeWidth="2" fill="none" />}</svg>
            </button>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Minimise Ohmi">–</button>
          </div>
        </div>
        <Rich text={text} />
        {why && !practice && !showCheer && <div className="why"><Rich text={whyText} /></div>}
        <div className="row gap wrap">
          {practice ? (
            <>
              <button className="btn sm" onClick={() => setCheck(diagnose(useLab.getState()))}>Hint</button>
              <button className="btn sm ghost" onClick={() => s.set({ mode: 'learn' })}>Teach me step by step</button>
            </>
          ) : (
            <>
              {step.targets.length > 0 && <button className="btn sm" onClick={() => { s.set({ guideTargets: [] }); step.view && s.goView(step.view); }}>Show me</button>}
              <button className={`btn sm ${why ? 'on' : 'ghost'}`} onClick={() => setWhy(!why)}>Why?</button>
              <button className="btn sm ghost" onClick={() => setCheck(check ? null : diagnose(useLab.getState()))}>{check ? 'Back to step' : 'Check my work'}</button>
              {'manual' in step.done && !done && (
                <button className="btn sm primary" onClick={() => { s.markManual(step.id); s.doCheer(`${NICE[stepIdx % NICE.length]} On to step ${Math.min(stepIdx + 2, exp.steps.length)}.`); s.setStep(stepIdx + 1); }}>Got it</button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function FinishCard() {
  const cheer = useLab((s) => s.cheer), set = useLab((s) => s.set), toggle = useLab((s) => s.toggle);
  const exp = useLab((s) => s.exp), obs = useLab((s) => s.observations);
  if (!cheer?.big) return null;
  return (
    <div className="scrim">
      <div className="finish" role="dialog" aria-label="Lab complete">
        <OhmiFace mood="cheer" size={130} />
        <h2>You finished the lab!</h2>
        <p>{exp.title}</p>
        <p className="muted small">{obs.length ? `${obs.length} readings recorded. ` : ''}Turn it into a lab record, or keep experimenting on the bench.</p>
        <div className="row gap wrap center">
          <button className="btn primary" onClick={() => { set({ cheer: null }); toggle('record', true); }}>Generate lab record</button>
          <button className="btn ghost" onClick={() => set({ cheer: null })}>Keep experimenting</button>
        </div>
      </div>
    </div>
  );
}

export { NICE };
