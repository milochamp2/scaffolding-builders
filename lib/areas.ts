import { z } from 'zod';
import { latestBy, newestFirst, type JobEvent } from './events';

// Scaffold areas: a separate identifier wherever a job is erected or handed over in stages.
export const roundingRules = ['Part week charged as full week', 'Pro-rata daily'] as const;
const text = (max: number) => z.string().trim().min(1).max(max);
const weeks = z.number().int().min(0).max(520);

export const areaSchema = z.object({
  areaId: z.string().trim().regex(/^[A-Za-z0-9._-]{1,30}$/, 'Use letters, numbers, dots, dashes or underscores.'),
  name: text(200),
  system: text(200),
  configuration: text(2000),
  loading: text(500),
  designRef: text(300),
  revision: text(100),
  designer: text(200),
  released: z.boolean(),
  weeklyHire: z.number().finite().min(0).max(1_000_000).nullable(),
  includedWeeks: weeks,
  minimumWeeks: weeks,
  rounding: z.enum(roundingRules),
  inspectionIntervalDays: z.number().int().min(1).max(90),
  status: z.enum(['Active', 'Removed from scope']),
});
export type Area = z.infer<typeof areaSchema>;

export const wonSchema = z.object({ quote: text(2000), po: z.string().trim().max(500), approval: text(2000), notes: z.string().max(3000) });

export const allAreas = (events: JobEvent[]) => latestBy(events, 'area', 'areaId');
export const currentAreas = (events: JobEvent[]) => allAreas(events).filter(e => e.data.status === 'Active');
export const releasedAreas = (events: JobEvent[]) => currentAreas(events).filter(e => e.data.released);

export const inspectionTypes = ['Handover (before first use)', 'Scheduled', 'After alteration', 'After repair', 'After adverse weather', 'After impact / incident', 'Other event'] as const;
export const inspectionResults = ['Safe for use', 'Safe for use — with restrictions', 'Not safe — do not use'] as const;
export const inspectionChecks = [
  'Matches the design / configuration reference and current revision',
  'Foundations, base plates, sole boards and ground support',
  'Standards, ledgers, transoms and bracing complete and secure',
  'Ties / anchors installed as designed',
  'Platforms complete, secured and free of gaps or trip hazards',
  'Guardrails, midrails and toe boards fitted',
  'Access (stairs, ladders, gates) complete and secure',
  'Containment, mesh, sheeting and loading bays as designed',
  'Power line clearance, public protection and exclusion zones in place',
  'Scaffold tag and signage updated',
] as const;

export const inspectionSchema = z.object({
  areaId: z.string().min(1).max(30),
  areaRecord: z.string().min(1).max(100),
  type: z.enum(inspectionTypes),
  inspector: text(200),
  competency: text(300),
  checks: z.array(z.enum(['Pass', 'Fail', 'N/A'])).length(inspectionChecks.length),
  result: z.enum(inspectionResults),
  restrictions: z.string().trim().max(2000),
  nextDue: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  notes: text(3000),
  photos: z.array(z.string()).max(20),
  authorised: z.literal(true),
}).superRefine((v, c) => {
  const safe = v.result !== 'Not safe — do not use';
  if (safe && v.checks.includes('Fail')) c.addIssue({ code: 'custom', message: 'A scaffold with a failed check cannot be released for use.' });
  if (safe && !v.nextDue) c.addIssue({ code: 'custom', message: 'Set the next inspection due date.' });
  if (safe && !v.photos.length) c.addIssue({ code: 'custom', message: 'Attach photo evidence before releasing for use.' });
  if (v.result === 'Safe for use — with restrictions' && !v.restrictions) c.addIssue({ code: 'custom', message: 'Describe the use limitations and restricted sections.' });
});
export type Inspection = z.infer<typeof inspectionSchema>;

export const latestInspection = (events: JobEvent[], areaId: string) =>
  [...events].filter(e => e.kind === 'inspection' && e.data.areaId === areaId).sort(newestFirst)[0];

/** Latest inspection, but only when it was made against the current version of the area. */
export function currentInspection(events: JobEvent[], areaId: string) {
  const area = allAreas(events).find(a => a.data.areaId === areaId);
  const inspection = latestInspection(events, areaId);
  return area && inspection && inspection.data.areaRecord === area.id ? inspection : undefined;
}
export const isSafe = (inspection: JobEvent | undefined) => !!inspection && inspection.data.result !== 'Not safe — do not use';
