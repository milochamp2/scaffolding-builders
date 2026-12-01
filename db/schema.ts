import { sql } from 'drizzle-orm';
import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

// Every row is scoped to the business owner. JSON `data` columns hold validated records (see lib/).
export const jobs = sqliteTable('scaffold_jobs', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), name: text('name').notNull(), client: text('client').notNull(),
  address: text('address').notNull(), scope: text('scope').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_jobs_owner').on(t.owner, t.created)]);

export const documents = sqliteTable('scaffold_documents', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), kind: text('kind').notNull(),
  name: text('name').notNull(), revision: text('revision').notNull(), status: text('status').notNull(),
  objectKey: text('object_key').notNull(), mime: text('mime').notNull(), size: integer('size').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_documents_owner_job').on(t.owner, t.job)]);

// Immutable component-list versions (manual or AI draft).
export const lists = sqliteTable('scaffold_lists', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), status: text('status').notNull(),
  sources: text('sources').notNull(), data: text('data').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_lists_owner_job').on(t.owner, t.job)]);

export const rates = sqliteTable('scaffold_rates', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), data: text('data').notNull(), created: text('created').notNull(),
});

export const estimates = sqliteTable('scaffold_estimates', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), list: text('list').notNull(),
  data: text('data').notNull(), totals: text('totals').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_estimates_owner_created').on(t.owner, t.created)]);

export const requests = sqliteTable('scaffold_requests', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), list: text('list').notNull(),
  data: text('data').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_requests_owner_created').on(t.owner, t.created)]);

// Append-only job events: job-won, area, inspection, hire, progress, variation, stock-case, swms, swms-ack, closeout.
export const operations = sqliteTable('scaffold_operations', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), kind: text('kind').notNull(),
  data: text('data').notNull(), actor: text('actor').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_operations_owner_job').on(t.owner, t.job)]);

export const attendance = sqliteTable('scaffold_attendance', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), worker: text('worker').notNull(),
  data: text('data').notNull(), actor: text('actor').notNull(), entered: text('entered').notNull(), exited: text('exited'),
}, t => [index('idx_scaffold_attendance_owner_job').on(t.owner, t.job)]);

export const emailReports = sqliteTable('scaffold_email_reports', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), job: text('job').notNull(), event: text('event').notNull().unique(),
  category: text('category').notNull(), recipient: text('recipient').notNull(), subject: text('subject').notNull(),
  body: text('body').notNull(), status: text('status').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_email_reports_owner_job').on(t.owner, t.job)]);

export const teamSettings = sqliteTable('scaffold_team_settings', { id: text('id').primaryKey(), owner: text('owner').notNull() });

export const employees = sqliteTable('scaffold_employees', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), email: text('email').notNull(), name: text('name').notNull(),
  active: integer('active').notNull().default(1),
}, t => [uniqueIndex('idx_scaffold_employee_owner_email').on(t.owner, t.email)]);

export const workSegments = sqliteTable('scaffold_work_segments', {
  id: text('id').primaryKey(), shift: text('shift').notNull(), owner: text('owner').notNull(), worker: text('worker').notNull(),
  workerName: text('worker_name').notNull(), location: text('location').notNull(), job: text('job').notNull(), task: text('task').notNull(),
  notes: text('notes').notNull(), started: text('started').notNull(), ended: text('ended'), closedBy: text('closed_by'),
}, t => [
  uniqueIndex('idx_scaffold_work_one_active').on(t.owner, t.worker).where(sql`${t.ended} is null`),
  index('idx_scaffold_work_owner_started').on(t.owner, t.started),
  index('idx_scaffold_work_worker_started').on(t.owner, t.worker, t.started),
]);

// Dispatch / addition / transfer / return dockets recorded by yard and site staff.
export const dockets = sqliteTable('scaffold_dockets', {
  id: text('id').primaryKey(), owner: text('owner').notNull(), worker: text('worker').notNull(), workerName: text('worker_name').notNull(),
  job: text('job').notNull(), area: text('area').notNull(), docket: text('docket').notNull(), direction: text('direction').notNull(),
  code: text('code').notNull(), item: text('item').notNull(), stockOwner: text('stock_owner').notNull(),
  quantity: integer('quantity').notNull(), sound: integer('sound').notNull(), quarantine: integer('quarantine').notNull(),
  receivedBy: text('received_by').notNull(), notes: text('notes').notNull(), created: text('created').notNull(),
}, t => [index('idx_scaffold_dockets_owner_job').on(t.owner, t.job), index('idx_scaffold_dockets_owner_created').on(t.owner, t.created)]);
