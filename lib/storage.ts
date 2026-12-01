// Private document storage on Vercel Blob. Files are uploaded straight from the browser
// (see app/api/workspace/upload/route.ts) and only ever served back through authenticated API routes.
import { get, head, del, BlobNotFoundError } from '@vercel/blob';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const uploadTypes: Record<string, string> = {
  pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};
// Upload paths are chosen by the browser but must match this shape: documents/<uuid>.<ext>
export const uploadPath = /^documents\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|xlsx|csv|jpg|jpeg|png)$/;

export const storageReady = () => !!process.env.BLOB_READ_WRITE_TOKEN;

export async function getObject(key: string) {
  const r = await get(key, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return { body: r.stream, arrayBuffer: () => new Response(r.stream).arrayBuffer() };
}

export async function objectInfo(key: string) {
  try { return await head(key); } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
}

// First bytes of a stored object, used to check the contents match the extension.
export async function objectHead(key: string, n = 8) {
  const r = await get(key, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  const reader = r.stream.getReader(), out = new Uint8Array(n);
  let filled = 0;
  while (filled < n) { const { value, done } = await reader.read(); if (done) break; const take = value.subarray(0, n - filled); out.set(take, filled); filled += take.length; }
  await reader.cancel().catch(() => {});
  return out.subarray(0, filled);
}

export const deleteObject = (key: string) => del(key);
