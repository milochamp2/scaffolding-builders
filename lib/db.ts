// Turso / libSQL connection with a small D1-style API (prepare → bind → first / all / run, and batch),
// so the existing SQLite queries run unchanged on any Node host.
import { createClient, type Client, type InStatement, type ResultSet } from '@libsql/client';

type Value = string | number | bigint | boolean | null | ArrayBuffer | Uint8Array;
export type RunResult = { meta: { changes: number } };

export class Statement {
  constructor(private db: Database, readonly sql: string, readonly args: Value[] = []) {}
  bind(...args: unknown[]) { return new Statement(this.db, this.sql, args.map(a => (a === undefined ? null : a) as Value)); }
  get statement(): InStatement { return { sql: this.sql, args: this.args }; }
  async first<T = Record<string, unknown>>(): Promise<T | null> { return (rows<T>(await this.db.client.execute(this.statement))[0] ?? null); }
  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> { return { results: rows<T>(await this.db.client.execute(this.statement)) }; }
  async run(): Promise<RunResult> { return meta(await this.db.client.execute(this.statement)); }
}

export class Database {
  constructor(readonly client: Client) {}
  prepare(sql: string) { return new Statement(this, sql); }
  // Runs every statement in one write transaction; any failure rolls the whole batch back (as D1 batch does).
  async batch(statements: Statement[]): Promise<RunResult[]> { return (await this.client.batch(statements.map(s => s.statement), 'write')).map(meta); }
}

const rows = <T>(r: ResultSet) => r.rows.map(row => Object.fromEntries(r.columns.map((c, i) => [c, normalise(row[i])]))) as T[];
const normalise = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v);
const meta = (r: ResultSet): RunResult => ({ meta: { changes: r.rowsAffected } });

let shared: Database | undefined;
export function getDB() {
  if (shared) return shared;
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error('Database is not configured. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.');
  shared = new Database(createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN }));
  return shared;
}
