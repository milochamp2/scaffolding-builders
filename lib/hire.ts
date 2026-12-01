import { z } from 'zod';
import { pricingRules } from './business';
import { newestFirst, type JobEvent } from './events';
import type { Area } from './areas';

// Commercial dates and physical dates are recorded separately for every scaffold area.
// Only the handover date and the agreed charge-stop date affect hire charges.
export const hireEvents = ['Handed over', 'Off-hire requested', 'Charge stop agreed', 'Dismantled', 'Collected', 'Yard received'] as const;
export type HireEvent = (typeof hireEvents)[number];
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const hireSchema = z.object({
  areaId: z.string().min(1).max(30),
  event: z.enum(hireEvents),
  date,
  reference: z.string().trim().min(1).max(500),
  notes: z.string().trim().max(2000),
});

/** Latest recorded date for each hire event of one area. */
export function hireDates(events: JobEvent[], areaId: string) {
  const out: Partial<Record<HireEvent, { date: string; record: JobEvent }>> = {};
  for (const e of [...events].filter(e => e.kind === 'hire' && e.data.areaId === areaId).sort(newestFirst)) {
    const key = e.data.event as HireEvent;
    if (!out[key]) out[key] = { date: e.data.date, record: e };
  }
  return out;
}

const DAY = 86400000;
const parse = (d: string) => Date.parse(d + 'T00:00:00Z');
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const round = (n: number, places = 2) => Math.round((n + Number.EPSILON) * 10 ** places) / 10 ** places;

export type Cycle = { from: string; to: string; days: number; status: 'Included' | 'Charged' | 'Minimum hire' };

/**
 * Hire is charged from the handover date up to, but not including, the agreed charge-stop date.
 * While no charge stop is agreed, hire runs to the end of `asOf`.
 */
export function chargePeriods(area: Pick<Area, 'weeklyHire' | 'includedWeeks' | 'minimumWeeks' | 'rounding'>, start: string | undefined, chargeStop: string | undefined, asOf: string) {
  if (!start) return null;
  const cycle = pricingRules.billingCycleDays;
  const running = !chargeStop;
  const endMs = running ? parse(asOf) + DAY : parse(chargeStop);
  const days = Math.max(0, Math.round((endMs - parse(start)) / DAY));
  const weeks = area.rounding === 'Part week charged as full week' ? Math.ceil(days / cycle) : round(days / cycle, 4);
  const billedWeeks = Math.max(weeks, area.minimumWeeks);
  const chargeable = round(Math.max(0, billedWeeks - area.includedWeeks), 4);
  const cycles: Cycle[] = [];
  for (let k = 0; k * cycle < days; k++) {
    const from = parse(start) + k * cycle * DAY, to = Math.min(from + cycle * DAY, endMs);
    cycles.push({ from: fmt(from), to: fmt(to - DAY), days: Math.round((to - from) / DAY), status: k < area.includedWeeks ? 'Included' : 'Charged' });
  }
  for (let k = Math.ceil(days / cycle); k < area.minimumWeeks; k++) {
    const from = parse(start) + k * cycle * DAY;
    cycles.push({ from: fmt(from), to: fmt(from + (cycle - 1) * DAY), days: 0, status: k < area.includedWeeks ? 'Included' : 'Minimum hire' });
  }
  return {
    start, end: fmt(endMs - DAY), running, days, weeks, billedWeeks, chargeableWeeks: chargeable,
    amount: area.weeklyHire === null ? null : round(chargeable * area.weeklyHire), cycles,
  };
}

export function areaHire(events: JobEvent[], area: { data: Area }, asOf: string) {
  const dates = hireDates(events, area.data.areaId);
  return { dates, charges: chargePeriods(area.data, dates['Handed over']?.date, dates['Charge stop agreed']?.date, asOf) };
}
