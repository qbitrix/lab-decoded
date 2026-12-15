import { Fragment } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLab, labOf } from '../lab/store';
import { generateRecord, toMarkdown } from '../lab/record';
import { polishRecord, aiMode } from '../ai/tutor';
import { BUILTIN, validateExperiment } from '../lab/experiments';
import { decodeShare, encodeShare, loadLibrary, saveLibrary } from '../lab/library';
import { Rich } from './TutorPanel';
import type { ExperimentDef } from '../lab/types';

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <header>
          <b>{title}</b>
          <button className="btn ghost sm" onClick={onClose}>Close</button>
        </header>
        {children}
      </div>
    </div>
  );
}

async function copy(text: string, ok: string) {
  try {
    await navigator.clipboard.writeText(text);
    useLab.getState().showToast(ok);
  } catch {
    useLab.getState().showToast('Copy was blocked — select the text and copy it manually.');
  }
}
const canDownload = !(window as any).claude?.use;
function download(name: string, text: string, type = 'text/markdown') {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
  } catch {
    /* blocked in sandboxed viewers — Copy is the fallback */
  }
}

/** small Markdown renderer for AI output: headings, tables, bullets, bold (all text escaped by React) */
function Markdown({ text }: { text: string }) {
  const blocks: JSX.Element[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^#{1,6}\s/.test(l)) {
      const lvl = l.match(/^#+/)![0].length;
      const t = l.replace(/^#+\s*/, '');
      blocks.push(lvl <= 1 ? <h1 key={i}>{t}</h1> : <h2 key={i}>{t}</h2>);
      i++;
    } else if (l.trim().startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      blocks.push(
        <div className="scroll" key={i}>
          <table>
            <thead><tr>{rows[0]?.map((c, k) => <th key={k}>{c}</th>)}</tr></thead>
            <tbody>{rows.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (l.trim() === '') i++;
    else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() !== '' && !/^#{1,6}\s/.test(lines[i]) && !lines[i].trim().startsWith('|')) para.push(lines[i++]);
      blocks.push(<Rich key={i} text={para.join('\n')} />);
    }
  }
  return <>{blocks}</>;
}

// ── Generate Lab Record ──────────────────────────────────────
export function RecordModal() {
  const open = useLab((s) => s.open.record), toggle = useLab((s) => s.toggle);
  const s = useLab();
  const rec = useMemo(() => (open ? generateRecord(useLab.getState()) : null), [open, s.observations, s.wires, s.comps]);
  const [polished, setPolished] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setPolished(null), [open]);
  if (!open || !rec) return null;
  const md = polished ?? toMarkdown(rec);
  const close = () => toggle('record', false);
  return (
    <Modal title="Lab record" onClose={close} wide>
      <div className="row gap wrap toolbar">
        <button className="btn primary" onClick={() => copy(md, 'Lab record copied as Markdown')}>Copy as Markdown</button>
        {canDownload && <button className="btn ghost" onClick={() => download(`${s.exp.id}-record.md`, md)}>Download .md</button>}
        <button
          className="btn ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await polishRecord(toMarkdown(rec));
            setBusy(false);
            if (r) setPolished(r);
            else useLab.getState().showToast(aiMode() === 'local' ? 'AI polishing needs the Claude-hosted version or a VITE_TUTOR_ENDPOINT.' : 'The AI could not polish the record right now.');
          }}
        >
          {busy ? 'Polishing…' : polished ? 'Polish again with AI' : 'Polish wording with AI'}
        </button>
        {polished && <button className="btn ghost" onClick={() => setPolished(null)}>Show generated version</button>}
      </div>
      <article className="record">
        {polished ? (
          <Markdown text={polished} />
        ) : (
          <>
            <h1>{rec.title}</h1>
            {rec.sections.map((sec) => (
              <section key={sec.h}>
                <h2>{sec.h}</h2>
                <Rich text={sec.body.replace(/^- /gm, '• ')} />
                {sec.table && (
                  <div className="scroll">
                    <table>
                      <thead><tr>{sec.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>{sec.table.rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody>
                    </table>
                    {sec.table.note && <p className="muted small">{sec.table.note}</p>}
                  </div>
                )}
              </section>
            ))}
          </>
        )}
      </article>
    </Modal>
  );
}

// ── Experiment library + publish / upload ────────────────────
export function LibraryModal() {
  const open = useLab((s) => s.open.library), toggle = useLab((s) => s.toggle), exp = useLab((s) => s.exp), load = useLab((s) => s.loadExperiment);
  const [mine, setMine] = useState<ExperimentDef[]>(loadLibrary());
  const [mode, setMode] = useState<'browse' | 'publish' | 'upload'>('browse');
  const [filter, setFilter] = useState('');
  const [pub, setPub] = useState({ title: '', author: '', summary: '', includeWiring: true });
  const [json, setJson] = useState('');
  const [err, setErr] = useState('');
  const [link, setLink] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setMine(loadLibrary());
      setPub({ title: `${exp.title} (my version)`, author: '', summary: exp.summary, includeWiring: true });
      setErr('');
      setLink('');
    }
  }, [open]);
  if (!open) return null;
  const close = () => toggle('library', false);
  const lab = labOf(exp);
  const all = [...BUILTIN.map((e) => ({ e, own: false })), ...mine.map((e) => ({ e, own: true }))].filter(({ e }) => labOf(e) === lab && `${e.title} ${e.category} ${e.summary}`.toLowerCase().includes(filter.toLowerCase()));
  const build = (): ExperimentDef => {
    const s = useLab.getState();
    return {
      ...structuredClone(s.exp),
      id: `${s.exp.id.replace(/-u\w+$/, '')}-u${Date.now().toString(36)}`,
      title: pub.title || s.exp.title,
      author: pub.author || 'Anonymous',
      summary: pub.summary || s.exp.summary,
      components: structuredClone(s.comps),
      initial: { ...s.exp.initial, fg: { ...s.fg }, scope: { ...s.scope }, rps: { ...s.rps } },
      solution: pub.includeWiring && s.wires.length ? s.wires.map((w) => ({ a: w.a, b: w.b, color: w.color })) : s.exp.solution,
    };
  };
  const addMine = (e: ExperimentDef) => {
    const next = [...mine.filter((x) => x.id !== e.id), e];
    setMine(next);
    if (!saveLibrary(next)) useLab.getState().showToast('This browser blocks local storage — use Copy JSON to keep it.');
  };
  const importText = (text: string) => {
    try {
      const obj = JSON.parse(text);
      const v = validateExperiment(obj);
      if (v) return setErr(v);
      addMine(obj);
      setErr('');
      setJson('');
      setMode('browse');
      useLab.getState().showToast(`Added “${obj.title}” to your library`);
    } catch (e: any) {
      setErr(`Not valid JSON: ${e.message}`);
    }
  };
  return (
    <Modal title="Experiment library" onClose={close} wide>
      <nav className="tabs">
        <button className={mode === 'browse' ? 'on' : ''} onClick={() => setMode('browse')}>Browse</button>
        <button className={mode === 'publish' ? 'on' : ''} onClick={() => setMode('publish')}>Publish current</button>
        <button className={mode === 'upload' ? 'on' : ''} onClick={() => setMode('upload')}>Upload / paste</button>
      </nav>
      {mode === 'browse' && (
        <div>
          <p className="muted small lib-note">Showing the {lab === 'dsd' ? 'DSD' : 'AEC'} lab. Use the AEC Lab / DSD Lab switch at the top to change labs.</p>
          <input className="search" placeholder="Search experiments" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <div className="lib">
            {all.map(({ e, own }, i) => (
              <Fragment key={e.id}>
              {(i === 0 || (all[i - 1].e.group ?? '') !== (e.group ?? '')) && <h3 className="lib-group">{e.group ?? (own ? 'My experiments' : 'Getting started')}</h3>}
              <div className={`lib-item ${e.id === exp.id ? 'cur' : ''}`}>
                <div>
                  <span className={`tag ${e.category.toLowerCase()}`}>{e.category}</span> {own && <span className="tag">Mine</span>}
                  <h4>{e.title}</h4>
                  <p className="muted small">{e.summary}</p>
                  <p className="muted small">{e.steps.length} steps · {e.author ?? 'Unknown author'}</p>
                </div>
                <div className="col gap">
                  <button className="btn primary sm" onClick={() => { load(e); close(); }}>Load</button>
                  {e.solution && <button className="btn ghost sm" onClick={() => { load(e, true); close(); }}>Load pre-wired</button>}
                  <button className="btn ghost sm" onClick={() => copy(JSON.stringify(e, null, 2), 'Experiment JSON copied')}>Copy JSON</button>
                  {own && <button className="btn ghost sm" onClick={() => { const n = mine.filter((x) => x.id !== e.id); setMine(n); saveLibrary(n); }}>Remove</button>}
                </div>
              </div>
              </Fragment>
            ))}
          </div>
        </div>
      )}
      {mode === 'publish' && (
        <div className="form">
          <p className="muted">Saves the current experiment — your component values, instrument settings and (optionally) your wiring as the answer key — so others can load it without rebuilding.</p>
          <label className="field">Title<input value={pub.title} onChange={(e) => setPub({ ...pub, title: e.target.value })} /></label>
          <label className="field">Author<input value={pub.author} onChange={(e) => setPub({ ...pub, author: e.target.value })} placeholder="Your name or batch" /></label>
          <label className="field">Summary<textarea rows={3} value={pub.summary} onChange={(e) => setPub({ ...pub, summary: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={pub.includeWiring} onChange={(e) => setPub({ ...pub, includeWiring: e.target.checked })} /> Include my current wiring as the solution</label>
          <div className="row gap wrap">
            <button className="btn primary" onClick={() => { const e = build(); addMine(e); useLab.getState().showToast(`Published “${e.title}” to your library`); setMode('browse'); }}>Save to my library</button>
            <button className="btn ghost" onClick={async () => { const e = build(); const h = await encodeShare(e); const url = `${location.href.split('#')[0]}#${h}`; setLink(url); copy(url, 'Share link copied'); }}>Copy share link</button>
            <button className="btn ghost" onClick={() => copy(JSON.stringify(build(), null, 2), 'Experiment JSON copied')}>Copy JSON</button>
            {canDownload && <button className="btn ghost" onClick={() => download(`${exp.id}.json`, JSON.stringify(build(), null, 2), 'application/json')}>Download .json</button>}
          </div>
          {link && <p className="small muted break">Share link (anyone who opens it gets this experiment loaded): {link.slice(0, 90)}…</p>}
        </div>
      )}
      {mode === 'upload' && (
        <div className="form">
          <p className="muted">Load a .json experiment file, or paste its JSON. Experiments follow the schema in <code>src/lab/types.ts</code>.</p>
          <input ref={file} type="file" accept=".json,application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) importText(await f.text()); }} />
          <textarea rows={10} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"schema":1,"id":"…","title":"…","category":"Analog", …}' />
          {err && <p className="bad">{err}</p>}
          <div className="row gap">
            <button className="btn primary" onClick={() => importText(json)} disabled={!json.trim()}>Add to library</button>
            <button className="btn ghost" onClick={() => setJson(JSON.stringify(exp, null, 2))}>Start from current experiment</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export async function loadFromHash() {
  if (!location.hash.startsWith('#x-')) return;
  try {
    const e = await decodeShare(location.hash);
    if (e) {
      useLab.getState().loadExperiment(e);
      useLab.getState().showToast(`Loaded shared experiment “${e.title}”`);
    }
  } catch {
    useLab.getState().showToast('That share link could not be read.');
  }
}
