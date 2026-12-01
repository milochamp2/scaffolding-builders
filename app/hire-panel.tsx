'use client';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { currentAreas } from '@/lib/areas';
import { areaHire, hireEvents } from '@/lib/hire';
import { csvText } from '@/lib/components';
import { today, type JobEvent } from '@/lib/events';
import { handoverBlocker } from '@/lib/workflow';
import type { Save } from './areas-panel';

const money = (n: number | null) => n === null ? 'Rate not agreed' : new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n);

export default function HirePanel({ job, events, save, busy }: { job: { name: string; address: string }; events: JobEvent[]; save: Save; busy: boolean }) {
  const [asOf, setAsOf] = useState(today());
  const areas = currentAreas(events);
  const rows = areas.map(a => ({ area: a, ...areaHire(events, a, asOf) }));
  const total = rows.reduce((n, r) => n + (r.charges?.amount ?? 0), 0);
  const unpriced = rows.some(r => r.charges && r.charges.amount === null);
  function exportCsv() {
    const out: unknown[][] = [['Hire charge periods'], ['Job', job.name], ['Site', job.address], ['As of', asOf], ['Rule', 'Hire is charged from the handover date up to, but not including, the agreed charge-stop date. Running hire is calculated to the end of the as-of date.'],
      ['Area', 'Handover', 'Charge stop', 'Days', 'Weeks', 'Billed weeks (incl. minimum)', 'Included weeks', 'Chargeable weeks', 'Weekly hire', 'Amount ex GST', 'Off-hire requested', 'Dismantled', 'Collected', 'Yard received']];
    for (const r of rows) out.push([r.area.data.areaId, r.dates['Handed over']?.date, r.dates['Charge stop agreed']?.date || 'Running', r.charges?.days, r.charges?.weeks, r.charges?.billedWeeks, r.area.data.includedWeeks, r.charges?.chargeableWeeks, r.area.data.weeklyHire, r.charges?.amount, r.dates['Off-hire requested']?.date, r.dates['Dismantled']?.date, r.dates['Collected']?.date, r.dates['Yard received']?.date]);
    out.push([], ['Total hire ex GST', total]);
    const url = URL.createObjectURL(new Blob([csvText(out)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${job.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_hire_${asOf}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <>
    <div className="notice"><strong>Commercial dates and physical dates are separate.</strong> Hire runs from the area handover date up to, but not including, the agreed charge-stop date. Off-hire requests, dismantle, collection and yard receipt are recorded individually and do not stop charges on their own. Each area keeps its own terms, so a front area can come off hire while the rear stays in use.</div>
    <div className="ops-columns">
      <section className="panel"><div className="panel-title"><h2>Hire by area</h2><label>As of<input type="date" value={asOf} onChange={e => setAsOf(e.target.value || today())} /></label></div>
        <div className="table-scroll"><table className="hire-table"><thead><tr><th>Area</th><th>Commercial</th><th>Physical</th><th>Charges</th></tr></thead><tbody>{rows.map(r => <tr key={r.area.id}>
          <td><strong>{r.area.data.areaId}</strong><small>{r.area.data.name}</small><small>{money(r.area.data.weeklyHire)}/week · {r.area.data.includedWeeks} incl. · {r.area.data.minimumWeeks} min.</small></td>
          <td>Handover: {r.dates['Handed over']?.date || '—'}<small>Off-hire requested: {r.dates['Off-hire requested']?.date || '—'}</small><small>Charge stop: {r.dates['Charge stop agreed']?.date || (r.dates['Handed over'] ? 'Running' : '—')}</small></td>
          <td>Dismantled: {r.dates['Dismantled']?.date || '—'}<small>Collected: {r.dates['Collected']?.date || '—'}</small><small>Yard received: {r.dates['Yard received']?.date || '—'}</small></td>
          <td>{r.charges ? <>{money(r.charges.amount)}<small>{r.charges.days} days · {r.charges.weeks} weeks · {r.charges.chargeableWeeks} chargeable</small><details><summary>Billing periods</summary>{r.charges.cycles.map((c, i) => <small key={i}>{c.from} → {c.to} · {c.days ? c.days + ' days' : 'not on hire'} · {c.status}</small>)}</details></> : 'Not handed over'}</td>
        </tr>)}</tbody></table></div>
        {!areas.length && <div className="empty">Add scaffold areas in Areas &amp; design first.</div>}
        <div className="hire-total"><strong>Total hire to {asOf}: {new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(total)} ex GST</strong>{unpriced && <span className="tag warning">Some areas have no agreed weekly rate</span>}<button onClick={exportCsv} disabled={!rows.length}><Download size={16} />Export hire periods</button></div>
      </section>
      <section className="panel"><div className="panel-title"><h2>Record a hire event</h2></div>
        <form className="ops-form" onSubmit={async e => { e.preventDefault(); const form = e.currentTarget, f = Object.fromEntries(new FormData(form)); if (await save('hire', f)) form.reset(); }}>
          <label>Area<select name="areaId" required>{areas.map(a => <option key={a.id} value={a.data.areaId}>{a.data.areaId} — {a.data.name}{handoverBlocker(events, a.data.areaId) && !areaHire(events, a, asOf).dates['Handed over'] ? ' (not ready for handover)' : ''}</option>)}</select></label>
          <label>Event<select name="event">{hireEvents.map(h => <option key={h}>{h}</option>)}</select></label>
          <label>Date<input type="date" name="date" required defaultValue={today()} /></label>
          <label>Reference<input name="reference" required maxLength={500} placeholder="Handover certificate, off-hire email, docket number…" /></label>
          <label>Requester, receiver or notes<textarea name="notes" maxLength={2000} /></label>
          <p className="muted">Handover needs a released design and a passing inspection on the current area revision. Re-recording an event saves a correction; history is kept below.</p>
          <button className="primary" disabled={busy || !areas.length}>Save hire event</button></form>
        <div className="ops-history"><h3>Hire history</h3>{events.filter(e => e.kind === 'hire').map(e => <article key={e.id}><strong>{e.data.areaId} · {e.data.event} · {e.data.date}</strong><p>{e.data.reference}</p>{e.data.notes && <p>{e.data.notes}</p>}<small>{e.actor} · {new Date(e.created).toLocaleString('en-AU')}</small></article>)}</div>
      </section></div></>;
}
