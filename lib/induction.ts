// TASKVORO scaffolding business induction — reference content shown in the Setup checklist view.

export const workflow: { stage: string; lead: string; record: string; result: string; where: string }[] = [
  { stage: '01 / Enquiry', lead: 'Estimator / office', record: 'Client, builder, site, work purpose, access, scope, drawings, approximate dates and who can approve the order.', result: 'Job and scaffold area IDs, enquiry owner and next action.', where: 'Jobs & documents' },
  { stage: '02 / Site measure & assessment', lead: 'Estimator / site lead', record: 'Measurements, elevations, access routes, ground information, services, public areas and interactions with other trades.', result: 'Survey photos, outstanding questions and named person responsible for resolving them.', where: 'Job documents · clarifications' },
  { stage: '03 / Design & scope', lead: 'Design coordinator', record: 'Scaffold system, intended use, configuration, loading requirements, drawing revision and any engineering input needed.', result: 'Design and manufacturer references, design responsibility and approval or release record.', where: 'Operations · Areas & design' },
  { stage: '04 / Quote & agreement', lead: 'Estimator / accounts', record: 'Erection, hire, transport, inspections, alterations, dismantle and extras. Units, minimum hire and billing rules.', result: 'Accepted scope, exclusions, quote revision, client PO and agreed hire terms.', where: 'Job quote · Areas & design' },
  { stage: '05 / Stock & crew allocation', lead: 'Yard / scheduler', record: 'Reserve the approved component list, check serviceable availability, arrange shortages and match crew capability.', result: 'Pick list, reservations, subcontract bookings, supervisor and planned dates.', where: 'Component list · Hire-in request' },
  { stage: '06 / Site readiness & dispatch', lead: 'Supervisor / dispatcher', record: 'Access and site prerequisites. Load, docket, destination, receiving contact and delivery booking.', result: 'Readiness confirmation, transport records and component dispatch quantities.', where: 'Team · Dockets' },
  { stage: '07 / Erection & progress', lead: 'Scaffold supervisor', record: 'Current documents and site induction. Crew, hours, progress, changes and incomplete sections.', result: 'Daily record and controlled area status.', where: 'Job progress · SWMS · Sign-in · Clock in' },
  { stage: '08 / Handover for use', lead: 'Authorised inspector / supervisor', record: 'Inspect the completed area against the applicable documents; limitations, defects and release decision.', result: 'Written handover, area ID, client receipt, inspection record and next due date.', where: 'Inspections & tags · Hire' },
  { stage: '09 / Hire & inspection period', lead: 'Hire coordinator / inspector', record: 'Active areas, scheduled and event-triggered checks, client updates, billing periods and inspection access.', result: 'Current hire record, inspection results, defects, action owner and release evidence.', where: 'Hire & off-hire · Inspections' },
  { stage: '10 / Alteration or extension', lead: 'Estimator / supervisor', record: 'Requested change, design review, price, time, components and updated site arrangements.', result: 'Client approval, revised documents, stock movements and updated inspection or handover.', where: 'Variations' },
  { stage: '11 / Off-hire request', lead: 'Hire coordinator', record: 'Requester, date received, affected areas, desired removal and the contractual event that stops charging.', result: 'Confirmed charge-stop date, dismantle booking and separate dates for physical collection.', where: 'Hire & off-hire' },
  { stage: '12 / Dismantle & collection', lead: 'Supervisor / transport', record: 'Authority and site readiness. Current work documents; crew, plant, truck and return location.', result: 'Crew record, collection docket, area completion and outstanding items.', where: 'Hire & off-hire · Dockets' },
  { stage: '13 / Return & reconcile', lead: 'Yard lead', record: 'Count items against dispatches, additions, transfers and partial returns. Damage, missing and third-party stock.', result: 'Signed count, shortage or damage case and return to available stock.', where: 'Stock & returns' },
  { stage: '14 / Repair / quarantine / rehire', lead: 'Yard / procurement', record: 'Repairs, inspections, disposal approval and hired-in gear returned to its owner.', result: 'Serviceable release, quarantine closure, supplier receipt and end of hired-in charges.', where: 'Stock cases' },
  { stage: '15 / Final invoice & payment', lead: 'Accounts', record: 'Agreed hire, approved variations, transport, services, credits and evidenced damage or loss charges.', result: 'Reviewed final invoice, Xero reference, payment status and any dispute owner.', where: 'Close-out' },
  { stage: '16 / Close & review', lead: 'Owner / operations', record: 'Site clearance, stock balance, open cases, job costs and customer feedback.', result: 'Closed job, retained records, follow-up tasks and lessons for future quotes.', where: 'Close-out · Job progress' },
];

export const returnChecklist: [string, string][] = [
  ['Company profile, logo and templates', 'Owner / office'],
  ['Accepted quote, terms and variation', 'Estimator'],
  ['Stock codes and dated stocktake', 'Yard lead'],
  ['Hire, labour and service rates', 'Estimator / accounts'],
  ['Bookings, crew plan and job card', 'Scheduler'],
  ['SWMS and site induction templates', 'Safety lead'],
  ['Contacts, roles and credential references', 'Authorised records custodian'],
  ['Survey, design and approval example', 'Design coordinator'],
  ['Inspection and handover example', 'Inspector / supervisor'],
  ['Dispatch, return and repair records', 'Yard lead'],
  ['Hire history and partial off-hire', 'Hire coordinator'],
  ['Invoices, credits and Xero coding', 'Bookkeeper'],
  ['Priorities, testers and missing files', 'Business owner'],
];

export const pilotChecks: [string, string][] = [
  ['Quote', 'One accepted quote is reproduced with the correct units, included services, tax and total.'],
  ['Stock and site', 'Dispatch, alteration, inspection, partial return and quarantine remain linked to the correct area and owner.'],
  ['Hire', 'Staged handover, extension and partial off-hire produce the agreed charge periods.'],
  ['Accounts', 'A test invoice and supplier bill have the expected coding and totals. Retrying the action produces one record.'],
  ['People', 'Each role completes its assigned action and the authorised reviewer can see the evidence.'],
];
