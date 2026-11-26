/**
 * Nexus OS — Centralized Authorization Service (P3/P4).
 *
 * Single place for authorization decisions, server-side enforced:
 *   - Granular permission matrix (lib/permissions.ts hasPermission)
 *   - Organization membership + tenant-scoped data access (row-level)
 *   - Department scoping
 *   - Resource ownership
 *   - Approval permissions
 *   - Administrator privileges (ADMIN_ROLES + role owner/admin)
 *
 * Every sensitive API must call checkAccess/requireAccess before reading or
 * writing data. Frontend visibility is never trusted.
 */

import { hasPermission, permissionFor, TABLE_RESOURCES, CRITICAL_PERMISSIONS, AppRole } from "./permissions";

export type AuthzAction = "read" | "create" | "update" | "delete" | "approve" | "export";

export interface AccessUser {
  id?: string;
  organization_id?: string;
  role?: string | null;
  department?: string | null;
  [key: string]: unknown;
}

export interface RowLike {
  organization_id?: string | null;
  owner_id?: string | null;
  department?: string | null;
  [key: string]: unknown;
}

export interface AccessResult {
  ok: boolean;
  status?: number;
  error?: string;
  /** The permission string that caused the denial (when applicable). */
  permission?: string;
}

const ALLOWED: AccessResult = { ok: true };
const DENIED = (permission: string): AccessResult => ({ ok: false, status: 403, error: "Forbidden", permission });
const NOT_FOUND: AccessResult = { ok: false, status: 404, error: "Not found" };

/**
 * Core check: does this role hold the granular permission?
 * Owner/admin roles hold all permissions by convention.
 */
export function checkAccess(user: AccessUser | null | undefined, resource: string, action: AuthzAction): AccessResult {
  const permission = permissionFor(resource, action);
  return hasPermission(user?.role as AppRole | null | undefined, permission) ? ALLOWED : DENIED(permission);
}

export function canAccess(user: AccessUser | null | undefined, resource: string, action: AuthzAction): boolean {
  return checkAccess(user, resource, action).ok;
}

/**
 * Row-level authorization: tenant check first (foreign tenant = indistinguishable
 * from missing), then granular permission, then ownership, then department scope.
 * The result is normalized to 404 for foreign/missing rows so callers can leak
 * nothing across tenants.
 */
export function checkRowAccess(
  user: AccessUser | null | undefined,
  row: RowLike | undefined,
  action: AuthzAction,
  opts: { resource?: string; ownerIdColumn?: string; departmentColumn?: string } = {}
): AccessResult {
  const resource = opts.resource || resourceOf(row) || "";
  const orgId = typeof row?.organization_id === "string" ? row.organization_id : undefined;
  const userOrg = user?.organization_id;
  if (orgId && userOrg && orgId !== userOrg) return NOT_FOUND;
  if (!orgId && userOrg) return NOT_FOUND;

  const ownerRole = user?.role;
  // Administrators always have full access within their organization.
  if (ownerRole && (ownerRole === "owner" || ownerRole === "admin")) return ALLOWED;

  const ownerId = row?.[opts.ownerIdColumn || "owner_id"];
  if (ownerId && ownerId === user?.id) {
    // Owners (the entity's owner) can manage their own record regardless of module role.
    return ALLOWED;
  }

  // Department scope: users in a different department from the row see it as
  // missing (404), unless they are organization administrators (checked above).
  const dept = row?.[opts.departmentColumn || "department"];
  if (dept && user?.department && String(dept).toLowerCase() !== String(user.department).toLowerCase()) {
    return NOT_FOUND;
  }

  const permission = permissionFor(resource, action);
  if (hasPermission(ownerRole, permission)) return ALLOWED;

  return DENIED(permission);
}

/** Resource-of-row helper (best-effort reverse lookup of TABLE_RESOURCES). */
function resourceOf(row: RowLike | undefined): string {
  for (const [table, resource] of Object.entries(TABLE_RESOURCES)) {
    if (row && table === (row as Record<string, unknown>).table_name) return resource;
  }
  return "resources";
}

/** Permission matrix persisted as a read model for admins (see lib/permissions.ts CRITICAL_PERMISSIONS). */
export function permissionMatrix(): Record<string, string[]> {
  const roles: AppRole[] = ["owner", "admin", "manager", "member", "viewer"];
  const matrix: Record<string, string[]> = {};
  for (const role of roles) {
    matrix[role] = [...CRITICAL_PERMISSIONS].filter((p) => hasPermission(role, p));
  }
  return matrix;
}

/** Administrator privileges as enforced by this service. */
export function isAdministrator(role: string | null | undefined): boolean {
  const adminRoles = (process.env.ADMIN_ROLES || "owner,admin")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);
  return (role && adminRoles.includes(role)) || role === "owner" || role === "admin";
}
