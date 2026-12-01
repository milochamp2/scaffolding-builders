import { z } from 'zod';
import { latestBy, type JobEvent } from './events';

// Dispatch, addition, transfer and return dockets, traced by job, area, component code and inventory owner.
export const directions = ['Dispatch', 'Addition', 'Transfer in', 'Transfer out', 'Return'] as const;
export type Docket = {
  id: string; job: string; area: string; docket: string; direction: (typeof directions)[number];
  code: string; item: string; owner: string; quantity: number; sound: number; quarantine: number;
  received_by: string; notes: string; created: string; worker_name?: string; job_name?: string;
};

const count = z.number().int().min(0).max(100_000);
export const docketSchema = z.object({
  job: z.string().min(1).max(100), area: z.string().trim().max(30), docket: z.string().trim().min(1).max(100),
  direction: z.enum(directions), code: z.string().trim().min(1).max(100), item: z.string().trim().min(1).max(300),
  owner: z.string().trim().min(1).max(200), quantity: count, sound: count, quarantine: count,
  receivedBy: z.string().trim().min(1).max(150), notes: z.string().trim().max(1500),
}).superRefine((d, c) => {
  if (d.direction === 'Return' && d.sound + d.quarantine < 1) c.addIssue({ code: 'custom', message: 'Count the sound and quarantined returns.' });
  if (d.direction !== 'Return' && d.quantity < 1) c.addIssue({ code: 'custom', message: 'Enter a positive quantity.' });
  if (d.direction === 'Return' && d.quarantine > 0 && !d.notes) c.addIssue({ code: 'custom', message: 'Describe the damage for quarantined items.' });
});

export type ReconcileLine = { key: string; code: string; item: string; owner: string; out: number; sound: number; quarantine: number; outstanding: number };
const keyOf = (code: string, owner: string) => `${code.trim().toUpperCase()}|${owner.trim()}`;

export function reconcile(dockets: Pick<Docket, 'direction' | 'code' | 'item' | 'owner' | 'quantity' | 'sound' | 'quarantine'>[]) {
  const lines = new Map<string, ReconcileLine>();
  for (const d of dockets) {
    const key = keyOf(d.code, d.owner);
    const line = lines.get(key) ?? { key, code: d.code.trim(), item: d.item, owner: d.owner.trim(), out: 0, sound: 0, quarantine: 0, outstanding: 0 };
    if (d.direction === 'Dispatch' || d.direction === 'Addition' || d.direction === 'Transfer in') line.out += d.quantity;
    else if (d.direction === 'Transfer out') line.out -= d.quantity;
    else { line.sound += d.sound; line.quarantine += d.quarantine; }
    line.outstanding = line.out - line.sound - line.quarantine;
    lines.set(key, line);
  }
  return [...lines.values()].sort((a, b) => a.code.localeCompare(b.code));
}

// Shortage, damage and disputed-count cases stay open until resolved. Charges and later credits
// are saved as new versions of the same case so the history is retained.
export const caseTypes = ['Missing', 'Damaged', 'Disputed count'] as const;
export const caseStatuses = ['Open', 'Charged to customer', 'Credited', 'Returned / found', 'Written off'] as const;
export const stockCaseSchema = z.object({
  caseId: z.string().uuid(), code: z.string().trim().min(1).max(100), item: z.string().trim().min(1).max(300),
  owner: z.string().trim().min(1).max(200), type: z.enum(caseTypes), quantity: z.number().int().min(1).max(100_000),
  status: z.enum(caseStatuses), amount: z.number().finite().min(-1_000_000).max(1_000_000).nullable(),
  evidence: z.string().trim().min(1).max(1000), followUp: z.string().trim().min(1).max(200), notes: z.string().trim().max(2000),
}).superRefine((v, c) => {
  if ((v.status === 'Charged to customer' || v.status === 'Credited') && v.amount === null) c.addIssue({ code: 'custom', message: 'Record the charge or credit amount.' });
});
export const currentCases = (events: JobEvent[]) => latestBy(events, 'stock-case', 'caseId');

/** Issues that must be resolved before the stock balance for a job can be accepted. */
export function stockIssues(lines: ReconcileLine[], events: JobEvent[]) {
  const cases = currentCases(events);
  const issues: string[] = [];
  for (const c of cases) if (c.data.status === 'Open') issues.push(`Case open: ${c.data.code} · ${c.data.type} · ${c.data.quantity}`);
  for (const line of lines) {
    if (line.outstanding === 0) continue;
    const covered = cases.filter(c => keyOf(c.data.code, c.data.owner) === line.key && (line.outstanding > 0 ? c.data.type !== 'Damaged' : c.data.type === 'Disputed count')).reduce((n, c) => n + c.data.quantity, 0);
    if (covered < Math.abs(line.outstanding)) issues.push(line.outstanding > 0 ? `${line.code}: ${line.outstanding} not returned and not covered by a case` : `${line.code}: ${-line.outstanding} more returned than dispatched — record a disputed count`);
  }
  return issues;
}
