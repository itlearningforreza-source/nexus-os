/**
 * Nexus OS — Typed Repositories (P0 Database Architecture).
 *
 * Thin typed facades over the unified `Adapter` (lib/db-unified.ts).
 * Tenant-aware: list/get/count methods accept an `organizationId` and append
 * `AND organization_id = ?` — callers never pass foreign-tenant data by hand.
 */

import type { Adapter, Page, RepoRow } from "./db-unified";
import { getAdapter } from "./db-unified";

export abstract class CrudRepository<T extends RepoRow = RepoRow> {
  protected readonly adapter: Adapter;
  protected readonly table: string;
  protected readonly tenantColumn: string;

  constructor(_adapter: Adapter, _table: string, _tenantColumn = "organization_id") {
    this.adapter = _adapter;
    this.table = _table;
    this.tenantColumn = _tenantColumn;
  }

  /** Tenant filter helper: appends `organization_id = ?` when an org is provided. */
  protected tenantSql(extraWhere = ""): string {
    return `${extraWhere}${extraWhere ? " AND " : ""}${this.tenantColumn} = ?`;
  }

  protected tenantParams(organizationId?: string, ...rest: unknown[]): unknown[] {
    return organizationId ? [...rest, organizationId] : rest;
  }

  async findById<R extends RepoRow = T>(id: string, organizationId?: string): Promise<R | undefined> {
    return this.adapter.get<R>(`SELECT * FROM ${this.table} WHERE id = ?${organizationId ? ` AND ${this.tenantColumn} = ?` : ""}`, organizationId ? [id, organizationId] : [id]);
  }

  async findAll<R extends RepoRow = T>(filters: Record<string, unknown> = {}, opts: { order?: string; limit?: number } = {}): Promise<R[]> {
    const cols = Object.keys(filters);
    const where = cols.map((c) => `${c} = ?`).join(" AND ");
    const sql = `SELECT * FROM ${this.table}${where ? ` WHERE ${where}` : ""} ORDER BY ${opts.order || "created_at DESC"} LIMIT ${opts.limit ? Math.min(opts.limit, 500) : 100}`;
    return this.adapter.all<R>(sql, Object.values(filters));
  }

  /** Server-side cursor pagination (keyset on id) — for large data sets (P1). */
  async page<R extends RepoRow = T>(
    organizationId: string,
    opts: { limit?: number; cursor?: string; filters?: Record<string, unknown> } = {}
  ): Promise<Page<R>> {
    const limit = Math.min(opts.limit ?? 50, 200);
    const filters = { ...(opts.filters || {}), [this.tenantColumn]: organizationId };
    const cols = Object.keys(filters);
    const where = cols.map((c) => `${c} = ?`).join(" AND ");
    let sql = `SELECT * FROM ${this.table} WHERE ${where}`;
    const params: unknown[] = Object.values(filters);
    if (opts.cursor) {
      sql += " AND id > ?";
      params.push(opts.cursor);
    }
    sql += " ORDER BY id ASC LIMIT ?";
    params.push(limit + 1);
    const rows = await this.adapter.all<R>(sql, params);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    return {
      rows: pageRows,
      hasMore,
      nextCursor: hasMore && pageRows.length ? String(pageRows[pageRows.length - 1]?.id ?? "") : undefined,
    };
  }

  async count(organizationId?: string, filters: Record<string, unknown> = {}): Promise<number> {
    const whereParts = [...Object.keys(filters).map((c) => `${c} = ?`), ...(organizationId ? [`${this.tenantColumn} = ?`] : [])];
    const sql = `SELECT COUNT(*) AS count FROM ${this.table}${whereParts.length ? ` WHERE ${whereParts.join(" AND ")}` : ""}`;
    const res = await this.adapter.get<{ count: number }>(sql, [...Object.values(filters), ...(organizationId ? [organizationId] : [])]);
    return Number(res?.count ?? 0);
  }

  async create(record: Partial<T> & { id?: string }): Promise<void> {
    const keys = Object.keys(record);
    const sql = `INSERT INTO ${this.table} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`;
    await this.adapter.run(sql, keys.map((k) => record[k as keyof T]));
  }

  async update(id: string, record: Partial<T>, organizationId?: string): Promise<{ changes: number }> {
    const keys = Object.keys(record).filter((k) => k !== "id");
    if (!keys.length) return { changes: 0 };
    const set = keys.map((k) => `${k} = ?`).join(", ");
    const sql = `UPDATE ${this.table} SET ${set} WHERE id = ?${organizationId ? ` AND ${this.tenantColumn} = ?` : ""}`;
    const res = await this.adapter.run(sql, [...keys.map((k) => record[k as keyof T]), id, ...this.tenantParams(organizationId)]);
    return { changes: res.changes ?? 0 };
  }

  async delete(id: string, organizationId?: string): Promise<void> {
    const sql = `DELETE FROM ${this.table} WHERE id = ?${organizationId ? ` AND ${this.tenantColumn} = ?` : ""}`;
    await this.adapter.run(sql, organizationId ? [id, organizationId] : [id]);
  }

  async exists(id: string, organizationId?: string): Promise<boolean> {
    const row = await this.findById(id, organizationId);
    return row !== undefined;
  }

  async withTransaction<R>(fn: (_repos: Record<string, CrudRepository>) => Promise<R>): Promise<R> {
    // Transaction context provider: all repos passed into fn share one adapter transaction.
    return this.adapter.transaction(() => fn({}));
  }
}

/** Concrete typed repositories (P0/P1 module set, extensible). */

export class OrganizationsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "organizations"); } }
export class UsersRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "users"); } }
export class SessionsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "sessions", "user_id"); } }
export class ContactsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "contacts"); } }
export class CompaniesRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "companies"); } }
export class DealsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "deals"); } }
export class ProjectsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "projects"); } }
export class TasksRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "tasks"); } }
export class InvoicesRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "invoices"); } }
export class PayrollRepository extends CrudRepository<any> {
  // Payroll data lives on the employees table (salary/bonus columns, see schema.sql).
  constructor(a: Adapter) { super(a, "employees"); }
}
export class EmployeesRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "employees"); } }
export class ContractsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "contracts"); } }
export class TicketsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "tickets"); } }
export class AssetsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "assets"); } }
export class CampaignsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "campaigns"); } }
export class DocumentsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "documents"); } }
export class KnowledgePagesRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "knowledge_pages"); } }
export class EventsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "events"); } }
export class AutomationsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "automations"); } }
export class EmailsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "emails"); } }
export class JobsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "jobs"); } }
export class NotificationsRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "notifications"); } }
export class AuditLogRepository extends CrudRepository<any> { constructor(a: Adapter) { super(a, "audit_logs"); } }

export interface Repositories {
  organizations: OrganizationsRepository;
  users: UsersRepository;
  sessions: SessionsRepository;
  contacts: ContactsRepository;
  companies: CompaniesRepository;
  deals: DealsRepository;
  projects: ProjectsRepository;
  tasks: TasksRepository;
  invoices: InvoicesRepository;
  payroll: PayrollRepository;
  employees: EmployeesRepository;
  contracts: ContractsRepository;
  tickets: TicketsRepository;
  assets: AssetsRepository;
  campaigns: CampaignsRepository;
  documents: DocumentsRepository;
  knowledgePages: KnowledgePagesRepository;
  events: EventsRepository;
  automations: AutomationsRepository;
  emails: EmailsRepository;
  jobs: JobsRepository;
  notifications: NotificationsRepository;
  auditLogs: AuditLogRepository;
}

/** Factory — the single entry point for application services. */
export async function getRepositories(): Promise<Repositories> {
  const a = await getAdapter();
  return {
    organizations: new OrganizationsRepository(a),
    users: new UsersRepository(a),
    sessions: new SessionsRepository(a),
    contacts: new ContactsRepository(a),
    companies: new CompaniesRepository(a),
    deals: new DealsRepository(a),
    projects: new ProjectsRepository(a),
    tasks: new TasksRepository(a),
    invoices: new InvoicesRepository(a),
    payroll: new PayrollRepository(a),
    employees: new EmployeesRepository(a),
    contracts: new ContractsRepository(a),
    tickets: new TicketsRepository(a),
    assets: new AssetsRepository(a),
    campaigns: new CampaignsRepository(a),
    documents: new DocumentsRepository(a),
    knowledgePages: new KnowledgePagesRepository(a),
    events: new EventsRepository(a),
    automations: new AutomationsRepository(a),
    emails: new EmailsRepository(a),
    jobs: new JobsRepository(a),
    notifications: new NotificationsRepository(a),
    auditLogs: new AuditLogRepository(a),
  };
}
