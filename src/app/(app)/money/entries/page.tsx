import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { MoneyTabs } from "@/components/money/money-tabs";
import { MonthNav } from "@/components/money/month-nav";
import { PageHeader } from "@/components/page-header";
import { UrlFilters } from "@/components/url-filters";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getSettings, listEntries, listLedgerCategories, totals } from "@/lib/data/money";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { isMonth, monthOf, monthRange } from "@/lib/months";
import { cn } from "@/lib/utils";
import { LEDGER_SOURCE_LABELS, type LedgerEntryWithLinks } from "@/lib/types";

export const metadata = { title: "Money entries" };

export default async function EntriesPage({ searchParams }: PageProps<"/money/entries">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const month = isMonth(one("month")) ? one("month")! : monthOf(todayISO());
  const { from, to } = monthRange(month);
  const [entries, categories, settings] = await Promise.all([
    listEntries({ from, to, kind: one("kind"), categoryId: one("category"), source: one("source"), q: one("q") }),
    listLedgerCategories(),
    getSettings(),
  ]);
  const t = totals(entries);

  return (
    <>
      <PageHeader
        title="Money"
        description={`${entries.length} ${entries.length === 1 ? "entry" : "entries"} · in ${formatMoney(t.income)} · out ${formatMoney(t.expenses + t.otherOut)}`}
        actions={
          <ButtonLink href="/money/entries/new">
            <PlusIcon /> Add income / expense
          </ButtonLink>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MoneyTabs />
        <div className="mb-6">
          <MonthNav month={month} basePath="/money/entries" params={{ kind: one("kind"), category: one("category"), source: one("source"), q: one("q") }} />
        </div>
      </div>
      <UrlFilters
        placeholder="Search descriptions…"
        filters={[
          { key: "kind", label: "Type", all: "Income & expenses", options: [{ value: "income", label: "Income" }, { value: "expense", label: "Expenses" }] },
          { key: "category", label: "Category", all: "All categories", options: categories.map((c) => ({ value: c.id, label: `${c.name} (${c.kind})` })) },
          { key: "source", label: "Source", all: "All sources", options: Object.entries(LEDGER_SOURCE_LABELS).map(([value, label]) => ({ value, label })) },
        ]}
      />

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Nothing recorded for this month yet. Orders and restocks add entries automatically; add other costs (ads,
          samples, packaging, software…) with “Add income / expense”.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>What</TableHead>
                <TableHead className="hidden md:table-cell">Source</TableHead>
                {settings.gst_enabled && <TableHead className="hidden text-right sm:table-cell">GST</TableHead>}
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => <Row key={e.id} e={e} showGst={settings.gst_enabled} />)}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Entries from orders and restocks update by themselves when the order or restock changes. Open one to link it to
        a project.
      </p>
    </>
  );
}

function Row({ e, showGst }: { e: LedgerEntryWithLinks; showGst: boolean }) {
  const income = e.kind === "income";
  return (
    <TableRow className="relative">
      <TableCell className="text-muted-foreground">{formatDate(e.entry_date)}</TableCell>
      <TableCell className="whitespace-normal">
        <Link href={`/money/entries/${e.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
          {e.description || e.category?.name}
        </Link>
        <span className="block text-xs text-muted-foreground">
          {e.category?.name}
          {e.category?.affects_profit === false && " · not counted against profit"}
          {e.project && <> · project: {e.project.name}</>}
          {e.order && <> · order #{e.order.order_number}</>}
        </span>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <Badge variant="outline" className="font-normal">{e.source === "manual" ? "By hand" : e.source === "order" ? "Order" : "Restock"}</Badge>
      </TableCell>
      {showGst && <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">{e.gst_cents ? formatMoney(e.gst_cents) : "—"}</TableCell>}
      <TableCell className={cn("text-right font-medium tabular-nums", income && "text-emerald-700 dark:text-emerald-400")}>
        {income ? "+" : "−"}{formatMoney(e.amount_cents)}
      </TableCell>
    </TableRow>
  );
}
