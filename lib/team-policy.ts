// Management allowlist. The FIRST address is the business owner whose account
// initialises the shared workspace. Replace the placeholder with the owner's
// sign-in email, then add estimators, schedulers and accounts staff who need
// full management access. Everyone else must be added as an employee in the app.
export const managementEmails = ['owner@example.com'] as const;
export const isManagement = (email: string) => managementEmails.some(e => e === email.trim().toLowerCase());
export const isOwner = (email: string) => email.trim().toLowerCase() === managementEmails[0];

export const workLocations = ['Yard', 'Site'] as const;
export const workTasks = [
  'Erection', 'Alteration / extension', 'Dismantle', 'Inspection / handover', 'Site survey / measure',
  'Yard — picking / loading', 'Yard — returns / counting', 'Repair / quarantine', 'Transport / driving',
  'Supervision', 'General duties', 'Break',
] as const;

export type WorkSegment = { id: string; shift: string; owner: string; worker: string; location: string; job: string; task: string; notes: string; started: string; ended: string | null; worker_name?: string; job_name?: string };
export function hoursFor(rows: WorkSegment[], now = Date.now()) {
  return rows.reduce((n, r) => n + (r.task === 'Break' ? 0 : Math.max(0, (r.ended ? Date.parse(r.ended) : now) - Date.parse(r.started)) / 3600000), 0);
}
