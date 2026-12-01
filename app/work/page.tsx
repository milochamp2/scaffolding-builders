import { requireChatGPTUser } from '../chatgpt-auth';
import Work from './work';

export const dynamic = 'force-dynamic';
export default async function Page() {
  await requireChatGPTUser('/work');
  return <Work />;
}
