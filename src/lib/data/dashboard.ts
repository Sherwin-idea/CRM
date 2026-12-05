import "server-only";
import { isLowStock, listProducts } from "@/lib/data/catalog";
import { listEntries, totals } from "@/lib/data/money";
import { listProjects } from "@/lib/data/projects";
import { customersReport, salesReport } from "@/lib/data/reports";
import { addDaysISO, todayISO } from "@/lib/dates";
import { monthOf } from "@/lib/months";
import { resolveRange } from "@/lib/report-range";
import { createClient } from "@/lib/supabase/server";
import { DEAL_STAGE_LABELS, OPEN_DEAL_STAGES, type DealStage } from "@/lib/types";

/**
 * Everything the Home dashboard shows, using the same calculations as the Reports page
 * (so the numbers always match).
 */
export async function dashboardData() {
  const supabase = await createClient();
  const today = todayISO();
  const month = monthOf(today);
  const todayRange = { preset: "custom" as const, from: today, to: addDaysISO(today, 1), label: "Today" };
  const monthRange = resolveRange("this-month");

  const [todaySales, monthSales, customers, monthEntries, inhouse, projects, { data: deals }, { count: unshipped }, overdue] = await Promise.all([
    salesReport({ range: todayRange }),
    salesReport({ range: monthRange }),
    customersReport({ range: resolveRange("last-12") }),
    listEntries({ from: `${month}-01`, to: monthRange.to }, 20000),
    listProducts({ fulfillment: "inhouse" }),
    listProjects({ status: "open" }),
    supabase.from("deals").select("stage, value_cents").in("stage", OPEN_DEAL_STAGES),
    supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["paid", "in_production"]),
    overdueCounts(today),
  ]);

  const summary = (tables: Awaited<ReturnType<typeof salesReport>>) => tables.find((t) => t.id === "sales-summary")!.rows[0];
  const topProducts = monthSales.find((t) => t.id === "sales-by-product")!.rows.slice(0, 5);
  const customerSummary = customers.find((t) => t.id === "customer-summary")!.rows[0];
  const pipeline = OPEN_DEAL_STAGES.map((s: DealStage) => {
    const list = (deals ?? []).filter((d) => d.stage === s);
    return { stage: DEAL_STAGE_LABELS[s], count: list.length, value: list.reduce((sum, d) => sum + d.value_cents, 0) };
  });

  return {
    todaySales: summary(todaySales),
    monthSales: summary(monthSales),
    monthMoney: totals(monthEntries), // includes hand-entered expenses → true net profit
    topProducts,
    repeatRate: customerSummary.rate as number | null,
    repeatCustomers: customerSummary.repeat as number,
    customersWithOrders: customerSummary.customers as number,
    lowStock: inhouse.filter(isLowStock),
    projects: projects.slice(0, 6),
    pipeline,
    unshipped: unshipped ?? 0,
    overdue,
  };
}

/** Overdue things for the whole team (not just me). */
async function overdueCounts(today: string) {
  const supabase = await createClient();
  const [{ count: tasks }, { count: followUps }, { count: deals }, { count: projects }] = await Promise.all([
    supabase.from("tasks").select("id", { count: "exact", head: true }).neq("status", "done").lt("due_date", today),
    supabase.from("interactions").select("id", { count: "exact", head: true }).eq("follow_up_done", false).lt("follow_up_date", today),
    supabase.from("deals").select("id", { count: "exact", head: true }).in("stage", OPEN_DEAL_STAGES).lt("expected_close", today),
    supabase.from("projects").select("id", { count: "exact", head: true }).in("status", ["planning", "active", "on_hold"]).lt("due_date", today),
  ]);
  return { tasks: tasks ?? 0, followUps: followUps ?? 0, deals: deals ?? 0, projects: projects ?? 0 };
}
