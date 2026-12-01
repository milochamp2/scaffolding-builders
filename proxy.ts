import { clerkMiddleware } from '@clerk/nextjs/server';

// Makes the Clerk session available to pages and API routes. Each page and route
// still checks access itself (see app/auth.ts and lib/team-server.ts).
export default clerkMiddleware();

export const config = {
  matcher: [
    '/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
