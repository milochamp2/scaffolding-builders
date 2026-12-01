import { z } from 'zod';
import { pricingRules } from './business';
import type { ComponentList } from './components';

const money = z.number().finite().min(0).max(100_000_000).nullable();
const hours = z.number().finite().min(0).max(100_000).nullable();
const count = z.number().finite().min(0).max(10_000).nullable();

export const costingSchema = z.object({
  surveyDesign: money,
  labourRate: money, erectionHours: hours, dismantleHours: hours,
  weeklyHire: money, hireWeeks: count, includedWeeks: count, minimumWeeks: count,
  transportRate: money, transportTrips: count,
  inspectionRate: money, inspections: count,
  hiredInCost: money,
  otherCosts: money, otherNotes: z.string().trim().max(2000),
  quoteReference: z.string().trim().max(500), notes: z.string().trim().max(3000),
  scopeReviewed: z.boolean(),
});
export type Costing = z.infer<typeof costingSchema>;

export const emptyCosting: Costing = {
  surveyDesign: null, labourRate: pricingRules.labourPerHour, erectionHours: null, dismantleHours: null,
  weeklyHire: null, hireWeeks: null, includedWeeks: pricingRules.includedHireWeeks, minimumWeeks: pricingRules.minimumHireWeeks,
  transportRate: pricingRules.transportPerTrip, transportTrips: null, inspectionRate: pricingRules.inspectionPerVisit, inspections: null,
  hiredInCost: 0, otherCosts: 0, otherNotes: '', quoteReference: '', notes: '', scopeReviewed: false,
};

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const times = (a: number | null, b: number | null) => (a === null || b === null ? null : round(a * b));

/** Weeks charged in the quote: the longer of expected and minimum hire, less any hire included in the erection price. */
export function chargeableWeeks(input: Pick<Costing, 'hireWeeks' | 'includedWeeks' | 'minimumWeeks'>) {
  if (input.hireWeeks === null) return null;
  return Math.max(0, Math.max(input.hireWeeks, input.minimumWeeks ?? 0) - (input.includedWeeks ?? 0));
}

export function calculateCosting(input: Costing, list: ComponentList) {
  const weeks = chargeableWeeks(input);
  const lines = {
    surveyDesign: input.surveyDesign === null ? null : round(input.surveyDesign),
    erection: times(input.erectionHours, input.labourRate),
    dismantle: times(input.dismantleHours, input.labourRate),
    hire: times(weeks, input.weeklyHire),
    transport: times(input.transportTrips, input.transportRate),
    inspections: times(input.inspections, input.inspectionRate),
    hiredIn: input.hiredInCost === null ? null : round(input.hiredInCost),
    other: input.otherCosts === null ? null : round(input.otherCosts),
  };
  const pending = [
    lines.surveyDesign === null && 'Survey / design',
    input.labourRate === null && 'Labour rate',
    input.erectionHours === null && 'Erection hours',
    input.dismantleHours === null && 'Dismantle hours',
    input.weeklyHire === null && 'Weekly hire',
    input.hireWeeks === null && 'Expected hire weeks',
    input.includedWeeks === null && 'Included hire weeks',
    input.minimumWeeks === null && 'Minimum hire weeks',
    lines.transport === null && 'Transport trips / rate',
    lines.inspections === null && 'Inspections / rate',
    lines.hiredIn === null && 'Hired-in cost',
    lines.other === null && 'Other costs',
    !input.scopeReviewed && 'Scope and component list review',
    !list.items.length && 'Component list',
  ].filter(Boolean) as string[];
  const subtotal = round(Object.values(lines).reduce<number>((n, v) => n + (v ?? 0), 0));
  const gst = round(subtotal * pricingRules.gst);
  return { ...lines, weeks, subtotal, gst, total: round(subtotal + gst), pending, complete: pending.length === 0 };
}
