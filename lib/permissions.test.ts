import { describe, expect, it } from "vitest";
import { hasPermission, roleMatrix } from "./permissions";

describe("permission matrix", () => {
  it("lets owners and admins approve payroll", () => {
    expect(hasPermission("owner", "hr.payroll.approve")).toBe(true);
    expect(hasPermission("admin", "hr.payroll.approve")).toBe(true);
  });

  it("keeps payroll approval away from managers and members", () => {
    expect(hasPermission("manager", "hr.payroll.approve")).toBe(false);
    expect(hasPermission("member", "hr.payroll.approve")).toBe(false);
    expect(hasPermission("viewer", "hr.payroll.approve")).toBe(false);
  });

  it("allows managers to approve invoices and members only to read them", () => {
    expect(hasPermission("manager", "finance.invoice.approve")).toBe(true);
    expect(hasPermission("member", "finance.invoice.read")).toBe(true);
    expect(hasPermission("member", "finance.invoice.create")).toBe(false);
    expect(hasPermission("viewer", "crm.contact.read")).toBe(true);
    expect(hasPermission("viewer", "crm.contact.create")).toBe(false);
  });

  it("builds a matrix that includes contact read for every role", () => {
    const matrix = roleMatrix();
    for (const role of ["owner", "admin", "manager", "member", "viewer"]) {
      expect(matrix[role]).toContain("crm.contact.read");
    }
    expect(matrix.viewer).not.toContain("crm.contact.delete");
  });
});
