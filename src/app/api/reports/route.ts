import { NextResponse, type NextRequest } from "next/server";
import { getProfiles } from "@/lib/auth";
import { REPORT_TABS, buildReport, endOfRange, type ReportTab } from "@/lib/data/reports";
import { resolveRange } from "@/lib/report-range";
import { toCsv } from "@/lib/report-table";
import { createClient } from "@/lib/supabase/server";

// GET /api/reports?tab=sales&table=sales-by-month&range=ytd[&from=…&to=…][&user=…] → CSV download.
// Uses exactly the same calculations as the Reports page.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const q = request.nextUrl.searchParams;
  const tab = q.get("tab") as ReportTab;
  const tabInfo = REPORT_TABS.find((t) => t.id === tab);
  if (!tabInfo) return NextResponse.json({ error: "Unknown report" }, { status: 400 });

  const range = resolveRange(q.get("range") ?? undefined, q.get("from") ?? undefined, q.get("to") ?? undefined);
  const people = await getProfiles();
  const user = tabInfo.usesUser ? people.find((p) => p.id === q.get("user")) : undefined;
  const tables = await buildReport(tab, { range, userId: user?.id });
  const table = tables.find((t) => t.id === q.get("table"));
  if (!table) return NextResponse.json({ error: "Unknown table" }, { status: 400 });

  const period = tab === "inventory" ? "as of today" : `${range.from} to ${endOfRange(range.to)}`;
  const meta = [`${tabInfo.label}: ${table.title}`, `Period: ${period}`, ...(user ? [`Person: ${user.display_name} (${tabInfo.usesUser ? tabInfo.userNote : ""})`] : [])];
  const filename = `${table.id}_${tab === "inventory" ? "today" : `${range.from}_to_${endOfRange(range.to)}`}.csv`;
  return new NextResponse(toCsv(table, meta), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
