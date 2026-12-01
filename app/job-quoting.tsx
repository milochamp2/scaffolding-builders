'use client';
import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { business, hireSupplier, pricingRules } from '@/lib/business';
import { calculateCosting, emptyCosting, type Costing } from '@/lib/quoting';
import { hiredInLines, requestEmail, type HireRequest } from '@/lib/hire-request';
import type { ComponentList } from '@/lib/components';

export type Estimate = { id: string; job: string; list: string; data: Costing; totals: ReturnType<typeof calculateCosting>; created: string };
export type RequestRecord = { id: string; job: string; list: string; data: HireRequest; created: string };
const money = (n: number | null) => n === null ? 'Not entered' : new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n);
const rule = (n: number | null, unit: string) => n === null ? 'Not supplied yet' : `${unit === '$' ? money(n) : n + ' ' + unit}`;

export function BusinessDetails() {
  return <><div className="three-columns supplier-cards">
    <section className="panel note-panel"><h2>Business details</h2><strong>{business.legalName}</strong><p>{business.name}</p><p>ABN {business.abn}</p><p>{business.address}</p><p>{business.contact} · {business.role}</p><p>{business.phone}<br />{business.email}</p><p>Operating regions: {business.regions}</p><p>Quote terms: {business.quoteTerms}</p></section>
    <section className="panel note-panel"><h2>Default rates</h2><p>Labour: {rule(pricingRules.labourPerHour, '$')} per hour</p><p>Transport: {rule(pricingRules.transportPerTrip, '$')} per trip</p><p>Inspection: {rule(pricingRules.inspectionPerVisit, '$')} per visit</p><p>Hire included with erection: {rule(pricingRules.includedHireWeeks, 'weeks')}</p><p>Minimum hire: {rule(pricingRules.minimumHireWeeks, 'weeks')}</p><p>Billing cycle: {pricingRules.billingCycleDays} days · GST {pricingRules.gst * 100}%</p><p className="muted">Defaults prefill each job quote. Values not supplied stay blank so they are never guessed.</p></section>
    <section className="panel note-panel"><h2>Hired-in scaffold supplier</h2><strong>{hireSupplier.name}</strong>{hireSupplier.contact && <p>{hireSupplier.contact}</p>}{hireSupplier.phone && <p>{hireSupplier.phone}</p>}{hireSupplier.email ? <p><a href={`mailto:${hireSupplier.email}`}>{hireSupplier.email}</a></p> : <p>Supplier email not entered.</p>}<p>{hireSupplier.terms}</p></section>
  </div>
  <div className="notice"><strong>Setup:</strong> business details, default rates and the hired-in supplier are configured in <code>lib/business.ts</code> from the returned induction workbook. Hire terms (weekly hire, included and minimum weeks, rounding) are agreed per scaffold area in Operations → Areas & design.</div></>;
}

const numberFields = [
  ['surveyDesign', 'Survey, design & engineering · ex GST', 'Site measure, design, engineering and specialist review.'],
  ['labourRate', 'Labour rate per hour', 'Crew rate for erection and dismantle.'],
  ['erectionHours', 'Erection labour hours', 'Total crew hours, including supervisor where charged.'],
  ['dismantleHours', 'Dismantle labour hours', 'Total crew hours.'],
  ['weeklyHire', 'Scaffold hire per week · ex GST', 'From the price book or agreed rate for all areas.'],
  ['hireWeeks', 'Expected hire weeks', 'Weeks from handover to the expected charge stop.'],
  ['includedWeeks', 'Hire weeks included in erection price', 'Initial included hire.'],
  ['minimumWeeks', 'Minimum hire weeks', 'Minimum period charged.'],
  ['transportRate', 'Transport per trip', 'Delivery, collection or extra trip rate.'],
  ['transportTrips', 'Transport trips', 'Count every delivery, collection and extra trip.'],
  ['inspectionRate', 'Inspection per visit', 'Scheduled or event-triggered inspection rate.'],
  ['inspections', 'Inspections included', 'Initial handover plus scheduled inspections in the quoted period.'],
  ['hiredInCost', 'Hired-in components · ex GST', 'Charge to the client for hired-in stock, if separate.'],
  ['otherCosts', 'Other costs · ex GST', 'Crane, traffic management, permits, sheeting, cleaning. No automatic markup.'],
] as const;

export function JobQuote({ list, listId, listDirty, estimates, busy, onSave, onDirty }: { list: ComponentList; listId: string; listDirty: boolean; estimates: Estimate[]; busy: boolean; onSave: (data: Costing) => Promise<void>; onDirty: (value: boolean) => void }) {
  const latest = estimates[0];
  const [input, setInput] = useState<Costing>(() => latest ? { ...emptyCosting, ...latest.data, scopeReviewed: latest.list === listId && latest.data.scopeReviewed } : { ...emptyCosting });
  const [dirty, setDirty] = useState(false);
  const previousList = useRef(listId);
  useEffect(() => { if (previousList.current !== listId) { previousList.current = listId; setInput(v => ({ ...v, scopeReviewed: false })); setDirty(true); onDirty(true); } }, [listId, onDirty]);
  function change(next: Costing) { setInput(next); setDirty(true); onDirty(true); }
  const r = calculateCosting(input, list);
  const rows: [string, string, number | null][] = [
    ['Survey, design & engineering', 'Manual entry', r.surveyDesign],
    ['Erection labour', `${input.erectionHours ?? 'TBC'} h × ${money(input.labourRate)}`, r.erection],
    ['Dismantle labour', `${input.dismantleHours ?? 'TBC'} h × ${money(input.labourRate)}`, r.dismantle],
    ['Hire', `${r.weeks ?? 'TBC'} chargeable weeks × ${money(input.weeklyHire)} (expected ${input.hireWeeks ?? 'TBC'}, minimum ${input.minimumWeeks ?? 'TBC'}, included ${input.includedWeeks ?? 'TBC'})`, r.hire],
    ['Transport', `${input.transportTrips ?? 'TBC'} trips × ${money(input.transportRate)}`, r.transport],
    ['Inspections', `${input.inspections ?? 'TBC'} visits × ${money(input.inspectionRate)}`, r.inspections],
    ['Hired-in components', 'Manual entry', r.hiredIn],
    ['Other costs', input.otherNotes || 'None entered', r.other],
  ];
  return <><div className="heading"><div><h2>Job quote calculation</h2><p>All rates and inputs exclude GST. Ongoing hire after handover is billed per area in Hire &amp; off-hire.</p></div><span className="tag">{list.items.length} component lines</span></div>
    {latest && <p className="muted estimate-save-status">Last saved {new Date(latest.created).toLocaleString('en-AU')}{latest.list !== listId ? ' · Earlier component-list version: recheck the scope.' : ''}</p>}
    <form onSubmit={async e => { e.preventDefault(); try { await onSave(input); setDirty(false); onDirty(false); } catch { /* Error shown by workspace; inputs retained. */ } }}>
      <section className="panel form-grid">
        {numberFields.map(([key, label, hint]) => <label key={key}>{label}<input type="number" min="0" step="any" value={input[key] ?? ''} onChange={e => change({ ...input, [key]: e.target.value === '' ? null : Number(e.target.value) })} placeholder="Not entered" /><small>{hint}</small></label>)}
        <label>Quote number / revision<input value={input.quoteReference} maxLength={500} onChange={e => change({ ...input, quoteReference: e.target.value })} placeholder="e.g. Q-1042 Rev B" /></label>
        <label className="span-all">Other cost breakdown<textarea value={input.otherNotes} maxLength={2000} required={(input.otherCosts ?? 0) > 0} onChange={e => change({ ...input, otherNotes: e.target.value })} placeholder="Describe additional charges so they are not counted twice." /></label>
        <label className="span-all">Inclusions, exclusions and quote notes<textarea value={input.notes} maxLength={3000} onChange={e => change({ ...input, notes: e.target.value })} /></label>
        <label className="check-row span-all"><input type="checkbox" checked={input.scopeReviewed} disabled={listDirty} onChange={e => change({ ...input, scopeReviewed: e.target.checked })} />I have checked the scaffold areas, component list, included services and exclusions against the current survey and design revision.</label>
      </section>
      <section className="panel"><div className="panel-title"><h2>{r.complete ? 'Calculated quote' : 'Working estimate — incomplete'}</h2><span>{dirty ? 'Unsaved changes' : 'Save a snapshot to retain these costs'}</span></div>
        <div className="table-scroll"><table><thead><tr><th>Price group</th><th>Basis</th><th>Amount ex GST</th></tr></thead><tbody>{rows.map(([a, b, c]) => <tr key={a}><td>{a}</td><td>{b}</td><td>{money(c)}</td></tr>)}</tbody></table></div></section>
      <div className="metrics"><div><span>{r.complete ? 'Quote subtotal · ex GST' : 'Entered amounts · subtotal'}</span><strong>{money(r.subtotal)}</strong></div><div><span>GST · {pricingRules.gst * 100}%</span><strong>{money(r.gst)}</strong></div><div><span>{r.complete ? 'Quote total · inc GST' : 'Entered amounts · inc GST'}</span><strong>{money(r.total)}</strong></div></div>
      {r.pending.length > 0 && <div className="notice">Still required: {r.pending.join(', ')}. Blank values are unknown. Enter 0 explicitly when a service is not needed.</div>}
      {listDirty && <div className="notice">Save your component-list changes before saving the quote.</div>}
      <button className="primary" disabled={busy || !listId || listDirty}>Save quote snapshot{dirty ? ' *' : ''}</button>
      {!listId && <p className="muted section-space">Create and save the job’s component list first.</p>}
    </form>
    {estimates.length > 0 && <section className="panel section-space"><div className="panel-title"><h2>Saved quote history</h2><span>Retained against their component-list version</span></div><div className="table-scroll"><table><thead><tr><th>Saved</th><th>Quote reference</th><th>Subtotal ex GST</th><th>Status</th></tr></thead><tbody>{estimates.map(e => <tr key={e.id}><td>{new Date(e.created).toLocaleString('en-AU')}</td><td>{e.data.quoteReference || 'No reference'}</td><td>{money(e.totals.subtotal)}</td><td>{e.totals.complete ? 'Calculation complete' : 'Incomplete'}{e.list !== listId ? ' · Earlier list' : ''}<details><summary>View saved breakdown</summary><p>Survey/design {money(e.totals.surveyDesign)}; erection {money(e.totals.erection)}; dismantle {money(e.totals.dismantle)}; hire {money(e.totals.hire)} ({e.totals.weeks ?? 'TBC'} weeks); transport {money(e.totals.transport)}; inspections {money(e.totals.inspections)}; hired-in {money(e.totals.hiredIn)}; other {money(e.totals.other)}; GST {money(e.totals.gst)}; total {money(e.totals.total)}.</p><p>{e.data.notes}</p></details></td></tr>)}</tbody></table></div></section>}
  </>;
}

export function HireInPanel({ requests, listId, dirty, busy, hiredIn, onPrepare }: { requests: RequestRecord[]; listId: string; dirty: boolean; busy: boolean; hiredIn: number; onPrepare: () => void }) {
  const [selected, setSelected] = useState('');
  const [copied, setCopied] = useState('');
  const record = selected ? requests.find(r => r.id === selected) : requests.find(r => r.list === listId);
  const email = record ? requestEmail(record.data) : null;
  useEffect(() => { setSelected(''); setCopied(''); }, [listId]);
  const differentVersion = record && (record.list !== listId || dirty);
  return <><div className="heading"><div><h2>Hired-in scaffold request</h2><p>{hireSupplier.name}{hireSupplier.email ? ' · ' + hireSupplier.email : ''}</p></div><button className="primary" disabled={busy || !hiredIn} onClick={onPrepare}>Save list &amp; prepare request</button></div>
    <div className="notice">A request is prepared whenever you save a component list containing lines marked <strong>Hired-in</strong> ({hiredIn} in the current list). Review it here, then send it from your email app. Nothing is sent automatically. Your selling prices and margins are excluded.</div>
    <label className="request-version">Saved hire-in requests<select value={record?.id || ''} onChange={e => { setSelected(e.target.value); setCopied(''); }}><option value="">Select a saved request</option>{requests.map(r => <option key={r.id} value={r.id}>{new Date(r.created).toLocaleString('en-AU')} · {hiredInLines(r.data.list).length} lines</option>)}</select></label>
    {differentVersion && <div className="notice">This is an earlier saved list. Your current changes are not included.</div>}
    {record && email ? <section className="panel note-panel"><h2>Review email</h2><p><strong>To:</strong> {email.to || 'Supplier email not configured — add it in lib/business.ts'}</p><p><strong>Subject:</strong> {email.subject}</p><pre className="email-preview">{email.body}</pre><div className="button-row">
      <a className="primary" href={`/api/workspace?request=${encodeURIComponent(record.id)}&format=eml`} download><Download size={17} />Email draft with CSV attached</a>
      <a className="button" href={`/api/workspace?request=${encodeURIComponent(record.id)}&format=csv`} download><Download size={17} />Download hire-in list</a>
      <button onClick={async () => { try { await navigator.clipboard.writeText(`To: ${email.to}\nSubject: ${email.subject}\n\n${email.body}`); setCopied('Email text copied. Attach the downloaded list before sending.'); } catch { setCopied('Copy is unavailable in this browser. Select the text above or download the email draft.'); } }}>Copy email text</button>
      {email.to && <a className="button" href={`mailto:${email.to}?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`}>Open email app</a>}
    </div>{copied && <p role="status" className="section-space">{copied}</p>}</section>
      : <div className="panel empty"><h3>Prepare this job’s hire-in request</h3><p>Mark shortage lines as Hired-in in the component list, then save the list.</p></div>}
  </>;
}
