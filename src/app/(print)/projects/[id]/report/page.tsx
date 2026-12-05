import Link from "next/link";
import { notFound } from "next/navigation";
import { ProgressBar } from "@/components/projects/project-bits";
import { getProfiles } from "@/lib/auth";
import { getProject, listUpdates } from "@/lib/data/projects";
import { listTasks } from "@/lib/data/tasks";
import { dueStatus, formatDate, formatDateTime, todayISO } from "@/lib/dates";
import { APP_NAME } from "@/lib/config";
import { formatMoney } from "@/lib/money";
import { PROJECT_STATUS_LABELS } from "@/lib/types";
import { PrintButton } from "./print-button";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/projects/[id]/report">) {
  const p = await getProject((await params).id);
  return { title: p ? `${p.name} — progress report` : "Progress report" };
}

// One-page progress report, laid out for printing (or "Save as PDF" from the print dialog).
export default async function ProjectReportPage({ params }: PageProps<"/projects/[id]/report">) {
  const id = requireId((await params).id);
  const [project, people, tasks, updates] = await Promise.all([
    getProject(id),
    getProfiles(),
    listTasks({ projectId: id, includeDone: true }),
    listUpdates(id, 5),
  ]);
  if (!project) notFound();
  const name = (pid: string | null) => people.find((p) => p.id === pid)?.display_name;
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  const budget = project.budget_cents;

  return (
    <article className="flex flex-col gap-5 text-sm print:gap-4 print:text-[11px]">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link href={`/projects/${id}`} className="text-sm text-muted-foreground hover:text-foreground">← Back to project</Link>
        <PrintButton />
      </div>

      <header className="border-b pb-3">
        <p className="text-xs tracking-wide text-muted-foreground uppercase">{APP_NAME} · Project progress report · {formatDate(todayISO())}</p>
        <h1 className="mt-1 text-2xl font-semibold">{project.name}</h1>
        <p className="mt-1 text-muted-foreground">
          {[
            PROJECT_STATUS_LABELS[project.status],
            name(project.owner_id) && `Owner: ${name(project.owner_id)}`,
            project.start_date && `Started ${formatDate(project.start_date)}`,
            project.due_date && `Due ${formatDate(project.due_date)}`,
          ].filter(Boolean).join(" · ")}
        </p>
      </header>

      <section className="grid grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-muted-foreground">Progress</p>
          <p className="text-2xl font-semibold">{project.percent}%</p>
          <ProgressBar percent={project.percent} label="Progress" />
          <p className="mt-1 text-xs text-muted-foreground">{project.tasksDone} of {project.tasksTotal} tasks done</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Spent</p>
          <p className="text-2xl font-semibold">{formatMoney(project.spent)}</p>
          <p className="text-xs text-muted-foreground">
            {budget !== null
              ? project.spent > budget
                ? `${formatMoney(project.spent - budget)} over the ${formatMoney(budget)} budget`
                : `${formatMoney(budget - project.spent)} left of ${formatMoney(budget)}`
              : "No budget set"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Due</p>
          <p className="text-2xl font-semibold">{project.due_date ? formatDate(project.due_date) : "—"}</p>
          {project.due_date && open.length > 0 && dueStatus(project.due_date) === "overdue" && (
            <p className="text-xs font-medium text-destructive">Past due with {open.length} tasks open</p>
          )}
        </div>
      </section>

      {project.description && (
        <section>
          <h2 className="mb-1 font-semibold">Summary</h2>
          <p className="whitespace-pre-wrap">{project.description}</p>
        </section>
      )}

      <section className="grid grid-cols-2 gap-6">
        <div>
          <h2 className="mb-1 font-semibold">Still to do ({open.length})</h2>
          {open.length === 0 ? <p className="text-muted-foreground">Nothing left.</p> : (
            <ul className="flex flex-col gap-0.5">
              {open.slice(0, 12).map((t) => (
                <li key={t.id}>
                  ☐ {t.title}
                  <span className="text-muted-foreground">
                    {t.due_date ? ` · ${formatDate(t.due_date)}` : ""}{name(t.assignee_id) ? ` · ${name(t.assignee_id)}` : ""}
                    {t.due_date && dueStatus(t.due_date) === "overdue" ? " · overdue" : ""}
                  </span>
                </li>
              ))}
              {open.length > 12 && <li className="text-muted-foreground">…and {open.length - 12} more</li>}
            </ul>
          )}
        </div>
        <div>
          <h2 className="mb-1 font-semibold">Done ({done.length})</h2>
          {done.length === 0 ? <p className="text-muted-foreground">Nothing finished yet.</p> : (
            <ul className="flex flex-col gap-0.5">
              {done.slice(0, 12).map((t) => (
                <li key={t.id}>☑ {t.title}{t.completed_at && <span className="text-muted-foreground"> · {formatDate(t.completed_at.slice(0, 10))}</span>}</li>
              ))}
              {done.length > 12 && <li className="text-muted-foreground">…and {done.length - 12} more</li>}
            </ul>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-semibold">Latest updates</h2>
        {updates.length === 0 ? <p className="text-muted-foreground">No updates posted.</p> : (
          <ul className="flex flex-col gap-2">
            {updates.map((u) => (
              <li key={u.id}>
                <p className="text-xs text-muted-foreground">{formatDateTime(u.created_at)}{name(u.created_by) ? ` · ${name(u.created_by)}` : ""}</p>
                <p className="whitespace-pre-wrap">{u.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
