import { business, reportRecipient } from './business';
import { inspectionChecks } from './areas';
import { closeoutChecks, safetyChecks } from './operations';

// Builds the queued report for a saved record. Returns null for records that do not create a report.
export function completionReport(action: string, data: any, job: { name: string; address: string }, actor: string, created: string, event: string) {
  let category = '';
  let lines: string[] = [];
  let tag = '';
  if (action === 'inspection') {
    category = 'Scaffold inspection'; tag = data.areaId;
    lines = [`Area: ${data.areaId}`, `Inspection type: ${data.type}`, `Outcome: ${data.result}`, `Inspector: ${data.inspector} (${data.competency})`,
      ...inspectionChecks.map((c, i) => `${c}: ${data.checks[i]}`), `Use limitations / restrictions: ${data.restrictions || 'None recorded'}`,
      `Next inspection due: ${data.nextDue || 'Not set — scaffold not released'}`, `Notes / defects / rectification: ${data.notes}`, `Photo document references: ${data.photos.join(', ') || 'None'}`];
  } else if (action === 'hire' && ['Off-hire requested', 'Charge stop agreed', 'Handed over'].includes(data.event)) {
    category = 'Hire'; tag = data.areaId;
    lines = [`Area: ${data.areaId}`, `Event: ${data.event}`, `Date: ${data.date}`, `Reference: ${data.reference}`, `Notes: ${data.notes || 'None'}`];
  } else if (action === 'closeout') {
    category = 'Close-out';
    lines = [`Outcome: ${data.result}`, ...closeoutChecks.map((c, i) => `${c}: ${data.checks[i] ? 'Confirmed' : 'Not confirmed'}`), `Final invoice / Xero reference: ${data.invoiceReference || 'Not recorded'}`, `Customer feedback / lessons: ${data.feedback || 'None'}`, `Notes: ${data.notes}`];
    if (data.variations) lines.push('', `VARIATIONS — approved adjustment ex GST: $${data.variations.approvedAdjustment.toFixed(2)}`, ...data.variations.items.map((v: any) => `${v.type} | ${v.areas} | ${v.description} | ${v.amount === null ? 'Unpriced' : '$' + v.amount.toFixed(2) + ' ex GST'} | Client: ${v.status} (${v.approval || 'No approval reference'}) | Design: ${v.design}`));
  } else if (action === 'signin') {
    category = 'Site safety';
    lines = ['Worker safety sign-in completed', `Worker: ${data.worker}`, `Company: ${data.company}`, `Role: ${data.role}`, `Licence / competency: ${data.licence}`, ...safetyChecks.map((c, i) => `${c}: ${data.checks[i] ? 'Confirmed' : 'Not confirmed'}`), `Notes: ${data.notes || 'None'}`];
  } else if (action === 'swms' && data.status === 'Site review recorded') {
    category = 'Site safety'; lines = ['SWMS site review recorded', `Revision: ${data.revision}`, `Reviewer: ${data.reviewer}`, JSON.stringify(data.fields, null, 2)];
  } else if (action === 'swms-ack') {
    category = 'Site safety'; lines = ['SWMS worker briefing acknowledged', `Worker: ${data.worker}`, `Company: ${data.company}`, `SWMS revision record: ${data.swms}`];
  } else return null;
  const outcome = data.result ? ` — ${data.result}` : data.event ? ` — ${data.event}` : '';
  return {
    category, recipient: reportRecipient,
    subject: `${category}${outcome} | ${job.name}${tag ? ' | Area ' + tag : ''}`,
    body: [`${business.name.toUpperCase()} — ${category}`, `Job: ${job.name}`, `Site: ${job.address}`, `Recorded by: ${actor}`, `Completed: ${created}`, `Record reference: ${event}`, '', ...lines, '',
      'Evidence remains in the secured job workspace. Open Operations for the current record and attached files.',
      'This is the recorded outcome at the time above. Check the current record for later revisions or reinspections.'].join('\n'),
  };
}
