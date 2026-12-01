import { env } from 'cloudflare:workers';
import { getChatGPTUser, type ChatGPTUser } from '@/app/chatgpt-auth';
import { isManagement, isOwner } from './team-policy';

export class AccessError extends Error { constructor(message: string, public status = 403) { super(message); } }
export const teamDB = () => (env as unknown as { DB: D1Database }).DB;

export async function requireManager() {
  const user = await getChatGPTUser();
  if (!user) throw new AccessError('Please sign in.', 401);
  if (!isManagement(user.email)) throw new AccessError('Management access required.');
  return user;
}

export async function businessOwner(user: ChatGPTUser) {
  const DB = teamDB();
  if (isOwner(user.email)) await DB.prepare('INSERT OR IGNORE INTO scaffold_team_settings (id,owner) VALUES (?,?)').bind('business', user.userId).run();
  const row = await DB.prepare('SELECT owner FROM scaffold_team_settings WHERE id=?').bind('business').first<{ owner: string }>();
  if (!row) throw new AccessError('The business owner must open the app once to initialise the shared workspace.', 503);
  return row.owner;
}

export async function workforceAccess() {
  const user = await getChatGPTUser();
  if (!user) throw new AccessError('Please sign in.', 401);
  const owner = await businessOwner(user);
  const manager = isManagement(user.email);
  if (!manager) {
    const staff = await teamDB().prepare('SELECT email FROM scaffold_employees WHERE owner=? AND email=? AND active=1').bind(owner, user.email.toLowerCase()).first();
    if (!staff) throw new AccessError('Employee access has not been enabled. Contact your manager.');
  }
  return { user, owner, manager };
}
