// Checks the induction pack's pilot scenarios against the business rules in lib/.
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const hire = load('lib/hire.ts');
const stock = load('lib/stock.ts');
const quoting = load('lib/quoting.ts');
const workflow = load('lib/workflow.ts');

// --- Partial off-hire: front and rear areas with the same terms; front comes off hire first. ---
const terms = { weeklyHire: 500, includedWeeks: 4, minimumWeeks: 4, rounding: 'Part week charged as full week' };
const front = hire.chargePeriods(terms, '2026-10-01', '2026-11-12', '2026-11-26');
assert.equal(front.days, 42);
assert.equal(front.weeks, 6);
assert.equal(front.chargeableWeeks, 2);
assert.equal(front.amount, 1000);
assert.equal(front.running, false);
assert.equal(front.cycles.map(c => c.status).join(','), 'Included,Included,Included,Included,Charged,Charged');
const rear = hire.chargePeriods(terms, '2026-10-01', undefined, '2026-11-26');
assert.equal(rear.running, true);
assert.equal(rear.days, 57); // 1 Oct to 26 Nov inclusive
assert.equal(rear.weeks, 9); // part week rounds up
assert.equal(rear.amount, 2500);
const prorata = hire.chargePeriods({ ...terms, rounding: 'Pro-rata daily' }, '2026-10-01', '2026-11-15', '2026-12-01');
assert.equal(prorata.days, 45);
assert.equal(prorata.chargeableWeeks, 2.4286); // 45 days = 6.4286 weeks, less 4 included
assert.equal(prorata.amount, 1214.3);
const short = hire.chargePeriods({ ...terms, includedWeeks: 0, minimumWeeks: 4 }, '2026-10-01', '2026-10-08', '2026-12-01');
assert.equal(short.chargeableWeeks, 4); // minimum hire applies
assert.equal(short.cycles.filter(c => c.status === 'Minimum hire').length, 3);
assert.equal(hire.chargePeriods(terms, undefined, undefined, '2026-12-01'), null);

// Physical dates do not stop charging: only the agreed charge stop does.
const area = { id: 'a1', kind: 'area', created: '2026-09-01T00:00:00Z', actor: 'M', data: { areaId: 'FRONT', status: 'Active', released: true, ...terms } };
const ev = (id, created, data) => ({ id, kind: 'hire', created, actor: 'M', data: { areaId: 'FRONT', reference: 'r', notes: '', ...data } });
const events = [area, ev('h1', '2026-10-01T00:00:00Z', { event: 'Handed over', date: '2026-10-01' }), ev('h2', '2026-11-01T00:00:00Z', { event: 'Collected', date: '2026-11-05' })];
assert.equal(hire.areaHire(events, area, '2026-11-26').charges.running, true);
const corrected = [...events, ev('h3', '2026-11-10T00:00:00Z', { event: 'Charge stop agreed', date: '2026-11-12' }), ev('h4', '2026-11-11T00:00:00Z', { event: 'Charge stop agreed', date: '2026-11-10' })];
assert.equal(hire.areaHire(corrected, area, '2026-11-26').dates['Charge stop agreed'].date, '2026-11-10'); // latest correction wins

// --- Reconciliation: 100 out, 94 sound, 4 quarantine, 2 missing. ---
const dockets = [
  { direction: 'Dispatch', code: 'STD-3.0', item: 'Standard 3.0 m', owner: 'Own stock', quantity: 60, sound: 0, quarantine: 0 },
  { direction: 'Addition', code: 'std-3.0 ', item: 'Standard 3.0 m', owner: 'Own stock', quantity: 40, sound: 0, quarantine: 0 },
  { direction: 'Return', code: 'STD-3.0', item: 'Standard 3.0 m', owner: 'Own stock', quantity: 98, sound: 94, quarantine: 4 },
];
const [line] = stock.reconcile(dockets);
assert.deepEqual([line.out, line.sound, line.quarantine, line.outstanding], [100, 94, 4, 2]);
assert.equal(stock.stockIssues([line], []).length, 1);
const caseEvent = (id, created, status, amount) => ({ id, kind: 'stock-case', created, actor: 'M', data: { caseId: '6f1c3c1e-7c41-4b54-9f8f-1a2b3c4d5e6f', code: 'STD-3.0', item: 'Standard', owner: 'Own stock', type: 'Missing', quantity: 2, status, amount, evidence: 'Count sheet', followUp: 'Yard lead', notes: '' } });
const open = caseEvent('c1', '2026-11-20T00:00:00Z', 'Open', null);
assert.ok(stock.stockIssues([line], [open]).some(i => i.startsWith('Case open')));
const charged = caseEvent('c2', '2026-11-21T00:00:00Z', 'Charged to customer', 180);
assert.equal(stock.stockIssues([line], [open, charged]).length, 0);
const credited = caseEvent('c3', '2026-11-25T00:00:00Z', 'Credited', -180);
assert.equal(stock.currentCases([open, charged, credited]).length, 1); // charge and later credit on the same case
assert.equal(stock.currentCases([open, charged, credited])[0].data.amount, -180);
assert.ok(!stock.stockCaseSchema.safeParse({ ...charged.data, amount: null }).success);
assert.ok(!stock.docketSchema.safeParse({ job: 'j', area: '', docket: 'D1', direction: 'Return', code: 'X', item: 'X', owner: 'Own stock', quantity: 0, sound: 0, quarantine: 0, receivedBy: 'Y', notes: '' }).success);
const hiredIn = stock.reconcile([{ direction: 'Dispatch', code: 'STD-3.0', item: 'Std', owner: 'Supplier B', quantity: 10, sound: 0, quarantine: 0 }, ...dockets]);
assert.equal(hiredIn.length, 2); // third-party stock is reconciled against its own owner

// --- Quote: units, included services, minimum hire and GST. ---
const list = { items: [{ code: 'STD' }], clarifications: [], exclusions: [], coverage: [] };
const quote = quoting.calculateCosting({ surveyDesign: 300, labourRate: 90, erectionHours: 16, dismantleHours: 8, weeklyHire: 400, hireWeeks: 6, includedWeeks: 4, minimumWeeks: 4, transportRate: 180, transportTrips: 2, inspectionRate: 120, inspections: 3, hiredInCost: 0, otherCosts: 0, otherNotes: '', quoteReference: 'Q1', notes: '', scopeReviewed: true }, list);
assert.equal(quote.weeks, 2);
assert.equal(quote.subtotal, 300 + 1440 + 720 + 800 + 360 + 360);
assert.equal(quote.gst, Math.round(quote.subtotal * 10) / 100);
assert.equal(quote.complete, true);
const blank = quoting.calculateCosting(quoting.emptyCosting, list);
assert.ok(blank.pending.includes('Labour rate')); // unknown rates are never guessed
assert.equal(quoting.chargeableWeeks({ hireWeeks: 2, includedWeeks: 0, minimumWeeks: 4 }), 4);

// --- Workflow gates. ---
const won = { id: 'w', kind: 'job-won', created: '2026-09-01T00:00:00Z', actor: 'M', data: {} };
assert.ok(workflow.progressBlocker('Erecting', []));
assert.ok(workflow.progressBlocker('Erecting', [won]).includes('Release'));
assert.equal(workflow.progressBlocker('Erecting', [won, area]), null);
assert.ok(workflow.handoverBlocker([won, area], 'FRONT').includes('inspection'));
const inspection = (id, areaRecord, result) => ({ id, kind: 'inspection', created: '2026-09-30T00:00:00Z', actor: 'M', data: { areaId: 'FRONT', areaRecord, result } });
assert.equal(workflow.handoverBlocker([won, area, inspection('i1', 'a1', 'Safe for use')], 'FRONT'), null);
assert.ok(workflow.handoverBlocker([won, area, inspection('i1', 'a1', 'Not safe — do not use')], 'FRONT'));
const revised = { ...area, id: 'a2', created: '2026-10-05T00:00:00Z' };
assert.ok(workflow.handoverBlocker([won, area, revised, inspection('i1', 'a1', 'Safe for use')], 'FRONT')); // revision needs re-inspection
const blockers = workflow.closeoutBlockers([won, area, ...events], []);
assert.ok(blockers.some(b => b.includes('charge stop')));

console.log('PASS: partial off-hire charge periods, minimum and included hire, physical vs commercial dates, 100/94/4/2 reconciliation with charge and credit on one case, owner-specific stock, quote totals and GST, workflow gates and re-inspection after revision.');
