import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/page-header";
import { TaskRow } from "@/components/tasks/task-bits";
import { TasksBoard } from "@/components/tasks/tasks-board";
import { UrlFilters } from "@/components/url-filters";
import { ViewSwitch } from "@/components/view-switch";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { groupByDue, listTasks } from "@/lib/data/tasks";
import { daysAgoMs } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/types";

export const metadata = { title: "Tasks" };

const DONE_DAYS_ON_BOARD = 14;

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [me, people] = await Promise.all([getCurrentProfile(), getProfiles()]);

  const view = one("view") === "board" ? "board" : "list";
  const who = one("assignee") ?? "me"; // default: my tasks
  const status = one("status") ?? "";
  const assignee = who === "me" ? me.id : who === "all" ? undefined : who;

  const tasks = await listTasks({
    assignee,
    status: TASK_STATUSES.includes(status as never) ? status : undefined,
    priority: one("priority"),
    q: one("q"),
    includeDone: view === "board" || status === "all",
  });
  const byId = new Map(people.map((p) => [p.id, p]));
  const cutoff = daysAgoMs(DONE_DAYS_ON_BOARD);
  const boardTasks = tasks.filter((t) => t.status !== "done" || (t.completed_at && Date.parse(t.completed_at) > cutoff));
  const groups = groupByDue(tasks);
  const open = tasks.filter((t) => t.status !== "done").length;

  return (
    <>
      <PageHeader
        title="Tasks"
        description={`${open} open ${open === 1 ? "task" : "tasks"}${who === "me" ? " assigned to you" : ""}`}
        actions={
          <ButtonLink href="/tasks/new">
            <PlusIcon /> Add task
          </ButtonLink>
        }
      />
      <div className="mb-3">
        <ViewSwitch
          current={view}
          basePath="/tasks"
          params={{ assignee: one("assignee"), status: one("status"), priority: one("priority"), q: one("q") }}
          views={[{ id: "list", label: "List" }, { id: "board", label: "Board" }]}
        />
      </div>
      <UrlFilters
        placeholder="Search tasks…"
        filters={[
          {
            key: "assignee",
            label: "Assigned to",
            defaultValue: "me",
            options: [
              { value: "me", label: "My tasks" },
              { value: "all", label: "Everyone's tasks" },
              ...people.filter((p) => p.id !== me.id).map((p) => ({ value: p.id, label: `${p.display_name}'s tasks` })),
              { value: "none", label: "Unassigned" },
            ],
          },
          ...(view === "list"
            ? [{
                key: "status",
                label: "Status",
                all: "Open tasks",
                options: [...TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] })), { value: "all", label: "Open & done" }],
              }]
            : []),
          { key: "priority", label: "Priority", all: "Any priority", options: TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] })) },
        ]}
      />

      {view === "board" ? (
        <>
          <TasksBoard tasks={boardTasks} people={people} />
          <p className="text-xs text-muted-foreground">
            Drag cards between columns. On a phone, press and hold a card, then drag. Done shows the last {DONE_DAYS_ON_BOARD} days.
          </p>
        </>
      ) : groups.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Nothing here. Enjoy the quiet, or add a task!
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((g) => (
            <section key={g.key}>
              <h2 className={cn("mb-1 text-sm font-semibold", g.key === "overdue" && "text-destructive")}>
                {g.label} <span className="font-normal text-muted-foreground">({g.tasks.length})</span>
              </h2>
              <ul className="flex flex-col divide-y rounded-lg border px-3">
                {g.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} assignee={t.assignee_id ? byId.get(t.assignee_id) : undefined} showAssignee={who !== "me"} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
