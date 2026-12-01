'use client';
import { useState } from 'react';
import { emptySwms, swmsFields, swmsSources, swmsTemplateVersion, type Swms } from '@/lib/swms';
import { business } from '@/lib/business';
import type { JobEvent } from '@/lib/events';

const labels = { task: 'Task', hazards: 'Hazards and risks', controls: 'Selected controls — how they will be applied', responsible: 'Responsible person / role' } as const;

export default function SwmsPanel({ job, events, save, busy }: { job: { name: string; address: string }; events: JobEvent[]; save: (a: string, d: unknown) => Promise<boolean>; busy: boolean }) {
  const records = events.filter(e => e.kind === 'swms'), latest = records[0];
  const [draft, setDraft] = useState<Swms>(() => latest ? { ...latest.data, status: 'Draft', confirmed: false, revision: latest.data.revision + '-update' } : structuredClone(emptySwms));
  const [savedView, setSavedView] = useState(false);
  return <div className="swms">
    <div className="notice"><strong>{swmsTemplateVersion} · Scaffold erection, alteration and dismantling</strong><p>Master draft for site adaptation. Review on site with affected workers, HSRs and the builder before high-risk work. Hung, suspended, cantilevered or crane-loaded scaffolds, mast climbers and other unaddressed tasks need additional task-specific planning and controls.</p></div>
    <div className="button-row swms-no-print"><button onClick={() => setSavedView(!savedView)}>{savedView ? 'Edit next revision' : 'View saved versions'}</button><button onClick={() => window.print()}>Print / save PDF</button></div>
    {savedView ? <section className="panel ops-form"><h2>Saved SWMS versions</h2>{records.map(r => <details key={r.id}><summary>Revision {r.data.revision} · {r.data.status} · {new Date(r.created).toLocaleString('en-AU')}</summary>
      <p>Recorded by {r.actor} · Reviewer: {r.data.reviewer || 'Not recorded'}</p>{swmsFields.map(([k, label]) => <p key={k}><strong>{label}: </strong>{r.data.fields[k] || 'Not completed'}</p>)}
      {r.data.rows.map((x: Swms['rows'][number], i: number) => <article key={i}><h3>{x.task}</h3><p>{x.hazards}</p><p>{x.controls}</p><p>Responsible: {x.responsible}</p></article>)}
      <p>Removed / excluded activities: {r.data.removed || 'None recorded'}</p><h3>Worker acknowledgements</h3>
      {events.filter(e => e.kind === 'swms-ack' && e.data.swms === r.id).map(e => <p key={e.id}>{e.data.worker} — {e.data.company} · recorded by {e.actor} · {new Date(e.created).toLocaleString('en-AU')}</p>)}</details>)}
      {!records.length && <p>No SWMS saved for this job.</p>}</section>
      : <form className="panel ops-form" onSubmit={async e => { e.preventDefault(); if (await save('swms', draft)) setSavedView(true); }}>
        <h2>{job.name} — {job.address}</h2><p><strong>{draft.status}</strong> · {business.name} · {business.legalName} · ABN {business.abn}</p>
        <label>Revision<input required value={draft.revision} onChange={e => setDraft({ ...draft, revision: e.target.value })} /></label>
        {swmsFields.map(([k, label]) => <label key={k}>{label}<textarea required={draft.status === 'Site review recorded'} value={draft.fields[k] || ''} onChange={e => setDraft({ ...draft, fields: { ...draft.fields, [k]: e.target.value } })} rows={3} placeholder="Record the actual arrangements, people and limits for this site. Explain any not-applicable item." /></label>)}
        <h2>Work sequence, hazards and controls</h2><p className="muted">Edit each step into the actual method to be used. Name who implements and monitors the controls. Remove irrelevant steps and add missing site activities.</p>
        {draft.rows.map((r, i) => <fieldset key={i}><legend>Step {i + 1}</legend>{(['task', 'hazards', 'controls', 'responsible'] as const).map(k => <label key={k}>{labels[k]}<textarea required rows={k === 'controls' ? 5 : 2} value={r[k]} onChange={e => setDraft({ ...draft, rows: draft.rows.map((x, j) => i === j ? { ...x, [k]: e.target.value } : x) })} /></label>)}
          <button type="button" className="swms-no-print" onClick={() => setDraft({ ...draft, removed: [draft.removed, r.task].filter(Boolean).join('; '), rows: draft.rows.filter((_, j) => j !== i) })}>Remove step from this site revision</button></fieldset>)}
        <button type="button" className="swms-no-print" onClick={() => setDraft({ ...draft, rows: [...draft.rows, { task: '', hazards: '', controls: '', responsible: '' }] })}>Add site-specific step</button>
        <label>Removed activities and scope exclusions<textarea value={draft.removed} onChange={e => setDraft({ ...draft, removed: e.target.value })} /></label>
        <div className="notice"><strong>Stop work if controls are missing, ineffective or not being followed.</strong><p>Make the area safe, tag the scaffold out of use where needed, notify the supervisor, reassess and revise. Rebrief affected workers before resuming. Keep the current SWMS available at the work location.</p></div>
        <label>Review status<select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as Swms['status'] })}><option>Draft</option><option>Site review recorded</option></select></label>
        <label>Responsible reviewer — name and role<input value={draft.reviewer} onChange={e => setDraft({ ...draft, reviewer: e.target.value })} /></label>
        <label className="ops-check"><input type="checkbox" checked={draft.confirmed} onChange={e => setDraft({ ...draft, confirmed: e.target.checked })} />I confirm the responsible reviewer has reviewed this method on site with affected workers and the builder, selected the actual controls and checked the applicable jurisdiction and site requirements.</label>
        <p className="muted">This records the review you report. It is not automatic certification or a substitute for the scaffold design and competent planning.</p>
        <button className="primary swms-no-print" disabled={busy}>Save immutable SWMS revision</button></form>}
    {latest?.data.status === 'Site review recorded' && <form className="panel ops-form swms-no-print" onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget), form = e.currentTarget; if (await save('swms-ack', { swms: latest.id, worker: f.get('worker'), company: f.get('company'), confirmed: true })) form.reset(); }}>
      <h2>Record worker briefing — revision {latest.data.revision}</h2>
      <label>Worker name<input name="worker" required maxLength={150} /></label><label>Company<input name="company" required maxLength={150} defaultValue={business.name} /></label>
      <label className="ops-check"><input type="checkbox" required />The named worker has been consulted, understands this revision and its controls, and has acknowledged the briefing.</label>
      <p className="muted">Recorded by the signed-in account on the worker’s behalf. This is not the worker’s digital signature. Rebrief and acknowledge every revised SWMS.</p>
      <button className="primary" disabled={busy}>Record acknowledgement</button></form>}
    <details className="panel ops-form"><summary>Template preparation sources</summary><p>Victoria-based starting point. Confirm local requirements for interstate work.</p>{swmsSources.map(([n, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{n}</a>)}</details>
  </div>;
}
