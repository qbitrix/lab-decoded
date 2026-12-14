import { useEffect, useRef, useState } from 'react';
import { useLab } from '../lab/store';
import { askTutor, aiMode, getSampler } from '../ai/tutor';

/** minimal, safe formatter: **bold**, bullet lines, paragraphs (React escapes all text) */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => {
        const lines = para.split('\n');
        const bullet = lines.every((l) => /^\s*([•\-*]|\d+\.)\s/.test(l));
        const inline = (l: string) => l.split(/(\*\*[^*]+\*\*)/).map((p, k) => (p.startsWith('**') ? <b key={k}>{p.slice(2, -2)}</b> : <span key={k}>{p}</span>));
        return bullet ? (
          <ul key={i}>{lines.map((l, k) => <li key={k}>{inline(l.replace(/^\s*([•\-*]|\d+\.)\s/, ''))}</li>)}</ul>
        ) : (
          <p key={i}>{lines.map((l, k) => <span key={k}>{inline(l)}{k < lines.length - 1 && <br />}</span>)}</p>
        );
      })}
    </>
  );
}

const SUGGEST = ['What should I do next?', 'Why is the trace rolling?', 'How do I find the frequency?', 'Check my wiring'];

export function TutorPanel() {
  const open = useLab((s) => s.open.tutor), msgs = useLab((s) => s.tutor), busy = useLab((s) => s.tutorBusy), say = useLab((s) => s.say), setBusy = useLab((s) => s.setTutorBusy), toggle = useLab((s) => s.toggle);
  const [q, setQ] = useState('');
  const [stream, setStream] = useState('');
  const [mode, setMode] = useState(aiMode());
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' });
  }, [msgs.length, stream, open]);
  useEffect(() => {
    if (mode === 'claude') getSampler().then((s) => !s && setMode('local'));
  }, []);
  if (!open) return null;
  const ask = async (text: string) => {
    if (!text.trim() || busy) return;
    setQ('');
    say({ role: 'user', text });
    setBusy(true);
    setStream('');
    const ans = await askTutor(text, (t) => setStream(t));
    setStream('');
    say({ role: 'assistant', text: ans });
    setBusy(false);
  };
  return (
    <aside className="tutor" aria-label="AI Lab Tutor">
      <header>
        <div>
          <b>AI Lab Tutor</b>
          <span className="muted small">{mode === 'claude' ? 'Claude · sees your live bench' : mode === 'endpoint' ? 'Connected model · sees your live bench' : 'Built-in tutor · checks your live bench'}</span>
        </div>
        <button className="btn ghost sm" onClick={() => toggle('tutor', false)} aria-label="Close tutor">Close</button>
      </header>
      <div className="msgs" ref={box}>
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role} ${m.kind ?? ''}`}>
            <Rich text={m.text} />
          </div>
        ))}
        {busy && <div className="msg assistant">{stream ? <Rich text={stream} /> : <span className="muted">Looking at your bench…</span>}</div>}
      </div>
      <div className="suggest">
        {SUGGEST.map((t) => (
          <button key={t} className="chip" onClick={() => ask(t)} disabled={busy}>{t}</button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about this step, the CRO, theory…" aria-label="Ask the tutor" />
        <button className="btn primary" disabled={busy || !q.trim()}>Ask</button>
      </form>
    </aside>
  );
}
