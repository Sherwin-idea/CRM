import { BudgetForm } from "@/components/money/budget-form";
import { MoneyTabs } from "@/components/money/money-tabs";
import { MonthNav } from "@/components/money/month-nav";
import { PageHeader } from "@/components/page-header";
import { budgetForMonth, listEntries } from "@/lib/data/money";
import { todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { addMonths, isMonth, monthLabel, monthOf, monthRange } from "@/lib/months";
import { cn } from "@/lib/utils";

export const metadata = { title: "Budget" };

export default async function BudgetPage({ searchParams }: PageProps<"/money/budget">) {
  const { month: m } = await searchParams;
  const month = isMonth(m) ? m : monthOf(todayISO());
  const entries = await listEntries(monthRange(month), 20000);
  const rows = await budgetForMonth(month, entries);

  const lines = rows.map((r) => ({
    id: r.category.id,
    name: r.category.name,
    kind: r.category.kind,
    affectsProfit: r.category.affects_profit,
    planned: r.planned,
    actual: r.actual,
  }));
  const sum = (kind: "income" | "expense", key: "planned" | "actual") =>
    lines.filter((l) => l.kind === kind && l.affectsProfit).reduce((s, l) => s + (l[key] ?? 0), 0);
  const plannedProfit = sum("income", "planned") - sum("expense", "planned");
  const actualProfit = sum("income", "actual") - sum("expense", "actual");
  const prev = addMonths(month, -1);

  return (
    <>
      <PageHeader title="Money" description={`Budget for ${monthLabel(month)}: type a planned amount for each category, then save.`} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MoneyTabs />
        <div className="mb-6"><MonthNav month={month} basePath="/money/budget" /></div>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">Planned profit</p>
          <p className={cn("text-xl font-semibold", plannedProfit < 0 && "text-destructive")}>{formatMoney(plannedProfit)}</p>
        </div>
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">Actual profit so far</p>
          <p className={cn("text-xl font-semibold", actualProfit < 0 && "text-destructive")}>{formatMoney(actualProfit)}</p>
        </div>
      </div>
      <BudgetForm key={month} month={month} previousMonth={prev} previousLabel={monthLabel(prev, "short")} lines={lines} />
    </>
  );
}
