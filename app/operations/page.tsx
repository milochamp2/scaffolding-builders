import { isManagement } from '@/lib/team-policy';
import { redirect } from 'next/navigation';
import { requireChatGPTUser } from '../chatgpt-auth';
import Operations from '../operations';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireChatGPTUser('/operations');
  if (!isManagement(user.email)) redirect('/work');
  return <Operations name={user.displayName} />;
}
