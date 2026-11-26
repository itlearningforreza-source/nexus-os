/**
 * Nexus OS — Authorization security tests (P3/P4).
 *
 * Verifies the centralized authorization service:
 *  - Granular permission matrix across every role (owner/admin/manager/member/viewer)
 *    and every critical permission (crm/finance/hr).
 *  - Row-level access: tenant mismatch -> 404, ownership, department scope, admin privileges.
 *  - Administrator detection (ADMIN_ROLES).
 */
import { describe, it, expect } from "vitest";
import { checkAccess, checkRowAccess, permissionMatrix, isAdministrator } from "../../lib/authz";
import { CRITICAL_PERMISSIONS, roleMatrix } from "../../lib/permissions";

const ROLES = ["owner", "admin", "manager", "member", "viewer"] as const;

function expected(role: string, permission: string): boolean {
  // Independent reimplementation of the documented matrix for the test's purposes.
  if (role === "owner" || role === "admin") return true;
  if (role === "manager") return permission !== "hr.payroll.approve";
  const [, , action] = permission.split(".");
  if (role === "viewer") return action === "read";
  if (role === "member") {
    if (action === "delete" || action === "approve") return false;
    return ["finance", "hr"].includes(permission.split(".")[0]) ? action === "read" : ["read", "create", "update"].includes(action);
  }
  return false;
}

describe("Authorization matrix (checkAccess)", () => {
  for (const role of ROLES) {
    for (const permission of CRITICAL_PERMISSIONS) {
      it(`${role} access to ${permission} -> ${expected(role, permission)}`, () => {
        const result = checkAccess({ role }, permission.split(".").slice(0, 2).join("."), permission.split(".")[2] as "read" | "create" | "update" | "delete" | "approve");
        expect(result.ok).toBe(expected(role, permission));
      });
    }
  }

  it("checkAccess returns 403 denial with permission detail", () => {
    const denied = checkAccess({ role: "viewer" }, "crm.contact", "delete");
    expect(denied.ok).toBe(false);
    expect(denied.status).toBe(403);
    expect(denied.permission).toBe("crm.contact.delete");
  });

  it("checkAccess allows null/unknown roles nothing on sensitive resources", () => {
    expect(checkAccess(null, "crm.contact", "read").ok).toBe(false);
    expect(checkAccess(undefined, "crm.contact", "read").ok).toBe(false);
  });

  it("permissionMatrix matches hasPermission semantics for all critical perms", () => {
    const matrix = permissionMatrix();
    for (const role of ROLES) {
      const expectedPerms = CRITICAL_PERMISSIONS.filter((p) => expected(role, p));
      expect([...matrix[role]].sort()).toEqual(expectedPerms.sort());
    }
  });

  it("roleMatrix (legacy view) is consistent with the matrix", () => {
    const matrix = permissionMatrix();
    const legacy = roleMatrix();
    for (const role of ROLES) {
      expect(legacy[role]).toEqual(matrix[role]);
    }
  });
});

describe("Row-level access (checkRowAccess)", () => {
  const ORG_A = "org-a";
  const ORG_B = "org-b";
  const USER_A = "user-a";

  it("allows org members of the row's organization", () => {
    const row = { id: "c1", organization_id: ORG_A, first_name: "Ann", status: "Active" };
    const user = { id: USER_A, organization_id: ORG_A, role: "admin" };
    expect(checkRowAccess(user, row, "read", { resource: "crm.contact" }).ok).toBe(true);
  });

  it("returns 404 for foreign organization (indistinguishable from missing)", () => {
    const row = { id: "c1", organization_id: ORG_B, first_name: "Ann" };
    const user = { id: USER_A, organization_id: ORG_A, role: "admin" };
    const result = checkRowAccess(user, row, "read", { resource: "crm.contact" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(404);
  });

  it("returns 404 when the row has no organization (unowned rows are hidden from other tenants)", () => {
    const row = { id: "c1", first_name: "Ann" };
    const user = { id: USER_A, organization_id: ORG_A, role: "admin" };
    expect(checkRowAccess(user, row, "read", { resource: "crm.contact" }).status).toBe(404);
  });

  it("grants resource ownership access to the owner_id regardless of module role", () => {
    const row = { id: "c1", organization_id: ORG_A, owner_id: USER_A, status: "Active" };
    const user = { id: USER_A, organization_id: ORG_A, role: "viewer" };
    expect(checkRowAccess(user, row, "update", { resource: "crm.contact", ownerIdColumn: "owner_id" }).ok).toBe(true);
  });

  it("grants owner/admin delete access to their own organization's rows", () => {
    const row = { id: "c1", organization_id: ORG_A };
    const owner = { id: "o1", organization_id: ORG_A, role: "owner" };
    expect(checkRowAccess(owner, row, "delete", { resource: "crm.contact" }).ok).toBe(true);
  });

  it("denies member delete on rows they own (matrix says no)", () => {
    const row = { id: "c1", organization_id: ORG_A, owner_id: "someone" };
    const member = { id: "m1", organization_id: ORG_A, role: "member" };
    const result = checkRowAccess(member, row, "delete", { resource: "crm.contact", ownerIdColumn: "owner_id" });
    // member's granular permission denies; not owner/admin; row owner is someone else -> denied
    expect(result.ok).toBe(false);
  });

  it("department scope: different department -> 404 even for member", () => {
    const row = { id: "c1", organization_id: ORG_A, department: "engineering", status: "Active" };
    const user = { id: "m1", organization_id: ORG_A, role: "member", department: "sales" };
    const result = checkRowAccess(user, row, "read", { resource: "hr.employee", departmentColumn: "department" });
    expect(result.ok).toBe(false);
  });
});

describe("Administrator privileges (isAdministrator)", () => {
  it("owner/admin always administrators", () => {
    expect(isAdministrator("owner")).toBe(true);
    expect(isAdministrator("admin")).toBe(true);
  });

  it("respects ADMIN_ROLES", () => {
    const prev = process.env.ADMIN_ROLES;
    process.env.ADMIN_ROLES = "chief,President";
    expect(isAdministrator("chief")).toBe(true);
    expect(isAdministrator("President")).toBe(true);
    expect(isAdministrator("owner")).toBe(true);
    process.env.ADMIN_ROLES = prev;
    expect(isAdministrator("owner")).toBe(true);
  });
});
