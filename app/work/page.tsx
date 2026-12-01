import { requireUser } from '../auth';
import Work from './work';

export const dynamic = 'force-dynamic';
export default async function Page() {
  await requireUser('/work');
  return <Work />;
}
