import { isManagement } from '@/lib/team-policy';
import { redirect } from 'next/navigation';
import { requireUser } from './auth';
import Workspace from './workspace';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser('/');
  if (!isManagement(user.email)) redirect('/work');
  return <Workspace name={user.displayName} />;
}
