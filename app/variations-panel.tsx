'use client';
import { useEffect, useState } from 'react';
import { currentVariations, variationTypes, designOptions, type Variation } from '@/lib/variations';
import type { JobEvent } from '@/lib/events';

const blank = (): Variation => ({ variationId: crypto.randomUUID(), type: 'Alteration', areas: '', description: '', reason: '', reference: '', amount: null, status: 'Draft', approval: '', emailEvidence: '', emailConfirmed: false, design: 'Review required', designReference: '' });
const money = (n: number) => new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n);

export default function VariationsPanel({ job, onSaved }: { job: string; onSaved?: () => Promise<void> }) {
  const [events, setEvents] = useState<JobEvent[]>([]), [draft, setDraft] = useState<Variation | null>(null), [previous, setPrevious] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [ready, setReady] = useState(false);
  async function load() {
    const r = await fetch('/api/operations?job=' + encodeURIComponent(job), { cache: 'no-store' });
    const v = await r.json() as { events: JobEvent[]; error?: string };
    if (!r.ok) throw Error(v.error);
    setEvents(v.events); setReady(true);
  }
  useEffect(() => { load().catch(e => setError(e.message)); }, [job]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!draft) return; const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, [draft]);
  const current = currentVariations(events), total = current.reduce((n, e) => n + (e.data.status === 'Approved' ? (e.data.amount ?? 0) : 0), 0);
  async function upload(file: File) {
    setBusy(true); setError('');
    try {
      const f = new FormData(); f.set('file', file); f.set('job', job); f.set('kind', 'Client documents'); f.set('revision', 'Variation written agreement');
      const r = await fetch('/api/workspace', { method: 'POST', body: f }), v = await r.json() as { id: string; error?: string };
      if (!r.ok) throw Error(v.error);
      setDraft(d => d ? { ...d, emailEvidence: v.id, emailConfirmed: false } : d);
    } catch (err) { setError(err instanceof Error ? err.message : 'Upload failed'); } finally { setBusy(false); }
  }
  return <section className="panel section-space"><div className="panel-title"><div><h2>Alterations, extensions &amp; variations</h2><p className="muted">Changes to the quoted scope, configuration or hire terms</p></div><button type="button" className="primary" disabled={!ready || busy || !!draft} onClick={() => { setDraft(blank()); setPrevious(''); setError(''); }}>Add variation</button></div>
    <div className="ops-form"><p>Approved price adjustments: <strong>{money(total)} ex GST</strong> · {money(total * 1.1)} incl. GST</p>
      <p className="muted">Charges are positive; credits are negative. Adjustments are kept separate from the original quote. Written client agreement is required before alteration work starts. Price approval does not approve a design change — the responsible designer must review changes that affect the configuration, loading or ties.</p>
      {error && <p className="notice error" role="alert">{error}</p>}
      {draft && <form onSubmit={async e => { e.preventDefault(); setBusy(true); setError(''); try { const r = await fetch('/api/operations?job=' + encodeURIComponent(job), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'variation', data: draft, previousRecord: previous || null }) }), v = await r.json() as { error?: string }; if (!r.ok) throw Error(v.error); await load(); setDraft(null); if (onSaved) await onSaved(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save variation'); } finally { setBusy(false); } }}>
        <fieldset disabled={busy} className="form-grid"><legend>{previous ? 'Update variation — history retained' : 'New variation'}</legend>
          <label>Type<select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value as Variation['type'] })}>{variationTypes.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Affected scaffold areas<input required maxLength={300} value={draft.areas} onChange={e => setDraft({ ...draft, areas: e.target.value })} placeholder="e.g. A1, A2" /></label>
          <label className="span-all">Requested change, components and site arrangements<textarea required maxLength={2000} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value, emailConfirmed: false })} /></label>
          <label className="span-all">Reason / requested by<textarea required maxLength={1500} value={draft.reason} onChange={e => setDraft({ ...draft, reason: e.target.value })} /></label>
          <label>Original quote / drawing reference<input required maxLength={300} value={draft.reference} onChange={e => setDraft({ ...draft, reference: e.target.value })} /></label>
          <label>Client price adjustment, ex GST<input type="number" step="0.01" min={-1000000} max={1000000} value={draft.amount ?? ''} placeholder="Leave blank until priced" onChange={e => setDraft({ ...draft, amount: e.target.value === '' ? null : Number(e.target.value), emailConfirmed: false })} /></label>
          <label>Client approval<select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as Variation['status'] })}>{['Draft', 'Awaiting client approval', 'Approved', 'Rejected'].map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Written approval — sender / date / reference<input required={draft.status === 'Approved'} maxLength={500} value={draft.approval} onChange={e => setDraft({ ...draft, approval: e.target.value })} /></label>
          <label className="span-all">Upload written agreement (PDF or screenshot)<input type="file" accept="application/pdf,image/jpeg,image/png" onChange={e => { const file = e.target.files?.[0]; if (file) upload(file); }} />{draft.emailEvidence && <a href={'/api/workspace?file=' + encodeURIComponent(draft.emailEvidence)} target="_blank" rel="noreferrer">View saved agreement</a>}</label>
          <label className="ops-check span-all"><input type="checkbox" required={draft.status === 'Approved'} checked={draft.emailConfirmed} onChange={e => setDraft({ ...draft, emailConfirmed: e.target.checked })} />I have checked that the attached agreement covers this exact change and price before work starts.</label>
          <label>Design review<select value={draft.design} onChange={e => setDraft({ ...draft, design: e.target.value as Variation['design'] })}>{designOptions.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Designer / revision / approval reference, or no-change reason<input required={draft.design !== 'Review required'} maxLength={500} value={draft.designReference} onChange={e => setDraft({ ...draft, designReference: e.target.value })} /></label>
          <p className="span-all muted">After an approved alteration, update the area in Areas &amp; design, record stock additions on dockets, and re-inspect before the area is used again. A missing agreement or design clearance holds erection, handover and close-out.</p>
          <div className="button-row span-all"><button className="primary">{busy ? 'Saving…' : 'Save variation'}</button><button type="button" onClick={() => { if (confirm('Discard unsaved variation changes?')) setDraft(null); }}>Cancel</button></div>
        </fieldset></form>}
      {current.map(e => <details className="scope" key={e.id}><summary>{e.data.type} · {e.data.areas} · {e.data.description} · {e.data.amount === null ? 'Unpriced' : money(e.data.amount) + ' ex GST'} · {e.data.status}</summary>
        <p>Reason: {e.data.reason}</p><p>Original reference: {e.data.reference}</p><p>Design: {e.data.design} — {e.data.designReference || 'Awaiting review'}</p><p>Written approval: {e.data.approval || 'Not recorded'}</p>
        {e.data.emailEvidence ? <p><a href={'/api/workspace?file=' + encodeURIComponent(e.data.emailEvidence)} target="_blank" rel="noreferrer">View written agreement</a></p> : <p className="notice">On hold — written agreement is missing.</p>}
        <small>{e.actor} · {new Date(e.created).toLocaleString('en-AU')}</small>
        <p><button type="button" disabled={busy || !!draft} onClick={() => { setDraft({ ...blank(), ...e.data, emailEvidence: e.data.emailEvidence || '', emailConfirmed: false }); setPrevious(e.id); setError(''); }}>Update / record approval</button></p>
        <details><summary>Version history</summary>{events.filter(h => h.kind === 'variation' && h.data.variationId === e.data.variationId).map(h => <p key={h.id}>{new Date(h.created).toLocaleString('en-AU')} · {h.actor} · {h.data.status} · {h.data.amount === null ? 'Unpriced' : money(h.data.amount)} · {h.data.description} · {h.data.design}</p>)}</details></details>)}
      {ready && !current.length && <p>No variations recorded for this job.</p>}
    </div></section>;
}
