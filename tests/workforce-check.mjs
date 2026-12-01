import assert from 'node:assert/strict';
import { load } from './load.mjs';

const policy = load('lib/team-policy.ts');
assert(policy.isManagement('Owner@example.com'));
assert(!policy.isManagement('employee@example.com'));
const sample = (task, started, ended) => ({ task, started, ended });
assert.equal(policy.hoursFor([sample('Erection', '2026-09-24T00:00:00Z', '2026-09-24T02:00:00Z'), sample('Break', '2026-09-24T02:00:00Z', '2026-09-24T02:30:00Z')]), 2);

let user = { userId: 'employee-1', email: 'employee@example.com', displayName: 'Test' };
const mocks = { 'cloudflare:workers': { env: {} }, '@/app/chatgpt-auth': { getChatGPTUser: async () => user } };
const guards = load('lib/team-server.ts', mocks);
for (const path of ['app/api/workspace/route.ts', 'app/api/operations/route.ts', 'app/api/extract/route.ts']) {
  const route = load(path, { ...mocks, '@/lib/team-server': guards });
  for (const method of ['GET', 'POST']) if (route[method]) {
    const response = await route[method](new Request('https://app.example/api?job=x', { method }));
    assert.equal(response.status, 403, path + ' ' + method + ' denies employee');
  }
}
user = null;
await assert.rejects(guards.requireManager(), e => e.status === 401);
console.log('PASS: employee denied on every management API, anonymous denied, exact manager allowlist, breaks excluded.');
