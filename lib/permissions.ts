export type AppRole = "owner" | "admin" | "manager" | "member" | "viewer";

export function hasPermission(role: string | null | undefined, permission: string): boolean {
  if (!role || !permission) return false;
  if (role === "owner" || role === "admin") return true;

  const [module, , action] = permission.split(".");
  if (!module || !action) return false;

  if (role === "viewer") return action === "read";

  if (role === "member") {
    if (action === "delete" || action === "approve") return false;
    if (module === "finance" || module === "hr") return action === "read";
    return action === "read" || action === "create" || action === "update";
  }

  if (role === "manager") {
    if (permission === "hr.payroll.approve") return false;
    return true;
  }

  return false;
}

export function permissionFor(resource: string, action: "read" | "create" | "update" | "delete" | "approve" | "export"): string {
  return `${resource}.${action}`;
}

export const TABLE_RESOURCES: Record<string, string> = {
  companies: "crm.company",
  contacts: "crm.contact",
  deals: "crm.deal",
  projects: "projects.project",
  tasks: "projects.task",
  employees: "hr.employee",
  invoices: "finance.invoice",
  contracts: "legal.contract",
  tickets: "support.ticket",
  assets: "it.asset",
  campaigns: "marketing.campaign",
  documents: "documents.document",
  knowledge_pages: "knowledge.page",
  events: "calendar.event",
  automations: "automation.rule",
};

export const CRITICAL_PERMISSIONS = [
  "crm.contact.read",
  "crm.contact.create",
  "crm.contact.update",
  "crm.contact.delete",
  "finance.invoice.read",
  "finance.invoice.create",
  "finance.invoice.update",
  "finance.invoice.approve",
  "hr.employee.read",
  "hr.payroll.approve",
] as const;

export function roleMatrix(): Record<string, string[]> {
  const roles = ["owner", "admin", "manager", "member", "viewer"];
  const matrix: Record<string, string[]> = {};
  for (const role of roles) {
    matrix[role] = CRITICAL_PERMISSIONS.filter((permission) => hasPermission(role, permission));
  }
  return matrix;
}
