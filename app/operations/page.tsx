import { isManagement } from '@/lib/team-policy';
import { redirect } from 'next/navigation';
import { requireUser } from '../auth';
import Operations from '../operations';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser('/operations');
  if (!isManagement(user.email)) redirect('/work');
  return <Operations name={user.displayName} />;
}
