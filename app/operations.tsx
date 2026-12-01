'use client';
import { useEffect, useState, FormEvent } from 'react';
import { stages, safetyChecks, closeoutChecks } from '@/lib/operations';
import { variationWorkHold } from '@/lib/variations';
import { closeoutBlockers, progressBlocker } from '@/lib/workflow';
import { latestOf, type JobEvent } from '@/lib/events';
import { business, reportRecipient } from '@/lib/business';
import type { Docket } from '@/lib/stock';
import './workspace.css';
import './operations.css';
import './professional.css';
import SectionMenu, { operationsSections } from './section-menu';
import VariationsPanel from './variations-panel';
import SwmsPanel from './swms-panel';
import AreasPanel from './areas-panel';
import HirePanel from './hire-panel';
import StockPanel from './stock-panel';

type Job = { id: string; name: string; address: string };
type Report = { id: string; category: string; recipient: string; subject: string; body: string; status: string; created: string };
type Attendance = { id: string; worker: string; actor: string; entered: string; exited: string | null; data: any };
type Doc = { id: string; name: string; job: string; mime: string };
type OpsData = { error?: string; events: JobEvent[]; attendance: Attendance[]; reports: Report[]; dockets: Docket[] };
const time = (s: string) => new Date(s).toLocaleString('en-AU', { timeZone: 'Australia/Melbourne' });

export default function Operations({ name }: { name: string }) {
  const [jobs, setJobs] = useState<Job[]>([]), [job, setJob] = useState(''), [documents, setDocuments] = useState<Doc[]>([]);
  const [events, setEvents] = useState<JobEvent[]>([]), [reports, setReports] = useState<Report[]>([]), [attendance, setAttendance] = useState<Attendance[]>([]), [dockets, setDockets] = useState<Docket[]>([]);
  const [tab, setTab] = useState('Areas & design'), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [message, setMessage] = useState('');
  useEffect(() => { const section = new URLSearchParams(window.location.search).get('section'); if (section && operationsSections.includes(section)) setTab(section); }, []);
  const current = jobs.find(j => j.id === job), stage = latestOf(events, 'progress'), closeout = latestOf(events, 'closeout');
  const photos = documents.filter(d => d.job === job && d.mime.startsWith('image/'));

  function apply(v: OpsData) { setEvents(v.events); setAttendance(v.attendance); setReports(v.reports || []); setDockets(v.dockets || []); }
  async function workspace() {
    const r = await fetch('/api/workspace', { cache: 'no-store' }), v = await r.json() as { error?: string; jobs: Job[]; documents: Doc[] };
    if (!r.ok) throw Error(v.error || 'Request failed. Please retry.');
    setJobs(v.jobs); setDocuments(v.documents); return v.jobs;
  }
  async function load(id: string) {
    const r = await fetch('/api/operations?job=' + encodeURIComponent(id), { cache: 'no-store' }), v = await r.json() as OpsData;
    if (!r.ok) throw Error(v.error || 'Request failed. Please retry.');
    return v;
  }
  useEffect(() => { workspace().then(j => { if (j.length) setJob(j[0].id); }).catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  useEffect(() => {
    if (!job) return;
    let active = true; setLoading(true); setEvents([]); setAttendance([]); setReports([]); setDockets([]);
    load(job).then(v => { if (active) apply(v); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [job]);
  async function refresh() { apply(await load(job)); }
  async function save(action: string, data: unknown, extra: Record<string, unknown> = {}) {
    setBusy(true); setError(''); setMessage('');
    try {
      const r = await fetch('/api/operations?job=' + encodeURIComponent(job), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, data, ...extra }) });
      const v = await r.json() as { error?: string };
      if (!r.ok) throw Error(v.error || 'Request failed. Please retry.');
      await refresh(); setMessage('Record saved.'); return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save.'); return false; } finally { setBusy(false); }
  }
  async function uploadPhoto(form: HTMLFormElement, revision: string) {
    const f = new FormData(form); f.set('kind', 'Survey & site photos'); f.set('job', job); f.set('revision', revision);
    setBusy(true); setError('');
    try { const r = await fetch('/api/workspace', { method: 'POST', body: f }), v = await r.json() as { error?: string }; if (!r.ok) throw Error(v.error || 'Upload failed.'); await workspace(); form.reset(); setMessage('Photo saved. Select it in the form above.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Photo could not be saved.'); } finally { setBusy(false); }
  }
  const fields = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return new FormData(e.currentTarget); };
  const blockers = closeoutBlockers(events, dockets);

  return <div className="scaf-app"><SectionMenu name={name} current={'/operations?section=' + encodeURIComponent(tab)} onChoose={value => { if (value.startsWith('/operations?section=')) { setTab(decodeURIComponent(value.split('=')[1])); setError(''); setMessage(''); window.history.replaceState(null, '', value); } else window.location.href = value; }} />
    <main className="scaf-main"><header className="scaf-top"><span>{business.name} / Site, hire &amp; stock</span><a href="/">Estimating workspace</a></header><div className="scaf-content">
      <div className="heading"><div><p className="overline">YARD TO SITE TO YARD</p><h1>{tab}</h1></div><label>Job<select disabled={busy} value={job} onChange={e => setJob(e.target.value)}><option value="">Select a saved job</option>{jobs.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}</select></label></div>
      {error && <div className="notice error" role="alert">{error}</div>}{message && <div className="notice success" role="status">{message}</div>}
      {loading ? <div className="panel empty">Loading records…</div> : !current ? <div className="panel empty"><h2>Choose a saved job to start</h2><p>Create the job in the estimating workspace first.</p><a className="primary" href="/">Open jobs</a></div> : <>
        <div className="ops-job"><div><h2>{current.name}</h2><p>{current.address}</p></div><span className={'tag ' + (closeout?.data.result === 'Approved' ? 'confirmed' : '')}>{stage?.data.stage || 'Not started'}</span></div>
        {variationWorkHold(events) && tab !== 'Email reports' && <div className="notice error">A variation is awaiting written agreement or design clearance. Erection progress, handover and close-out are on hold.</div>}

        {(tab === 'Areas & design' || tab === 'Inspections & tags') && <AreasPanel key={job + tab} mode={tab} job={current} events={events} documents={documents} save={save} busy={busy} refreshDocuments={workspace} />}
        {tab === 'Hire & off-hire' && <HirePanel job={current} events={events} save={save} busy={busy} />}
        {tab === 'Stock & returns' && <StockPanel events={events} dockets={dockets} save={save} busy={busy} />}
        {tab === 'SWMS' && <SwmsPanel key={job} job={current} events={events} save={save} busy={busy} />}

        {tab === 'Job progress' && <><div className="ops-stages">{stages.map((s, i) => <div key={s} className={stage?.data.stage === s ? 'active' : ''}><span>{String(i + 1).padStart(2, '0')}</span><strong>{s}</strong></div>)}</div>
          <div className="ops-columns"><section className="panel"><div className="panel-title"><h2>Record progress</h2></div>
            <form className="ops-form" onSubmit={async e => { const f = fields(e), form = e.currentTarget; if (await save('progress', Object.fromEntries(f))) form.reset(); }}>
              <label>Stage<select name="stage">{stages.map(s => <option key={s} value={s}>{s}{progressBlocker(s, events) ? ' — not ready' : ''}</option>)}</select></label>
              <label>Reference — docket, drawing revision, booking or SWMS revision<input name="reference" required maxLength={300} /></label>
              <label>Crew, work completed, incomplete sections and next actions<textarea name="notes" required maxLength={3000} /></label>
              <p className="muted">Stages are checked against the accepted quote, released area designs, handovers, off-hire records, yard receipts and close-out.</p>
              <button className="primary" disabled={busy}>Save progress</button></form>
            <div className="ops-form ops-upload"><h3>Not ready yet</h3>{stages.map(s => ({ s, b: progressBlocker(s, events) })).filter(x => x.b).map(x => <p key={x.s} className="muted"><strong>{x.s}:</strong> {x.b}</p>)}</div></section>
            <section className="panel"><div className="panel-title"><h2>Progress history</h2></div><div className="ops-history">{events.filter(e => e.kind === 'progress').map(e => <article key={e.id}><span className="tag">{e.data.stage}</span><p>{e.data.notes}</p><p>{e.data.reference}</p><small>{e.actor} · {time(e.created)}</small></article>)}{!stage && <p>No progress recorded yet.</p>}</div></section></div></>}

        {tab === 'Site sign-in' && <div className="ops-columns"><section className="panel"><div className="panel-title"><h2>Worker safety sign-in</h2></div>
          <div className="ops-form"><p>Review the current job SWMS and record each worker’s briefing before starting scaffolding work.</p><button onClick={() => setTab('SWMS')}>Open SWMS &amp; briefings</button></div>
          <form className="ops-form" onSubmit={async e => { const f = fields(e), form = e.currentTarget; if (await save('signin', { worker: f.get('worker'), company: f.get('company'), role: f.get('role'), licence: f.get('licence'), notes: f.get('notes'), checks: safetyChecks.map((_, i) => f.get('s' + i) === 'on') })) form.reset(); }}>
            <label>Worker full name<input name="worker" required maxLength={150} /></label>
            <label>Company<input name="company" required defaultValue={business.name} maxLength={150} /></label>
            <label>Role / task<input name="role" required maxLength={100} placeholder="Scaffolder, supervisor, labourer, driver…" /></label>
            <label>White Card and licence class verified<input name="licence" required maxLength={200} placeholder="e.g. White Card sighted · SI licence sighted" /></label>
            <fieldset><legend>Confirm with the worker before sign-in</legend>{safetyChecks.map((c, i) => <label className="ops-check" key={c}><input name={'s' + i} type="checkbox" required />{c}</label>)}</fieldset>
            <label>Hazards and controls / briefing notes<textarea name="notes" maxLength={3000} /></label>
            <p className="muted">Stop and resolve unsafe conditions before starting work. This record supports the site induction and SWMS; it does not replace them.</p>
            <button className="primary" disabled={busy}>Record sign-in</button></form></section>
          <section className="panel"><div className="panel-title"><h2>Attendance</h2><span>{attendance.filter(a => !a.exited).length} signed in</span></div><div className="ops-history">{attendance.map(a => <article key={a.id}><h3>{a.worker}</h3><p>{a.data.company} · {a.data.role} · {a.data.licence}</p><small>In: {time(a.entered)}<br />{a.exited ? 'Out: ' + time(a.exited) : 'Currently on site'}<br />Recorded by {a.actor}</small>{a.data.notes && <p>{a.data.notes}</p>}{!a.exited && <button disabled={busy} onClick={() => save('signout', {}, { id: a.id })}>Record sign-out</button>}</article>)}{!attendance.length && <p>No attendance recorded yet.</p>}</div></section></div>}

        {tab === 'Close-out' && <><VariationsPanel key={job} job={job} onSaved={refresh} />
          {blockers.length > 0 ? <div className="notice"><div><strong>Before close-out approval:</strong>{blockers.map(b => <p key={b}>{b}</p>)}</div></div> : <div className="notice success">Areas, hire, stock and variations are ready for close-out approval.</div>}
          <div className="ops-columns"><section className="panel"><div className="panel-title"><h2>Close &amp; review</h2><span>{closeout?.data.result || 'Not reviewed'}</span></div>
            <form className="ops-form" onSubmit={async e => { const f = fields(e); await save('closeout', { result: f.get('result'), checks: closeoutChecks.map((_, i) => f.get('q' + i) === 'on'), invoiceReference: f.get('invoiceReference'), feedback: f.get('feedback'), notes: f.get('notes'), photos: f.getAll('photo'), acknowledged: f.get('ack') === 'on' }); }}>
              <fieldset><legend>Close-out checks</legend>{closeoutChecks.map((c, i) => <label key={c} className="ops-check"><input type="checkbox" name={'q' + i} />{c}</label>)}</fieldset>
              <label>Outcome<select name="result"><option>Further action required</option><option disabled={blockers.length > 0}>Approved</option></select></label>
              <label>Final invoice number / Xero reference<input name="invoiceReference" maxLength={300} /></label>
              <label>Customer feedback and lessons for future quotes<textarea name="feedback" maxLength={3000} /></label>
              <label>Notes / outstanding items and owners<textarea name="notes" required maxLength={3000} /></label>
              <fieldset><legend>Site clearance photos (optional)</legend>{photos.map(p => <label className="ops-check" key={p.id}><input type="checkbox" name="photo" value={p.id} /><a href={'/api/workspace?file=' + p.id} target="_blank" rel="noreferrer">{p.name}</a></label>)}{!photos.length && <p>No photos saved for this job.</p>}</fieldset>
              <label className="ops-check"><input type="checkbox" name="ack" required />I confirm I am authorised to record this close-out review.</label>
              <button className="primary" disabled={busy}>Save close-out</button></form>
            <form className="ops-form ops-upload" onSubmit={e => { e.preventDefault(); uploadPhoto(e.currentTarget, 'Site clearance'); }}><label>Add site clearance photo<input type="file" accept="image/jpeg,image/png" name="file" required /></label><button disabled={busy}>Upload photo</button></form></section>
            <section className="panel"><div className="panel-title"><h2>Close-out history</h2></div><div className="ops-history">{events.filter(e => e.kind === 'closeout').map(e => <article key={e.id}><span className={'tag ' + (e.data.result === 'Approved' ? 'confirmed' : '')}>{e.data.result}</span><p>{e.data.notes}</p><p>Invoice: {e.data.invoiceReference || '—'}</p><small>{e.actor} · {time(e.created)}</small></article>)}{!closeout && <p>No close-out recorded yet.</p>}</div></section></div></>}

        {tab === 'Email reports' && <section className="panel"><div className="panel-title"><h2>Queued reports</h2><span>{reports.length} queued</span></div><div className="ops-form">
          <p><strong>Send to: {reportRecipient}</strong></p><div className="notice">Awaiting email connection — reports are saved here; none have been sent automatically.</div>
          <p>Inspection outcomes, handover / off-hire / charge-stop events, site sign-ins, completed SWMS reviews and briefings, and close-out reviews create a report automatically.</p>
          {!reports.length && <p>No reports for this job yet.</p>}
          {reports.map(r => <details key={r.id}><summary>{r.subject} · {r.status}</summary><p>To: {r.recipient} · {time(r.created)}</p><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'inherit' }}>{r.body}</pre></details>)}</div></section>}
      </>}
    </div></main></div>;
}
