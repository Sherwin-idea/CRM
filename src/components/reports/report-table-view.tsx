import Link from "next/link";
import { DownloadIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCell, type ReportTable } from "@/lib/report-table";
import { cn } from "@/lib/utils";

/** Renders a report table with a "Download CSV" button that exports the very same rows. */
export function ReportTableView({ table, csvHref }: { table: ReportTable; csvHref: string }) {
  const numeric = (t: string) => t !== "text" && t !== "date";
  const single = table.rows.length === 1 && !table.totals && table.columns.every((c) => numeric(c.type));

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-semibold">{table.title}</h2>
          {table.description && <p className="max-w-3xl text-xs text-muted-foreground">{table.description}</p>}
        </div>
        <a href={csvHref} className={cn(buttonVariants({ variant: "outline", size: "sm" }))} download>
          <DownloadIcon /> CSV
        </a>
      </div>

      {single ? (
        // A one-row summary reads better as tiles.
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {table.columns.map((c) => (
            <div key={c.key} className="rounded-xl border p-3">
              <dt className="text-xs text-muted-foreground">{c.label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatCell(table.rows[0][c.key], c.type)}</dd>
            </div>
          ))}
        </dl>
      ) : table.rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing in this period.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                {table.columns.map((c) => (
                  <TableHead key={c.key} className={cn(numeric(c.type) && "text-right")}>{c.label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((r, i) => (
                <TableRow key={i}>
                  {table.columns.map((c) => {
                    const href = table.links?.[c.key]?.(r);
                    const text = formatCell(r[c.key], c.type);
                    const negative = c.type === "money" && Number(r[c.key]) < 0;
                    return (
                      <TableCell key={c.key} className={cn(numeric(c.type) && "text-right tabular-nums", negative && "text-destructive")}>
                        {href ? <Link href={href} className="hover:underline">{text}</Link> : text}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
            {table.totals && (
              <TableFooter>
                <TableRow>
                  {table.columns.map((c) => (
                    <TableCell key={c.key} className={cn("font-semibold", numeric(c.type) && "text-right tabular-nums")}>
                      {table.totals![c.key] === undefined ? "" : formatCell(table.totals![c.key], c.type)}
                    </TableCell>
                  ))}
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      )}
    </section>
  );
}
