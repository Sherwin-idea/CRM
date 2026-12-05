import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { CategoryChart, IncomeExpensesChart, ProfitTrendChart } from "@/components/money/charts";
import { MoneyTabs } from "@/components/money/money-tabs";
import { MonthNav } from "@/components/money/month-nav";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { byCategory, getSettings, listEntries, totals, totalsByMonth } from "@/lib/data/money";
import { todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { isMonth, lastMonths, monthLabel, monthOf, monthRange } from "@/lib/months";
import { cn } from "@/lib/utils";

export const metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: PageProps<"/money">) {
  const { month: m } = await searchParams;
  const month = isMonth(m) ? m : monthOf(todayISO());
  const months = lastMonths(month, 12);
  const [entries, settings] = await Promise.all([
    listEntries({ from: `${months[0]}-01`, to: monthRange(month).to }, 20000),
    getSettings(),
  ]);

  const series = totalsByMonth(entries, months).map((t) => ({
    label: monthLabel(t.month, "shortYear"),
    income: t.income,
    expenses: t.expenses,
    profit: t.profit,
  }));
  const thisMonth = entries.filter((e) => monthOf(e.entry_date) === month);
  const t = totals(thisMonth);
  const year = totals(entries);
  const categories = byCategory(thisMonth, "expense").map((c) => ({
    name: c.affectsProfit ? c.name : `${c.name} *`,
    amount: c.amount,
  }));

  return (
    <>
      <PageHeader
        title="Money"
        description="Income and expenses from orders, restocks and your own entries."
        actions={
          <ButtonLink href="/money/entries/new">
            <PlusIcon /> Add income / expense
          </ButtonLink>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MoneyTabs />
        <div className="mb-6"><MonthNav month={month} basePath="/money" /></div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={`Income · ${monthLabel(month, "short")}`} value={t.income} />
        <Tile label={`Expenses · ${monthLabel(month, "short")}`} value={t.expenses} />
        <Tile label={`Net profit · ${monthLabel(month, "short")}`} value={t.profit} signed />
        <Tile label="Net profit · last 12 months" value={year.profit} signed />
      </div>
      {(t.otherOut > 0 || settings.gst_enabled) && (
        <p className="-mt-3 mb-6 text-xs text-muted-foreground">
          {t.otherOut > 0 && <>Also spent {formatMoney(t.otherOut)} on inventory this month (counted when items sell, not here). </>}
          {settings.gst_enabled && <>GST/HST collected {formatMoney(t.gstCollected)} · paid {formatMoney(t.gstPaid)} this month.</>}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Income vs expenses</CardTitle>
            <CardDescription>Last 12 months. Expenses include cost of goods sold and fees.</CardDescription>
          </CardHeader>
          <CardContent><IncomeExpensesChart data={series} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Net profit trend</CardTitle>
            <CardDescription>Income minus expenses, per month.</CardDescription>
          </CardHeader>
          <CardContent><ProfitTrendChart data={series} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Spending by category</CardTitle>
            <CardDescription>
              {monthLabel(month)}.{categories.some((c) => c.name.endsWith("*")) && " * = cash spent, not counted against profit."}
            </CardDescription>
          </CardHeader>
          <CardContent><CategoryChart data={categories} /></CardContent>
        </Card>
      </div>
    </>
  );
}

function Tile({ label, value, signed }: { label: string; value: number; signed?: boolean }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-semibold", signed && value < 0 && "text-destructive")}>{formatMoney(value)}</p>
    </div>
  );
}
