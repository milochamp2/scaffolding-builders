'use client';
import { useState } from 'react';
import { allAreas, currentAreas, currentInspection, latestInspection, inspectionChecks, inspectionTypes, inspectionResults, roundingRules, type Area } from '@/lib/areas';
import { hireDates } from '@/lib/hire';
import { today, type JobEvent } from '@/lib/events';
import { business } from '@/lib/business';

type Doc = { id: string; name: string; job: string; mime: string };
export type Save = (action: string, data: unknown, extra?: Record<string, unknown>) => Promise<boolean>;
const blankArea = (): Area => ({ areaId: '', name: '', system: '', configuration: '', loading: '', designRef: '', revision: '', designer: '', released: false, weeklyHire: null, includedWeeks: 0, minimumWeeks: 0, rounding: 'Part week charged as full week', inspectionIntervalDays: 7, status: 'Active' });
const stamp = (s: string) => new Date(s).toLocaleString('en-AU');
const tagClass = (result?: string) => !result ? 'unsafe' : result === 'Safe for use' ? 'safe' : result.includes('restrictions') ? 'restricted' : 'unsafe';

/** Status badge for an area: inspection outcome plus overdue / not-current warnings. */
export function areaStatus(events: JobEvent[], areaId: string) {
  const inspection = currentInspection(events, areaId), dates = hireDates(events, areaId);
  if (dates['Dismantled']) return { label: 'Dismantled', className: '' };
  if (!inspection) return { label: latestInspection(events, areaId) ? 'Re-inspection required — area revised' : 'Not inspected — do not use', className: 'danger' };
  if (inspection.data.result === 'Not safe — do not use') return { label: 'Not safe — do not use', className: 'danger' };
  if (inspection.data.nextDue && inspection.data.nextDue < today()) return { label: `Inspection overdue since ${inspection.data.nextDue}`, className: 'danger' };
  return { label: `${inspection.data.result} · next due ${inspection.data.nextDue}`, className: inspection.data.result === 'Safe for use' ? 'confirmed' : 'warning' };
}

export default function AreasPanel({ mode, job, events, documents, save, busy, refreshDocuments }: { mode: 'Areas & design' | 'Inspections & tags'; job: { id: string; name: string; address: string }; events: JobEvent[]; documents: Doc[]; save: Save; busy: boolean; refreshDocuments: () => Promise<unknown> }) {
  const [error, setError] = useState(''), [uploading, setUploading] = useState(false), [draft, setDraft] = useState<Area | null>(null), [previous, setPrevious] = useState(''), [selected, setSelected] = useState(''), [tags, setTags] = useState(false);
  const won = events.find(e => e.kind === 'job-won');
  const areas = currentAreas(events), every = allAreas(events), docs = documents.filter(d => d.job === job.id), photos = docs.filter(d => d.mime.startsWith('image/'));
  const area = areas.find(a => a.data.areaId === selected);

  async function upload(form: HTMLFormElement) {
    setUploading(true); setError('');
    try {
      const f = new FormData(form); f.set('job', job.id); f.set('kind', mode === 'Areas & design' ? 'Drawings / design' : 'Survey & site photos'); f.set('revision', mode === 'Areas & design' ? 'Design / configuration' : 'Inspection evidence');
      const r = await fetch('/api/workspace', { method: 'POST', body: f }), v = await r.json() as { error?: string };
      if (!r.ok) throw Error(v.error || 'Upload failed');
      await refreshDocuments(); form.reset();
    } catch (e) { setError((e as Error).message); } finally { setUploading(false); }
  }
  const num = (v: string) => v === '' ? null : Number(v);

  if (mode === 'Areas & design') return <div>{error && <div className="notice error" role="alert">{error}</div>}
    <div className="ops-columns">
      <section className="panel"><div className="panel-title"><h2>Quote accepted</h2></div>
        {won ? <div className="ops-form"><span className="tag confirmed">Accepted</span><p>Quote: {won.data.quote}</p><p>Client PO: {won.data.po || 'Not supplied'}</p><p>Acceptance: {won.data.approval}</p>{won.data.notes && <p>{won.data.notes}</p>}<small>Recorded by {won.actor} · {stamp(won.created)}</small></div>
          : <form className="ops-form" onSubmit={async e => { e.preventDefault(); await save('job-won', Object.fromEntries(new FormData(e.currentTarget))); }}>
            <label>Accepted quote number / revision<input name="quote" required maxLength={2000} /></label>
            <label>Client purchase order<input name="po" maxLength={500} /></label>
            <label>Acceptance reference — who accepted, date and how<input name="approval" required maxLength={2000} /></label>
            <label>Agreed hire terms, exclusions and notes<textarea name="notes" maxLength={3000} /></label>
            <button className="primary" disabled={busy}>Record accepted quote</button></form>}
        <div className="ops-form ops-upload"><h3>Design &amp; configuration documents</h3>{docs.filter(d => !d.mime.startsWith('image/')).map(d => <a key={d.id} href={'/api/workspace?file=' + d.id} target="_blank" rel="noreferrer">{d.name}</a>)}
          <form onSubmit={e => { e.preventDefault(); upload(e.currentTarget); }}><label>Upload design, drawing or manufacturer configuration<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx" required /></label><button disabled={uploading}>Upload document</button></form></div>
      </section>
      <section className="panel"><div className="panel-title"><h2>{draft ? (previous ? `Revise area ${draft.areaId}` : 'New scaffold area') : 'Scaffold areas'}</h2>{!draft && <button className="primary" disabled={busy} onClick={() => { setDraft(blankArea()); setPrevious(''); }}>Add area</button>}</div>
        {draft ? <form className="ops-form" onSubmit={async e => { e.preventDefault(); if (await save('area', draft, { previousRecord: previous || null })) setDraft(null); }}>
          <label>Area ID<input required value={draft.areaId} disabled={!!previous} pattern="[A-Za-z0-9._\-]{1,30}" onChange={e => setDraft({ ...draft, areaId: e.target.value })} placeholder="e.g. A1" /><small>Use a separate area wherever the job is erected or handed over in stages.</small></label>
          <label>Area name / location<input required maxLength={200} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Front elevation" /></label>
          <label>System and manufacturer<input required maxLength={200} value={draft.system} onChange={e => setDraft({ ...draft, system: e.target.value })} /></label>
          <label>Configuration — lifts, bays, access, loading bays, sheeting, special spans<textarea required maxLength={2000} value={draft.configuration} onChange={e => setDraft({ ...draft, configuration: e.target.value })} /></label>
          <label>Intended use and loading — as confirmed by the responsible designer<input required maxLength={500} value={draft.loading} onChange={e => setDraft({ ...draft, loading: e.target.value })} /></label>
          <label>Design / manufacturer configuration reference<input required maxLength={300} value={draft.designRef} onChange={e => setDraft({ ...draft, designRef: e.target.value })} /></label>
          <label>Drawing revision<input required maxLength={100} value={draft.revision} onChange={e => setDraft({ ...draft, revision: e.target.value })} /></label>
          <label>Designer / reviewer<input required maxLength={200} value={draft.designer} onChange={e => setDraft({ ...draft, designer: e.target.value })} /></label>
          <fieldset><legend>Hire terms for this area (AUD ex GST)</legend>
            <label>Weekly hire<input type="number" min={0} step="0.01" value={draft.weeklyHire ?? ''} placeholder="Not agreed yet" onChange={e => setDraft({ ...draft, weeklyHire: num(e.target.value) })} /></label>
            <label>Weeks included in erection price<input type="number" min={0} step={1} required value={draft.includedWeeks} onChange={e => setDraft({ ...draft, includedWeeks: Number(e.target.value) })} /></label>
            <label>Minimum hire weeks<input type="number" min={0} step={1} required value={draft.minimumWeeks} onChange={e => setDraft({ ...draft, minimumWeeks: Number(e.target.value) })} /></label>
            <label>Partial-week rounding<select value={draft.rounding} onChange={e => setDraft({ ...draft, rounding: e.target.value as Area['rounding'] })}>{roundingRules.map(r => <option key={r}>{r}</option>)}</select></label>
          </fieldset>
          <label>Scheduled inspection interval (days)<input type="number" min={1} max={90} step={1} required value={draft.inspectionIntervalDays} onChange={e => setDraft({ ...draft, inspectionIntervalDays: Number(e.target.value) })} /><small>Set the interval required by the design, manufacturer and site. Event-triggered inspections are recorded separately.</small></label>
          <label>Status<select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as Area['status'] })}><option>Active</option><option>Removed from scope</option></select></label>
          <label className="ops-check"><input type="checkbox" checked={draft.released} disabled={!won} onChange={e => setDraft({ ...draft, released: e.target.checked })} />Design / configuration approved and released for erection by the authorised person.</label>
          {!won && <p className="muted">Record the accepted quote before releasing an area.</p>}
          {previous && <p className="muted">Saving a revision keeps the history. The area must be re-inspected before it is used again.</p>}
          <div className="button-row"><button className="primary" disabled={busy}>Save area</button><button type="button" onClick={() => setDraft(null)}>Cancel</button></div></form>
          : <div className="ops-history">{every.map(a => <article key={a.id}><h3>{a.data.areaId} · {a.data.name}</h3><p>{a.data.system} · {a.data.designRef} Rev {a.data.revision}</p><p>{a.data.configuration}</p><p>Hire: {a.data.weeklyHire === null ? 'weekly rate not agreed' : `$${a.data.weeklyHire.toFixed(2)}/week`} · {a.data.includedWeeks} included · {a.data.minimumWeeks} minimum · {a.data.rounding}</p>
            <span className={'tag ' + (a.data.status !== 'Active' ? '' : a.data.released ? 'confirmed' : 'warning')}>{a.data.status !== 'Active' ? a.data.status : a.data.released ? 'Released for erection' : 'Design not released'}</span> <span className={'tag ' + areaStatus(events, a.data.areaId).className}>{areaStatus(events, a.data.areaId).label}</span>
            <p><button disabled={busy} onClick={() => { setDraft({ ...a.data }); setPrevious(a.id); }}>Revise area</button></p><small>{a.actor} · {stamp(a.created)}</small></article>)}
            {!every.length && <p>No scaffold areas yet. Add one area per elevation or stage that is erected or handed over separately.</p>}</div>}
      </section></div></div>;

  return <div className={tags ? 'printing-tags' : ''}>{error && <div className="notice error" role="alert">{error}</div>}
    <div className="panel ops-form tag-controls"><div className="button-row"><strong>{areas.length} active areas · {areas.filter(a => areaStatus(events, a.data.areaId).className === 'danger').length} need attention</strong><button onClick={() => setTags(!tags)} disabled={!areas.length}>{tags ? 'Back to inspections' : 'Scaffold tags'}</button>{tags && <button onClick={() => window.print()}>Print tags</button>}</div>
      <p className="muted">Record a handover inspection before first use, scheduled inspections at the area’s interval, and inspections after alterations, repairs, adverse weather or impact. Overdue and failed checks stay visible here.</p></div>
    {tags ? <div className="scaf-tags">{areas.map(a => { const q = currentInspection(events, a.data.areaId), cls = tagClass(q?.data.result); return <article className={'scaf-tag ' + cls} key={a.id}>
      <small>{business.name.toUpperCase()} · SCAFFOLD TAG</small><span className="tag-status">{cls === 'safe' ? 'SAFE FOR USE' : cls === 'restricted' ? 'RESTRICTED USE' : 'DO NOT USE'}</span>
      <h2>{a.data.areaId}</h2><p>{a.data.name}<br />{job.name}<br />{job.address}</p>
      <p><b>Configuration:</b> {a.data.designRef} Rev {a.data.revision}<br /><b>Loading:</b> {a.data.loading}</p>
      {q?.data.restrictions && <p><b>Restrictions:</b> {q.data.restrictions}</p>}
      <p><b>Inspected:</b> {q ? `${new Date(q.created).toLocaleDateString('en-AU')} · ${q.data.inspector}` : 'Not inspected'}<br /><b>Next inspection due:</b> {q?.data.nextDue || '—'}</p>
      <small>Inspection {q?.id || 'outstanding'} · Printed {new Date().toLocaleString('en-AU')} · Replace this tag after every inspection or change.</small></article>; })}</div>
      : <div className="ops-columns"><section className="panel"><div className="panel-title"><h2>Areas</h2></div><div className="ops-history">{areas.map(a => { const s = areaStatus(events, a.data.areaId); return <article key={a.id}><button onClick={() => setSelected(a.data.areaId)} aria-pressed={selected === a.data.areaId}><strong>{a.data.areaId}</strong> · {a.data.name}</button><p>{a.data.designRef} Rev {a.data.revision} · every {a.data.inspectionIntervalDays} days</p><span className={'tag ' + s.className}>{s.label}</span></article>; })}{!areas.length && <p>Add scaffold areas in Areas &amp; design first.</p>}</div></section>
        <section className="panel"><div className="panel-title"><h2>{area ? 'Inspect ' + area.data.areaId : 'Select an area'}</h2></div>
          {area && <><form key={area.id} className="ops-form" onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget); await save('inspection', { areaId: area.data.areaId, areaRecord: area.id, type: f.get('type'), inspector: f.get('inspector'), competency: f.get('competency'), checks: inspectionChecks.map((_, i) => f.get('check' + i)), result: f.get('result'), restrictions: f.get('restrictions'), nextDue: f.get('nextDue'), notes: f.get('notes'), photos: f.getAll('photo'), authorised: f.get('authorised') === 'on' }); }}>
            <p className="muted">{area.data.configuration}</p>
            <label>Inspection type<select name="type">{inspectionTypes.map(t => <option key={t}>{t}</option>)}</select></label>
            <label>Inspector name<input name="inspector" required maxLength={200} /></label>
            <label>Competency / licence class and number<input name="competency" required maxLength={300} placeholder="e.g. SI — licence number sighted" /></label>
            {inspectionChecks.map((c, i) => <label key={c}>{c}<select name={'check' + i} defaultValue="Fail"><option>Fail</option><option>Pass</option><option>N/A</option></select></label>)}
            <label>Outcome<select name="result">{inspectionResults.map(r => <option key={r}>{r}</option>)}</select></label>
            <label>Use limitations / restricted sections<textarea name="restrictions" maxLength={2000} /></label>
            <label>Next inspection due<input type="date" name="nextDue" defaultValue={new Date(Date.now() + area.data.inspectionIntervalDays * 86400000).toISOString().slice(0, 10)} /></label>
            <label>Defects, rectification and reasons for every N/A<textarea name="notes" required maxLength={3000} /></label>
            <fieldset><legend>Photo evidence</legend>{photos.map(d => <label className="ops-check" key={d.id}><input type="checkbox" name="photo" value={d.id} /><a href={'/api/workspace?file=' + d.id} target="_blank" rel="noreferrer">{d.name}</a></label>)}{!photos.length && <p>Upload a photo below first.</p>}</fieldset>
            <label className="ops-check"><input name="authorised" type="checkbox" required />I am authorised and competent to inspect this scaffold against its design, manufacturer and site requirements.</label>
            <p className="muted">Releasing for use requires no failed checks, a next due date and photo evidence. This is the business’s inspection record; it does not replace design certification. Reinspection keeps the earlier record.</p>
            <button disabled={busy} className="primary">Save inspection</button></form>
            <form className="ops-form ops-upload" onSubmit={e => { e.preventDefault(); upload(e.currentTarget); }}><label>Upload inspection photo<input name="file" type="file" accept="image/png,image/jpeg" required /></label><button disabled={uploading}>Upload evidence</button><small>Upload time is saved. Original capture time is not verified.</small></form>
            <div className="ops-history"><h3>Inspection history</h3>{events.filter(e => e.kind === 'inspection' && e.data.areaId === area.data.areaId).map(e => <article key={e.id}><span className={'tag ' + (e.data.result === 'Safe for use' ? 'confirmed' : e.data.result.includes('restrictions') ? 'warning' : 'danger')}>{e.data.result}</span> <strong>{e.data.type}{e.data.areaRecord !== area.id ? ' · earlier area revision' : ''}</strong><p>{e.data.inspector} · {e.data.competency}</p><p>{e.data.notes}</p>{e.data.restrictions && <p>Restrictions: {e.data.restrictions}</p>}<p>Next due: {e.data.nextDue || '—'}</p><small>{e.actor} · {stamp(e.created)}</small></article>)}</div></>}
        </section></div>}
  </div>;
}
