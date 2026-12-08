import Link from "next/link";
import { AlertTriangleIcon, CalendarIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { DueBadge } from "@/components/due-badge";
import { PageHeader } from "@/components/page-header";
import { ProgressBar } from "@/components/projects/project-bits";
import { TaskRow } from "@/components/tasks/task-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth";
import { upcomingEvents } from "@/lib/data/calendar";
import { dashboardData } from "@/lib/data/dashboard";
import { interactionSubject, listRecentInteractions, listUpcomingFollowUps } from "@/lib/data/interactions";
import { listTasks } from "@/lib/data/tasks";
import { addDaysISO, formatDate, formatDateTime, todayISO, toISODate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { formatCell } from "@/lib/report-table";
import { cn } from "@/lib/utils";
import { EVENT_KIND_LABELS, INTERACTION_TYPE_LABELS } from "@/lib/types";

// Home dashboard: what needs doing, how sales and profit are going, and what's coming up.
export default async function HomePage() {
  const me = await getCurrentProfile();
  const [d, myTasks, events, followUps, recent] = await Promise.all([
    dashboardData(),
    listTasks({ assignee: me.id }),
    upcomingEvents(7),
    listUpcomingFollowUps(),
    listRecentInteractions(6),
  ]);

  const today = todayISO();
  const dueSoon = myTasks.filter((t) => t.due_date && t.due_date <= addDaysISO(today, 7));
  const myOverdue = dueSoon.filter((t) => t.due_date! < today).length;
  const o = d.overdue;
  const overdueBits = [
    o.tasks && { n: o.tasks, label: o.tasks === 1 ? "task" : "tasks", href: "/tasks?assignee=all" },
    o.followUps && { n: o.followUps, label: o.followUps === 1 ? "follow-up" : "follow-ups", href: "/calendar" },
    o.deals && { n: o.deals, label: o.deals === 1 ? "deal past its close date" : "deals past their close date", href: "/deals" },
    o.projects && { n: o.projects, label: o.projects === 1 ? "project past due" : "projects past due", href: "/projects" },
  ].filter(Boolean) as { n: number; label: string; href: string }[];
  const maxStage = Math.max(1, ...d.pipeline.map((s) => s.value));
  const pipelineTotal = d.pipeline.reduce((s, p) => s + p.value, 0);

  return (
    <>
      <PageHeader
        title={`Hi, ${me.display_name}`}
        description={
          myOverdue
            ? `You have ${myOverdue} overdue ${myOverdue === 1 ? "task" : "tasks"}.`
            : dueSoon.length
              ? `${dueSoon.length} of your tasks are due this week.`
              : "Nothing of yours is due this week."
        }
        actions={<ButtonLink href="/tasks/new"><PlusIcon /> Add task</ButtonLink>}
      />

      {overdueBits.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <span className="flex items-center gap-1.5 font-medium text-destructive">
            <AlertTriangleIcon className="size-4" /> Overdue (team):
          </span>
          {overdueBits.map((b) => (
            <Link key={b.href} href={b.href} className="underline-offset-4 hover:underline">
              {b.n} {b.label}
            </Link>
          ))}
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <Stat label="Sales today" value={formatMoney(Number(d.todaySales.revenue))} sub={`${d.todaySales.orders} ${d.todaySales.orders === 1 ? "order" : "orders"}`} href="/orders" />
        <Stat label="Sales this month" value={formatMoney(Number(d.monthSales.revenue))} sub={`${d.monthSales.orders} orders`} href="/reports?tab=sales&range=this-month" />
        <Stat
          label="Net profit this month"
          value={formatMoney(d.monthMoney.profit)}
          sub="after cost of goods, fees & expenses"
          href="/money"
          negative={d.monthMoney.profit < 0}
        />
        <Stat label="Orders not shipped" value={String(d.unshipped)} sub="paid or in production" href="/orders?status=open" />
        <Stat
          label="Repeat customers"
          value={d.repeatRate === null ? "—" : formatCell(d.repeatRate, "pct")}
          sub={`${d.repeatCustomers} of ${d.customersWithOrders} (12 months)`}
          href="/reports?tab=customers&range=last-12"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>My tasks due soon</CardTitle>
            <Link href="/tasks" className="text-sm text-muted-foreground hover:underline">All tasks</Link>
          </CardHeader>
          <CardContent>
            {dueSoon.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing due in the next 7 days.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {dueSoon.slice(0, 8).map((t) => <TaskRow key={t.id} task={t} showAssignee={false} />)}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Coming up</CardTitle>
            <Link href="/calendar" className="text-sm text-muted-foreground hover:underline">Calendar</Link>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No events in the next 7 days.</p>
            ) : (
              <ul className="flex flex-col divide-y text-sm">
                {events.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 py-2">
                    <CalendarIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="font-medium">{e.title}</p>
                      <p className="text-muted-foreground">
                        {e.all_day ? formatDate(toISODate(new Date(e.starts_at))) : formatDateTime(e.starts_at)} · {EVENT_KIND_LABELS[e.kind]}
                        {e.location ? ` · ${e.location}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Top products this month</CardTitle>
            <Link href="/reports?tab=sales&range=this-month" className="text-sm text-muted-foreground hover:underline">Report</Link>
          </CardHeader>
          <CardContent>
            {d.topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sales yet this month.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th className="pb-1 text-left font-medium">Product</th>
                    <th className="pb-1 text-right font-medium">Units</th>
                    <th className="pb-1 text-right font-medium">Revenue</th>
                    <th className="pb-1 text-right font-medium">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {d.topProducts.map((p, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1.5">
                        {p._productId ? <Link href={`/products/${p._productId}`} className="hover:underline">{p.product}</Link> : p.product}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{p.units}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatMoney(Number(p.revenue))}</td>
                      <td className={cn("py-1.5 text-right tabular-nums", Number(p.profit) < 0 && "text-destructive")}>{formatMoney(Number(p.profit))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Pipeline</CardTitle>
            <Link href="/deals" className="text-sm text-muted-foreground hover:underline">{formatMoney(pipelineTotal)} open</Link>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2.5 text-sm" aria-label="Open deal value by stage">
              {d.pipeline.map((s) => (
                <li key={s.stage} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
                  <span className="text-muted-foreground">{s.stage}</span>
                  <span className="h-3 overflow-hidden rounded-r bg-muted/60" aria-hidden>
                    <span className="block h-full rounded-r bg-[#257de0] dark:bg-[#338ced]" style={{ width: `${(s.value / maxStage) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums">
                    {formatMoney(s.value)} <span className="text-xs text-muted-foreground">({s.count})</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Projects</CardTitle>
            <Link href="/projects" className="text-sm text-muted-foreground hover:underline">All projects</Link>
          </CardHeader>
          <CardContent>
            {d.projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No open projects.</p>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {d.projects.map((p) => (
                  <li key={p.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <Link href={`/projects/${p.id}`} className="truncate font-medium hover:underline">{p.name}</Link>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {p.percent}%{p.due_date ? ` · due ${formatDate(p.due_date)}` : ""}
                      </span>
                    </div>
                    <ProgressBar percent={p.percent} label={`${p.name} progress`} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Low stock</CardTitle>
            <Link href="/inventory" className="text-sm text-muted-foreground hover:underline">Inventory</Link>
          </CardHeader>
          <CardContent>
            {d.lowStock.length === 0 ? (
              <p className="text-sm text-muted-foreground">All in-house products are above their reorder level.</p>
            ) : (
              <ul className="flex flex-col divide-y text-sm">
                {d.lowStock.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <Link href={`/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                    <span><span className="font-medium text-destructive">{p.stock_qty}</span><span className="text-muted-foreground"> left · reorder at {p.reorder_level}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Follow-ups due</CardTitle></CardHeader>
          <CardContent>
            {followUps.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing due in the next 7 days.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {followUps.map((f) => {
                  const s = interactionSubject(f);
                  return (
                    <li key={f.id} className="py-2">
                      {s && <Link href={s.href} className="font-medium hover:underline">{s.label}</Link>}
                      <p className="line-clamp-2 text-sm text-muted-foreground">{f.summary}</p>
                      <div className="mt-1"><DueBadge date={f.follow_up_date!} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent interactions</CardTitle></CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing logged yet. Open a contact or deal to log a call, email or note.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {recent.map((r) => {
                  const s = interactionSubject(r);
                  return (
                    <li key={r.id} className="py-2">
                      <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        {s && <Link href={s.href} className="font-medium hover:underline">{s.label}</Link>}
                        <span className="text-muted-foreground">{INTERACTION_TYPE_LABELS[r.type]} · {formatDateTime(r.occurred_at)}</span>
                      </div>
                      <p className="line-clamp-2 text-sm text-muted-foreground">{r.summary}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, sub, href, negative }: { label: string; value: string; sub?: string; href: string; negative?: boolean }) {
  return (
    <Link href={href} className="rounded-xl border p-3 transition-colors hover:bg-muted/50">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", negative && "text-destructive")}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </Link>
  );
}
