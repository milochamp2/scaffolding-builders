import { requireManager, businessOwner, AccessError } from '@/lib/team-server';
import { z } from 'zod';
import { rateSchema, listSchema, documentKinds } from '@/lib/components';
import { costingSchema, calculateCosting } from '@/lib/quoting';
import { hiredInLines, requestCsv, requestEmail, requestFilename, type HireRequest } from '@/lib/hire-request';
import { getDB, type Database } from '@/lib/db';
import { getObject, objectInfo, objectHead, deleteObject, storageReady, uploadPath, uploadTypes, MAX_UPLOAD_BYTES } from '@/lib/storage';
import { Buffer } from 'node:buffer';

export const dynamic = 'force-dynamic';
class RequestError extends Error { constructor(message: string, public status = 400) { super(message); } }
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

async function context(req: Request, write = false) {
  const user = await requireManager();
  if (write) { const origin = req.headers.get('origin'); if (origin && origin !== new URL(req.url).origin) throw new RequestError('Request origin is not allowed.', 403); }
  if (!process.env.TURSO_DATABASE_URL || !storageReady()) throw new RequestError('Saved storage is not available yet. Set the database and Blob storage environment variables, then redeploy.', 503);
  return { DB: getDB(), OPENAI_API_KEY: process.env.OPENAI_API_KEY, owner: await businessOwner(user) };
}
function failure(e: unknown) {
  if (e instanceof RequestError || e instanceof AccessError) return json({ error: e.message }, e.status);
  if (e instanceof z.ZodError) return json({ error: e.issues.find(i => i.code === 'custom')?.message || 'Check required fields, valid dates and positive prices.' }, 400);
  console.error('Workspace operation failed', e instanceof Error ? e.name : 'unknown');
  return json({ error: 'The change could not be saved. Please retry; your existing records have not been removed.' }, 500);
}
async function ownedJob(db: Database, owner: string, id: string) {
  const job = await db.prepare('SELECT * FROM scaffold_jobs WHERE id=? AND owner=?').bind(id, owner).first<{ name: string; address: string; scope: string }>();
  if (!job) throw new RequestError('Job not found.', 404);
  return job;
}

export async function GET(req: Request) {
  try {
    const { DB, owner, OPENAI_API_KEY } = await context(req);
    const params = new URL(req.url).searchParams;
    const requestId = params.get('request'), file = params.get('file');
    if (requestId) {
      const record = await DB.prepare('SELECT data FROM scaffold_requests WHERE id=? AND owner=?').bind(requestId, owner).first<{ data: string }>();
      if (!record) throw new RequestError('Hire-in request not found.', 404);
      const saved = JSON.parse(record.data) as HireRequest;
      const format = params.get('format') === 'eml' ? 'eml' : 'csv';
      const filename = requestFilename(saved), csv = requestCsv(saved);
      let content = csv;
      if (format === 'eml') {
        const email = requestEmail(saved), boundary = 'scaffold_' + crypto.randomUUID().replaceAll('-', '');
        const base64 = (s: string) => Buffer.from(s, 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
        const subjectChunks = Array.from(email.subject).reduce<string[]>((parts, char) => { if (!parts.length || Buffer.byteLength(parts[parts.length - 1] + char) > 39) parts.push(char); else parts[parts.length - 1] += char; return parts; }, []);
        content = [`To: ${email.to}`, `Subject: ${subjectChunks.map(s => '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=').join('\r\n ')}`, 'X-Unsent: 1', 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', base64(email.body), `--${boundary}`, 'Content-Type: text/csv; charset=UTF-8', `Content-Disposition: attachment; filename="${filename}.csv"`, 'Content-Transfer-Encoding: base64', '', base64(csv), `--${boundary}--`, ''].join('\r\n');
      }
      return new Response(content, { headers: { 'Content-Type': format === 'eml' ? 'message/rfc822' : 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}.${format}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (file) {
      const doc = await DB.prepare('SELECT * FROM scaffold_documents WHERE id=? AND owner=?').bind(file, owner).first<any>();
      if (!doc) throw new RequestError('File not found.', 404);
      const object = await getObject(doc.object_key);
      if (!object) throw new RequestError('Original file unavailable.', 404);
      return new Response(object.body, { headers: { 'Content-Type': doc.mime, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(doc.name)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    const [jobs, docs, lists, rates, estimates, requests] = await Promise.all([
      DB.prepare('SELECT * FROM scaffold_jobs WHERE owner=? ORDER BY created DESC').bind(owner).all(),
      DB.prepare('SELECT id,job,kind,name,revision,status,mime,size,created FROM scaffold_documents WHERE owner=? ORDER BY created DESC').bind(owner).all(),
      DB.prepare('SELECT * FROM scaffold_lists WHERE owner=? ORDER BY created DESC').bind(owner).all<any>(),
      DB.prepare('SELECT * FROM scaffold_rates WHERE owner=? ORDER BY created DESC').bind(owner).all<any>(),
      DB.prepare('SELECT * FROM scaffold_estimates WHERE owner=? ORDER BY created DESC').bind(owner).all<any>(),
      DB.prepare('SELECT * FROM scaffold_requests WHERE owner=? ORDER BY created DESC').bind(owner).all<any>(),
    ]);
    return json({
      jobs: jobs.results, documents: docs.results,
      lists: lists.results.map(r => ({ ...r, data: JSON.parse(r.data), sources: JSON.parse(r.sources) })),
      rates: rates.results.map(r => ({ ...JSON.parse(r.data), id: r.id })),
      estimates: estimates.results.map(r => ({ ...r, data: JSON.parse(r.data), totals: JSON.parse(r.totals) })),
      requests: requests.results.map(r => ({ ...r, data: JSON.parse(r.data) })),
      aiConnected: !!OPENAI_API_KEY,
    });
  } catch (e) { return failure(e); }
}

export async function POST(req: Request) {
  try {
    const { DB, owner } = await context(req, true);
    const id = crypto.randomUUID(), created = new Date().toISOString();
    const raw = await req.text();
    if (raw.length > 2_000_000) throw new RequestError('This update is too large.', 413);
    const body = JSON.parse(raw);
    if (body.action === 'document') {
      // The browser has already uploaded the file to Blob storage (see ./upload); verify it and record it.
      const d = z.object({ pathname: z.string(), name: z.string().trim().min(1), job: z.string().min(1), kind: z.string(), revision: z.string().default('') }).parse(body);
      const match = uploadPath.exec(d.pathname);
      if (!match) throw new RequestError('Use PDF, Excel (.xlsx), CSV, JPG or PNG.');
      if (![...documentKinds, 'Price list'].includes(d.kind as never)) throw new RequestError('Choose a document category.');
      if (d.kind !== 'Price list') await ownedJob(DB, owner, d.job); else if (d.job !== 'pricing') throw new RequestError('Invalid pricing folder.');
      if (await DB.prepare('SELECT id FROM scaffold_documents WHERE object_key=?').bind(d.pathname).first()) throw new RequestError('This file is already saved.', 409);
      const ext = match[1], info = await objectInfo(d.pathname);
      if (!info) throw new RequestError('The upload did not finish. Please retry.');
      const head = await objectHead(d.pathname) ?? new Uint8Array();
      if (!info.size || info.size > MAX_UPLOAD_BYTES || (ext === 'pdf' && String.fromCharCode(...head.slice(0, 5)) !== '%PDF-') || (ext === 'xlsx' && (head[0] !== 80 || head[1] !== 75)) || (ext === 'png' && head[0] !== 137) || (['jpg', 'jpeg'].includes(ext) && head[0] !== 255)) {
        await deleteObject(d.pathname);
        throw new RequestError('The file contents do not match its extension.');
      }
      try {
        await DB.prepare('INSERT INTO scaffold_documents (id,owner,job,kind,name,revision,status,object_key,mime,size,created) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id, owner, d.job, d.kind, d.name.slice(0, 240), d.revision.trim().slice(0, 100), 'Current', d.pathname, uploadTypes[ext], info.size, created).run();
      } catch (e) { await deleteObject(d.pathname); throw e; }
      return json({ id }, 201);
    }
    if (body.action === 'job') {
      const data = z.object({ name: z.string().trim().min(1).max(200), client: z.string().trim().max(300), address: z.string().trim().max(500), scope: z.string().max(5000) }).parse(body);
      await DB.prepare('INSERT INTO scaffold_jobs (id,owner,name,client,address,scope,created) VALUES (?,?,?,?,?,?,?)').bind(id, owner, data.name, data.client, data.address, data.scope, created).run();
      return json({ id }, 201);
    }
    if (body.action === 'revision') {
      const status = z.enum(['Current', 'Superseded']).parse(body.status);
      const result = await DB.prepare('UPDATE scaffold_documents SET status=? WHERE id=? AND owner=?').bind(status, String(body.id), owner).run();
      if (!result.meta.changes) throw new RequestError('Document not found.', 404);
      return json({ ok: true });
    }
    if (body.action === 'rate') {
      const rate = rateSchema.parse(body.data);
      await DB.prepare('INSERT INTO scaffold_rates (id,owner,data,created) VALUES (?,?,?,?)').bind(id, owner, JSON.stringify(rate), created).run();
      return json({ id }, 201);
    }
    if (body.action === 'list') {
      const jobId = z.string().min(1).parse(body.job);
      const job = await ownedJob(DB, owner, jobId);
      const data = listSchema.parse(body.data);
      const sources = [...new Set(z.array(z.string()).max(200).parse(body.sources || []))];
      const documents = [];
      for (const source of sources) {
        const d = await DB.prepare('SELECT name,revision,status FROM scaffold_documents WHERE id=? AND owner=? AND job=?').bind(source, owner, jobId).first();
        if (!d) throw new RequestError('A source document is not part of this job.');
        documents.push(d);
      }
      const statements = [DB.prepare('INSERT INTO scaffold_lists (id,owner,job,status,sources,data,created) VALUES (?,?,?,?,?,?,?)').bind(id, owner, jobId, 'Draft — review required', JSON.stringify(sources), JSON.stringify(data), created)];
      if (hiredInLines(data).length) statements.push(DB.prepare('INSERT INTO scaffold_requests (id,owner,job,list,data,created) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(), owner, jobId, id, JSON.stringify({ job: { name: job.name, address: job.address, scope: job.scope }, list: data, documents, created }), created));
      await DB.batch(statements);
      return json({ id }, 201);
    }
    if (body.action === 'estimate') {
      const jobId = z.string().min(1).parse(body.job), listId = z.string().min(1).parse(body.list);
      await ownedJob(DB, owner, jobId);
      const list = await DB.prepare('SELECT data FROM scaffold_lists WHERE id=? AND owner=? AND job=?').bind(listId, owner, jobId).first<{ data: string }>();
      if (!list) throw new RequestError('Save a component list before saving the quote.');
      const data = costingSchema.parse(body.data);
      if ((data.otherCosts ?? 0) > 0 && !data.otherNotes) throw new RequestError('Describe what the other costs cover.');
      const totals = calculateCosting(data, listSchema.parse(JSON.parse(list.data)));
      await DB.prepare('INSERT INTO scaffold_estimates (id,owner,job,list,data,totals,created) VALUES (?,?,?,?,?,?,?)').bind(id, owner, jobId, listId, JSON.stringify(data), JSON.stringify(totals), created).run();
      return json({ id }, 201);
    }
    throw new RequestError('Unknown action.');
  } catch (e) { return failure(e); }
}
