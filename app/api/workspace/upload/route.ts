import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { z } from 'zod';
import { requireManager, businessOwner, AccessError } from '@/lib/team-server';
import { documentKinds } from '@/lib/components';
import { getDB } from '@/lib/db';
import { MAX_UPLOAD_BYTES, uploadPath, uploadTypes, storageReady } from '@/lib/storage';

export const dynamic = 'force-dynamic';

// Issues a short-lived token so the browser can upload one document directly to private Blob storage.
export async function POST(req: Request) {
  try {
    if (!storageReady()) return Response.json({ error: 'File storage is not configured. Set BLOB_READ_WRITE_TOKEN.' }, { status: 503 });
    const body = await req.json() as HandleUploadBody;
    if (body.type !== 'blob.generate-client-token') return Response.json({ error: 'Unsupported upload event.' }, { status: 400 });
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin) throw new AccessError('Request origin is not allowed.');
    const user = await requireManager();
    const owner = await businessOwner(user);
    const result = await handleUpload({
      request: req, body,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const match = uploadPath.exec(pathname);
        if (!match) throw new AccessError('Use PDF, Excel (.xlsx), CSV, JPG or PNG.', 400);
        const { job, kind } = z.object({ job: z.string().min(1).max(100), kind: z.string() }).parse(JSON.parse(clientPayload || '{}'));
        if (![...documentKinds, 'Price list'].includes(kind as never)) throw new AccessError('Choose a document category.', 400);
        if (kind === 'Price list') { if (job !== 'pricing') throw new AccessError('Invalid pricing folder.', 400); }
        else if (!await getDB().prepare('SELECT id FROM scaffold_jobs WHERE id=? AND owner=?').bind(job, owner).first()) throw new AccessError('Job not found.', 404);
        return { allowedContentTypes: [uploadTypes[match[1]]], maximumSizeInBytes: MAX_UPLOAD_BYTES, addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 10 * 60 * 1000 };
      },
    });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const status = e instanceof AccessError ? e.status : 400;
    return Response.json({ error: e instanceof AccessError ? e.message : e instanceof z.ZodError ? 'Choose a job and document category.' : 'Upload could not start. Please retry.' }, { status });
  }
}
