import { env } from 'cloudflare:workers';
import { requireManager, businessOwner, AccessError } from '@/lib/team-server';
import { z } from 'zod';
import { rateSchema, listSchema, documentKinds } from '@/lib/components';
import { costingSchema, calculateCosting } from '@/lib/quoting';
import { hiredInLines, requestCsv, requestEmail, requestFilename, type HireRequest } from '@/lib/hire-request';
import { Buffer } from 'node:buffer';

export const dynamic = 'force-dynamic';
const bindings = () => env as unknown as { DB: D1Database; BUCKET: R2Bucket; OPENAI_API_KEY?: string };
class RequestError extends Error { constructor(message: string, public status = 400) { super(message); } }
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

async function context(req: Request, write = false) {
  const user = await requireManager();
  if (write) { const origin = req.headers.get('origin'); if (origin && origin !== new URL(req.url).origin) throw new RequestError('Request origin is not allowed.', 403); }
  const b = bindings();
  if (!b.DB || !b.BUCKET) throw new RequestError('Saved storage is not available yet. Please try again after deployment.', 503);
  return { ...b, owner: await businessOwner(user) };
}
function failure(e: unknown) {
  if (e instanceof RequestError || e instanceof AccessError) return json({ error: e.message }, e.status);
  if (e instanceof z.ZodError) return json({ error: e.issues.find(i => i.code === 'custom')?.message || 'Check required fields, valid dates and positive prices.' }, 400);
  console.error('Workspace operation failed', e instanceof Error ? e.name : 'unknown');
  return json({ error: 'The change could not be saved. Please retry; your existing records have not been removed.' }, 500);
}
async function ownedJob(db: D1Database, owner: string, id: string) {
  const job = await db.prepare('SELECT * FROM scaffold_jobs WHERE id=? AND owner=?').bind(id, owner).first<{ name: string; address: string; scope: string }>();
  if (!job) throw new RequestError('Job not found.', 404);
  return job;
}

export async function GET(req: Request) {
  try {
    const { DB, BUCKET, owner, OPENAI_API_KEY } = await context(req);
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
      const object = await BUCKET.get(doc.object_key);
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
    const { DB, BUCKET, owner } = await context(req, true);
    const id = crypto.randomUUID(), created = new Date().toISOString();
    if (req.headers.get('content-type')?.includes('multipart/form-data')) {
      const length = Number(req.headers.get('content-length') || 0);
      if (length > 26 * 1024 * 1024) throw new RequestError('Maximum file size is 25 MB.', 413);
      const form = await req.formData(), file = form.get('file'), job = String(form.get('job') || ''), kind = String(form.get('kind') || ''), revision = String(form.get('revision') || '').trim().slice(0, 100);
      if (!(file instanceof File) || !file.size || file.size > 25 * 1024 * 1024) throw new RequestError('Choose a file up to 25 MB.');
      if (![...documentKinds, 'Price list'].includes(kind)) throw new RequestError('Choose a document category.');
      if (kind !== 'Price list') await ownedJob(DB, owner, job); else if (job !== 'pricing') throw new RequestError('Invalid pricing folder.');
      const ext = file.name.split('.').pop()?.toLowerCase();
      const mime: Record<string, string> = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
      if (!ext || !mime[ext]) throw new RequestError('Use PDF, Excel (.xlsx), CSV, JPG or PNG.');
      const bytes = await file.arrayBuffer(), head = new Uint8Array(bytes.slice(0, 8));
      if ((ext === 'pdf' && String.fromCharCode(...head.slice(0, 5)) !== '%PDF-') || (ext === 'xlsx' && (head[0] !== 80 || head[1] !== 75)) || (ext === 'png' && head[0] !== 137) || (['jpg', 'jpeg'].includes(ext) && head[0] !== 255))
        throw new RequestError('The file contents do not match its extension.');
      const key = `documents/${owner}/${id}`;
      await BUCKET.put(key, bytes, { httpMetadata: { contentType: mime[ext] } });
      try {
        await DB.prepare('INSERT INTO scaffold_documents (id,owner,job,kind,name,revision,status,object_key,mime,size,created) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id, owner, job, kind, file.name.slice(0, 240), revision, 'Current', key, mime[ext], file.size, created).run();
      } catch (e) { await BUCKET.delete(key); throw e; }
      return json({ id }, 201);
    }
    const raw = await req.text();
    if (raw.length > 2_000_000) throw new RequestError('This update is too large.', 413);
    const body = JSON.parse(raw);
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
