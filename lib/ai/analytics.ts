// Deterministic Analytics Engine
// Provides business insights from live data WITHOUT any LLM

import { getDb } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";

export interface AnalyticsResult {
  text: string;
  sources: string[];
  data?: Record<string, unknown>;
}

function count(db: any, table: string, orgId: string, where = ""): number {
  return (db.prepare(`SELECT COUNT(*) c FROM ${table} WHERE organization_id = ? ${where}`).get(orgId) as any)?.c || 0;
}

function sum(db: any, table: string, col: string, orgId: string, where = ""): number {
  return (db.prepare(`SELECT COALESCE(SUM(${col}),0) s FROM ${table} WHERE organization_id = ? ${where}`).get(orgId) as any)?.s || 0;
}

function avg(db: any, table: string, col: string, orgId: string, where = ""): number {
  return (db.prepare(`SELECT COALESCE(AVG(${col}),0) s FROM ${table} WHERE organization_id = ? ${where}`).get(orgId) as any)?.s || 0;
}

/**
 * Sales Pipeline Analytics
 */
export function analyzeSalesPipeline(orgId: string): AnalyticsResult {
  const db = getDb();
  const deals = db.prepare(
    "SELECT stage, COUNT(*) c, SUM(value) v FROM deals WHERE organization_id = ? GROUP BY stage"
  ).all(orgId) as any[];
  
  const total = deals.reduce((s, d) => s + (d.v || 0), 0);
  const open = deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost").reduce((s, d) => s + d.c, 0);
  const closedWon = deals.find((d) => d.stage === "Won")?.c || 0;
  const closedLost = deals.find((d) => d.stage === "Lost")?.c || 0;
  const highProb = count(db, "deals", orgId, "AND probability >= 75 AND stage IN ('Proposal','Negotiation')");
  const top = db.prepare(
    "SELECT title, value, stage, expected_close FROM deals WHERE organization_id = ? AND stage NOT IN ('Won','Lost') ORDER BY value DESC LIMIT 3"
  ).all(orgId) as any[];
  
  const pipelineByStage = deals.map(d => ({ stage: d.stage, count: d.c, value: d.v || 0 }));
  const winRate = closedWon + closedLost > 0 ? (closedWon / (closedWon + closedLost) * 100).toFixed(1) : "0";
  
  return {
    text: `Your sales pipeline totals ${formatCurrency(total)} across ${open} open deals. ${closedWon} deals won, ${closedLost} lost (win rate: ${winRate}%). ${highProb} deals have high probability (≥75%) of closing. Top opportunities: ${top.map((t) => `${t.title} (${formatCurrency(t.value)})`).join(", ")}.`,
    sources: ["CRM Pipeline", "Sales Dashboard"],
    data: { totalPipeline: total, openDeals: open, closedWon, closedLost, winRate: parseFloat(winRate), highProbDeals: highProb, pipelineByStage, topOpportunities: top },
  };
}

/**
 * Company Health Overview
 */
export function evaluateBusinessHealth(orgId: string): AnalyticsResult {
  const db = getDb();
  const revenue = sum(db, "invoices", "paid_amount", orgId, "AND status = 'Paid'");
  const pipeline = sum(db, "deals", "value", orgId, "AND stage NOT IN ('Won','Lost')");
  const openTickets = count(db, "tickets", orgId, "AND status IN ('Open','In Progress')");
  const overdueTickets = count(db, "tickets", orgId, "AND status IN ('Open','In Progress') AND due_date < date('now')");
  
  const projects = db.prepare("SELECT status, COUNT(*) c FROM projects WHERE organization_id = ? GROUP BY status").all(orgId) as any[];
  const atRisk = projects.find((p) => p.status === "At Risk")?.c || 0;
  const onHold = projects.find((p) => p.status === "On Hold")?.c || 0;
  const completed = projects.find((p) => p.status === "Completed")?.c || 0;
  
  const overdueTasks = count(db, "tasks", orgId, "AND status != 'Done' AND due_date < date('now')");
  const employees = count(db, "employees", orgId, "AND status = 'Active'");
  const onLeave = count(db, "employees", orgId, "AND status = 'On Leave'");
  
  const contractsExpiring = count(db, "contracts", orgId, "AND expiry_date IS NOT NULL AND expiry_date BETWEEN date('now') AND date('now', '+45 days') AND status IN ('Active','Signed')");
  const overdueInvoicesTotal = sum(db, "invoices", "amount", orgId, "AND status = 'Overdue'");
  const overdueInvoicesCount = count(db, "invoices", orgId, "AND status = 'Overdue'");
  
  return {
    text: `Company health summary: Revenue is ${formatCurrency(revenue)}, pipeline is ${formatCurrency(pipeline)}. ${atRisk > 0 ? `${atRisk} projects at risk, ${onHold} on hold. ` : "Project portfolio healthy. "}${overdueTasks > 0 ? `${overdueTasks} tasks overdue. ` : "No overdue tasks. "}${contractsExpiring > 0 ? `${contractsExpiring} contracts expiring within 45 days. ` : ""}${overdueInvoicesCount > 0 ? `${overdueInvoicesCount} invoices overdue (${formatCurrency(overdueInvoicesTotal)}). ` : ""}${openTickets} support tickets open (${overdueTickets} overdue), ${employees} active employees (${onLeave} on leave).`,
    sources: ["Finance Report", "Projects Dashboard", "CRM", "HR", "Support"],
    data: { revenue, pipeline, openTickets, overdueTickets, projectsAtRisk: atRisk, projectsOnHold: onHold, projectsCompleted: completed, overdueTasks, employees, onLeave, contractsExpiring, overdueInvoices: { count: overdueInvoicesCount, total: overdueInvoicesTotal } },
  };
}

/**
 * Overdue Projects
 */
export function findOverdueProjects(orgId: string): AnalyticsResult {
  const db = getDb();
  const projects = db.prepare(
    `SELECT name, status, end_date, progress FROM projects
     WHERE organization_id = ? AND status != 'Completed' AND end_date IS NOT NULL AND end_date < date('now')
     ORDER BY end_date ASC LIMIT 10`
  ).all(orgId) as any[];
  
  if (projects.length === 0) {
    return { text: "There are no overdue projects. All active projects are within their timeline.", sources: ["Projects Dashboard"] };
  }
  
  return {
    text: `${projects.length} project(s) are past their end date: ${projects.map((p) => `${p.name} (${p.status}, ${p.progress}% complete, due ${p.end_date})`).join("; ")}.`,
    sources: ["Projects Dashboard", "Timeline"],
    data: { projects },
  };
}

/**
 * Expiring Contracts
 */
export function expiringContracts(orgId: string): AnalyticsResult {
  const db = getDb();
  const contracts = db.prepare(
    `SELECT title, status, value, expiry_date FROM contracts
     WHERE organization_id = ? AND expiry_date IS NOT NULL
     AND expiry_date BETWEEN date('now') AND date('now', '+60 days')
     AND status IN ('Active','Signed')
     ORDER BY expiry_date ASC LIMIT 10`
  ).all(orgId) as any[];
  
  if (contracts.length === 0) {
    return { text: "No contracts are expiring within the next 60 days.", sources: ["Legal Repository"] };
  }
  
  const total = contracts.reduce((s, c) => s + (c.value || 0), 0);
  return {
    text: `${contracts.length} contracts expire within 60 days, combined value ${formatCurrency(total)}. Closest: ${contracts.map((c) => `${c.title} (expires ${c.expiry_date})`).join("; ")}.`,
    sources: ["Legal Contracts", "Renewal Calendar"],
    data: { contracts, totalValue: total },
  };
}

/**
 * Top Customers by Pipeline
 */
export function topCustomers(orgId: string): AnalyticsResult {
  const db = getDb();
  const rows = db.prepare(
    `SELECT c.name, SUM(d.value) pipeline, COUNT(d.id) deals FROM companies c
     LEFT JOIN deals d ON d.company_id = c.id AND d.stage NOT IN ('Won','Lost')
     WHERE c.organization_id = ? GROUP BY c.id ORDER BY pipeline DESC LIMIT 10`
  ).all(orgId) as any[];
  
  return {
    text: `Top customers by open pipeline: ${rows.map((r) => `${r.name} (${formatCurrency(r.pipeline || 0)})`).join(", ")}.`,
    sources: ["CRM", "Customer Health"],
    data: { customers: rows },
  };
}

/**
 * Today's Meetings
 */
export function meetingsToday(orgId: string): AnalyticsResult {
  const db = getDb();
  const rows = db.prepare(
    "SELECT title, start, end, kind FROM events WHERE organization_id = ? AND date(start) = date('now') ORDER BY start ASC"
  ).all(orgId) as any[];
  
  if (rows.length === 0) return { text: "You have no meetings scheduled today.", sources: ["Calendar"] };
  
  return {
    text: `You have ${rows.length} meeting(s) today: ${rows.map((r) => `${r.title} at ${r.start?.slice(11,16)} (${r.kind})`).join(", ")}.`,
    sources: ["Calendar"],
    data: { meetings: rows },
  };
}

/**
 * Weekly Report
 */
export function weeklyReport(orgId: string): AnalyticsResult {
  const db = getDb();
  const tasksDone = count(db, "tasks", orgId, "AND completed = 1 AND updated_at >= datetime('now','-7 days')");
  const tasksCreated = count(db, "tasks", orgId, "AND created_at >= datetime('now','-7 days')");
  const dealsWon = sum(db, "deals", "value", orgId, "AND stage = 'Won' AND updated_at >= datetime('now','-7 days')");
  const dealsWonCount = count(db, "deals", orgId, "AND stage = 'Won' AND updated_at >= datetime('now','-7 days')");
  const ticketsResolved = count(db, "tickets", orgId, "AND status = 'Resolved' AND updated_at >= datetime('now','-7 days')");
  const newContacts = count(db, "contacts", orgId, "AND created_at >= datetime('now','-7 days')");
  const newDeals = count(db, "deals", orgId, "AND created_at >= datetime('now','-7 days')");
  
  return {
    text: `Weekly report: ${tasksDone} tasks completed (${tasksCreated} created), ${dealsWonCount} deals won (${formatCurrency(dealsWon)}), ${newContacts} new contacts, ${newDeals} new deals, ${ticketsResolved} tickets resolved.`,
    sources: ["Tasks", "CRM", "Support", "Analytics"],
    data: { tasksDone, tasksCreated, dealsWon, dealsWonCount, ticketsResolved, newContacts, newDeals },
  };
}

/**
 * Churn Risk Analysis
 */
export function churnRisk(orgId: string): AnalyticsResult {
  const db = getDb();
  const critical = count(db, "companies", orgId, "AND health = 'Critical'");
  const atRisk = count(db, "companies", orgId, "AND health = 'At Risk'");
  
  const risky = db.prepare(
    `SELECT name, health, annual_revenue FROM companies
     WHERE organization_id = ? AND health IN ('At Risk','Critical') ORDER BY annual_revenue DESC LIMIT 10`
  ).all(orgId) as any[];
  
  const totalAtRiskRevenue = risky.reduce((s, c) => s + (c.annual_revenue || 0), 0);
  
  return {
    text: `${critical} customer(s) critical, ${atRisk} at risk. Total at-risk revenue: ${formatCurrency(totalAtRiskRevenue)}. Highest value: ${risky.map((r) => `${r.name} (${formatCurrency(r.annual_revenue || 0)})`).join(", ")}. Consider account reviews.`,
    sources: ["Customer Health", "CRM"],
    data: { critical, atRisk, totalAtRiskRevenue, customers: risky },
  };
}

/**
 * Employee Insights
 */
export function employeeInsights(orgId: string): AnalyticsResult {
  const db = getDb();
  const total = count(db, "employees", orgId);
  const onLeave = count(db, "employees", orgId, "AND status = 'On Leave'");
  const terminated = count(db, "employees", orgId, "AND status = 'Terminated'");
  
  const byDept = db.prepare("SELECT department, COUNT(*) c FROM employees WHERE organization_id = ? GROUP BY department ORDER BY c DESC LIMIT 10").all(orgId) as any[];
  const avgSalary = avg(db, "employees", "salary", orgId, "AND salary IS NOT NULL AND status = 'Active'");
  
  return {
    text: `${total} employees (${onLeave} on leave, ${terminated} terminated). Avg salary: ${formatCurrency(avgSalary)}. Largest departments: ${byDept.map((d) => `${d.department} (${d.c})`).join(", ")}.`,
    sources: ["HR Directory", "People Ops"],
    data: { total, onLeave, terminated, avgSalary, byDepartment: byDept },
  };
}

/**
 * Overdue Invoices
 */
export function overdueInvoices(orgId: string): AnalyticsResult {
  const db = getDb();
  const rows = db.prepare(
    `SELECT i.number, i.amount, i.currency, i.due_date, c.name FROM invoices i
     LEFT JOIN companies c ON c.id = i.company_id
     WHERE i.organization_id = ? AND i.status = 'Overdue' ORDER BY i.due_date ASC LIMIT 10`
  ).all(orgId) as any[];
  
  if (rows.length === 0) return { text: "There are no overdue invoices.", sources: ["Finance"] };
  
  const total = rows.reduce((s, r) => s + (r.amount || 0), 0);
  return {
    text: `${rows.length} invoices overdue totaling ${formatCurrency(total)}. Largest: ${rows[0].number} (${formatCurrency(rows[0].amount)}) from ${rows[0].name}. Due: ${rows[0].due_date}.`,
    sources: ["Finance Invoices", "Accounts Receivable"],
    data: { invoices: rows, total },
  };
}

/**
 * Run all analytics and return combined insights
 */
export function runAllAnalytics(orgId: string): Record<string, AnalyticsResult> {
  return {
    sales: analyzeSalesPipeline(orgId),
    health: evaluateBusinessHealth(orgId),
    overdueProjects: findOverdueProjects(orgId),
    expiringContracts: expiringContracts(orgId),
    topCustomers: topCustomers(orgId),
    meetings: meetingsToday(orgId),
    weekly: weeklyReport(orgId),
    churn: churnRisk(orgId),
    employees: employeeInsights(orgId),
    overdueInvoices: overdueInvoices(orgId),
  };
}
