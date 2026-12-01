'use client';
import { useState } from 'react';
import { reconcile, stockIssues, currentCases, caseTypes, caseStatuses, type Docket } from '@/lib/stock';
import type { JobEvent } from '@/lib/events';
import type { Save } from './areas-panel';

type Case = { caseId: string; code: string; item: string; owner: string; type: (typeof caseTypes)[number]; quantity: number; status: (typeof caseStatuses)[number]; amount: number | null; evidence: string; followUp: string; notes: string };
const money = (n: number | null) => n === null ? '—' : new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n);

export default function StockPanel({ events, dockets, save, busy }: { events: JobEvent[]; dockets: Docket[]; save: Save; busy: boolean }) {
  const [draft, setDraft] = useState<Case | null>(null), [previous, setPrevious] = useState('');
  const lines = reconcile(dockets), issues = stockIssues(lines, events), cases = currentCases(events);
  const start = (c: Partial<Case>) => { setDraft({ caseId: crypto.randomUUID(), code: '', item: '', owner: 'Own stock', type: 'Missing', quantity: 1, status: 'Open', amount: null, evidence: '', followUp: '', notes: '', ...c }); setPrevious(''); };
  return <>
    <div className="notice">Counts come from the dispatch, addition, transfer and return dockets recorded under <a className="text-link" href="/work?section=dockets">Team → Dispatch &amp; return dockets</a>. Outstanding = dispatched − returned sound − quarantined. Keep shortage, damage and disputed-count cases open until resolved; record any charge and later credit on the same case.</div>
    {issues.length > 0 ? <div className="notice error"><div><strong>Stock balance not accepted yet</strong>{issues.map(i => <p key={i}>{i}</p>)}</div></div> : lines.length > 0 && <div className="notice success">All dispatched components are returned or covered by resolved cases.</div>}
    <section className="panel"><div className="panel-title"><h2>Reconciliation by component and owner</h2><span>{dockets.length} dockets</span></div>
      <div className="table-scroll"><table><thead><tr><th>Code / item</th><th>Inventory owner</th><th>Out</th><th>Returned sound</th><th>Quarantined</th><th>Outstanding</th><th></th></tr></thead><tbody>{lines.map(l => <tr key={l.key}>
        <td><strong>{l.code}</strong><small>{l.item}</small></td><td>{l.owner}</td><td>{l.out}</td><td>{l.sound}</td><td>{l.quarantine}{l.quarantine > 0 && <small>Repair / inspection required before reuse</small>}</td>
        <td><span className={'tag ' + (l.outstanding === 0 ? 'confirmed' : 'danger')}>{l.outstanding > 0 ? `${l.outstanding} missing` : l.outstanding < 0 ? `${-l.outstanding} over` : 'Balanced'}</span></td>
        <td>{(l.outstanding !== 0 || l.quarantine > 0) && <button disabled={busy || !!draft} onClick={() => start({ code: l.code, item: l.item, owner: l.owner, type: l.outstanding > 0 ? 'Missing' : l.outstanding < 0 ? 'Disputed count' : 'Damaged', quantity: Math.abs(l.outstanding) || l.quarantine })}>Open case</button>}</td></tr>)}</tbody></table></div>
      {!lines.length && <div className="empty">No dockets recorded for this job yet.</div>}</section>
    <div className="ops-columns">
      <section className="panel"><div className="panel-title"><h2>Stock cases</h2>{!draft && <button disabled={busy} onClick={() => start({})}>New case</button>}</div>
        {draft && <form className="ops-form" onSubmit={async e => { e.preventDefault(); if (await save('stock-case', draft, { previousRecord: previous || null })) setDraft(null); }}>
          <label>Component code<input required maxLength={100} value={draft.code} onChange={e => setDraft({ ...draft, code: e.target.value })} /></label>
          <label>Item description<input required maxLength={300} value={draft.item} onChange={e => setDraft({ ...draft, item: e.target.value })} /></label>
          <label>Inventory owner<input required maxLength={200} value={draft.owner} onChange={e => setDraft({ ...draft, owner: e.target.value })} /></label>
          <label>Case type<select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value as Case['type'] })}>{caseTypes.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Quantity<input type="number" min={1} step={1} required value={draft.quantity} onChange={e => setDraft({ ...draft, quantity: Number(e.target.value) })} /></label>
          <label>Status<select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as Case['status'] })}>{caseStatuses.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Customer charge (+) or credit (−), ex GST<input type="number" step="0.01" value={draft.amount ?? ''} onChange={e => setDraft({ ...draft, amount: e.target.value === '' ? null : Number(e.target.value) })} /></label>
          <label>Evidence — count sheet, photos, docket references<input required maxLength={1000} value={draft.evidence} onChange={e => setDraft({ ...draft, evidence: e.target.value })} /></label>
          <label>Follow-up owner<input required maxLength={200} value={draft.followUp} onChange={e => setDraft({ ...draft, followUp: e.target.value })} /></label>
          <label>Notes<textarea maxLength={2000} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></label>
          <div className="button-row"><button className="primary" disabled={busy}>Save case</button><button type="button" onClick={() => setDraft(null)}>Cancel</button></div></form>}
        <div className="ops-history">{cases.map(c => <article key={c.id}><span className={'tag ' + (c.data.status === 'Open' ? 'danger' : 'confirmed')}>{c.data.status}</span> <strong>{c.data.code} · {c.data.type} · {c.data.quantity}</strong><p>{c.data.item} · {c.data.owner}</p><p>Amount: {money(c.data.amount)} · Follow-up: {c.data.followUp}</p><p>{c.data.evidence}</p>
          <p><button disabled={busy || !!draft} onClick={() => { setDraft({ ...c.data }); setPrevious(c.id); }}>Update case</button></p>
          <details><summary>Case history</summary>{events.filter(h => h.kind === 'stock-case' && h.data.caseId === c.data.caseId).map(h => <p key={h.id}>{new Date(h.created).toLocaleString('en-AU')} · {h.actor} · {h.data.status} · {money(h.data.amount)} · {h.data.notes}</p>)}</details></article>)}
          {!cases.length && <p>No stock cases for this job.</p>}</div></section>
      <section className="panel"><div className="panel-title"><h2>Docket history</h2></div><div className="ops-history">{dockets.map(d => <article key={d.id}><strong>{d.direction} · {d.docket} · {d.code}</strong><p>{d.item} · {d.owner}{d.area ? ' · Area ' + d.area : ''}</p><p>{d.direction === 'Return' ? `${d.sound} sound · ${d.quarantine} quarantined` : `Quantity ${d.quantity}`} · received by {d.received_by}</p>{d.notes && <p>{d.notes}</p>}<small>{d.worker_name} · {new Date(d.created).toLocaleString('en-AU')}</small></article>)}{!dockets.length && <p>No dockets yet.</p>}</div></section>
    </div></>;
}
