import { z } from 'zod';
import { latestBy, type JobEvent } from './events';

export const variationTypes = ['Alteration', 'Extension', 'Hire / commercial change', 'Other variation'] as const;
export const designOptions = ['Review required', 'Approved revised design', 'No design change'] as const;

export const variationSchema = z.object({
  variationId: z.string().uuid(),
  type: z.enum(variationTypes),
  areas: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(2000),
  reason: z.string().trim().min(1).max(1500),
  reference: z.string().trim().min(1).max(300),
  amount: z.number().finite().min(-1_000_000).max(1_000_000).nullable(),
  status: z.enum(['Draft', 'Awaiting client approval', 'Approved', 'Rejected']),
  approval: z.string().trim().max(500),
  emailEvidence: z.string().max(100).default(''),
  emailConfirmed: z.boolean().default(false),
  design: z.enum(designOptions),
  designReference: z.string().trim().max(500),
}).superRefine((v, c) => {
  if (v.status === 'Approved' && (v.amount === null || !v.approval || !v.emailEvidence || !v.emailConfirmed))
    c.addIssue({ code: 'custom', message: 'Approved variations require a price, written agreement, approval reference and confirmation that it covers this exact change.' });
  if (v.design !== 'Review required' && !v.designReference)
    c.addIssue({ code: 'custom', message: 'Record the revised design approval or explain why the design is unchanged.' });
});
export type Variation = z.infer<typeof variationSchema>;

export const currentVariations = (events: JobEvent[]) => latestBy(events, 'variation', 'variationId');
const active = (e: JobEvent) => e.data.status !== 'Rejected';

export function designHold(events: JobEvent[]) {
  return currentVariations(events).some(e => active(e) && e.data.design === 'Review required');
}
export function variationSummary(events: JobEvent[]) {
  const current = currentVariations(events);
  return {
    items: current.map(e => ({ record: e.id, ...e.data })),
    approvedAdjustment: current.reduce((n, e) => n + (e.data.status === 'Approved' ? (e.data.amount ?? 0) : 0), 0),
  };
}
/** True while any active alteration lacks written agreement or design clearance. */
export function variationWorkHold(events: JobEvent[]) {
  return designHold(events) || currentVariations(events).some(e => active(e) && (e.data.status !== 'Approved' || !e.data.emailEvidence || e.data.emailConfirmed !== true));
}
