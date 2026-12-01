import { z } from 'zod';

export const stages = ['Survey & design', 'Stock & crew allocated', 'Dispatched', 'Erecting', 'On hire', 'Dismantling', 'Returned & reconciled', 'Closed'] as const;
export type Stage = (typeof stages)[number];

export const safetyChecks = [
  'Site induction, emergency and rescue arrangements reviewed',
  'Current SWMS and scaffold design / configuration revision reviewed',
  'White Card and scaffolding HRW licence class (SB / SI / SA) verified for the assigned tasks',
  'Scaffold status, tags, incomplete and restricted areas reviewed',
] as const;

export const closeoutChecks = [
  'Site cleared and every scaffold area handed back',
  'All components returned, or recorded in a resolved stock case',
  'Hire periods, approved variations, transport, services and credits reconciled',
  'Final invoice reviewed and Xero reference recorded',
] as const;

export const progressSchema = z.object({
  stage: z.enum(stages),
  reference: z.string().trim().min(1).max(300),
  notes: z.string().trim().min(1).max(3000),
});
export const signInSchema = z.object({
  worker: z.string().trim().min(1).max(150), company: z.string().trim().min(1).max(150),
  role: z.string().trim().min(1).max(100), licence: z.string().trim().min(1).max(200),
  checks: z.array(z.literal(true)).length(safetyChecks.length), notes: z.string().max(3000),
});
export const closeoutSchema = z.object({
  result: z.enum(['Approved', 'Further action required']),
  checks: z.array(z.boolean()).length(closeoutChecks.length),
  invoiceReference: z.string().trim().max(300),
  feedback: z.string().trim().max(3000),
  notes: z.string().trim().min(1).max(3000),
  photos: z.array(z.string()).max(20),
  acknowledged: z.literal(true),
}).superRefine((v, c) => {
  if (v.result === 'Approved' && (!v.checks.every(Boolean) || !v.invoiceReference))
    c.addIssue({ code: z.ZodIssueCode.custom, message: 'All close-out checks and the final invoice reference are required before approval.' });
});
