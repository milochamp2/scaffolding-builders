'use client';
import { uploadDocument } from '@/lib/upload-document';
import { useEffect, useState, useRef, ReactNode } from 'react';
import { FileText, FolderOpen, Plus, Upload, Download, ArrowLeft, Layers, Coins, ChevronRight, ClipboardList } from 'lucide-react';
import { categories, categoryExamples, units, owners, bases, documentKinds, emptyItem, emptyList, priceItem, pickListCsv, csvText, rateKinds, type Item, type ComponentList, type Rate } from '@/lib/components';
import { hiredInLines } from '@/lib/hire-request';
import { business } from '@/lib/business';
import { workflow, returnChecklist, pilotChecks } from '@/lib/induction';
import { BusinessDetails, JobQuote, HireInPanel, type Estimate, type RequestRecord } from './job-quoting';
import './workspace.css';
import './professional.css';
import './operations.css';
import VariationsPanel from './variations-panel';
import SectionMenu, { SectionDropdown } from './section-menu';

type Job = { id: string; name: string; client: string; address: string; scope: string };
type Doc = { id: string; job: string; kind: string; name: string; revision: string; status: string; size: number; created: string; mime: string };
type ListRecord = { id: string; job: string; status: string; data: ComponentList; sources: string[]; created: string };
type Data = { jobs: Job[]; documents: Doc[]; lists: ListRecord[]; rates: Rate[]; estimates: Estimate[]; requests: RequestRecord[]; aiConnected: boolean };
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const initial: Data = { jobs: [], documents: [], lists: [], rates: [], estimates: [], requests: [], aiConnected: false };
const money = (n: number) => new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n);
const jobTabs = ['Documents', 'Component list', 'Hire-in request', 'Quote', 'Variations'];
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Workspace({ name }: { name: string }) {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null), [installHelp, setInstallHelp] = useState(false);
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const listener = (e: Event) => { e.preventDefault(); setInstallEvent(e as InstallEvent); };
    window.addEventListener('beforeinstallprompt', listener);
    return () => window.removeEventListener('beforeinstallprompt', listener);
  }, []);
  const [data, setData] = useState<Data>(initial), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [quoteDirty, setQuoteDirty] = useState(false);
  const [view, setView] = useState('jobs'), [jobId, setJobId] = useState(''), [tab, setTab] = useState('Documents'), [newJob, setNewJob] = useState(false), [newRate, setNewRate] = useState(false);
  const [editing, setEditing] = useState<number | null>(null), [draft, setDraft] = useState<ComponentList>(emptyList), [dirty, setDirty] = useState(false), [selected, setSelected] = useState<string[]>([]), [listId, setListId] = useState(''), [assigned, setAssigned] = useState<Record<number, string>>({});
  const job = data.jobs.find(j => j.id === jobId);
  const docs = data.documents.filter(d => d.job === (view === 'pricing' ? 'pricing' : jobId));
  const lists = data.lists.filter(r => r.job === jobId);
  const currentList = lists.find(r => r.id === listId);
  const unsaved = dirty || quoteDirty;

  async function refresh() {
    const response = await fetch('/api/workspace', { cache: 'no-store' });
    const result = await response.json() as Data & { error?: string };
    if (!response.ok) throw new Error(result.error);
    setData(result); return result;
  }
  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'pricing' || section === 'reference') setView(section);
    refresh().catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => { if (unsaved) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, [unsaved]);
  async function perform(action: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); return true; } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); return false; } finally { setBusy(false); }
  }
  async function post(body: unknown, url = '/api/workspace') {
    if (body instanceof FormData) return uploadDocument(body);
    const response = await fetch(url, { method: 'POST', headers: body instanceof FormData ? {} : { 'Content-Type': 'application/json' }, body: body instanceof FormData ? body : JSON.stringify(body) });
    const result = await response.json() as { id: string; error?: string };
    if (!response.ok) throw new Error(result.error || 'Request failed');
    return result;
  }
  function openJob(j: Job, from = data) {
    if (unsaved && !confirm('Leave unsaved job changes?')) return;
    setQuoteDirty(false); setJobId(j.id); setView('job'); setTab('Documents');
    const latest = from.lists.find(r => r.job === j.id && r.data.items.length);
    setDraft(latest?.data || emptyList); setDirty(false); setSelected(latest?.sources || []); setListId(latest?.id || ''); setAssigned({});
  }
  function openList(r: ListRecord) {
    if (dirty && !confirm('Replace unsaved changes with this saved version?')) return;
    setDraft(r.data); setSelected(r.sources); setListId(r.id); setDirty(false); setAssigned({}); setTab('Component list');
  }
  async function saveDraft() {
    return perform(async () => {
      const r = await post({ action: 'list', job: jobId, data: draft, sources: selected });
      await refresh(); setListId(r.id); setDirty(false);
      setMessage(hiredInLines(draft).length ? 'Component-list version saved and hire-in request prepared. Nothing has been sent.' : 'Component-list version saved.');
    });
  }
  function changeDraft(next: ComponentList) { setDraft(next); setDirty(true); }
  const lines = draft.items.map((item, i) => ({ item, rate: data.rates.find(r => r.id === assigned[i]), total: priceItem(item, data.rates.find(r => r.id === assigned[i])) }));
  const weekly = lines.filter(l => l.rate?.kind !== 'Sale / loss price').reduce((n, l) => n + (l.total ?? 0), 0), unpriced = lines.filter(l => l.total === null).length;
  const areas = [...new Set(draft.items.map(i => i.area || 'Unassigned'))];
  const formData = (form: HTMLFormElement) => Object.fromEntries(new FormData(form));
  const viewTitle = view === 'pricing' ? 'Rates & business' : view === 'reference' ? 'Setup checklist' : 'Estimating';

  return <div className="scaf-app"><SectionMenu name={name} current={view === 'pricing' ? '/?section=pricing' : view === 'reference' ? '/?section=reference' : '/'} onChoose={value => {
    if (unsaved && !confirm('Leave unsaved job changes?')) return;
    if (value === '/' || value.startsWith('/?section=')) { setView(value === '/' ? 'jobs' : value.split('=')[1]); setDirty(false); setQuoteDirty(false); window.history.replaceState(null, '', value); }
    else window.location.href = value;
  }} />
    <main className="scaf-main"><header className="scaf-top"><span>{business.name} <span className="slash">/</span> {viewTitle}</span>
      <button className="install-action" onClick={async () => { if (installEvent) { await installEvent.prompt(); setInstallEvent(null); } else setInstallHelp(!installHelp); }}>Install app</button>
      <span className="connection">{data.aiConnected ? 'AI connected' : 'AI connection pending'}</span></header>
      <div className="scaf-content">
        {installHelp && <div className="notice"><strong>Add the app to your home screen.</strong> On iPhone or iPad: open in Safari, tap Share, then Add to Home Screen. On Android: open in Chrome, tap the menu, then Install app. On desktop: use your browser’s install option. Internet is required for saved files and records.<button className="small-button" onClick={() => setInstallHelp(false)}>Close instructions</button></div>}
        {error && <div className="notice error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
        {message && <div className="notice success" role="status">{message}</div>}
        {busy && <div className="notice" role="status">Saving or processing… Please keep this page open.</div>}
        {loading ? <div className="panel empty">Loading your saved workspace…</div> : <>
          {view === 'jobs' && <>
            <div className="heading"><div><p className="overline">ENQUIRY TO QUOTE</p><h1>Scaffolding jobs</h1><p>Keep the survey, design, component list, quote and variations together for each job.</p></div><button className="primary" onClick={() => setNewJob(!newJob)}><Plus size={18} />New job</button></div>
            <div className="metrics"><div><span>Saved jobs</span><strong>{data.jobs.length}</strong></div><div><span>Drawings, surveys & documents</span><strong>{data.documents.filter(d => d.job !== 'pricing').length}</strong></div><div><span>Component-list versions</span><strong>{data.lists.length}</strong></div><div><span>Price-book rates</span><strong>{data.rates.length}</strong></div></div>
            {newJob && <form className="panel form-grid" onSubmit={e => { e.preventDefault(); const fields = formData(e.currentTarget); perform(async () => { const r = await post({ action: 'job', ...fields }); const d = await refresh(); setNewJob(false); openJob(d.jobs.find(j => j.id === r.id)!, d); setMessage('Job created. Add the survey, drawings and design documents.'); }); }}>
              <h2 className="span-all">Create a job</h2>
              <label>Job name<input name="name" required placeholder="e.g. 12 Smith St — two-storey residential" maxLength={200} /></label>
              <label>Client / builder<input name="client" maxLength={300} placeholder="Builder and site contact" /></label>
              <label className="span-all">Site address<input name="address" maxLength={500} /></label>
              <label className="span-all">Scope, work purpose, access and exclusions<textarea name="scope" rows={3} defaultValue="Supply, erect, inspect, hire and dismantle scaffold. Record the trades using it, required areas and staging, access, loading requirements and dates. Flag missing survey or design information for review." /></label>
              <div className="span-all"><button className="primary" disabled={busy}>Create job</button></div></form>}
            <section className="panel"><div className="panel-title"><h2>Your jobs</h2><span>Saved online</span></div>
              {data.jobs.length ? <div className="job-grid">{data.jobs.map(j => <button key={j.id} className="job-card" onClick={() => openJob(j)}><FolderOpen size={26} /><h3>{j.name}</h3><p>{j.client || 'Client not entered'}</p><p>{j.address || 'Address not entered'}</p><div>{data.documents.filter(d => d.job === j.id).length} documents <ChevronRight size={17} /></div></button>)}</div>
                : <div className="empty"><FolderOpen size={35} /><h3>Create your first job</h3><p>Start with one completed scaffolding job: its quote, component list, handover, hire history, off-hire, return docket and invoice.</p><button onClick={() => setNewJob(true)}>+ Create job</button></div>}</section>
            <div className="notice"><strong>Next steps after quoting:</strong> record the accepted quote, scaffold areas and hire terms in <a className="text-link" href="/operations?section=Areas%20%26%20design">Operations → Areas &amp; design</a>. Dockets are recorded by the yard and crews under <a className="text-link" href="/work?section=dockets">Team → Dispatch &amp; return dockets</a>.</div>
          </>}

          {view === 'job' && job && <>
            <button className="back" onClick={() => { if (!unsaved || confirm('Leave unsaved job changes?')) { setDirty(false); setQuoteDirty(false); setView('jobs'); } }}><ArrowLeft size={16} />All jobs</button>
            <div className="heading"><div><p className="overline">JOB WORKSPACE</p><h1>{job.name}</h1><p>{[job.client, job.address].filter(Boolean).join(' · ')}</p></div><a className="button" href="/operations">Open site, hire &amp; stock</a></div>
            <details className="scope"><summary>Scope, work purpose and exclusions</summary><p>{job.scope || 'No scope entered.'}</p></details>
            <div className="job-section-bar"><SectionDropdown label="Job section" value={tab} items={jobTabs.map(t => ({ value: t, label: t }))} onChange={setTab} /><span>Keep every stage with this job</span></div>

            {tab === 'Documents' && <>
              <section className="panel"><div className="panel-title"><h2>Survey, drawings &amp; design</h2><span>Original files retained · up to 25 MB each</span></div>
                <UploadForm busy={busy} pricing={false} onUpload={async form => { form.set('job', jobId); await perform(async () => { await post(form); await refresh(); setMessage('Original file saved. Mark older revisions as superseded where needed.'); }); }} />
                <DocumentList docs={docs} busy={busy} selected={selected} setSelected={setSelected} onStatus={d => perform(async () => { await post({ action: 'revision', id: d.id, status: d.status === 'Current' ? 'Superseded' : 'Current' }); await refresh(); })} /></section>
              <section className="panel ai-panel"><div><p className="overline">DRAFT COMPONENT LIST</p><h2>Read the selected document set</h2><p>Select current drawing, survey and design PDFs. The AI draft lists components by area and category, with sources and missing information.</p><small>Up to 8 PDFs / 20 MB per run. Selected files are sent to OpenAI when you run extraction.</small></div>
                <button className="primary" disabled={busy || !data.aiConnected || !selected.length} onClick={() => perform(async () => { const r = await post({ job: jobId, documents: selected }, '/api/extract'); const d = await refresh(); openList(d.lists.find(x => x.id === r.id)!); setMessage('AI draft saved. Review every quantity, area and clarification.'); })}>{data.aiConnected ? 'Generate draft list' : 'AI connection pending'}</button></section>
              <div className="notice">Working manually? Open <button className="text-link" onClick={() => setTab('Component list')}>Component list</button> to enter components.</div></>}

            {tab === 'Component list' && <>
              <div className="toolbar"><label>Saved versions<select value={listId} onChange={e => { const r = lists.find(r => r.id === e.target.value); if (r) openList(r); else if (!dirty || confirm('Replace unsaved changes with an empty draft?')) { setDraft(emptyList); setListId(''); setDirty(false); setAssigned({}); } }}><option value="">New manual draft</option>{lists.map(r => <option key={r.id} value={r.id}>{new Date(r.created).toLocaleString('en-AU')} · {r.status}</option>)}</select></label>
                <div><button disabled={busy} onClick={() => setEditing(-1)}><Plus size={17} />Add component</button><button className="primary" disabled={busy} onClick={saveDraft}>Save list version{dirty ? ' *' : ''}</button><button disabled={!draft.items.length} onClick={() => download(`${job.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_pick_list.csv`, pickListCsv(job, draft, currentList?.created || new Date().toISOString()))}><Download size={17} />Yard pick list</button></div></div>
              <div className="notice">Draft for quoting and stock reservation. Blank quantities mean unresolved, not zero. Confirm against the approved design / configuration revision before reserving stock.</div>
              <section className="panel"><div className="panel-title"><h2>Scaffold components</h2><span>{draft.items.length} lines · {areas.length} areas · {hiredInLines(draft).length} hired-in · {draft.items.filter(i => i.basis === 'Unresolved').length} unresolved</span></div>
                {draft.items.length ? <div className="table-scroll"><table><thead><tr><th>Area / category</th><th>Code &amp; description</th><th>Qty</th><th>Stock owner</th><th>Basis / source</th><th></th></tr></thead><tbody>
                  {draft.items.map((i, n) => <tr key={n}><td><strong>{i.area || 'Unassigned'}</strong><small>{i.category}</small></td><td>{i.code || 'No code'} · {i.description || 'Not specified'}<small>{i.system}</small></td><td>{i.quantity ?? 'TBC'} {i.unit}</td><td><span className={'tag ' + (i.owner === 'Hired-in' ? 'warning' : 'confirmed')}>{i.owner}</span><small>{i.supplier}</small></td><td><span className={'tag ' + (i.basis === 'Design' ? 'confirmed' : '')}>{i.basis}</span><small>{i.source || 'Source required'}</small></td><td><button onClick={() => setEditing(n)}>Review / edit</button></td></tr>)}
                </tbody></table></div> : <div className="empty"><Layers size={32} /><h3>No components entered</h3><p>Add standards, ledgers, decks, ties, access and protection by scaffold area. Unknown quantities can stay blank.</p><button onClick={() => setEditing(-1)}>+ Add first component</button></div>}</section>
              <div className="three-columns">{(['clarifications', 'exclusions', 'coverage'] as const).map(key => <section className="panel note-panel" key={key}><h2>{key === 'coverage' ? 'Survey & drawing review' : key[0].toUpperCase() + key.slice(1)}</h2><label>{key === 'coverage' ? 'Documents checked and limitations' : 'One item per line'}<textarea rows={7} value={draft[key].join('\n')} onChange={e => changeDraft({ ...draft, [key]: e.target.value.split('\n') })} /></label></section>)}</div>
              {editing !== null && <ComponentDialog onClose={() => setEditing(null)}><div className="edit-dialog"><div className="panel-title"><h2 id="component-heading">{editing === -1 ? 'Add component' : 'Review component'}</h2><button onClick={() => setEditing(null)} aria-label="Close component editor">×</button></div>
                <ComponentForm key={editing} item={editing === -1 ? { ...emptyItem, area: draft.items.at(-1)?.area || '' } : draft.items[editing]} onSave={item => { const items = [...draft.items]; if (editing === -1) items.push(item); else items[editing] = item; changeDraft({ ...draft, items }); setEditing(null); }} onRemove={editing < 0 ? undefined : () => { if (confirm('Remove this component from the draft?')) { changeDraft({ ...draft, items: draft.items.filter((_, n) => n !== editing) }); setEditing(null); } }} /></div></ComponentDialog>}
            </>}

            {tab === 'Hire-in request' && <HireInPanel key={jobId} requests={data.requests.filter(r => r.job === jobId)} listId={listId} dirty={dirty} busy={busy} hiredIn={hiredInLines(draft).length} onPrepare={saveDraft} />}

            <div hidden={tab !== 'Quote'}>
              <div className="notice">Changes outside the agreed scope? <button type="button" className="text-link" onClick={() => setTab('Variations')}>Open job variations</button> to record and price alterations separately.</div>
              <JobQuote key={jobId} list={draft} listId={listId} listDirty={dirty} estimates={data.estimates.filter(e => e.job === jobId)} busy={busy} onDirty={setQuoteDirty} onSave={async values => { const ok = await perform(async () => { await post({ action: 'estimate', job: jobId, list: listId, data: values }); await refresh(); setMessage('Quote snapshot saved against this component-list version.'); }); if (!ok) throw new Error('Save failed'); }} />
            </div>
            {tab === 'Quote' && <details className="scope section-space"><summary>Optional price-book calculator — weekly hire from reviewed rates</summary>
              <div className="heading"><div><h2>Weekly hire from the price book</h2><p>Choose a reviewed rate for each line. Rates and totals are AUD, excluding GST.</p></div>
                <button disabled={!draft.items.length} onClick={() => download(`${job.name}_hire_estimate.csv`, csvText([['Job', job.name], ['Status', 'DRAFT weekly hire estimate; not a customer quote'], ['Area', 'Code', 'Description', 'Quantity', 'Unit', 'Rate source', 'Rate type', 'AUD rate ex GST', 'AUD amount ex GST', 'Status'], ...lines.map(l => [l.item.area, l.item.code, l.item.description, l.item.quantity, l.item.unit, l.rate?.source, l.rate?.kind, l.rate?.price, l.total, l.total === null ? 'UNPRICED' : 'Draft']), ['Weekly hire subtotal', weekly], ['Unpriced lines', unpriced]]))}><Download size={17} />Export estimate</button></div>
              <div className="metrics"><div><span>Weekly hire · ex GST</span><strong>{money(weekly)}</strong></div><div><span>Still unpriced</span><strong>{unpriced}</strong></div><div><span>Basis</span><strong className="word-stat">Per week</strong></div></div>
              <div className="notice">Working calculation only; rate selections are not saved with list versions. Copy the weekly total into “Scaffold hire per week” above if you use it.</div>
              <section className="panel table-scroll"><table><thead><tr><th>Component</th><th>Reviewed rate</th><th>Amount ex GST</th></tr></thead><tbody>{lines.map((l, i) => <tr key={i}><td><strong>{l.item.code} · {l.item.description}</strong><small>{l.item.area || 'Unassigned'} · {l.item.quantity ?? 'TBC'} {l.item.unit}</small></td><td><select aria-label={`Rate for ${l.item.code || i + 1}`} value={assigned[i] || ''} onChange={e => setAssigned({ ...assigned, [i]: e.target.value })}><option value="">Choose a rate matching code, system and unit</option>{data.rates.map(r => <option key={r.id} value={r.id}>{r.code} · {r.description} · {r.kind} · {money(r.price)}/{r.unit} · valid {r.validUntil}</option>)}</select></td><td>{l.total === null ? 'Unpriced' : money(l.total)}</td></tr>)}</tbody></table>{!lines.length && <div className="empty">Create or open a component list to price it.</div>}</section>
              <p className="muted">Expired rates, unit mismatches and missing quantities remain unpriced.</p></details>}
            {tab === 'Variations' && <VariationsPanel key={jobId} job={jobId} />}
          </>}

          {view === 'pricing' && <>
            <div className="heading"><div><p className="overline">RATES AND COMMERCIAL RULES</p><h1>Rates &amp; business</h1><p>Business details, default rates, hired-in supplier and the reviewed price book.</p></div><button className="primary" onClick={() => setNewRate(!newRate)}><Plus size={18} />Add reviewed rate</button></div>
            <BusinessDetails />
            {newRate && <RateForm busy={busy} onSave={rate => perform(async () => { await post({ action: 'rate', data: rate }); await refresh(); setNewRate(false); setMessage('Rate saved for reuse across your jobs.'); })} />}
            <section className="panel"><div className="panel-title"><h2>Price lists &amp; stocktakes</h2><span>PDF, Excel or CSV</span></div>
              <UploadForm busy={busy} pricing onUpload={async form => { form.set('job', 'pricing'); await perform(async () => { await post(form); await refresh(); setMessage('File saved. Enter the rates you have reviewed below.'); }); }} />
              <DocumentList docs={docs} busy={busy} selected={[]} setSelected={() => {}} onStatus={d => perform(async () => { await post({ action: 'revision', id: d.id, status: d.status === 'Current' ? 'Superseded' : 'Current' }); await refresh(); })} /></section>
            <section className="panel"><div className="panel-title"><h2>Reviewed rates</h2><span>AUD · excluding GST</span></div>
              <div className="table-scroll"><table><thead><tr><th>Code / item</th><th>Supplier / owner</th><th>Type</th><th>Rate ex GST</th><th>Valid until</th><th>Source</th></tr></thead><tbody>{data.rates.map(r => <tr key={r.id}><td>{r.code}<small>{r.description} · {r.system || 'System not stated'}</small></td><td>{r.supplier}</td><td>{r.kind}</td><td>{money(r.price)}/{r.unit}</td><td>{r.validUntil}<small>{r.validUntil < new Date().toISOString().slice(0, 10) ? 'Expired — excluded from calculations' : ''}</small></td><td>{r.source}<small>{r.notes}</small></td></tr>)}</tbody></table></div>
              {!data.rates.length && <div className="empty"><Coins size={32} /><h3>No rates entered yet</h3><p>Add your hire, sale / loss and hired-in rates with the unit, source and expiry date.</p></div>}</section>
          </>}

          {view === 'reference' && <>
            <div className="heading"><div><p className="overline">TASKVORO SCAFFOLDING INDUCTION</p><h1>Setup checklist</h1><p>How each induction stage maps to this app, and what the business returns to complete setup.</p></div></div>
            <div className="notice"><strong>Start with one completed scaffolding job.</strong> Gather its accepted quote, component list, booking, handover certificate, hire history, off-hire request, return docket and final invoice. Use redacted copies for the first walkthrough.</div>
            <section className="panel"><div className="panel-title"><h2>Job workflow — enquiry to close</h2><span>16 stages</span></div><div className="table-scroll"><table className="induction-table"><thead><tr><th>Stage</th><th>Lead</th><th>What to record</th><th>Result / next step</th><th>Where in the app</th></tr></thead><tbody>{workflow.map(w => <tr key={w.stage}><td>{w.stage}</td><td>{w.lead}</td><td>{w.record}</td><td>{w.result}</td><td><span className="tag confirmed">{w.where}</span></td></tr>)}</tbody></table></div></section>
            <div className="three-columns">
              <section className="panel note-panel"><h2><ClipboardList size={18} /> Return checklist</h2><ul>{returnChecklist.map(([item, owner]) => <li key={item}><strong>{item}</strong> — {owner}</li>)}</ul></section>
              <section className="panel note-panel"><h2>Pilot checks</h2><ul>{pilotChecks.map(([test, outcome]) => <li key={test}><strong>{test}:</strong> {outcome}</li>)}</ul></section>
              <section className="panel note-panel"><h2>Partial off-hire test</h2><p>For a job with front and rear scaffold, hand over both areas, then record a charge stop for the front while the rear stays on hire. Hire &amp; off-hire shows the charged periods per area, with collection and yard-receipt dates kept separate.</p><h2 className="section-space">Reconciliation test</h2><p>Dispatch 100 components; return 94 sound and 4 quarantined. Stock &amp; returns shows 2 outstanding until a shortage case is recorded and resolved, with any charge and later credit kept against the same case.</p></section>
            </div>
          </>}
        </>}
      </div></main></div>;
}

function UploadForm({ busy, pricing, onUpload }: { busy: boolean; pricing: boolean; onUpload: (f: FormData) => Promise<void> }) {
  return <form className="upload-form" onSubmit={e => { e.preventDefault(); onUpload(new FormData(e.currentTarget)); }}>
    <label>Document type<select name="kind" defaultValue={pricing ? 'Price list' : documentKinds[0]}>{(pricing ? ['Price list'] : documentKinds).map(x => <option key={x}>{x}</option>)}</select></label>
    <label>{pricing ? 'Price list / stocktake date' : 'Revision / date'}<input name="revision" placeholder={pricing ? 'e.g. Stocktake 30 Nov 2026' : 'e.g. Rev B — 12 Nov 2026'} required maxLength={100} /></label>
    <label className="file-field">Choose original file<input type="file" name="file" accept={pricing ? '.pdf,.xlsx,.csv' : '.pdf,.xlsx,.csv,.jpg,.jpeg,.png'} required /></label>
    <button className="primary" disabled={busy}><Upload size={17} />Save file</button></form>;
}

function DocumentList({ docs, busy, selected, setSelected, onStatus }: { docs: Doc[]; busy: boolean; selected: string[]; setSelected: (s: string[]) => void; onStatus: (d: Doc) => void }) {
  return docs.length ? <div className="table-scroll"><table><thead><tr><th>AI input</th><th>Document</th><th>Type / revision</th><th>Status</th><th>Actions</th></tr></thead><tbody>{docs.map(d => <tr key={d.id}>
    <td>{d.kind !== 'Price list' && d.status === 'Current' && d.mime === 'application/pdf' ? <input type="checkbox" aria-label={`Use ${d.name} for extraction`} checked={selected.includes(d.id)} onChange={e => setSelected(e.target.checked ? [...selected, d.id] : selected.filter(id => id !== d.id))} /> : <span>—</span>}</td>
    <td><strong>{d.name}</strong><small>{(d.size / 1024 / 1024).toFixed(2)} MB · {new Date(d.created).toLocaleDateString('en-AU')}</small></td>
    <td>{d.kind}<small>{d.revision}</small></td>
    <td><span className={'tag ' + (d.status === 'Current' ? 'confirmed' : '')}>{d.status}</span></td>
    <td><a className="text-link" href={`/api/workspace?file=${d.id}`}>Download</a><button className="small-button" disabled={busy} onClick={() => onStatus(d)}>{d.status === 'Current' ? 'Mark superseded' : 'Restore current'}</button></td></tr>)}</tbody></table></div>
    : <div className="empty compact"><FileText size={30} /><p>No files saved here yet.</p></div>;
}

function ComponentForm({ item, onSave, onRemove }: { item: Item; onSave: (i: Item) => void; onRemove?: () => void }) {
  const [category, setCategory] = useState(item.category);
  return <form className="form-grid component-form" onSubmit={e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); const i = { ...item, ...f } as unknown as Item; i.quantity = f.quantity === '' ? null : Number(f.quantity); onSave(i); }}>
    <label>Scaffold area<input name="area" defaultValue={item.area} maxLength={100} placeholder="e.g. A1 — front elevation" /></label>
    <label>Category<select name="category" value={category} onChange={e => setCategory(e.target.value as Item['category'])}>{categories.map(c => <option key={c}>{c}</option>)}</select><small>{categoryExamples[category]}</small></label>
    <label>Product / stock code<input name="code" defaultValue={item.code} maxLength={100} /></label>
    <label>Description and size<input name="description" defaultValue={item.description} required maxLength={300} placeholder="e.g. Standard 3.0 m" /></label>
    <label>System / manufacturer<input name="system" defaultValue={item.system} maxLength={200} /></label>
    <label>Quantity<input name="quantity" type="number" min="0" step="any" defaultValue={item.quantity ?? ''} placeholder="Unresolved" /></label>
    <label>Unit<select name="unit" defaultValue={item.unit}>{units.map(x => <option key={x}>{x}</option>)}</select></label>
    <label>Stock owner<select name="owner" defaultValue={item.owner}>{owners.map(x => <option key={x}>{x}</option>)}</select></label>
    <label>Hired-in supplier<input name="supplier" defaultValue={item.supplier} maxLength={200} placeholder="Only for hired-in stock" /></label>
    <label>Quantity basis<select name="basis" defaultValue={item.basis}>{bases.map(x => <option key={x}>{x}</option>)}</select></label>
    <label className="span-all">Source — document, revision, sheet / survey reference<input name="source" defaultValue={item.source} maxLength={1000} /></label>
    <label className="span-all">Notes, allowances &amp; unresolved details<textarea name="notes" rows={3} defaultValue={item.notes} maxLength={3000} /></label>
    <div className="span-all button-row"><button className="primary">Keep in draft</button>{onRemove && <button type="button" onClick={onRemove}>Remove line</button>}</div></form>;
}

function RateForm({ busy, onSave }: { busy: boolean; onSave: (r: unknown) => void }) {
  return <form className="panel form-grid" onSubmit={e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); onSave({ ...f, price: Number(f.price) }); }}>
    <h2 className="span-all">Add a reviewed rate</h2>
    <label>Supplier / inventory owner<input name="supplier" defaultValue="Own stock" required maxLength={200} /></label>
    <label>Product / stock code<input name="code" required maxLength={100} /></label>
    <label>Description and size<input name="description" required maxLength={300} /></label>
    <label>System / manufacturer<input name="system" maxLength={200} /></label>
    <label>Rate type<select name="kind">{rateKinds.map(x => <option key={x}>{x}</option>)}</select></label>
    <label>Unit<select name="unit">{units.map(x => <option key={x}>{x}</option>)}</select></label>
    <label>AUD rate excluding GST<input name="price" type="number" min="0.0001" step="any" required /></label>
    <label>Valid until<input name="validUntil" type="date" required /></label>
    <label className="span-all">Source — rate card, quote or agreement and page<input name="source" required maxLength={500} /></label>
    <label className="span-all">Rate notes<textarea name="notes" maxLength={1000} placeholder="Minimum hire, customer-specific rates, damage or loss terms" /></label>
    <div className="span-all"><button className="primary" disabled={busy}>Save reviewed rate</button></div></form>;
}

function ComponentDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="component-dialog" aria-labelledby="component-heading" onCancel={onClose}>{children}</dialog>;
}
