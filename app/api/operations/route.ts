import { z } from 'zod';
import { env } from 'cloudflare:workers';
import { requireManager, businessOwner, AccessError } from '@/lib/team-server';
import { variationSchema, variationWorkHold, variationSummary } from '@/lib/variations';
import { completionReport } from '@/lib/reports';
import { areaSchema, wonSchema, inspectionSchema, allAreas, currentAreas } from '@/lib/areas';
import { hireSchema, hireDates } from '@/lib/hire';
import { stockCaseSchema, type Docket } from '@/lib/stock';
import { swmsSchema } from '@/lib/swms';
import { progressSchema, signInSchema, closeoutSchema } from '@/lib/operations';
import { closeoutBlockers, handoverBlocker, progressBlocker } from '@/lib/workflow';
import type { JobEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const DOCKET_COLUMNS = 'id,job,area,docket,direction,code,item,stock_owner AS owner,quantity,sound,quarantine,received_by,notes,worker_name,created';

async function context(req: Request) {
  const user = await requireManager();
  const owner = await businessOwner(user);
  if (req.method !== 'GET' && req.headers.get('origin') && req.headers.get('origin') !== new URL(req.url).origin) throw Error('Request origin is not allowed.');
  const DB = (env as unknown as { DB: D1Database }).DB;
  const job = new URL(req.url).searchParams.get('job');
  const jobInfo = job ? await DB.prepare('SELECT id,name,address FROM scaffold_jobs WHERE id=? AND owner=?').bind(job, owner).first<{ id: string; name: string; address: string }>() : null;
  if (!job || !jobInfo) throw Error('Select a saved job in your workspace.');
  return { DB, job, jobInfo, owner, actor: user.displayName };
}
const parseEvents = (rows: any[]): JobEvent[] => rows.map(e => ({ ...e, data: JSON.parse(e.data) }));

export async function GET(req: Request) {
  try {
    const { DB, job, owner } = await context(req);
    const [events, attendance, reports, dockets] = await Promise.all([
      DB.prepare('SELECT * FROM scaffold_operations WHERE owner=? AND job=? ORDER BY created DESC,id DESC').bind(owner, job).all<any>(),
      DB.prepare('SELECT * FROM scaffold_attendance WHERE owner=? AND job=? ORDER BY entered DESC').bind(owner, job).all<any>(),
      DB.prepare('SELECT * FROM scaffold_email_reports WHERE owner=? AND job=? ORDER BY created DESC,id DESC').bind(owner, job).all<any>(),
      DB.prepare(`SELECT ${DOCKET_COLUMNS} FROM scaffold_dockets WHERE owner=? AND job=? ORDER BY created DESC`).bind(owner, job).all<Docket>(),
    ]);
    return json({ reports: reports.results, events: parseEvents(events.results), attendance: attendance.results.map(x => ({ ...x, data: JSON.parse(x.data) })), dockets: dockets.results });
  } catch (e) { return json({ error: e instanceof Error ? e.message : 'Unable to load records.' }, e instanceof AccessError ? e.status : 400); }
}

export async function POST(req: Request) {
  try {
    const { DB, job, jobInfo, owner, actor } = await context(req);
    const raw = await req.text();
    if (raw.length > 50000) throw Error('Update is too large.');
    const body = JSON.parse(raw);
    const id = crypto.randomUUID(), now = new Date().toISOString();

    const reportStatement = (action: string, data: any, attendance = false) => {
      const report = completionReport(action, data, jobInfo, actor, now, id);
      if (!report) return null;
      const sql = attendance
        ? 'INSERT INTO scaffold_email_reports (id,owner,job,event,category,recipient,subject,body,status,created) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM scaffold_attendance WHERE id=? AND owner=? AND job=?)'
        : 'INSERT INTO scaffold_email_reports (id,owner,job,event,category,recipient,subject,body,status,created) VALUES (?,?,?,?,?,?,?,?,?,?)';
      const args = [crypto.randomUUID(), owner, job, id, report.category, report.recipient, report.subject, report.body, 'Awaiting email connection', now];
      if (attendance) args.push(id, owner, job);
      return DB.prepare(sql).bind(...args);
    };
    const record = async (action: string, data: unknown) => {
      const event = DB.prepare('INSERT INTO scaffold_operations (id,owner,job,kind,data,actor,created) VALUES (?,?,?,?,?,?,?)').bind(id, owner, job, action, JSON.stringify(data), actor, now);
      const report = reportStatement(action, data);
      await DB.batch(report ? [event, report] : [event]);
    };
    const loadEvents = async () => parseEvents((await DB.prepare('SELECT * FROM scaffold_operations WHERE owner=? AND job=? ORDER BY created DESC,id DESC').bind(owner, job).all<any>()).results);
    const jobFile = async (docId: string, images = false) => !!await DB.prepare(`SELECT id FROM scaffold_documents WHERE id=? AND owner=? AND job=?${images ? " AND mime LIKE 'image/%'" : ''}`).bind(docId, owner, job).first();

    // Versioned records: each save must name the version it replaces so concurrent edits are refused.
    const versioned = async (kind: string, key: string, data: Record<string, unknown>) => {
      const previous = z.string().uuid().nullable().parse(body.previousRecord ?? null);
      const select = `SELECT id FROM scaffold_operations WHERE owner=? AND job=? AND kind=? AND json_extract(data,'$.${key}')=? ORDER BY created DESC,id DESC LIMIT 1`;
      const latest = await DB.prepare(select).bind(owner, job, kind, data[key]).first<{ id: string }>();
      if ((latest?.id ?? null) !== previous) throw Error('This record changed. Refresh before saving another version.');
      const saved = await DB.prepare(`INSERT INTO scaffold_operations (id,owner,job,kind,data,actor,created) SELECT ?,?,?,?,?,?,? WHERE COALESCE((${select}),'')=?`).bind(id, owner, job, kind, JSON.stringify(data), actor, now, owner, job, kind, data[key], previous || '').run();
      if (!saved.meta.changes) throw Error('This record changed. Refresh before saving another version.');
      return json({ id }, 201);
    };

    switch (body.action) {
      case 'variation': {
        const data = variationSchema.parse(body.data);
        if (data.emailEvidence && !await DB.prepare("SELECT id FROM scaffold_documents WHERE id=? AND owner=? AND job=? AND mime IN ('application/pdf','image/jpeg','image/png')").bind(data.emailEvidence, owner, job).first())
          throw Error('Upload the written agreement as a PDF or image saved against this job.');
        return versioned('variation', 'variationId', data);
      }
      case 'area': {
        const data = areaSchema.parse(body.data);
        if (!(await loadEvents()).some(e => e.kind === 'job-won') && data.released) throw Error('Record the accepted quote before releasing an area design.');
        return versioned('area', 'areaId', data);
      }
      case 'stock-case':
        return versioned('stock-case', 'caseId', stockCaseSchema.parse(body.data));
      case 'job-won': {
        const events = await loadEvents();
        if (events.some(e => e.kind === 'job-won')) throw Error('The accepted quote is already recorded for this job.');
        const docs = await DB.prepare('SELECT id,name,revision,kind FROM scaffold_documents WHERE owner=? AND job=? ORDER BY created DESC').bind(owner, job).all();
        await record('job-won', { ...wonSchema.parse(body.data), documents: docs.results });
        return json({ id }, 201);
      }
      case 'inspection': {
        const data = inspectionSchema.parse(body.data);
        const events = await loadEvents();
        const area = allAreas(events).find(a => a.data.areaId === data.areaId);
        if (!area || area.data.status !== 'Active' || area.id !== data.areaRecord) throw Error('Inspect the current revision of an active scaffold area. Refresh and retry.');
        if (data.result !== 'Not safe — do not use' && variationWorkHold(events)) throw Error('Written agreement and design clearance are required before releasing altered scaffold for use.');
        for (const photo of data.photos) if (!await jobFile(photo, true)) throw Error('Inspection photos must belong to this job.');
        await record('inspection', data);
        return json({ id }, 201);
      }
      case 'hire': {
        const data = hireSchema.parse(body.data);
        const events = await loadEvents();
        if (!currentAreas(events).some(a => a.data.areaId === data.areaId)) throw Error('Select an active scaffold area.');
        const dates = hireDates(events, data.areaId);
        if (data.event === 'Handed over') { const blocker = handoverBlocker(events, data.areaId); if (blocker) throw Error(blocker); }
        else {
          const start = dates['Handed over']?.date;
          if (!start) throw Error('Record the area handover before off-hire, dismantle or collection dates.');
          if (data.date < start) throw Error('This date is before the area handover date.');
        }
        await record('hire', data);
        return json({ id }, 201);
      }
      case 'progress': {
        const data = progressSchema.parse(body.data);
        const blocker = progressBlocker(data.stage, await loadEvents());
        if (blocker) throw Error(blocker);
        await record('progress', data);
        return json({ id }, 201);
      }
      case 'swms': {
        await record('swms', swmsSchema.parse(body.data));
        return json({ id }, 201);
      }
      case 'swms-ack': {
        const ack = z.object({ swms: z.string().min(1), worker: z.string().trim().min(1).max(150), company: z.string().trim().min(1).max(150), confirmed: z.literal(true) }).parse(body.data);
        const latest = await DB.prepare("SELECT id,data FROM scaffold_operations WHERE owner=? AND job=? AND kind='swms' ORDER BY created DESC,id DESC LIMIT 1").bind(owner, job).first<{ id: string; data: string }>();
        if (!latest || latest.id !== ack.swms || JSON.parse(latest.data).status !== 'Site review recorded') throw Error('Review and save the current SWMS before recording worker briefings.');
        await record('swms-ack', ack);
        return json({ id }, 201);
      }
      case 'signout': {
        const r = await DB.prepare('UPDATE scaffold_attendance SET exited=? WHERE id=? AND owner=? AND job=? AND exited IS NULL').bind(now, String(body.id), owner, job).run();
        if (!r.meta.changes) throw Error('This attendance record is already closed or unavailable.');
        return json({ id: body.id });
      }
      case 'signin': {
        const data = signInSchema.parse(body.data);
        const statement = DB.prepare('INSERT INTO scaffold_attendance (id,owner,job,worker,data,actor,entered) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM scaffold_attendance WHERE owner=? AND job=? AND lower(trim(worker))=lower(trim(?)) AND exited IS NULL)').bind(id, owner, job, data.worker, JSON.stringify(data), actor, now, owner, job, data.worker);
        const report = reportStatement('signin', data, true);
        const result = await DB.batch(report ? [statement, report] : [statement]);
        if (!result[0].meta.changes) throw Error('This worker is already signed in to this job.');
        return json({ id }, 201);
      }
      case 'closeout': {
        const data = closeoutSchema.parse(body.data);
        for (const photo of data.photos) if (!await jobFile(photo, true)) throw Error('Each photo must be saved against this job.');
        const events = await loadEvents();
        if (data.result === 'Approved') {
          const dockets = (await DB.prepare(`SELECT ${DOCKET_COLUMNS} FROM scaffold_dockets WHERE owner=? AND job=?`).bind(owner, job).all<Docket>()).results;
          const blockers = closeoutBlockers(events, dockets);
          if (blockers.length) throw Error('Close-out cannot be approved yet: ' + blockers.join(' '));
        }
        await record('closeout', { ...data, variations: variationSummary(events) });
        return json({ id }, 201);
      }
      default:
        throw Error('Unknown operation.');
    }
  } catch (e) {
    const message = e instanceof z.ZodError ? (e.issues.find(i => i.code === 'custom')?.message || 'Complete all required fields and acknowledgements.') : e instanceof Error ? e.message : 'Could not save. Your entries have been kept.';
    return json({ error: message }, e instanceof AccessError ? e.status : 400);
  }
}
