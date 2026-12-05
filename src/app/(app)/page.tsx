import Link from "next/link";
import { CalendarIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { DueBadge } from "@/components/due-badge";
import { PageHeader } from "@/components/page-header";
import { TaskRow } from "@/components/tasks/task-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth";
import { upcomingEvents } from "@/lib/data/calendar";
import { interactionSubject, listRecentInteractions, listUpcomingFollowUps } from "@/lib/data/interactions";
import { listTasks } from "@/lib/data/tasks";
import { addDaysISO, formatDate, formatDateTime, todayISO, toISODate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { EVENT_KIND_LABELS, INTERACTION_TYPE_LABELS, OPEN_DEAL_STAGES } from "@/lib/types";

// Home. Becomes the full dashboard (sales, profit, stock…) in Phase 5.
export default async function HomePage() {
  const supabase = await createClient();
  const me = await getCurrentProfile();
  const [myTasks, events, followUps, recent, { data: openDeals }, { count: unshipped }] = await Promise.all([
    listTasks({ assignee: me.id }),
    upcomingEvents(7),
    listUpcomingFollowUps(),
    listRecentInteractions(6),
    supabase.from("deals").select("value_cents").in("stage", OPEN_DEAL_STAGES),
    supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["paid", "in_production"]),
  ]);

  const weekEnd = addDaysISO(todayISO(), 7);
  const dueSoon = myTasks.filter((t) => t.due_date && t.due_date <= weekEnd);
  const overdue = dueSoon.filter((t) => t.due_date! < todayISO()).length;
  const pipeline = (openDeals ?? []).reduce((s, d) => s + d.value_cents, 0);

  return (
    <>
      <PageHeader
        title={`Hi, ${me.display_name}`}
        description={
          overdue
            ? `You have ${overdue} overdue ${overdue === 1 ? "task" : "tasks"}.`
            : dueSoon.length
              ? `${dueSoon.length} of your tasks are due this week.`
              : "Nothing of yours is due this week."
        }
        actions={
          <ButtonLink href="/tasks/new">
            <PlusIcon /> Add task
          </ButtonLink>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="My open tasks" value={String(myTasks.length)} href="/tasks" />
        <Stat label="Orders not shipped" value={String(unshipped ?? 0)} href="/orders?status=open" />
        <Stat label="Open deals" value={String(openDeals?.length ?? 0)} href="/deals" />
        <Stat label="Pipeline value" value={formatMoney(pipeline)} href="/deals" />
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
                {dueSoon.slice(0, 10).map((t) => <TaskRow key={t.id} task={t} showAssignee={false} />)}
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
          <CardHeader>
            <CardTitle>Follow-ups due</CardTitle>
          </CardHeader>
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
          <CardHeader>
            <CardTitle>Recent interactions</CardTitle>
          </CardHeader>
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

function Stat({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border p-3 transition-colors hover:bg-muted/50">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </Link>
  );
}
