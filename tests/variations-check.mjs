import assert from 'node:assert/strict';
import { load } from './load.mjs';

const v = load('lib/variations.ts');
const data = { variationId: 'de305d54-75b4-431b-adb2-eb6b9e546014', type: 'Alteration', areas: 'A1', description: 'Add loading bay', reason: 'Builder request', reference: 'Q1 Rev A', amount: null, status: 'Draft', approval: '', design: 'Review required', designReference: '' };
assert(v.variationSchema.safeParse(data).success);
assert(!v.variationSchema.safeParse({ ...data, status: 'Approved' }).success);
assert(!v.variationSchema.safeParse({ ...data, design: 'Approved revised design' }).success);
const e = { id: 'a', kind: 'variation', actor: 'Manager', created: '2026-09-25T00:00:00Z', data };
assert(v.designHold([e]));
const rejected = { ...e, id: 'b', created: '2026-09-25T01:00:00Z', data: { ...data, status: 'Rejected' } };
assert(!v.designHold([e, rejected]));
assert.equal(v.currentVariations([e, rejected]).length, 1);
const credit = { ...rejected, data: { ...data, amount: -100, status: 'Approved', approval: 'Email', design: 'No design change', designReference: 'Hire term only' } };
assert.equal(v.variationSummary([e, credit]).approvedAdjustment, -100);
assert(v.variationWorkHold([credit]));
const agreed = { ...credit, data: { ...credit.data, emailEvidence: 'email-doc', emailConfirmed: true } };
assert(!v.variationWorkHold([agreed]));
assert(v.variationSchema.safeParse(agreed.data).success);

// An active variation holds erection progress and handover.
const w = load('lib/workflow.ts');
const won = { id: 'w', kind: 'job-won', created: '2026-09-01T00:00:00Z', actor: 'M', data: {} };
const area = { id: 'a1', kind: 'area', created: '2026-09-02T00:00:00Z', actor: 'M', data: { areaId: 'A1', status: 'Active', released: true } };
assert.ok(w.progressBlocker('Erecting', [won, area, e]).includes('variation'));
assert.ok(w.handoverBlocker([won, area, e], 'A1').includes('variation'));
assert.equal(w.progressBlocker('Erecting', [won, area, agreed]), null);
console.log('PASS: variation validation, latest version, rejected hold removal, credits, design hold and erection / handover holds');
