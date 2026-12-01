import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';

const required = ['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY', 'TURSO_DATABASE_URL', 'TURSO_AUTH_TOKEN', 'BLOB_READ_WRITE_TOKEN'];

// Makes the Clerk session available to pages and API routes. Each page and route
// still checks access itself (see app/auth.ts and lib/team-server.ts).
const clerk = clerkMiddleware();

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  // Without these the app cannot run; say which are missing instead of a bare 500.
  const missing = required.filter(name => !process.env[name]);
  if (missing.length) return new NextResponse(`This site is not configured yet.\n\nMissing environment variables:\n${missing.map(m => '  - ' + m).join('\n')}\n\nAdd them in Vercel → Project → Settings → Environment Variables (Production), then redeploy.\n`, { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  return clerk(req, event);
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
