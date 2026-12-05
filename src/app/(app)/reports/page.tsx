import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTableView } from "@/components/reports/report-table-view";
import { getProfiles } from "@/lib/auth";
import { REPORT_TABS, buildReport, endOfRange, type ReportTab } from "@/lib/data/reports";
import { formatDate } from "@/lib/dates";
import { resolveRange } from "@/lib/report-range";
import { cn } from "@/lib/utils";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const tabInfo = REPORT_TABS.find((t) => t.id === one("tab")) ?? REPORT_TABS[0];
  const tab = tabInfo.id as ReportTab;
  const range = resolveRange(one("range"), one("from"), one("to"));
  const people = await getProfiles();
  const user = tabInfo.usesUser ? people.find((p) => p.id === one("user")) : undefined;
  const tables = await buildReport(tab, { range, userId: user?.id });

  // Keep the filters when switching tabs and in every CSV link.
  const keep = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const k of ["range", "from", "to", "user"]) if (one(k)) p.set(k, one(k)!);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.toString();
  };
  const lastDay = endOfRange(range.to);

  return (
    <>
      <PageHeader
        title="Reports"
        description={
          tab === "inventory"
            ? "Inventory value as of today."
            : `${range.preset === "all" ? "All time" : `${range.label}: ${formatDate(range.from)} – ${formatDate(lastDay)}`}${user ? ` · ${user.display_name}` : ""}`
        }
      />
      <nav className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" aria-label="Report">
        {REPORT_TABS.map((t) => (
          <Link
            key={t.id}
            href={`/reports?${keep({ tab: t.id })}`}
            aria-current={t.id === tab ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-lg border px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted",
              t.id === tab && "border-primary bg-muted text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab !== "inventory" && (
        <ReportFilters
          people={people}
          showUser={tabInfo.usesUser}
          userNote={tabInfo.usesUser ? tabInfo.userNote : undefined}
          from={range.from}
          lastDay={lastDay}
        />
      )}
      <div className="flex flex-col gap-8">
        {tables.map((t) => (
          <ReportTableView key={t.id} table={t} csvHref={`/api/reports?${keep({ tab, table: t.id })}`} />
        ))}
      </div>
    </>
  );
}
