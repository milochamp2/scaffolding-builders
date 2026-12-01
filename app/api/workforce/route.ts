import { z } from 'zod';
import { workforceAccess, teamDB, AccessError } from '@/lib/team-server';
import { workTasks, workLocations, isManagement } from '@/lib/team-policy';
import { docketSchema } from '@/lib/stock';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (e: unknown) => json(
  { error: e instanceof AccessError ? e.message : e instanceof z.ZodError ? (e.issues.find(i => i.code === 'custom')?.message || 'Check the required fields.') : 'Unable to save or load work records. Refresh and try again.' },
  e instanceof AccessError ? e.status : e instanceof z.ZodError ? 400 : 500,
);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function GET(req: Request) {
  try {
    const { owner, user, manager } = await workforceAccess(), DB = teamDB();
    const params = new URL(req.url).searchParams;
    const from = date.parse(params.get('from') || new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
    const to = date.parse(params.get('to') || new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    const start = Date.parse(from + 'T00:00:00Z'), end = Date.parse(to + 'T00:00:00Z');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 32 * 86400000) throw new AccessError('Choose a date range of 1–31 days. The end date is exclusive.', 400);
    const scope = manager ? [] : [user.userId];
    const [active, rows, jobs, staff, dockets] = await Promise.all([
      DB.prepare('SELECT * FROM scaffold_work_segments WHERE owner=? AND worker=? AND ended IS NULL').bind(owner, user.userId).first(),
      DB.prepare('SELECT w.*,j.name AS job_name FROM scaffold_work_segments w LEFT JOIN scaffold_jobs j ON j.id=w.job AND j.owner=w.owner WHERE w.owner=? AND w.started>=? AND w.started<?' + (manager ? '' : ' AND w.worker=?') + ' ORDER BY w.started DESC LIMIT 2001').bind(owner, new Date(start).toISOString(), new Date(end).toISOString(), ...scope).all(),
      DB.prepare('SELECT id,name,address FROM scaffold_jobs WHERE owner=? ORDER BY name').bind(owner).all(),
      manager ? DB.prepare('SELECT id,name,email,active FROM scaffold_employees WHERE owner=? ORDER BY name').bind(owner).all() : Promise.resolve({ results: [] }),
      DB.prepare('SELECT d.id,d.job,d.area,d.docket,d.direction,d.code,d.item,d.stock_owner AS owner,d.quantity,d.sound,d.quarantine,d.received_by,d.notes,d.worker_name,d.created,j.name AS job_name FROM scaffold_dockets d LEFT JOIN scaffold_jobs j ON j.id=d.job AND j.owner=d.owner WHERE d.owner=? AND d.created>=? AND d.created<?' + (manager ? '' : ' AND d.worker=?') + ' ORDER BY d.created DESC LIMIT 2001').bind(owner, new Date(start).toISOString(), new Date(end).toISOString(), ...scope).all(),
    ]);
    return json({ manager, name: user.displayName, active, rows: rows.results.slice(0, 2000), truncated: rows.results.length > 2000, jobs: jobs.results, staff: staff.results, dockets: dockets.results.slice(0, 2000), docketsTruncated: dockets.results.length > 2000, from, to });
  } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  try {
    const { owner, user, manager } = await workforceAccess(), DB = teamDB();
    if (req.headers.get('origin') !== new URL(req.url).origin) throw new AccessError('Request origin is not allowed.');
    const raw = await req.text();
    if (raw.length > 10000) throw new AccessError('Update is too large.', 413);
    const body = JSON.parse(raw), now = new Date().toISOString();
    const jobExists = async (job: string) => !!await DB.prepare('SELECT id FROM scaffold_jobs WHERE id=? AND owner=?').bind(job, owner).first();

    if (body.action === 'employee') {
      if (!manager) throw new AccessError('Management access required.');
      const data = z.object({ name: z.string().trim().min(1).max(120), email: z.string().trim().email().max(254).transform(v => v.toLowerCase()) }).parse(body);
      if (isManagement(data.email)) throw new AccessError('This account already has management access.', 400);
      await DB.prepare('INSERT INTO scaffold_employees (id,owner,email,name,active) VALUES (?,?,?,?,1) ON CONFLICT(owner,email) DO UPDATE SET name=excluded.name,active=1').bind(crypto.randomUUID(), owner, data.email, data.name).run();
      return json({ ok: true });
    }
    if (body.action === 'deactivate') {
      if (!manager) throw new AccessError('Management access required.');
      const email = z.string().email().parse(body.email).toLowerCase();
      await DB.prepare('UPDATE scaffold_employees SET active=0 WHERE owner=? AND email=?').bind(owner, email).run();
      return json({ ok: true });
    }
    if (body.action === 'docket') {
      const d = docketSchema.parse(body);
      if (!await jobExists(d.job)) throw new AccessError('Job not found.', 404);
      const id = z.string().uuid().parse(body.id);
      const quantity = d.direction === 'Return' ? d.sound + d.quarantine : d.quantity;
      const [sound, quarantine] = d.direction === 'Return' ? [d.sound, d.quarantine] : [0, 0];
      // INSERT OR IGNORE with a client-generated id makes a retried submission produce one record.
      await DB.prepare('INSERT OR IGNORE INTO scaffold_dockets (id,owner,worker,worker_name,job,area,docket,direction,code,item,stock_owner,quantity,sound,quarantine,received_by,notes,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id, owner, user.userId, user.displayName, d.job, d.area, d.docket, d.direction, d.code, d.item, d.owner, quantity, sound, quarantine, d.receivedBy, d.notes, now).run();
      return json({ ok: true });
    }
    const active = await DB.prepare('SELECT id,shift FROM scaffold_work_segments WHERE owner=? AND worker=? AND ended IS NULL').bind(owner, user.userId).first<{ id: string; shift: string }>();
    if (body.action === 'stop') {
      if (!active || body.expected !== active.id) throw new AccessError('Your work session changed. Refresh before clocking out.', 409);
      const done = await DB.prepare('UPDATE scaffold_work_segments SET ended=?,closed_by=? WHERE id=? AND owner=? AND worker=? AND ended IS NULL').bind(now, 'stop-' + crypto.randomUUID(), active.id, owner, user.userId).run();
      if (!done.meta.changes) throw new AccessError('This session is already closed.', 409);
      return json({ ok: true });
    }
    if (!['start', 'switch'].includes(body.action)) throw new AccessError('Unknown action.', 400);
    if (body.action === 'start' && active) throw new AccessError('You are already clocked in.', 409);
    if (body.action === 'switch' && (!active || body.expected !== active.id)) throw new AccessError('Your task changed. Refresh before continuing.', 409);
    const data = z.object({ location: z.enum(workLocations), job: z.string().max(100), task: z.enum(workTasks), notes: z.string().trim().max(1000) }).parse(body);
    if (data.location === 'Site' && !data.job) throw new AccessError('Select the site job.', 400);
    if (data.job && !await jobExists(data.job)) throw new AccessError('Job not found.', 404);
    const id = crypto.randomUUID(), shift = active?.shift || crypto.randomUUID();
    if (active) {
      // A concurrent task change rolls back as a unit on the one-active-session constraint.
      const result = await DB.batch([
        DB.prepare('UPDATE scaffold_work_segments SET ended=?,closed_by=? WHERE id=? AND owner=? AND worker=? AND ended IS NULL').bind(now, id, active.id, owner, user.userId),
        DB.prepare('INSERT INTO scaffold_work_segments (id,shift,owner,worker,worker_name,location,job,task,notes,started,ended) SELECT ?,?,?,?,?,?,?,?,?,?,NULL WHERE EXISTS (SELECT 1 FROM scaffold_work_segments WHERE id=? AND owner=? AND worker=? AND closed_by=?)').bind(id, shift, owner, user.userId, user.displayName, data.location, data.job, data.task, data.notes, now, active.id, owner, user.userId, id),
      ]);
      if (!result[1].meta.changes) throw new AccessError('Your session changed. Refresh before continuing.', 409);
    } else {
      await DB.prepare('INSERT INTO scaffold_work_segments (id,shift,owner,worker,worker_name,location,job,task,notes,started,ended) VALUES (?,?,?,?,?,?,?,?,?,?,NULL)').bind(id, shift, owner, user.userId, user.displayName, data.location, data.job, data.task, data.notes, now).run();
    }
    return json({ ok: true });
  } catch (e) { return fail(e); }
}
