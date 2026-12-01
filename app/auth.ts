import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';

export type AppUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

// The signed-in Clerk user, or null. Only a verified primary email is trusted for access checks.
export async function getUser(): Promise<AppUser | null> {
  const user = await currentUser();
  const primary = user?.primaryEmailAddress;
  if (!user || !primary || primary.verification?.status !== 'verified') return null;
  const email = primary.emailAddress.toLowerCase();
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || null;
  return { userId: user.id, displayName: fullName ?? email, email, fullName };
}

export async function requireUser(returnTo: string): Promise<AppUser> {
  const user = await getUser();
  if (user) return user;
  redirect(`/sign-in?redirect_url=${encodeURIComponent(returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/')}`);
}
