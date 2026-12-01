'use client';
import { useEffect, useState } from 'react';
import { workTasks, workLocations, hoursFor, managementEmails, type WorkSegment } from '@/lib/team-policy';
import { directions, type Docket } from '@/lib/stock';
import { csvText } from '@/lib/components';
import { business } from '@/lib/business';
import '../workspace.css';
import './work.css';
import '../professional.css';
import SectionMenu, { SectionDropdown } from '../section-menu';

type Data = { manager: boolean; name: string; active: WorkSegment | null; rows: WorkSegment[]; jobs: { id: string; name: string; address: string }[]; staff: { id: string; name: string; email: string; active: number }[]; from: string; to: string; truncated: boolean; docketsTruncated: boolean; dockets: Docket[] };
const stamp = (s: string) => new Date(s).toLocaleString('en-AU', { timeZone: 'Australia/Melbourne', dateStyle: 'short', timeStyle: 'short' });
const blankDocket = { id: '', job: '', area: '', docket: '', direction: 'Dispatch' as Docket['direction'], code: '', item: '', owner: 'Own stock', quantity: 1, sound: 0, quarantine: 0, receivedBy: '', notes: '' };
const titles: Record<string, string> = { clock: 'My work', hours: 'Hours & tasks', dockets: 'Dispatch & return dockets', access: 'Employee access' };

export default function Work() {
  const [section, setSection] = useState('clock');
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [now, setNow] = useState(Date.now());
  const [location, setLocation] = useState<string>('Yard'), [job, setJob] = useState(''), [task, setTask] = useState<string>('Erection'), [notes, setNotes] = useState('');
  const [docket, setDocket] = useState(blankDocket);
  const [staffName, setStaffName] = useState(''), [email, setEmail] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState('');
  async function load(range = false) {
    const q = range && from && to ? '?' + new URLSearchParams({ from, to }) : '';
    const r = await fetch('/api/workforce' + q, { cache: 'no-store' }), v = await r.json() as Data & { error?: string };
    if (!r.ok) throw Error(v.error);
    setData(v); setFrom(v.from); setTo(v.to); return v as Data;
  }
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get('section');
    load().then(d => {
      if (selected && ['clock', 'hours', 'dockets', ...(d.manager ? ['access'] : [])].includes(selected)) setSection(selected);
      if (d.active) { setLocation(d.active.location); setJob(d.active.job); setTask(d.active.task); setNotes(d.active.notes); }
    }).catch(e => setError(e.message));
    const i = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(i);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(body: object) {
    setBusy(true); setError(''); setMessage('');
    try { const r = await fetch('/api/workforce', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), v = await r.json() as { error?: string }; if (!r.ok) throw Error(v.error); await load(true); setMessage('Saved.'); return true; }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to save.'); return false; } finally { setBusy(false); }
  }
  const summaries = data ? Object.values(data.rows.reduce<Record<string, { name: string; rows: WorkSegment[] }>>((a, r) => { (a[r.worker] ??= { name: r.worker_name || 'Employee', rows: [] }).rows.push(r); return a; }, {})) : [];
  function exportCsv() {
    if (!data) return;
    const rows = [['Employee', 'Location', 'Job', 'Task', 'Notes', 'Start (UTC)', 'End (UTC)', 'Work hours (breaks excluded)'], ...data.rows.map(r => [r.worker_name, r.location, r.job_name || 'General yard', r.task, r.notes, r.started, r.ended || 'Open', hoursFor([r], now).toFixed(2)])];
    const url = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'scaffolding-hours.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const isReturn = docket.direction === 'Return';
  return <><div className="scaf-app workforce-nav">{data?.manager ? <SectionMenu name={data.name} current={'/work?section=' + section} onChoose={v => { if (v.startsWith('/work?section=')) { setSection(v.split('=')[1]); window.history.replaceState(null, '', v); } else window.location.href = v; }} /> : null}</div>
    <main className="work-page"><header><div><p className="overline">{business.name.toUpperCase()}</p><h1>{titles[section]}</h1><p>{data?.name}</p></div>{data?.manager && <a href="/">Management workspace →</a>}</header>
      {error && <p className="notice error" role="alert">{error}</p>}{message && <p className="notice success" role="status">{message}</p>}
      {data && !data.manager && <SectionDropdown label="My work section" value={section} items={[{ value: 'clock', label: 'Clock in / out' }, { value: 'hours', label: 'My hours & tasks' }, { value: 'dockets', label: 'Dispatch & return dockets' }]} onChange={setSection} />}
      {!data ? <p>{error ? 'Contact your manager if access needs enabling.' : 'Loading your work records…'}</p> : <>
        <section hidden={section !== 'clock'} className="panel"><div className="work-status"><h2>{data.active ? 'Clocked in · ' + data.active.location : 'Ready for work'}</h2>{data.active && <strong>{data.active.task} · since {stamp(data.active.started)}</strong>}</div>
          <form onSubmit={async e => { e.preventDefault(); await save({ action: data.active ? 'switch' : 'start', expected: data.active?.id, location, job, task, notes }); }}><fieldset disabled={busy} className="work-fields">
            <label>Work location<select value={location} onChange={e => setLocation(e.target.value)}>{workLocations.map(l => <option key={l}>{l}</option>)}</select></label>
            <label>Job<select value={job} required={location === 'Site'} onChange={e => setJob(e.target.value)}><option value="">General yard duties</option>{data.jobs.map(j => <option key={j.id} value={j.id}>{j.name} — {j.address}</option>)}</select></label>
            <label>Task<select value={task} onChange={e => setTask(e.target.value)}>{workTasks.map(t => <option key={t}>{t}</option>)}</select></label>
            <label>What are you working on?<input value={notes} maxLength={1000} onChange={e => setNotes(e.target.value)} placeholder="Area, lift, docket or work completed" /></label>
            <div className="work-actions"><button className="primary" type="submit">{busy ? 'Saving…' : data.active ? 'Change task / location' : 'Clock in'}</button>{data.active && <button type="button" onClick={() => save({ action: 'stop', expected: data.active?.id })}>Clock out</button>}</div>
          </fieldset></form>
          <p className="work-hint">Select Break when stopping for a break, then change back to your work task. Break time is excluded from work-hour totals. These records support timesheet review; they do not calculate pay. Site clock-in does not replace the site induction or SWMS briefing.</p></section>

        <section hidden={section !== 'hours'} className="panel"><h2>{data.manager ? 'Team time records' : 'My time records'}</h2>
          <form className="work-filters" onSubmit={e => { e.preventDefault(); setError(''); load(true).catch(e => setError(e.message)); }}><label>From (UTC)<input type="date" required value={from} onChange={e => setFrom(e.target.value)} /></label><label>To, exclusive (UTC)<input type="date" required value={to} onChange={e => setTo(e.target.value)} /></label><button>Show records</button>{data.manager && <button type="button" onClick={exportCsv}>Export CSV</button>}</form>
          <p className="work-hint">Times are displayed in Melbourne time. Open sessions are provisional. Choose up to 31 days.</p>
          {data.truncated && <p role="alert">Only the first 2,000 task records are shown. Narrow the date range.</p>}
          <div className="work-summaries">{summaries.map((s, i) => <div key={i}><strong>{s.name}</strong><span>{hoursFor(s.rows, now).toFixed(2)} work hours</span></div>)}</div>
          <div className="work-table"><table><thead><tr>{['Employee', 'Location / job', 'Task / notes', 'Start', 'Finish', 'Work hours'].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>{data.rows.map(r => <tr key={r.id}><td>{r.worker_name}</td><td>{r.location}<small>{r.job_name || 'General yard duties'}</small></td><td>{r.task}<small>{r.notes}</small></td><td>{stamp(r.started)}</td><td>{r.ended ? stamp(r.ended) : 'In progress'}</td><td>{hoursFor([r], now).toFixed(2)}</td></tr>)}</tbody></table>{!data.rows.length && <p>No time records in this range.</p>}</div></section>

        <section hidden={section !== 'dockets'} className="panel"><h2>Record a docket line</h2>
          <form onSubmit={async e => { e.preventDefault(); const d = { ...docket, id: docket.id || crypto.randomUUID() }; setDocket(d); if (await save({ action: 'docket', ...d })) { setDocket({ ...d, id: '', code: '', item: '', quantity: 1, sound: 0, quarantine: 0, notes: '' }); setMessage('Docket line recorded. Add the next component on the same docket.'); } }}><fieldset disabled={busy} className="work-fields">
            <label>Job<select required value={docket.job} onChange={e => setDocket({ ...docket, job: e.target.value })}><option value="">Select job</option>{data.jobs.map(j => <option value={j.id} key={j.id}>{j.name}</option>)}</select></label>
            <label>Scaffold area (optional)<input maxLength={30} value={docket.area} onChange={e => setDocket({ ...docket, area: e.target.value })} placeholder="e.g. A1" /></label>
            <label>Docket / load number<input required maxLength={100} value={docket.docket} onChange={e => setDocket({ ...docket, docket: e.target.value })} /></label>
            <label>Movement<select value={docket.direction} onChange={e => setDocket({ ...docket, direction: e.target.value as Docket['direction'] })}>{directions.map(d => <option key={d}>{d}</option>)}</select></label>
            <label>Component code<input required maxLength={100} value={docket.code} onChange={e => setDocket({ ...docket, code: e.target.value })} /></label>
            <label>Description and size<input required maxLength={300} value={docket.item} onChange={e => setDocket({ ...docket, item: e.target.value })} placeholder="e.g. Standard 3.0 m" /></label>
            <label>Inventory owner<input required maxLength={200} value={docket.owner} onChange={e => setDocket({ ...docket, owner: e.target.value })} placeholder="Own stock, or the hired-in supplier" /></label>
            {isReturn ? <>
              <label>Returned sound<input type="number" min={0} step={1} required value={docket.sound} onChange={e => setDocket({ ...docket, sound: Number(e.target.value) })} /></label>
              <label>Returned damaged — to quarantine<input type="number" min={0} step={1} required value={docket.quarantine} onChange={e => setDocket({ ...docket, quarantine: Number(e.target.value) })} /></label>
            </> : <label>Quantity<input type="number" min={1} max={100000} step={1} required value={docket.quantity} onChange={e => setDocket({ ...docket, quantity: Number(e.target.value) })} /></label>}
            <label>{isReturn ? 'Counted by' : 'Received by'}<input required maxLength={150} value={docket.receivedBy} onChange={e => setDocket({ ...docket, receivedBy: e.target.value })} /></label>
            <label>Damage, shortages or notes<input maxLength={1500} required={isReturn && docket.quarantine > 0} value={docket.notes} onChange={e => setDocket({ ...docket, notes: e.target.value })} /></label>
            <button className="primary">Record docket line</button></fieldset></form>
          <p className="work-hint">One line per component code. Count sound and quarantined returns separately; anything not counted stays outstanding for the yard lead to reconcile. Your name and the time are recorded automatically, and a retried submission is saved once.</p>
          <h3>{data.manager ? 'Team dockets' : 'My dockets'}</h3><p className="work-hint">Uses the date range selected in Hours &amp; tasks.</p>
          {data.docketsTruncated && <p>Narrow the date range to see all dockets.</p>}
          {data.dockets.map(d => <article className="staff-row" key={d.id}><div><strong>{d.job_name} · {d.direction} · {d.docket}</strong><p>{d.code} · {d.item} · {d.owner}{d.area ? ' · Area ' + d.area : ''}</p><p>{d.direction === 'Return' ? `${d.sound} sound · ${d.quarantine} quarantined` : `Quantity ${d.quantity}`} · {d.received_by}</p>{d.notes && <p>{d.notes}</p>}<small>{d.worker_name} · {stamp(d.created)}</small></div></article>)}
          {!data.dockets.length && <p>No dockets recorded in this range.</p>}</section>

        {data.manager && <section hidden={section !== 'access'} className="panel"><h2>Employee access</h2><p>Add the employee’s own sign-in email. Employees can record work and dockets and see only their own records. Quotes, rates, hire and management records are restricted.</p>
          <form onSubmit={async e => { e.preventDefault(); if (await save({ action: 'employee', name: staffName, email })) { setStaffName(''); setEmail(''); setMessage('Employee enabled. Their email must also be invited through the app’s Share settings before they can open it.'); } }}><fieldset className="work-fields" disabled={busy}><label>Employee name<input required value={staffName} onChange={e => setStaffName(e.target.value)} maxLength={120} /></label><label>Sign-in email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} /></label><button className="primary">Add / reactivate employee</button></fieldset></form>
          <p className="work-hint">Invite each employee as a viewer through the app’s Share settings. Their app role stays employee-only.</p>
          {data.staff.map(s => <div className="staff-row" key={s.id}><span><strong>{s.name}</strong><small>{s.email} · {s.active ? 'Enabled' : 'Disabled'}</small></span>{s.active === 1 && <button disabled={busy} onClick={() => save({ action: 'deactivate', email: s.email })}>Disable employee access</button>}</div>)}
          <h3>Full management access</h3>{managementEmails.map(e => <p key={e}>{e}</p>)}</section>}
      </>}</main></>;
}
