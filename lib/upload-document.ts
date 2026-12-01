'use client';
// Uploads a job document straight from the browser to private Blob storage (bypassing the
// 4.5 MB serverless request limit), then registers it with the workspace API.
import { upload } from '@vercel/blob/client';

export async function uploadDocument(form: FormData): Promise<{ id: string }> {
  const file = form.get('file'), job = String(form.get('job') || ''), kind = String(form.get('kind') || ''), revision = String(form.get('revision') || '');
  if (!(file instanceof File) || !file.size) throw new Error('Choose a file up to 25 MB.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Maximum file size is 25 MB.');
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const blob = await upload(`documents/${crypto.randomUUID()}.${ext}`, file, {
    access: 'private', handleUploadUrl: '/api/workspace/upload', clientPayload: JSON.stringify({ job, kind }),
  }).catch((e: unknown) => { throw new Error(e instanceof Error && e.message ? e.message.replace(/^Vercel Blob: /, '') : 'Upload failed.'); });
  const response = await fetch('/api/workspace', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'document', pathname: blob.pathname, name: file.name, job, kind, revision }),
  });
  const result = await response.json() as { id: string; error?: string };
  if (!response.ok) throw new Error(result.error || 'Upload failed.');
  return result;
}
